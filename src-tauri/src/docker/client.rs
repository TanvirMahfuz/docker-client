//! Connection to the Docker Engine API over its Unix socket.

use bollard::{API_DEFAULT_VERSION, Docker};
use tokio::sync::Mutex;

/// Shared, lazily-created Docker connection.
#[derive(Default)]
pub struct DockerState {
    client: Mutex<Option<Docker>>,
}

impl DockerState {
    /// Returns a connected client, connecting (and pinging) on first use.
    /// A failed ping drops the cached client so the next call retries.
    pub async fn get(&self) -> Result<Docker, String> {
        let mut guard = self.client.lock().await;
        if let Some(docker) = guard.as_ref() {
            return Ok(docker.clone());
        }
        let docker = connect().await?;
        *guard = Some(docker.clone());
        Ok(docker)
    }

    /// Forget the cached client, e.g. after Docker was restarted.
    pub async fn reset(&self) {
        *self.client.lock().await = None;
    }
}

/// Try the configured Docker host / context first, then the known socket
/// locations (Docker Desktop on macOS uses ~/.docker/run/docker.sock).
async fn connect() -> Result<Docker, String> {
    let mut errors = Vec::new();

    match Docker::connect_with_local_defaults() {
        Ok(docker) => match docker.ping().await {
            Ok(_) => return Ok(docker),
            Err(e) => errors.push(format!("default: {e}")),
        },
        Err(e) => errors.push(format!("default: {e}")),
    }

    let mut candidates = Vec::new();
    if let Some(home) = std::env::var_os("HOME") {
        candidates.push(format!("{}/.docker/run/docker.sock", home.to_string_lossy()));
    }
    candidates.push("/var/run/docker.sock".to_string());

    for path in candidates {
        match Docker::connect_with_socket(&path, 120, API_DEFAULT_VERSION) {
            Ok(docker) => match docker.ping().await {
                Ok(_) => return Ok(docker),
                Err(e) => errors.push(format!("{path}: {e}")),
            },
            Err(e) => errors.push(format!("{path}: {e}")),
        }
    }

    Err(format!(
        "Could not connect to Docker. Is Docker Desktop running?\n{}",
        errors.join("\n")
    ))
}
