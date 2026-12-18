// Thin wrappers around the Rust commands in src-tauri/src/docker/.
import { invoke, Channel } from "@tauri-apps/api/core";

export const engineInfo = () => invoke("engine_info");

export const listContainers = (all) => invoke("list_containers", { all });
export const startContainer = (id) => invoke("start_container", { id });
export const stopContainer = (id) => invoke("stop_container", { id });
export const restartContainer = (id) => invoke("restart_container", { id });
export const removeContainer = (id, force = false) =>
  invoke("remove_container", { id, force });
export const containerTop = (id) => invoke("container_top", { id });

export const listImages = () => invoke("list_images");
export const removeImage = (id, force = false) =>
  invoke("remove_image", { id, force });

/**
 * Opens an interactive shell in a container.
 * `onEvent` receives { type: "data", data: number[] } | { type: "exit" } | { type: "error", message }.
 * Returns the session id used by the other shell functions.
 */
export const openShell = async (id, cols, rows, onEvent) => {
  await leftoversClosed;
  const channel = new Channel();
  channel.onmessage = onEvent;
  return invoke("shell_open", { id, cols, rows, onEvent: channel });
};

// A reload (or dev hot reload) drops the old tabs without closing their
// shells; end those once on load, before this page opens any of its own.
const leftoversClosed = invoke("shell_close_all").catch(() => {});
export const writeShell = (session, data) =>
  invoke("shell_write", { session, data });
export const resizeShell = (session, cols, rows) =>
  invoke("shell_resize", { session, cols, rows });
export const closeShell = (session) => invoke("shell_close", { session });

// Live usage: one CPU/memory sample of every running container (takes ~1s).
export const usageSnapshot = () => invoke("usage_snapshot");
// `docker system df`
export const diskUsage = () => invoke("disk_usage");

/** `docker inspect` for a container: Docker's JSON, CLI field names. */
export const inspectContainer = (id) => invoke("inspect_container", { id });

/** What an image sets up by default: { exposedPorts, env, cmd, entrypoint, volumes, workingDir }. */
export const imageDefaults = (id) => invoke("image_defaults", { id });
/** `docker network ls`: [{ name, driver }]. */
export const listNetworks = () => invoke("list_networks");
/**
 * `docker run -d`. spec: { image, name, cmd, env: ["K=V"], ports: [{ hostPort,
 * containerPort, protocol }], volumes: [{ source, target, readOnly }], network,
 * restart, autoRemove, interactive }. Returns { id, warnings }.
 */
export const runContainer = (spec) => invoke("run_container", { spec });
/** Disk used per container: [{ id, rw, rootFs }] (rw = its own writable layer). */
export const containerSizes = () => invoke("container_sizes");

/** `docker volume ls`: [{ name, driver, scope, mountpoint, created, anonymous, labels, usedBy: [{ id, name, running, destination, readOnly }] }] */
export const listVolumes = () => invoke("list_volumes");
/** Disk used per volume: [{ name, size }] (size -1 = not measured). */
export const volumeSizes = () => invoke("volume_sizes");
export const inspectVolume = (name) => invoke("inspect_volume", { name });
export const removeVolume = (name) => invoke("remove_volume", { name });

/** `docker network ls`: [{ id, name, driver, scope, created, internal, attachable, ipv6, builtIn, subnets, gateways, labels, containers: [{ id, name, running, ip }] }] */
export const listNetworkDetails = () => invoke("list_network_details");
export const inspectNetwork = (id) => invoke("inspect_network", { id });
export const removeNetwork = (id) => invoke("remove_network", { id });
export const inspectImage = (id) => invoke("inspect_image", { id });

/**
 * Streams Docker's events: `onMessage` gets { type: "events", events } (past
 * events first, then each new one), { type: "live" } once caught up, and
 * { type: "lost", message } when the stream breaks (it reconnects by itself).
 * Starting again replaces the earlier watch.
 */
export function watchEvents(onMessage) {
  const channel = new Channel();
  channel.onmessage = onMessage;
  return invoke("watch_events", { onEvent: channel });
}
export const unwatchEvents = () => invoke("unwatch_events");
