/**
 * Sliding tabs: a row of options with a highlight that slides to the chosen one.
 * options: [{ value, label }]
 */
export default function SegmentedControl({ options, value, onChange, label }) {
  const index = Math.max(
    options.findIndex((o) => o.value === value),
    0,
  );
  return (
    <div
      className="seg-control glass"
      role="radiogroup"
      aria-label={label}
      style={{ "--count": options.length, "--index": index }}
    >
      <span className="seg-control__thumb" aria-hidden="true" />
      {options.map((o) => (
        <button
          key={String(o.value)}
          type="button"
          role="radio"
          aria-checked={o.value === value}
          className={`seg-control__option ${o.value === value ? "seg-control__option--active" : ""}`}
          onClick={() => onChange(o.value)}
        >
          {o.label}
        </button>
      ))}
    </div>
  );
}
