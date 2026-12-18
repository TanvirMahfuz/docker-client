//! Connection to the Docker Engine API over its Unix socket.

use std::error::Error as StdError;
use std::io::ErrorKind;
use std::time::Duration;

use bollard::errors::Error;
use bollard::{API_DEFAULT_VERSION, Docker};
use tokio::sync::Mutex;

use super::err;

const DEFAULT_SOCKET: &str = "/var/run/docker.sock";

/// Shared, lazily-created Docker connection.
#[derive(Default)]
pub struct DockerState {
    /// The client, and the socket it uses.
    client: Mutex<Option<(Docker, String)>>,
}

impl DockerState {
    /// Returns a connected client, connecting (and pinging) on first use.
    /// A failed ping drops the cached client so the next call retries.
    pub async fn get(&self) -> Result<Docker, String> {
        Ok(self.connection().await?.0)
    }

    async fn connection(&self) -> Result<(Docker, String), String> {
        let mut guard = self.client.lock().await;
        if let Some(connection) = guard.as_ref() {
            return Ok(connection.clone());
        }
        let connection = connect().await?;
        *guard = Some(connection.clone());
        Ok(connection)
    }

    /// A plain GET on the Engine API, for replies bollard can't read. Without
    /// a version in the path, the engine answers in its newest format.
    #[cfg(unix)]
    pub async fn get_json(&self, path: &str) -> Result<serde_json::Value, String> {
        use http_body_util::{BodyExt, Empty};
        use hyper_util::client::legacy::Client;
        use hyperlocal::{UnixClientExt, UnixConnector};

        let (_, socket) = self.connection().await?;
        let request = async {
            let client: Client<UnixConnector, Empty<&'static [u8]>> = Client::unix();
            let reply = client.get(hyperlocal::Uri::new(&socket, path).into()).await.map_err(err)?;
            let status = reply.status();
            let body = reply.into_body().collect().await.map_err(err)?.to_bytes();
            if !status.is_success() {
                return Err(format!("Docker responded with {status}: {}", String::from_utf8_lossy(&body)));
            }
            serde_json::from_slice(&body).map_err(err)
        };
        tokio::time::timeout(Duration::from_secs(120), request)
            .await
            .map_err(|_| "Docker took too long to answer".to_string())?
    }

    /// Elsewhere there is no Unix socket: bollard's own call has the totals
    /// of new engines, but not those of old ones.
    #[cfg(not(unix))]
    pub async fn get_json(&self, _path: &str) -> Result<serde_json::Value, String> {
        let options = bollard::query_parameters::DataUsageOptionsBuilder::new().verbose(true).build();
        let usage = self.get().await?.df(Some(options)).await.map_err(err)?;
        serde_json::to_value(usage).map_err(err)
    }

    /// Forget the cached client, e.g. after Docker was restarted.
    pub async fn reset(&self) {
        *self.client.lock().await = None;
    }
}

/// Try the configured Docker host / context first, then the known socket
/// locations (Docker Desktop on macOS uses ~/.docker/run/docker.sock).
async fn connect() -> Result<(Docker, String), String> {
    let mut errors = Vec::new();

    match Docker::connect_with_local_defaults() {
        Ok(docker) => match docker.ping().await {
            Ok(_) => return Ok((docker, default_socket())),
            Err(e) => errors.push(("default".to_string(), e)),
        },
        Err(e) => errors.push(("default".to_string(), e)),
    }

    let mut candidates = Vec::new();
    if let Some(home) = std::env::var_os("HOME") {
        candidates.push(format!("{}/.docker/run/docker.sock", home.to_string_lossy()));
    }
    candidates.push(DEFAULT_SOCKET.to_string());

    for path in candidates {
        match Docker::connect_with_socket(&path, 120, API_DEFAULT_VERSION) {
            Ok(docker) => match docker.ping().await {
                Ok(_) => return Ok((docker, path)),
                Err(e) => errors.push((path, e)),
            },
            Err(e) => errors.push((path, e)),
        }
    }

    let details: Vec<String> = errors.iter().map(|(from, e)| format!("{from}: {}", describe(e))).collect();
    let problem = diagnose(errors.iter().map(|(_, e)| e), docker_installed());
    Err(format!("{}\n\n{}", problem.advice(), details.join("\n")))
}

/// The socket `connect_with_local_defaults` uses.
fn default_socket() -> String {
    bollard::context::resolve_host(DEFAULT_SOCKET)
        .ok()
        .and_then(|host| host.strip_prefix("unix://").map(str::to_string))
        .unwrap_or_else(|| DEFAULT_SOCKET.to_string())
}

/// Why Docker can't be reached, as far as the failed attempts tell.
#[derive(Debug, PartialEq)]
enum Problem {
    /// The socket is there, but this user may not open it.
    NoPermission,
    NotRunning,
    NotInstalled,
}

impl Problem {
    fn advice(&self) -> &'static str {
        match self {
            Self::NoPermission if cfg!(target_os = "linux") => {
                "You don't have permission to use Docker.\n\
                 Add your user to the docker group, then log out and back in:\n\n    \
                 sudo usermod -aG docker $USER\n\n\
                 Note: members of this group effectively have root access to this computer."
            }
            Self::NoPermission => "You don't have permission to use Docker. Check the access rights of its socket.",
            Self::NotRunning if cfg!(target_os = "linux") => {
                "Could not connect to Docker. Is it running?\n\
                 Start Docker Desktop, or the Docker service:\n\n    \
                 sudo systemctl start docker"
            }
            Self::NotRunning => "Could not connect to Docker. Is Docker Desktop running?",
            Self::NotInstalled => {
                "Docker doesn't seem to be installed.\n\
                 Get it from https://docs.docker.com/get-started/get-docker/"
            }
        }
    }
}

/// A permission error wins: it means an engine's socket was found, whatever
/// happened at the other locations.
fn diagnose<'a>(errors: impl Iterator<Item = &'a Error>, installed: bool) -> Problem {
    let mut socket_found = false;
    for e in errors {
        match io_kind(e) {
            Some(ErrorKind::PermissionDenied) => return Problem::NoPermission,
            Some(ErrorKind::NotFound) => {}
            _ if matches!(e, Error::SocketNotFoundError(_)) => {}
            _ => socket_found = true,
        }
    }
    if socket_found || installed { Problem::NotRunning } else { Problem::NotInstalled }
}

/// The error and everything that caused it, outermost first.
fn chain(e: &Error) -> impl Iterator<Item = &(dyn StdError + 'static)> {
    std::iter::successors(Some(e as &(dyn StdError + 'static)), |e| (*e).source())
}

/// The I/O error underneath, which the HTTP client wraps in its own errors.
fn io_kind(e: &Error) -> Option<ErrorKind> {
    chain(e).find_map(|e| e.downcast_ref::<std::io::Error>()).map(|e| e.kind())
}

/// The HTTP client's own text is just "client error (Connect)"; add the cause.
fn describe(e: &Error) -> String {
    let mut text = e.to_string();
    for cause in chain(e).skip(1).map(|c| c.to_string()) {
        if !text.contains(&cause) {
            text = format!("{text}: {cause}");
        }
    }
    text
}

/// Whether the docker CLI is around. Apps started from a menu can have a
/// short PATH, so the usual folders are checked too.
fn docker_installed() -> bool {
    let path = std::env::var_os("PATH").unwrap_or_default();
    std::env::split_paths(&path)
        .chain(["/usr/bin", "/usr/local/bin", "/opt/homebrew/bin", "/snap/bin"].map(Into::into))
        .any(|dir| dir.join("docker").is_file())
}

#[cfg(all(test, unix))]
mod tests {
    use std::fs::{Permissions, remove_file, set_permissions};
    use std::os::unix::fs::PermissionsExt;
    use std::os::unix::net::UnixListener;

    use super::*;

    /// The error from pinging a real socket; `mode` None closes it first.
    async fn ping_error(name: &str, mode: Option<u32>) -> Error {
        let path = std::env::temp_dir().join(format!("docker-client-{}-{name}.sock", std::process::id()));
        let _ = remove_file(&path);
        let mut listener = Some(UnixListener::bind(&path).unwrap());
        match mode {
            Some(mode) => set_permissions(&path, Permissions::from_mode(mode)).unwrap(),
            None => drop(listener.take()),
        }
        let docker = Docker::connect_with_socket(path.to_str().unwrap(), 5, API_DEFAULT_VERSION).unwrap();
        let error = docker.ping().await.unwrap_err();
        remove_file(&path).unwrap();
        error
    }

    #[tokio::test]
    async fn locked_socket_is_a_permission_problem() {
        let missing = Error::SocketNotFoundError("/nowhere".into());
        let denied = ping_error("locked", Some(0o000)).await;
        assert_eq!(diagnose([&missing, &denied].into_iter(), true), Problem::NoPermission);
        assert!(describe(&denied).contains("Permission denied"), "{}", describe(&denied));
    }

    #[tokio::test]
    async fn dead_socket_means_not_running() {
        let refused = ping_error("dead", None).await;
        assert_eq!(diagnose([&refused].into_iter(), false), Problem::NotRunning);
    }

    #[test]
    fn missing_socket_depends_on_the_cli() {
        let missing = Error::SocketNotFoundError("/nowhere".into());
        assert_eq!(diagnose([&missing].into_iter(), true), Problem::NotRunning);
        assert_eq!(diagnose([&missing].into_iter(), false), Problem::NotInstalled);
    }
}
