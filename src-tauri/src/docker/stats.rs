//! Live resource usage (`docker stats`) and disk usage (`docker system df`).

use bollard::Docker;
use bollard::models::ContainerStatsResponse;
use bollard::query_parameters::{DataUsageOptions, ListContainersOptionsBuilder, StatsOptionsBuilder};
use futures_util::StreamExt;
use futures_util::future::join_all;
use serde::Serialize;
use tauri::State;

use super::{DockerState, err};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContainerUsage {
    pub id: String,
    pub name: String,
    /// Percent of one CPU, like `docker stats` (can exceed 100 on multi-core).
    pub cpu_percent: f64,
    pub mem_bytes: u64,
    pub mem_limit: u64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UsageSnapshot {
    pub containers: Vec<ContainerUsage>,
    /// Sum over running containers, in percent of one CPU.
    pub cpu_percent: f64,
    pub mem_bytes: u64,
}

/// One sample of CPU and memory for every running container.
/// Each container's stats are fetched concurrently; Docker takes ~1s to
/// measure CPU, so this call takes about a second.
#[tauri::command]
pub async fn usage_snapshot(state: State<'_, DockerState>) -> Result<UsageSnapshot, String> {
    let docker = state.get().await?;
    let running = docker
        .list_containers(Some(ListContainersOptionsBuilder::new().all(false).build()))
        .await
        .map_err(err)?;

    let samples = join_all(running.into_iter().map(|c| {
        let docker = docker.clone();
        async move {
            let id = c.id.unwrap_or_default();
            let name = c
                .names
                .and_then(|n| n.into_iter().next())
                .map(|n| n.trim_start_matches('/').to_string())
                .unwrap_or_default();
            let stats = one_sample(&docker, &id).await?;
            Some(ContainerUsage {
                cpu_percent: cpu_percent(&stats),
                mem_bytes: memory_used(&stats),
                mem_limit: stats.memory_stats.and_then(|m| m.limit).unwrap_or(0),
                id,
                name,
            })
        }
    }))
    .await;

    // A container that stopped mid-sample just drops out.
    let containers: Vec<ContainerUsage> = samples.into_iter().flatten().collect();
    Ok(UsageSnapshot {
        cpu_percent: containers.iter().map(|c| c.cpu_percent).sum(),
        mem_bytes: containers.iter().map(|c| c.mem_bytes).sum(),
        containers,
    })
}

async fn one_sample(docker: &Docker, id: &str) -> Option<ContainerStatsResponse> {
    let options = StatsOptionsBuilder::new().stream(false).build();
    docker.stats(id, Some(options)).next().await?.ok()
}

/// Same formula as the docker CLI: the container's share of the host's CPU
/// time between two readings, scaled by the number of CPUs.
fn cpu_percent(s: &ContainerStatsResponse) -> f64 {
    let (Some(cpu), Some(pre)) = (&s.cpu_stats, &s.precpu_stats) else {
        return 0.0;
    };
    let total = |c: &bollard::models::ContainerCpuStats| {
        c.cpu_usage.as_ref().and_then(|u| u.total_usage).unwrap_or(0)
    };
    let cpu_delta = total(cpu).saturating_sub(total(pre)) as f64;
    let system_delta = cpu
        .system_cpu_usage
        .unwrap_or(0)
        .saturating_sub(pre.system_cpu_usage.unwrap_or(0)) as f64;
    let cpus = cpu.online_cpus.map(f64::from).unwrap_or_else(|| {
        cpu.cpu_usage
            .as_ref()
            .and_then(|u| u.percpu_usage.as_ref())
            .map_or(1.0, |v| v.len() as f64)
    });
    if system_delta > 0.0 && cpu_delta > 0.0 {
        cpu_delta / system_delta * cpus * 100.0
    } else {
        0.0
    }
}

/// Memory in use, excluding reclaimable page cache (as `docker stats` does).
fn memory_used(s: &ContainerStatsResponse) -> u64 {
    let Some(m) = &s.memory_stats else { return 0 };
    let usage = m.usage.unwrap_or(0);
    let cache = m
        .stats
        .as_ref()
        .and_then(|st| st.get("inactive_file").or_else(|| st.get("total_inactive_file")))
        .copied()
        .unwrap_or(0);
    usage.saturating_sub(cache)
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskPart {
    pub size: i64,
    pub reclaimable: i64,
    pub count: i64,
}

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct DiskUsage {
    pub images: DiskPart,
    pub containers: DiskPart,
    pub volumes: DiskPart,
    pub build_cache: DiskPart,
}

/// `docker system df`
#[tauri::command]
pub async fn disk_usage(state: State<'_, DockerState>) -> Result<DiskUsage, String> {
    let docker = state.get().await?;
    let df = docker.df(None::<DataUsageOptions>).await.map_err(err)?;

    macro_rules! part {
        ($usage:expr) => {
            $usage
                .map(|u| DiskPart {
                    size: u.total_size.unwrap_or(0),
                    reclaimable: u.reclaimable.unwrap_or(0),
                    count: u.total_count.unwrap_or(0),
                })
                .unwrap_or(DiskPart { size: 0, reclaimable: 0, count: 0 })
        };
    }

    Ok(DiskUsage {
        images: part!(df.image_usage),
        containers: part!(df.container_usage),
        volumes: part!(df.volume_usage),
        build_cache: part!(df.build_cache_usage),
    })
}
