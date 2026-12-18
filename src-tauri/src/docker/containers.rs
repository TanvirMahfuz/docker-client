use bollard::query_parameters::{
    ListContainersOptionsBuilder, RemoveContainerOptionsBuilder, RestartContainerOptions,
    StartContainerOptions, StopContainerOptionsBuilder, TopOptionsBuilder,
};
use serde::Serialize;
use tauri::State;

use super::{DockerState, err};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Container {
    pub id: String,
    pub name: String,
    pub image: String,
    pub command: String,
    pub state: String,
    pub status: String,
    pub created: i64,
    pub ports: Vec<String>,
    pub networks: Vec<NetworkAttachment>,
}

/// A network the container is attached to, with its address on it.
#[derive(Serialize)]
pub struct NetworkAttachment {
    pub name: String,
    pub ip: String,
}

#[derive(Serialize)]
pub struct ProcessList {
    pub titles: Vec<String>,
    pub processes: Vec<Vec<String>>,
}

/// `docker ps` (`all = true` is `docker ps -a`).
#[tauri::command]
pub async fn list_containers(
    state: State<'_, DockerState>,
    all: bool,
) -> Result<Vec<Container>, String> {
    let docker = state.get().await?;
    let options = ListContainersOptionsBuilder::new().all(all).build();
    let summaries = docker.list_containers(Some(options)).await.map_err(err)?;

    Ok(summaries
        .into_iter()
        .map(|c| {
            let mut ports: Vec<String> = c
                .ports
                .unwrap_or_default()
                .into_iter()
                // "host:container", e.g. 8080:80; just the container port if
                // it isn't published. IPv4 and IPv6 bindings collapse into one.
                .map(|p| match p.public_port {
                    Some(public) => format!("{}:{}", public, p.private_port),
                    None => p.private_port.to_string(),
                })
                .collect();
            ports.sort();
            ports.dedup();

            let mut networks: Vec<NetworkAttachment> = c
                .network_settings
                .and_then(|n| n.networks)
                .unwrap_or_default()
                .into_iter()
                .map(|(name, endpoint)| NetworkAttachment {
                    name,
                    ip: endpoint.ip_address.unwrap_or_default(),
                })
                .collect();
            networks.sort_by(|a, b| a.name.cmp(&b.name));
            // e.g. `--network host`: no endpoints listed, but the mode says it all.
            if networks.is_empty() {
                if let Some(mode) = c.host_config.and_then(|h| h.network_mode) {
                    networks.push(NetworkAttachment { name: mode, ip: String::new() });
                }
            }

            Container {
                id: c.id.unwrap_or_default(),
                name: c
                    .names
                    .and_then(|n| n.into_iter().next())
                    .map(|n| n.trim_start_matches('/').to_string())
                    .unwrap_or_default(),
                image: c.image.unwrap_or_default(),
                command: c.command.unwrap_or_default(),
                state: c.state.map(|s| s.to_string()).unwrap_or_default(),
                status: c.status.unwrap_or_default(),
                created: c.created.unwrap_or_default(),
                ports,
                networks,
            }
        })
        .collect())
}

#[tauri::command]
pub async fn start_container(state: State<'_, DockerState>, id: String) -> Result<(), String> {
    let docker = state.get().await?;
    docker
        .start_container(&id, None::<StartContainerOptions>)
        .await
        .map(|_| ())
        .map_err(err)
}

#[tauri::command]
pub async fn stop_container(state: State<'_, DockerState>, id: String) -> Result<(), String> {
    let docker = state.get().await?;
    let options = StopContainerOptionsBuilder::new().t(10).build();
    docker
        .stop_container(&id, Some(options))
        .await
        .map(|_| ())
        .map_err(err)
}

#[tauri::command]
pub async fn restart_container(state: State<'_, DockerState>, id: String) -> Result<(), String> {
    let docker = state.get().await?;
    docker
        .restart_container(&id, None::<RestartContainerOptions>)
        .await
        .map_err(err)
}

#[tauri::command]
pub async fn remove_container(
    state: State<'_, DockerState>,
    id: String,
    force: bool,
) -> Result<(), String> {
    let docker = state.get().await?;
    let options = RemoveContainerOptionsBuilder::new().force(force).build();
    docker
        .remove_container(&id, Some(options))
        .await
        .map_err(err)
}

/// `docker top` — processes running inside a container.
#[tauri::command]
pub async fn container_top(
    state: State<'_, DockerState>,
    id: String,
) -> Result<ProcessList, String> {
    let docker = state.get().await?;
    let options = TopOptionsBuilder::new().ps_args("aux").build();
    let top = docker
        .top_processes(&id, Some(options))
        .await
        .map_err(err)?;
    Ok(ProcessList {
        titles: top.titles.unwrap_or_default(),
        processes: top.processes.unwrap_or_default(),
    })
}

/// `docker inspect <container>`: the full record, as Docker's own JSON
/// (same field names as the CLI prints).
#[tauri::command]
pub async fn inspect_container(
    state: State<'_, DockerState>,
    id: String,
) -> Result<serde_json::Value, String> {
    let docker = state.get().await?;
    let info = docker.inspect_container(&id, None).await.map_err(err)?;
    serde_json::to_value(info).map_err(err)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContainerSize {
    pub id: String,
    /// Bytes the container wrote on top of its image (its writable layer).
    pub rw: i64,
    /// Writable layer plus the image: the container's whole filesystem.
    pub root_fs: i64,
}

/// `docker ps -as`: disk used per container. Docker has to measure each
/// writable layer for this, so the UI asks less often than for the list.
#[tauri::command]
pub async fn container_sizes(state: State<'_, DockerState>) -> Result<Vec<ContainerSize>, String> {
    let docker = state.get().await?;
    let options = ListContainersOptionsBuilder::new().all(true).size(true).build();
    Ok(docker
        .list_containers(Some(options))
        .await
        .map_err(err)?
        .into_iter()
        .filter_map(|c| {
            Some(ContainerSize {
                id: c.id?,
                rw: c.size_rw.unwrap_or(0),
                root_fs: c.size_root_fs.unwrap_or(0),
            })
        })
        .collect())
}
