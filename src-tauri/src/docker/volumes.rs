//! `docker volume ls / inspect / rm`, plus how much disk each volume uses and
//! which containers mount it.

use std::collections::HashMap;

use bollard::query_parameters::{
    DataUsageOptionsBuilder, ListContainersOptionsBuilder, ListVolumesOptions, RemoveVolumeOptionsBuilder,
};
use serde::Serialize;
use tauri::State;

use super::{DockerState, err};

/// A container that mounts a volume.
#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct VolumeUser {
    pub id: String,
    pub name: String,
    pub running: bool,
    /// Where it is mounted inside the container.
    pub destination: String,
    pub read_only: bool,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Volume {
    pub name: String,
    pub driver: String,
    pub scope: String,
    pub mountpoint: String,
    /// ISO 8601, as Docker reports it.
    pub created: String,
    /// Made by Docker for an image's VOLUME or a bare `-v /path` (a hash name).
    pub anonymous: bool,
    pub labels: HashMap<String, String>,
    /// Containers that mount it, running or not, sorted by name.
    pub used_by: Vec<VolumeUser>,
}

/// `docker volume ls`, with the containers that use each volume.
#[tauri::command]
pub async fn list_volumes(state: State<'_, DockerState>) -> Result<Vec<Volume>, String> {
    let docker = state.get().await?;
    let users = volume_users(&docker).await?;
    let mut volumes: Vec<Volume> = docker
        .list_volumes(None::<ListVolumesOptions>)
        .await
        .map_err(err)?
        .volumes
        .unwrap_or_default()
        .into_iter()
        .map(|v| Volume {
            anonymous: v.labels.contains_key("com.docker.volume.anonymous"),
            used_by: users.get(&v.name).cloned().unwrap_or_default(),
            name: v.name,
            driver: v.driver,
            scope: v.scope.map(|s| s.to_string()).unwrap_or_default(),
            mountpoint: v.mountpoint,
            created: v.created_at.map(|d| d.to_string()).unwrap_or_default(),
            labels: v.labels,
        })
        .collect();
    volumes.sort_by(|a, b| a.anonymous.cmp(&b.anonymous).then_with(|| a.name.cmp(&b.name)));
    Ok(volumes)
}

/// volume name -> the containers that mount it.
async fn volume_users(docker: &bollard::Docker) -> Result<HashMap<String, Vec<VolumeUser>>, String> {
    let options = ListContainersOptionsBuilder::new().all(true).build();
    let mut users: HashMap<String, Vec<VolumeUser>> = HashMap::new();
    for c in docker.list_containers(Some(options)).await.map_err(err)? {
        let name = c
            .names
            .as_ref()
            .and_then(|n| n.first())
            .map(|n| n.trim_start_matches('/').to_string())
            .unwrap_or_default();
        let running = c.state.map(|s| s.to_string()) == Some("running".into());
        for m in c.mounts.unwrap_or_default() {
            if m.typ.as_deref() != Some("volume") {
                continue;
            }
            let Some(volume) = m.name else { continue };
            users.entry(volume).or_default().push(VolumeUser {
                id: c.id.clone().unwrap_or_default(),
                name: name.clone(),
                running,
                destination: m.destination.unwrap_or_default(),
                read_only: m.rw == Some(false),
            });
        }
    }
    for list in users.values_mut() {
        list.sort_by(|a, b| a.name.cmp(&b.name));
    }
    Ok(users)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct VolumeSize {
    pub name: String,
    pub size: i64,
}

/// Disk used by each volume (`docker system df -v`). Docker measures every
/// volume for this, so the UI asks less often than for the list.
#[tauri::command]
pub async fn volume_sizes(state: State<'_, DockerState>) -> Result<Vec<VolumeSize>, String> {
    let docker = state.get().await?;
    let options = DataUsageOptionsBuilder::new()._type(vec!["volume".into()]).build();
    let usage = docker.df(Some(options)).await.map_err(err)?;
    // Items come untyped in this API version: { Name, UsageData: { Size } }.
    Ok(usage
        .volume_usage
        .and_then(|u| u.items)
        .unwrap_or_default()
        .into_iter()
        .filter_map(|v| {
            Some(VolumeSize {
                name: v.get("Name")?.as_str()?.to_string(),
                // -1 = not measured (e.g. a driver that can't tell).
                size: v.pointer("/UsageData/Size").and_then(|s| s.as_i64()).unwrap_or(-1),
            })
        })
        .collect())
}

/// `docker volume inspect`, as JSON.
#[tauri::command]
pub async fn inspect_volume(state: State<'_, DockerState>, name: String) -> Result<serde_json::Value, String> {
    let docker = state.get().await?;
    let volume = docker.inspect_volume(&name).await.map_err(err)?;
    serde_json::to_value(volume).map_err(err)
}

/// `docker volume rm`. Docker refuses while a container (even a stopped one) uses it.
#[tauri::command]
pub async fn remove_volume(state: State<'_, DockerState>, name: String) -> Result<(), String> {
    let docker = state.get().await?;
    let options = RemoveVolumeOptionsBuilder::new().force(false).build();
    docker.remove_volume(&name, Some(options)).await.map_err(err)
}
