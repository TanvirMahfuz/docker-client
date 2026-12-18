//! `docker network ls / inspect / rm`, with the containers on each network.

use std::collections::HashMap;

use bollard::query_parameters::{InspectNetworkOptions, ListContainersOptionsBuilder};
use serde::Serialize;
use tauri::State;

use super::{DockerState, err};

/// Docker's own networks: always there, can't be removed.
const BUILT_IN: [&str; 3] = ["bridge", "host", "none"];

#[derive(Serialize, Clone)]
#[serde(rename_all = "camelCase")]
pub struct NetworkMember {
    pub id: String,
    pub name: String,
    pub running: bool,
    /// Empty while the container is stopped.
    pub ip: String,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Network {
    pub id: String,
    pub name: String,
    pub driver: String,
    pub scope: String,
    /// ISO 8601, as Docker reports it.
    pub created: String,
    pub internal: bool,
    pub attachable: bool,
    pub ipv6: bool,
    pub built_in: bool,
    pub subnets: Vec<String>,
    pub gateways: Vec<String>,
    pub labels: HashMap<String, String>,
    /// Containers connected to it, running or not, sorted by name.
    pub containers: Vec<NetworkMember>,
}

/// `docker network ls`, with the containers on each network.
#[tauri::command]
pub async fn list_network_details(state: State<'_, DockerState>) -> Result<Vec<Network>, String> {
    let docker = state.get().await?;
    let members = network_members(&docker).await?;
    let mut networks: Vec<Network> = docker
        .list_networks(None)
        .await
        .map_err(err)?
        .into_iter()
        .filter_map(|n| {
            let name = n.name?;
            let config = n.ipam.and_then(|i| i.config).unwrap_or_default();
            Some(Network {
                id: n.id.unwrap_or_default(),
                built_in: BUILT_IN.contains(&name.as_str()),
                containers: members.get(&name).cloned().unwrap_or_default(),
                name,
                driver: n.driver.unwrap_or_default(),
                scope: n.scope.unwrap_or_default(),
                created: n.created.map(|d| d.to_string()).unwrap_or_default(),
                internal: n.internal.unwrap_or(false),
                attachable: n.attachable.unwrap_or(false),
                ipv6: n.enable_ipv6.unwrap_or(false),
                subnets: config.iter().filter_map(|c| c.subnet.clone()).collect(),
                gateways: config.iter().filter_map(|c| c.gateway.clone()).collect(),
                labels: n.labels.unwrap_or_default(),
            })
        })
        .collect();
    networks.sort_by(|a, b| a.built_in.cmp(&b.built_in).then_with(|| a.name.cmp(&b.name)));
    Ok(networks)
}

/// network name -> the containers connected to it.
async fn network_members(docker: &bollard::Docker) -> Result<HashMap<String, Vec<NetworkMember>>, String> {
    let options = ListContainersOptionsBuilder::new().all(true).build();
    let mut members: HashMap<String, Vec<NetworkMember>> = HashMap::new();
    for c in docker.list_containers(Some(options)).await.map_err(err)? {
        let name = c
            .names
            .as_ref()
            .and_then(|n| n.first())
            .map(|n| n.trim_start_matches('/').to_string())
            .unwrap_or_default();
        let running = c.state.map(|s| s.to_string()) == Some("running".into());
        let networks = c.network_settings.and_then(|s| s.networks).unwrap_or_default();
        for (network, endpoint) in networks {
            members.entry(network).or_default().push(NetworkMember {
                id: c.id.clone().unwrap_or_default(),
                name: name.clone(),
                running,
                ip: endpoint.ip_address.unwrap_or_default(),
            });
        }
    }
    for list in members.values_mut() {
        list.sort_by(|a, b| a.name.cmp(&b.name));
    }
    Ok(members)
}

/// `docker network inspect`, as JSON.
#[tauri::command]
pub async fn inspect_network(state: State<'_, DockerState>, id: String) -> Result<serde_json::Value, String> {
    let docker = state.get().await?;
    let network = docker
        .inspect_network(&id, None::<InspectNetworkOptions>)
        .await
        .map_err(err)?;
    serde_json::to_value(network).map_err(err)
}

/// `docker network rm`. Docker refuses while a running container is connected.
#[tauri::command]
pub async fn remove_network(state: State<'_, DockerState>, id: String) -> Result<(), String> {
    let docker = state.get().await?;
    docker.remove_network(&id).await.map_err(err)
}
