/**
 * One row of a meter list: what is measured, by whom, the figure, and a bar
 * of `ratio` (0..1) on a lighter track of the same hue.
 */
export default function MeterRow({ label, name, figure, ratio }) {
  const pct = Math.min(Math.max(ratio, 0), 1) * 100;
  return (
    <div className="meter-row">
      <div className="meter-row__text">
        <span className="meter-row__label">{label}</span>
        <span className="meter-row__name" title={name}>
          {name}
        </span>
        <span className="meter-row__figure">{figure}</span>
      </div>
      <div
        className="meter"
        role="meter"
        aria-label={`${label}: ${name}`}
        aria-valuenow={Math.round(pct)}
        aria-valuemin={0}
        aria-valuemax={100}
      >
        <div className="meter__fill" style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
