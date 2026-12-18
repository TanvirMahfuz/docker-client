//! `docker run`: create a container from an image with the user's settings,
//! then start it. Plus the lookups the run form needs (image defaults,
//! networks).

use std::collections::HashMap;

use bollard::models::{ContainerCreateBody, HostConfig, PortBinding, RestartPolicy, RestartPolicyNameEnum};
use bollard::query_parameters::{CreateContainerOptionsBuilder, StartContainerOptions};
use serde::{Deserialize, Serialize};
use tauri::State;

use super::{DockerState, err};

/// What the image itself sets up, to prefill and hint the run form.
#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImageDefaults {
    /// e.g. "80/tcp"
    pub exposed_ports: Vec<String>,
    pub env: Vec<String>,
    pub cmd: Vec<String>,
    pub entrypoint: Vec<String>,
    /// Paths the image declares as volumes.
    pub volumes: Vec<String>,
    pub working_dir: String,
}

#[tauri::command]
pub async fn image_defaults(state: State<'_, DockerState>, id: String) -> Result<ImageDefaults, String> {
    let docker = state.get().await?;
    let image = docker.inspect_image(&id, None::<bollard::query_parameters::InspectImageOptions>).await.map_err(err)?;
    let config = image.config.unwrap_or_default();
    let mut exposed_ports = config.exposed_ports.unwrap_or_default();
    exposed_ports.sort();
    let mut volumes = config.volumes.unwrap_or_default();
    volumes.sort();
    Ok(ImageDefaults {
        exposed_ports,
        env: config.env.unwrap_or_default(),
        cmd: config.cmd.unwrap_or_default(),
        entrypoint: config.entrypoint.unwrap_or_default(),
        volumes,
        working_dir: config.working_dir.unwrap_or_default(),
    })
}

#[derive(Serialize)]
pub struct NetworkInfo {
    pub name: String,
    pub driver: String,
}

/// `docker network ls`, for the network picker.
#[tauri::command]
pub async fn list_networks(state: State<'_, DockerState>) -> Result<Vec<NetworkInfo>, String> {
    let docker = state.get().await?;
    let mut networks: Vec<NetworkInfo> = docker
        .list_networks(None)
        .await
        .map_err(err)?
        .into_iter()
        .filter_map(|n| {
            Some(NetworkInfo {
                name: n.name?,
                driver: n.driver.unwrap_or_default(),
            })
        })
        .collect();
    networks.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(networks)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PortSpec {
    /// Empty: Docker picks a free host port.
    pub host_port: String,
    pub container_port: String,
    /// "tcp" or "udp"
    pub protocol: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct VolumeSpec {
    /// A host path (starts with / or ~) or a named volume.
    pub source: String,
    pub target: String,
    pub read_only: bool,
}

/// The run form, as the UI sends it.
#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct RunSpec {
    pub image: String,
    pub name: Option<String>,
    /// Overrides the image's CMD when set.
    pub cmd: Option<Vec<String>>,
    /// "KEY=value"
    pub env: Vec<String>,
    pub ports: Vec<PortSpec>,
    pub volumes: Vec<VolumeSpec>,
    pub network: Option<String>,
    /// "no" | "always" | "unless-stopped" | "on-failure"
    pub restart: String,
    pub auto_remove: bool,
    /// -it: keep stdin open with a TTY (needed by images whose CMD is a shell)
    pub interactive: bool,
}

#[derive(Serialize)]
pub struct RunResult {
    pub id: String,
    pub warnings: Vec<String>,
}

/// `docker run -d`: create the container, then start it.
#[tauri::command]
pub async fn run_container(state: State<'_, DockerState>, spec: RunSpec) -> Result<RunResult, String> {
    let docker = state.get().await?;

    let mut port_bindings: HashMap<String, Option<Vec<PortBinding>>> = HashMap::new();
    for p in &spec.ports {
        let key = format!("{}/{}", p.container_port.trim(), p.protocol);
        let host = p.host_port.trim();
        port_bindings.entry(key).or_insert_with(|| Some(Vec::new())).get_or_insert_with(Vec::new).push(
            PortBinding {
                host_ip: None,
                host_port: Some(host.to_string()),
            },
        );
    }
    let exposed_ports: Vec<String> = port_bindings.keys().cloned().collect();

    let home = std::env::var("HOME").unwrap_or_default();
    let binds: Vec<String> = spec
        .volumes
        .iter()
        .map(|v| {
            let source = match v.source.trim() {
                s if s == "~" => home.clone(),
                s if s.starts_with("~/") => format!("{home}{}", &s[1..]),
                s => s.to_string(),
            };
            let mode = if v.read_only { ":ro" } else { "" };
            format!("{source}:{}{mode}", v.target.trim())
        })
        .collect();

    let restart = match spec.restart.as_str() {
        "always" => RestartPolicyNameEnum::ALWAYS,
        "unless-stopped" => RestartPolicyNameEnum::UNLESS_STOPPED,
        "on-failure" => RestartPolicyNameEnum::ON_FAILURE,
        _ => RestartPolicyNameEnum::NO,
    };

    let body = ContainerCreateBody {
        image: Some(spec.image.clone()),
        cmd: spec.cmd.filter(|c| !c.is_empty()),
        env: Some(spec.env),
        exposed_ports: Some(exposed_ports),
        tty: Some(spec.interactive),
        open_stdin: Some(spec.interactive),
        host_config: Some(HostConfig {
            port_bindings: Some(port_bindings),
            binds: Some(binds),
            network_mode: spec.network.filter(|n| !n.is_empty()),
            restart_policy: Some(RestartPolicy {
                name: Some(restart),
                maximum_retry_count: None,
            }),
            auto_remove: Some(spec.auto_remove),
            ..Default::default()
        }),
        ..Default::default()
    };

    let options = spec
        .name
        .as_deref()
        .map(str::trim)
        .filter(|n| !n.is_empty())
        .map(|n| CreateContainerOptionsBuilder::new().name(n).build());

    let created = docker.create_container(options, body).await.map_err(err)?;
    docker
        .start_container(&created.id, None::<StartContainerOptions>)
        .await
        // Like `docker run`, a container that fails to start is left created,
        // so its settings can be inspected; say so in the error.
        .map_err(|e| format!("Created the container but it failed to start: {e}"))?;

    Ok(RunResult {
        id: created.id,
        warnings: created.warnings,
    })
}
