import { HISTORY_LENGTH, SAMPLE_MS } from "../../hooks/useUsageHistory";
import { formatBytes } from "../../utils/format";
import { StatusDot } from "../atoms";
import {
  ActionButton,
  LineChart,
  MeterRow,
  SegmentedBar,
  StatTile,
} from "../molecules";

const pct = (v) => `${v.toFixed(v < 10 ? 2 : 1)}%`;
const WINDOW_LABEL = `${(HISTORY_LENGTH * SAMPLE_MS) / 60000} min ago`;

/** "▲ 0.42% in 2 min" — change from the oldest sample in the window to now. */
function Change({ samples, format }) {
  if (samples.length < 2) return "collecting…";
  const d = samples[samples.length - 1].value - samples[0].value;
  const secs = Math.round(
    (samples[samples.length - 1].t - samples[0].t) / 1000,
  );
  const span = secs >= 90 ? `${Math.round(secs / 60)} min` : `${secs}s`;
  const dir = d > 0 ? "up" : d < 0 ? "down" : "flat";
  return (
    <span className={`change change--${dir}`}>
      {d > 0 ? "▲" : d < 0 ? "▼" : "■"} {format(Math.abs(d))}{" "}
      <span className="muted">in {span}</span>
    </span>
  );
}

/**
 * The top section: live CPU and memory charts, the containers using the
 * most of each, total disk space, and a refresh button.
 *
 * engine: { cpus, memTotal } · usage: { latest, samples, error } · disk: `docker system df`
 * compact: values only, charts hidden (when the shell / processes panel needs the room)
 * actions: extra controls shown left of the Refresh button (e.g. a filter)
 * narrow: the inspect panel takes the right side; only CPU and memory are shown
 */
export default function LiveDashboard({
  engine,
  usage,
  disk,
  onRefresh,
  actions,
  compact = false,
  narrow = false,
}) {
  const cpus = engine?.cpus || 1;
  const memTotal = engine?.memTotal || 0;
  const latest = usage.latest;

  // Docker reports CPU per core (200% = two full cores); show it as a share
  // of everything Docker can use so the chart's scale is 0–100%.
  const cpuNow = latest ? latest.cpuPercent / cpus : null;
  const cpuSamples = usage.samples.map((s) => ({
    t: s.t,
    value: s.cpu / cpus,
  }));
  const memSamples = usage.samples.map((s) => ({ t: s.t, value: s.mem }));

  const running = latest?.containers ?? [];
  const topCpu = maxBy(running, (c) => c.cpuPercent);
  const topMem = maxBy(running, (c) => c.memBytes);

  const diskParts = disk && [
    {
      key: "images",
      label: "Images",
      value: disk.images.size,
      color: "var(--cat-1)",
    },
    {
      key: "volumes",
      label: "Volumes",
      value: disk.volumes.size,
      color: "var(--cat-2)",
    },
    {
      key: "cache",
      label: "Build cache",
      value: disk.buildCache.size,
      color: "var(--cat-3)",
    },
    {
      key: "containers",
      label: "Containers",
      value: disk.containers.size,
      color: "var(--cat-4)",
    },
  ];
  const diskTotal = diskParts?.reduce((s, p) => s + p.value, 0);
  const reclaimable =
    disk &&
    disk.images.reclaimable +
      disk.volumes.reclaimable +
      disk.buildCache.reclaimable +
      disk.containers.reclaimable;

  return (
    <div
      className={`dashboard ${compact ? "dashboard--compact" : ""} ${narrow ? "dashboard--narrow" : ""}`}
    >
      <div className="dashboard__bar">
        <div className="dashboard__live">
          <StatusDot tone={usage.error ? "danger" : "success"} />
          <span>
            {usage.error
              ? "Live stats unavailable"
              : compact
                ? "Live · charts hidden while the dock is open"
                : "Live · every 2s"}
          </span>
        </div>
        <div className="dashboard__actions">
          {actions}
          <ActionButton
            icon="restart"
            label="Refresh"
            showLabel
            onAction={onRefresh}
          />
        </div>
      </div>

      <div className="dashboard__grid">
        <StatTile
          label={`CPU · ${cpus} cores`}
          transitionName="tile-cpu"
          value={cpuNow != null ? pct(cpuNow) : null}
          context={latest ? <Change samples={cpuSamples} format={pct} /> : null}
        >
          <LineChart
            label="CPU usage"
            samples={cpuSamples}
            capacity={HISTORY_LENGTH}
            format={pct}
            minSpan={1}
            color="var(--primary)"
            windowLabel={WINDOW_LABEL}
          />
        </StatTile>

        <StatTile
          label={memTotal ? `Memory · ${formatBytes(memTotal)}` : "Memory"}
          transitionName="tile-mem"
          value={latest ? formatBytes(latest.memBytes) : null}
          context={
            latest ? <Change samples={memSamples} format={formatBytes} /> : null
          }
        >
          <LineChart
            label="Memory usage"
            samples={memSamples}
            capacity={HISTORY_LENGTH}
            format={formatBytes}
            minSpan={10e6}
            color="var(--cat-2)"
            windowLabel={WINDOW_LABEL}
          />
        </StatTile>

        {!narrow && (
          <>
            <StatTile
              label="Top containers"
              transitionName="tile-top"
              value={latest ? `${running.length} running` : null}
              context={topCpu ? `top: ${topCpu.name}` : null}
            >
              {latest && running.length === 0 && (
                <p className="muted small">Nothing running</p>
              )}
              {topCpu && (
                <MeterRow
                  label="CPU"
                  name={topCpu.name}
                  figure={pct(topCpu.cpuPercent / cpus)}
                  ratio={topCpu.cpuPercent / (cpus * 100)}
                />
              )}
              {topMem && (
                <MeterRow
                  label="Memory"
                  name={topMem.name}
                  figure={formatBytes(topMem.memBytes)}
                  ratio={memTotal ? topMem.memBytes / memTotal : 0}
                />
              )}
            </StatTile>

            <StatTile
              label="Disk space"
              transitionName="tile-disk"
              value={disk ? formatBytes(diskTotal) : null}
              context={disk ? `${formatBytes(reclaimable)} reclaimable` : null}
            >
              {diskParts && (
                <SegmentedBar parts={diskParts} format={formatBytes} />
              )}
            </StatTile>
          </>
        )}
      </div>
    </div>
  );
}

function maxBy(items, key) {
  return items.reduce(
    (best, c) => (best == null || key(c) > key(best) ? c : best),
    null,
  );
}
