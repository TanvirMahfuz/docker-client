use bollard::auth::DockerCredentials;
use bollard::query_parameters::{ListImagesOptionsBuilder, RemoveImageOptionsBuilder};
use serde::Serialize;
use tauri::State;

use super::{DockerState, err};

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Image {
    pub id: String,
    pub tags: Vec<String>,
    pub size: i64,
    pub created: i64,
    pub containers: i64,
}

/// `docker images`
#[tauri::command]
pub async fn list_images(state: State<'_, DockerState>) -> Result<Vec<Image>, String> {
    let docker = state.get().await?;
    let options = ListImagesOptionsBuilder::new().all(false).build();
    let mut images: Vec<Image> = docker
        .list_images(Some(options))
        .await
        .map_err(err)?
        .into_iter()
        .map(|i| Image {
            id: i.id,
            tags: i
                .repo_tags
                .into_iter()
                .filter(|t| t != "<none>:<none>")
                .collect(),
            size: i.size,
            created: i.created,
            containers: i.containers,
        })
        .collect();
    images.sort_by(|a, b| b.created.cmp(&a.created));
    Ok(images)
}

/// `docker rmi`
#[tauri::command]
pub async fn remove_image(
    state: State<'_, DockerState>,
    id: String,
    force: bool,
) -> Result<(), String> {
    let docker = state.get().await?;
    let options = RemoveImageOptionsBuilder::new().force(force).build();
    docker
        .remove_image(&id, Some(options), None::<DockerCredentials>)
        .await
        .map(|_| ())
        .map_err(err)
}

/// `docker image inspect`, as JSON.
#[tauri::command]
pub async fn inspect_image(state: State<'_, DockerState>, id: String) -> Result<serde_json::Value, String> {
    let docker = state.get().await?;
    let image = docker
        .inspect_image(&id, None::<bollard::query_parameters::InspectImageOptions>)
        .await
        .map_err(err)?;
    serde_json::to_value(image).map_err(err)
}
