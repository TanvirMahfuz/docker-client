//! Interactive shells inside containers (`docker exec -it <id> sh`).
//!
//! Output is streamed to the UI through a Tauri `Channel`; keystrokes and
//! resizes come back through `shell_write` / `shell_resize`.
//!
//! Detaching from an exec does not end it: Docker leaves the process running.
//! So every shell gets a unique marker in its environment (inherited by
//! anything started from it), and closing runs a second exec that hangs up,
//! then kills, every process in the container carrying that marker.

use std::collections::HashMap;
use std::pin::Pin;
use std::sync::atomic::{AtomicU64, Ordering};
use std::time::{SystemTime, UNIX_EPOCH};

use bollard::Docker;

use bollard::container::LogOutput;
use bollard::exec::{CreateExecOptions, ResizeExecOptions, StartExecOptions, StartExecResults};
use futures_util::StreamExt;
use serde::Serialize;
use tauri::State;
use tauri::async_runtime::JoinHandle;
use tauri::ipc::Channel;
use tokio::io::{AsyncWrite, AsyncWriteExt};
use tokio::sync::Mutex;

use super::{DockerState, err};

/// Prefer bash when the image has it, otherwise fall back to sh.
const SHELL_CMD: &str = "if command -v bash >/dev/null 2>&1; then exec bash; else exec sh; fi";

/// Environment variable that marks the processes of one shell session.
const MARKER_VAR: &str = "DOCKER_CLIENT_SESSION";

/// Run as `sh -c KILL_SCRIPT sh <marker>`: SIGHUP every process whose
/// environment holds the marker (like closing a terminal window), then
/// SIGKILL whatever is left a second later. Plain POSIX sh + busybox tools.
const KILL_SCRIPT: &str = r#"
m="$1"
pids() {
  for d in /proc/[0-9]*; do
    [ "$d" = "/proc/$$" ] && continue
    tr '\0' '\n' 2>/dev/null < "$d/environ" | grep -qx "$m" && echo "${d#/proc/}"
  done
}
p=$(pids); [ -n "$p" ] && kill -HUP $p 2>/dev/null
sleep 1
p=$(pids); [ -n "$p" ] && kill -KILL $p 2>/dev/null
true
"#;

struct Session {
    container: String,
    marker: String,
    input: Pin<Box<dyn AsyncWrite + Send>>,
    reader: JoinHandle<()>,
}

fn new_marker() -> String {
    static COUNTER: AtomicU64 = AtomicU64::new(0);
    let nanos = SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_nanos()).unwrap_or(0);
    format!("{MARKER_VAR}={nanos:x}-{}", COUNTER.fetch_add(1, Ordering::Relaxed))
}

/// Disconnects from the shell and makes sure its processes end.
async fn end_session(docker: Option<&Docker>, mut s: Session) {
    let _ = s.input.write_all(b"\x04").await;
    let _ = s.input.shutdown().await;
    s.reader.abort();
    let Some(docker) = docker else { return };
    let Ok(exec) = docker
        .create_exec(
            &s.container,
            CreateExecOptions {
                cmd: Some(vec!["sh", "-c", KILL_SCRIPT, "sh", s.marker.as_str()]),
                ..Default::default()
            },
        )
        .await
    else {
        return; // container gone or stopped: its processes went with it
    };
    let _ = docker
        .start_exec(&exec.id, Some(StartExecOptions { detach: true, ..Default::default() }))
        .await;
}

#[derive(Default)]
pub struct ShellSessions {
    sessions: Mutex<HashMap<String, Session>>,
}

#[derive(Clone, Serialize)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum ShellEvent {
    Data { data: Vec<u8> },
    Exit,
    Error { message: String },
}

/// Starts a shell in the container and returns the session id.
#[tauri::command]
pub async fn shell_open(
    docker_state: State<'_, DockerState>,
    sessions: State<'_, ShellSessions>,
    id: String,
    cols: u16,
    rows: u16,
    on_event: Channel<ShellEvent>,
) -> Result<String, String> {
    let docker = docker_state.get().await?;
    let marker = new_marker();

    let exec = docker
        .create_exec(
            &id,
            CreateExecOptions {
                attach_stdin: Some(true),
                attach_stdout: Some(true),
                attach_stderr: Some(true),
                tty: Some(true),
                env: Some(vec!["TERM=xterm-256color", marker.as_str()]),
                cmd: Some(vec!["sh", "-c", SHELL_CMD]),
                ..Default::default()
            },
        )
        .await
        .map_err(err)?;

    let started = docker
        .start_exec(
            &exec.id,
            Some(StartExecOptions {
                detach: false,
                tty: true,
                ..Default::default()
            }),
        )
        .await
        .map_err(err)?;

    let StartExecResults::Attached { mut output, input } = started else {
        return Err("exec started detached".into());
    };

    // Size the TTY to the terminal in the UI. Not fatal if it fails.
    let _ = docker
        .resize_exec(&exec.id, ResizeExecOptions { width: cols, height: rows })
        .await;

    let reader = tauri::async_runtime::spawn(async move {
        while let Some(chunk) = output.next().await {
            match chunk {
                Ok(
                    LogOutput::Console { message }
                    | LogOutput::StdOut { message }
                    | LogOutput::StdErr { message },
                ) => {
                    if on_event.send(ShellEvent::Data { data: message.to_vec() }).is_err() {
                        return; // UI went away
                    }
                }
                Ok(LogOutput::StdIn { .. }) => {}
                Err(e) => {
                    let _ = on_event.send(ShellEvent::Error { message: e.to_string() });
                    break;
                }
            }
        }
        let _ = on_event.send(ShellEvent::Exit);
    });

    sessions
        .sessions
        .lock()
        .await
        .insert(exec.id.clone(), Session { container: id, marker, input, reader });

    Ok(exec.id)
}

/// Sends keystrokes to the shell.
#[tauri::command]
pub async fn shell_write(
    sessions: State<'_, ShellSessions>,
    session: String,
    data: String,
) -> Result<(), String> {
    let mut map = sessions.sessions.lock().await;
    let s = map.get_mut(&session).ok_or("shell session not found")?;
    s.input.write_all(data.as_bytes()).await.map_err(err)?;
    s.input.flush().await.map_err(err)
}

/// Keeps the container's TTY size in sync with the terminal in the UI.
#[tauri::command]
pub async fn shell_resize(
    docker_state: State<'_, DockerState>,
    session: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let docker = docker_state.get().await?;
    docker
        .resize_exec(&session, ResizeExecOptions { width: cols, height: rows })
        .await
        .map_err(err)
}

/// Ends the shell and every process started from it.
#[tauri::command]
pub async fn shell_close(
    docker_state: State<'_, DockerState>,
    sessions: State<'_, ShellSessions>,
    session: String,
) -> Result<(), String> {
    let removed = sessions.sessions.lock().await.remove(&session);
    if let Some(s) = removed {
        let docker = docker_state.get().await.ok();
        end_session(docker.as_ref(), s).await;
    }
    Ok(())
}

/// Ends every open shell. The UI calls this when it (re)loads, since a
/// reload drops its tabs without closing them; the app calls it on quit.
#[tauri::command]
pub async fn shell_close_all(
    docker_state: State<'_, DockerState>,
    sessions: State<'_, ShellSessions>,
) -> Result<(), String> {
    close_all(&docker_state, &sessions).await;
    Ok(())
}

pub async fn close_all(docker_state: &DockerState, sessions: &ShellSessions) {
    let drained: Vec<Session> = sessions.sessions.lock().await.drain().map(|(_, s)| s).collect();
    if drained.is_empty() {
        return;
    }
    let docker = docker_state.get().await.ok();
    for s in drained {
        end_session(docker.as_ref(), s).await;
    }
}
