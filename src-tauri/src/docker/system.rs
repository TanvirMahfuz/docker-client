use serde::Serialize;
use tauri::State;

use super::{DockerState, err};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct EngineInfo {
    pub version: String,
    pub api_version: String,
    pub os: String,
    pub arch: String,
    /// CPUs and memory available to Docker (on macOS: the Docker Desktop VM).
    pub cpus: i64,
    pub mem_total: i64,
}

/// Connects (or reconnects) and returns the engine version and capacity.
#[tauri::command]
pub async fn engine_info(state: State<'_, DockerState>) -> Result<EngineInfo, String> {
    let docker = state.get().await?;
    let result = async {
        let v = docker.version().await?;
        let info = docker.info().await?;
        Ok::<_, bollard::errors::Error>(EngineInfo {
            version: v.version.unwrap_or_default(),
            api_version: v.api_version.unwrap_or_default(),
            os: v.os.unwrap_or_default(),
            arch: v.arch.unwrap_or_default(),
            cpus: info.ncpu.unwrap_or(1),
            mem_total: info.mem_total.unwrap_or(0),
        })
    }
    .await;

    if result.is_err() {
        // Docker may have been restarted: reconnect on the next call.
        state.reset().await;
    }
    result.map_err(err)
}
