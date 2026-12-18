import * as api from "../../api/docker";
import { usePolling } from "../../hooks/usePolling";
import { ErrorBanner } from "../molecules";
import TableSkeleton from "./TableSkeleton";

/** `docker top` for one container, refreshed every 2 seconds. */
export default function ProcessTable({ containerId }) {
  const { data, error, loading } = usePolling(
    () => api.containerTop(containerId),
    2000,
    [containerId],
  );

  if (loading && !data) {
    return (
      <TableSkeleton columns={["USER", "PID", "%CPU", "%MEM", "COMMAND"]} rows={4} />
    );
  }
  if (error) return <ErrorBanner message={error} />;

  return (
    <div className="process-table">
      <table className="table table--dense">
        <thead>
          <tr>
            {data.titles.map((t) => (
              <th key={t}>{t}</th>
            ))}
          </tr>
        </thead>
        <tbody>
          {data.processes.map((row, i) => (
            <tr key={i}>
              {row.map((cell, j) => (
                <td key={j} className="mono">
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
