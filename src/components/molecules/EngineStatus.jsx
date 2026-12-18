import { StatusDot } from "../atoms";

/** Connection indicator: green with the engine version, or red when unreachable. */
export default function EngineStatus({ info, error }) {
  if (error) {
    return (
      <div className="engine-status" title={error}>
        <StatusDot tone="danger" />
        <span>Docker unreachable</span>
      </div>
    );
  }
  if (!info) {
    return (
      <div className="engine-status">
        <StatusDot tone="neutral" />
        <span>Connecting…</span>
      </div>
    );
  }
  return (
    <div className="engine-status" title={`API ${info.apiVersion} · ${info.os}/${info.arch}`}>
      <StatusDot tone="success" />
      <span>Docker {info.version}</span>
    </div>
  );
}
