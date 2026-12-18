//! `GET /system/df`, read as plain JSON.
//!
//! bollard's `df()` can't be used: it fails to encode the `type` filter, and
//! only knows the reply of API 1.52 and later. Older engines (Docker 28 and
//! before) send lists of objects, and leave adding them up to the client.

use serde::Serialize;
use serde_json::Value;

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiskPart {
    pub size: i64,
    pub reclaimable: i64,
    pub count: i64,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct DiskUsage {
    pub images: DiskPart,
    pub containers: DiskPart,
    pub volumes: DiskPart,
    pub build_cache: DiskPart,
}

#[derive(Serialize, Debug, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct VolumeSize {
    pub name: String,
    /// -1 = not measured (e.g. a driver that can't tell).
    pub size: i64,
}

fn int(v: &Value, pointer: &str) -> i64 {
    v.pointer(pointer).and_then(Value::as_i64).unwrap_or(0)
}

fn flag(v: &Value, key: &str) -> bool {
    v[key].as_bool().unwrap_or(false)
}

/// A list in the reply; Docker sends null for an empty one.
fn list<'a>(df: &'a Value, pointer: &str) -> &'a [Value] {
    df.pointer(pointer).and_then(Value::as_array).map_or(&[], Vec::as_slice)
}

/// Adds up objects given as (size, whether it could be freed).
fn sum(count: usize, sizes: impl Iterator<Item = (i64, bool)>) -> DiskPart {
    let mut part = DiskPart { size: 0, reclaimable: 0, count: count as i64 };
    for (size, free) in sizes {
        let size = size.max(0); // -1 = not measured
        part.size += size;
        if free {
            part.reclaimable += size;
        }
    }
    part
}

/// Totals per kind of object, like `docker system df`.
pub fn disk_usage(df: &Value) -> DiskUsage {
    let new_format = ["ImageUsage", "ContainerUsage", "VolumeUsage", "BuildCacheUsage"]
        .iter()
        .any(|key| df.get(key).is_some());
    if new_format {
        let part = |key: &str| DiskPart {
            size: int(&df[key], "/TotalSize"),
            reclaimable: int(&df[key], "/Reclaimable"),
            count: int(&df[key], "/TotalCount"),
        };
        return DiskUsage {
            images: part("ImageUsage"),
            containers: part("ContainerUsage"),
            volumes: part("VolumeUsage"),
            build_cache: part("BuildCacheUsage"),
        };
    }

    // The same sums as the docker CLI makes. Images share layers, so their
    // total is the size of all layers, not the sum of the images.
    let images = list(df, "/Images");
    let layers = int(df, "/LayersSize");
    let in_use: i64 = images
        .iter()
        .filter(|i| int(i, "/Containers") > 0 && int(i, "/Size") != -1 && int(i, "/SharedSize") != -1)
        .map(|i| int(i, "/Size") - int(i, "/SharedSize"))
        .sum();
    let containers = list(df, "/Containers");
    let volumes = list(df, "/Volumes");
    let cache = list(df, "/BuildCache");
    DiskUsage {
        images: DiskPart { size: layers, reclaimable: (layers - in_use).max(0), count: images.len() as i64 },
        containers: sum(
            containers.len(),
            containers.iter().map(|c| {
                let active = matches!(c["State"].as_str(), Some("running" | "paused" | "restarting"));
                (int(c, "/SizeRw"), !active)
            }),
        ),
        volumes: sum(
            volumes.len(),
            volumes.iter().map(|v| (int(v, "/UsageData/Size"), int(v, "/UsageData/RefCount") == 0)),
        ),
        build_cache: sum(
            cache.len(),
            cache.iter().filter(|c| !flag(c, "Shared")).map(|c| (int(c, "/Size"), !flag(c, "InUse"))),
        ),
    }
}

/// The size of every volume, from either format.
pub fn volume_sizes(df: &Value) -> Vec<VolumeSize> {
    let items = match list(df, "/VolumeUsage/Items") {
        [] => list(df, "/Volumes"),
        items => items,
    };
    items
        .iter()
        .filter_map(|v| {
            Some(VolumeSize {
                name: v["Name"].as_str()?.to_string(),
                size: v.pointer("/UsageData/Size").and_then(Value::as_i64).unwrap_or(-1),
            })
        })
        .collect()
}

#[cfg(test)]
mod tests {
    use serde_json::json;

    use super::*;

    fn part(size: i64, reclaimable: i64, count: i64) -> DiskPart {
        DiskPart { size, reclaimable, count }
    }

    #[test]
    fn old_format_is_added_up() {
        let df = json!({
            "LayersSize": 1000,
            "Images": [
                { "Containers": 1, "Size": 500, "SharedSize": 100 },
                { "Containers": 0, "Size": 600, "SharedSize": 100 },
            ],
            "Containers": [{ "State": "running", "SizeRw": 10 }, { "State": "exited", "SizeRw": 5 }, { "State": "created" }],
            "Volumes": [
                { "Name": "used", "UsageData": { "RefCount": 1, "Size": 70 } },
                { "Name": "free", "UsageData": { "RefCount": 0, "Size": 30 } },
                { "Name": "remote", "UsageData": { "RefCount": 0, "Size": -1 } },
            ],
            "BuildCache": [
                { "Size": 8, "InUse": false, "Shared": false },
                { "Size": 4, "InUse": true, "Shared": false },
                { "Size": 99, "InUse": false, "Shared": true },
            ],
        });
        assert_eq!(
            disk_usage(&df),
            DiskUsage {
                images: part(1000, 600, 2),
                containers: part(15, 5, 3),
                volumes: part(100, 30, 3),
                build_cache: part(12, 8, 3),
            }
        );
        let sizes: Vec<_> = volume_sizes(&df).into_iter().map(|v| (v.name, v.size)).collect();
        assert_eq!(sizes, [("used".into(), 70), ("free".into(), 30), ("remote".into(), -1)]);
    }

    #[test]
    fn new_format_is_read_as_is() {
        let df = json!({
            "ImageUsage": { "TotalSize": 9, "Reclaimable": 3, "TotalCount": 2 },
            "VolumeUsage": {
                "TotalSize": 7, "Reclaimable": 7, "TotalCount": 1,
                "Items": [{ "Name": "data", "UsageData": { "RefCount": 0, "Size": 7 } }],
            },
        });
        let usage = disk_usage(&df);
        assert_eq!(usage.images, part(9, 3, 2));
        assert_eq!(usage.volumes, part(7, 7, 1));
        assert_eq!(usage.containers, part(0, 0, 0));
        assert_eq!(volume_sizes(&df), [VolumeSize { name: "data".into(), size: 7 }]);
    }

    #[test]
    fn empty_engine_has_null_lists() {
        let df = json!({ "LayersSize": 0, "Images": null, "Containers": null, "Volumes": null, "BuildCache": null });
        assert_eq!(disk_usage(&df).volumes, part(0, 0, 0));
        assert!(volume_sizes(&df).is_empty());
    }

    /// Run with `cargo test -- --ignored --nocapture`, and compare with `docker system df`.
    #[tokio::test]
    #[ignore = "needs a running Docker engine"]
    async fn live_engine() {
        let state = crate::docker::DockerState::default();
        println!("{:#?}", disk_usage(&state.get_json("/system/df").await.unwrap()));
        let volumes = state.get_json("/system/df?type=volume&verbose=1").await.unwrap();
        println!("{:#?}", volume_sizes(&volumes));
    }
}
