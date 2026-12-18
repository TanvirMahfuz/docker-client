import { useState } from "react";
import { Swatch } from "../atoms";

/**
 * One whole split into parts: a thin bar with no text, and a list below it
 * that names each part with its swatch and figure.
 * parts: [{ key, label, value, color }], format: value -> string
 */
export default function SegmentedBar({ parts, format }) {
  const [active, setActive] = useState(null);
  const total = parts.reduce((s, p) => s + p.value, 0);
  const visible = parts.filter((p) => p.value > 0);

  return (
    <div className="segmented">
      <div
        className="segmented__bar"
        role="img"
        aria-label={parts.map((p) => `${p.label} ${format(p.value)}`).join(", ")}
      >
        {visible.map((p) => (
          <div
            key={p.key}
            className={`segmented__part ${active && active !== p.key ? "segmented__part--dim" : ""}`}
            style={{ flexGrow: p.value, background: p.color }}
            title={`${p.label}: ${format(p.value)} (${Math.round((p.value / total) * 100)}%)`}
            onMouseEnter={() => setActive(p.key)}
            onMouseLeave={() => setActive(null)}
          />
        ))}
      </div>
      <ul className="segmented__legend">
        {parts.map((p) => (
          <li
            key={p.key}
            className={active === p.key ? "segmented__item--active" : ""}
            onMouseEnter={() => setActive(p.key)}
            onMouseLeave={() => setActive(null)}
          >
            <Swatch color={p.color} />
            <span className="segmented__name">{p.label}</span>
            <span className="segmented__figure">{format(p.value)}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
