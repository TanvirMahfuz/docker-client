import { Owl, Skeleton } from "../atoms";

// Varied widths so the placeholder rows look like real content.
const WIDTHS = ["72%", "55%", "84%", "46%", "63%", "78%", "51%", "68%"];

/** Placeholder table with shimmering rows and the owl looking around, until the first data arrives. */
export default function TableSkeleton({ columns, rows = 6 }) {
  return (
    <div className="table-loading">
    <table className="table" aria-busy="true" aria-label="Loading">
      <thead>
        <tr>
          {columns.map((c) => (
            <th key={c}>{c}</th>
          ))}
        </tr>
      </thead>
      <tbody>
        {Array.from({ length: rows }, (_, r) => (
          <tr key={r} className="skeleton-row" style={{ "--row": r }}>
            {columns.map((c, i) => (
              <td key={c}>
                <Skeleton width={WIDTHS[(r * 3 + i) % WIDTHS.length]} />
                {i === 0 && <Skeleton width="35%" height={8} />}
              </td>
            ))}
          </tr>
        ))}
      </tbody>
    </table>
    <div className="table-loading__owl glass">
      <Owl size={72} />
    </div>
    </div>
  );
}
