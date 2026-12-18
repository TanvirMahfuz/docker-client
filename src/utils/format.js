export const shortId = (id = "") => id.replace(/^sha256:/, "").slice(0, 12);

export function formatBytes(bytes) {
  if (!bytes) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const i = Math.min(Math.floor(Math.log(bytes) / Math.log(1000)), units.length - 1);
  return `${(bytes / 1000 ** i).toFixed(i ? 1 : 0)} ${units[i]}`;
}

export function timeAgo(unixSeconds) {
  if (!unixSeconds) return "";
  const s = Math.floor(Date.now() / 1000 - unixSeconds);
  const steps = [
    [60, "second"],
    [60, "minute"],
    [24, "hour"],
    [30, "day"],
    [12, "month"],
    [Infinity, "year"],
  ];
  let value = s;
  for (const [size, unit] of steps) {
    if (value < size) {
      const n = Math.max(value, 1);
      return `${n} ${unit}${n === 1 ? "" : "s"} ago`;
    }
    value = Math.floor(value / size);
  }
  return "";
}

/** "2026-12-15T18:33:32Z" -> unix seconds (null if it can't be read). */
export function isoToSeconds(iso) {
  const t = Date.parse(iso);
  return Number.isNaN(t) ? null : t / 1000;
}
