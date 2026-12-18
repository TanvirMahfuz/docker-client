import { Skeleton } from "../atoms";

/**
 * Compact stat tile: label and context on one line, the value under it,
 * then an optional chart or detail (hidden when the dashboard is collapsed).
 * `transitionName` lets the chart grow from the middle of the tile when shown.
 */
export default function StatTile({ label, value, context, transitionName, children }) {
  // The tile morphs as a box; its chart animates on its own (grows from the middle).
  return (
    <section
      className="stat-tile glass"
      style={{ viewTransitionName: transitionName && `${transitionName}-box` }}
    >
      <div className="stat-tile__head">
        <span className="stat-tile__label">{label}</span>
        <span className="stat-tile__context">{context}</span>
      </div>
      <div className="stat-tile__value">{value ?? <Skeleton width="50%" height={18} />}</div>
      {children && (
        <div className="stat-tile__body" style={{ viewTransitionName: transitionName }}>
          {children}
        </div>
      )}
    </section>
  );
}
