//! Activity: Docker's event stream (`docker events`), sent live to the UI.
//!
//! On start, the events Docker still remembers (it keeps only a short
//! history) are sent first, then new ones as they happen. If the stream
//! breaks (Docker restarts, say), it reconnects and picks up from the last
//! event seen; the UI drops the repeats by id.

use std::collections::HashMap;
use std::time::{Duration, SystemTime, UNIX_EPOCH};

use bollard::Docker;
use bollard::models::EventMessage;
use bollard::query_parameters::{EventsOptions, ListContainersOptions};
use futures_util::StreamExt;
use serde::Serialize;
use tauri::State;
use tauri::async_runtime::JoinHandle;
use tauri::ipc::Channel;
use tokio::sync::Mutex;

use super::DockerState;

/// How far back to ask for past events. Docker answers with what it kept.
const HISTORY_SECS: u64 = 24 * 60 * 60;
const RETRY_AFTER: Duration = Duration::from_secs(3);

/// The one running watch: a new one (the page reloaded) replaces it.
#[derive(Default)]
pub struct EventWatch {
    task: Mutex<Option<JoinHandle<()>>>,
}

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct DockerEvent {
    /// Unique per event, to drop repeats after a reconnect.
    id: String,
    /// Milliseconds since the epoch.
    time: f64,
    /// container, image, volume, network, daemon…
    kind: String,
    /// start, stop, destroy, health_status…
    action: String,
    /// What follows the action, e.g. "healthy" for health_status.
    detail: Option<String>,
    /// The object's name (or short id when it has none).
    name: String,
    object_id: String,
    /// The container a network or volume event is about.
    container: Option<String>,
    /// Compose project, when the object belongs to one.
    project: Option<String>,
    image: Option<String>,
    exit_code: Option<String>,
    /// Routine events that come with other work (shells, process lists,
    /// mounts on start…): hidden unless asked for.
    background: bool,
}

#[derive(Serialize, Clone)]
#[serde(tag = "type", rename_all = "camelCase")]
pub enum WatchMessage {
    /// Past or new events, oldest first.
    Events { events: Vec<DockerEvent> },
    /// The stream is up: what follows is live.
    Live,
    /// The stream broke; it retries by itself.
    Lost { message: String },
}

/// Starts sending Docker events to the UI, replacing any earlier watch.
#[tauri::command]
pub async fn watch_events(
    docker_state: State<'_, DockerState>,
    watch: State<'_, EventWatch>,
    on_event: Channel<WatchMessage>,
) -> Result<(), String> {
    let docker = docker_state.get().await?;
    let task = tauri::async_runtime::spawn(run(docker, on_event));
    if let Some(old) = watch.task.lock().await.replace(task) {
        old.abort();
    }
    Ok(())
}

/// Stops sending events.
#[tauri::command]
pub async fn unwatch_events(watch: State<'_, EventWatch>) -> Result<(), String> {
    if let Some(old) = watch.task.lock().await.take() {
        old.abort();
    }
    Ok(())
}

fn now_secs() -> u64 {
    SystemTime::now().duration_since(UNIX_EPOCH).map(|d| d.as_secs()).unwrap_or(0)
}

async fn run(docker: Docker, channel: Channel<WatchMessage>) {
    let mut names = container_names(&docker).await;
    let mut since = now_secs().saturating_sub(HISTORY_SECS);
    loop {
        // The past, up to now, in one message; then the live stream.
        let now = now_secs();
        let past = docker.events(Some(EventsOptions {
            since: Some(since.to_string()),
            until: Some(now.to_string()),
            filters: None,
        }));
        let mut batch = Vec::new();
        let mut failed = None;
        futures_util::pin_mut!(past);
        while let Some(item) = past.next().await {
            match item {
                Ok(e) => batch.extend(convert(&e, &mut names)),
                Err(e) => {
                    failed = Some(e.to_string());
                    break;
                }
            }
        }
        if !batch.is_empty() && channel.send(WatchMessage::Events { events: batch }).is_err() {
            return; // the UI went away
        }

        if failed.is_none() {
            if channel.send(WatchMessage::Live).is_err() {
                return;
            }
            since = now;
            let live = docker.events(Some(EventsOptions {
                since: Some(now.to_string()),
                until: None,
                filters: None,
            }));
            futures_util::pin_mut!(live);
            failed = Some(loop {
                match live.next().await {
                    Some(Ok(e)) => {
                        if let Some(t) = e.time {
                            since = since.max(t.max(0) as u64);
                        }
                        let Some(event) = convert(&e, &mut names) else { continue };
                        if channel.send(WatchMessage::Events { events: vec![event] }).is_err() {
                            return;
                        }
                    }
                    Some(Err(e)) => break e.to_string(),
                    None => break "Docker closed the event stream".to_string(),
                }
            });
        }

        let message = failed.unwrap_or_default();
        if channel.send(WatchMessage::Lost { message }).is_err() {
            return;
        }
        tokio::time::sleep(RETRY_AFTER).await;
        names.extend(container_names(&docker).await);
    }
}

/// Container id -> name, so network and volume events can name their container.
async fn container_names(docker: &Docker) -> HashMap<String, String> {
    let options = ListContainersOptions { all: true, ..Default::default() };
    let list = docker.list_containers(Some(options)).await.unwrap_or_default();
    list.into_iter()
        .filter_map(|c| {
            let name = c.names?.first()?.trim_start_matches('/').to_string();
            Some((c.id?, name))
        })
        .collect()
}

fn short(id: &str) -> String {
    id.trim_start_matches("sha256:").chars().take(12).collect()
}

fn convert(e: &EventMessage, names: &mut HashMap<String, String>) -> Option<DockerEvent> {
    let kind = e.typ.as_ref().map(|t| t.to_string()).filter(|k| !k.is_empty())?;
    let raw = e.action.clone().unwrap_or_default();
    let (action, detail) = match raw.split_once(": ") {
        Some((a, d)) => (a.to_string(), Some(d.to_string())),
        None => (raw.clone(), None),
    };
    let actor = e.actor.clone().unwrap_or_default();
    let object_id = actor.id.unwrap_or_default();
    let attrs = actor.attributes.unwrap_or_default();
    let attr = |k: &str| attrs.get(k).filter(|v| !v.is_empty()).cloned();

    if kind == "container" {
        if let Some(name) = attr("name") {
            names.insert(object_id.clone(), name);
        }
    }
    let container = match kind.as_str() {
        "network" | "volume" => attr("container").map(|id| names.get(&id).cloned().unwrap_or_else(|| short(&id))),
        _ => None,
    };
    let name = match kind.as_str() {
        // A volume's id is its name.
        "volume" => object_id.clone(),
        _ => match attr("name") {
            Some(n) if n.starts_with("sha256:") => short(&n),
            Some(n) => n,
            None => short(&object_id),
        },
    };
    let background = matches!(
        (kind.as_str(), action.as_str()),
        (
            "container",
            "top" | "exec_create" | "exec_start" | "exec_die" | "exec_detach" | "attach" | "detach" | "resize" | "kill"
        ) | ("volume", "mount" | "unmount")
            | ("network", "connect" | "disconnect")
    );
    let time_nano = e.time_nano.unwrap_or_else(|| e.time.unwrap_or(0) * 1_000_000_000);

    Some(DockerEvent {
        id: format!("{time_nano}-{kind}-{object_id}-{raw}"),
        time: time_nano as f64 / 1_000_000.0,
        image: if kind == "container" { attr("image") } else { None },
        exit_code: attr("exitCode"),
        project: attr("com.docker.compose.project"),
        kind,
        action,
        detail,
        name,
        object_id,
        container,
        background,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    /// Against the local Docker: the last day's events convert cleanly.
    #[tokio::test]
    #[ignore = "needs a running Docker"]
    async fn converts_recent_events() {
        let docker = DockerState::default().get().await.expect("docker");
        let mut names = container_names(&docker).await;
        let now = now_secs();
        let stream = docker.events(Some(EventsOptions {
            since: Some((now - HISTORY_SECS).to_string()),
            until: Some(now.to_string()),
            filters: None,
        }));
        futures_util::pin_mut!(stream);
        let mut out = Vec::new();
        while let Some(e) = stream.next().await {
            out.extend(convert(&e.unwrap(), &mut names));
        }
        let notable: Vec<_> = out.iter().filter(|e| !e.background).collect();
        println!("{} events, {} notable", out.len(), notable.len());
        for e in notable.iter().rev().take(12) {
            println!(
                "{} {} {} {:?} {:?} {:?} {:?}",
                e.kind, e.action, e.name, e.project, e.container, e.exit_code, e.detail
            );
        }
        assert!(!out.is_empty());
    }
}
