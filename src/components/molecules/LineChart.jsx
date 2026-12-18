import { useEffect, useId, useRef, useState } from "react";

const PAD = { top: 8, right: 64, bottom: 18, left: 0 };

/**
 * A live line chart in the style of a stock ticker: auto-scaled axis with
 * gridlines and labels on the right, gradient fill under the line, a pulsing
 * dot and value tag on the latest point, crosshair + tooltip on hover.
 * New samples enter at the right; the window holds `capacity` samples.
 *
 * samples: [{ t, value }] · format: value -> string · color: CSS colour
 * minSpan: smallest range the axis shows, so idle noise is not blown up
 */
export default function LineChart({ samples, capacity, format, label, color, windowLabel, minSpan = 0 }) {
  const hostRef = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  const [hover, setHover] = useState(null);
  const gradientId = useId();

  // Draw in real pixels so text and strokes stay crisp at any width.
  useEffect(() => {
    const el = hostRef.current;
    const ro = new ResizeObserver(([entry]) => {
      const { width, height } = entry.contentRect;
      setSize({ w: width, h: height });
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const n = samples.length;
  const values = samples.map((s) => s.value);
  const { min, max, ticks } = scale(values, minSpan);

  const plotW = Math.max(size.w - PAD.left - PAD.right, 1);
  const plotH = Math.max(size.h - PAD.top - PAD.bottom, 1);
  // Until the window is full, the samples we have span the whole width.
  const slots = Math.max(Math.min(n, capacity), 2);
  const xAt = (i) => PAD.left + (i / (slots - 1)) * plotW;
  const yAt = (v) => PAD.top + (1 - (v - min) / (max - min)) * plotH;

  const pts = samples.map((s, i) => [xAt(i), yAt(s.value)]);
  const line = pts.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`).join("");
  const bottom = PAD.top + plotH;
  const area = n > 1 ? `${line}L${pts[n - 1][0]},${bottom}L${pts[0][0]},${bottom}Z` : "";
  const last = n ? pts[n - 1] : null;
  const h0 = hover != null && hover < n ? hover : null;
  const tagY = h0 != null ? pts[h0][1] : last?.[1];
  const tickVisible = (v) => tagY == null || Math.abs(yAt(v) - tagY) > 15;
  const oldestSecs = n ? Math.round((samples[n - 1].t - samples[0].t) / 1000) : 0;
  const leftLabel =
    n >= capacity ? windowLabel : oldestSecs >= 90 ? `${Math.round(oldestSecs / 60)} min ago` : `${oldestSecs}s ago`;

  function onMove(e) {
    if (!n) return;
    const x = e.clientX - e.currentTarget.getBoundingClientRect().left - PAD.left;
    const i = Math.round((x / plotW) * (slots - 1));
    setHover(Math.min(Math.max(i, 0), n - 1));
  }
  const h = hover != null && hover < n ? hover : null;

  return (
    <div
      ref={hostRef}
      className="line-chart"
      style={{ "--series": color }}
      onMouseMove={onMove}
      onMouseLeave={() => setHover(null)}
      role="img"
      aria-label={`${label}, ${windowLabel}: ${n ? `latest ${format(values[n - 1])}, low ${format(Math.min(...values))}, high ${format(Math.max(...values))}` : "no data yet"}`}
    >
      {size.w > 0 && (
        <svg width={size.w} height={size.h}>
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="0%" stopColor={color} stopOpacity="0.32" />
              <stop offset="100%" stopColor={color} stopOpacity="0" />
            </linearGradient>
          </defs>

          {/* Gridlines and axis labels */}
          {ticks.map((v) => (
            <g key={v}>
              <line className="line-chart__grid" x1={PAD.left} x2={PAD.left + plotW} y1={yAt(v)} y2={yAt(v)} />
              {tickVisible(v) && (
                <text className="line-chart__tick" x={PAD.left + plotW + 8} y={yAt(v)} dy="0.32em">
                  {format(v)}
                </text>
              )}
            </g>
          ))}
          <text className="line-chart__tick" x={PAD.left} y={size.h - 3}>
            {n > 1 ? leftLabel : ""}
          </text>
          <text className="line-chart__tick" x={PAD.left + plotW} y={size.h - 3} textAnchor="end">
            now
          </text>

          {n > 1 && <path d={area} fill={`url(#${gradientId})`} />}
          {n > 1 && <path className="line-chart__line" d={line} />}

          {/* Latest point: pulse + dot + value tag on the axis */}
          {last && h == null && (
            <g>
              <circle className="line-chart__pulse" cx={last[0]} cy={last[1]} r="4" />
              <circle className="line-chart__dot" cx={last[0]} cy={last[1]} r="4" />
              <line className="line-chart__now" x1={last[0]} x2={PAD.left + plotW + 4} y1={last[1]} y2={last[1]} />
              <ValueTag x={PAD.left + plotW + 4} y={last[1]} text={format(values[n - 1])} />
            </g>
          )}

          {/* Hover: crosshair, dot, tag on the axis */}
          {h != null && (
            <g>
              <line className="line-chart__cross" x1={pts[h][0]} x2={pts[h][0]} y1={PAD.top} y2={bottom} />
              <line className="line-chart__cross" x1={PAD.left} x2={PAD.left + plotW + 4} y1={pts[h][1]} y2={pts[h][1]} />
              <circle className="line-chart__dot" cx={pts[h][0]} cy={pts[h][1]} r="4" />
              <ValueTag x={PAD.left + plotW + 4} y={pts[h][1]} text={format(values[h])} />
            </g>
          )}
        </svg>
      )}
      {h != null && (
        <div
          className={`line-chart__tooltip ${pts[h][0] > plotW * 0.6 ? "line-chart__tooltip--left" : ""}`}
          style={{ left: pts[h][0], top: PAD.top }}
        >
          <strong>{format(values[h])}</strong>
          <span>{ago(samples[h].t)}</span>
        </div>
      )}
    </div>
  );
}

function ValueTag({ x, y, text }) {
  const w = Math.max(text.length * 6.6 + 12, 36);
  return (
    <g className="line-chart__tag" transform={`translate(${x},${y})`}>
      <rect x="0" y="-9" width={w} height="18" rx="3" />
      <text x={w / 2} dy="0.34em" textAnchor="middle">
        {text}
      </text>
    </g>
  );
}

/** Auto-scale like a ticker: hug the data with some headroom, round to nice steps. */
function scale(values, minSpan) {
  if (!values.length) return { min: 0, max: minSpan || 1, ticks: [0, (minSpan || 1) / 2, minSpan || 1] };
  let lo = Math.min(...values);
  let hi = Math.max(...values);
  const span = hi - lo || Math.abs(hi) * 0.1 || 1;
  lo = Math.max(0, lo - span * 0.25);
  hi = hi + span * 0.25;
  if (hi - lo < minSpan) {
    const mid = (hi + lo) / 2;
    lo = Math.max(0, mid - minSpan / 2);
    hi = lo + minSpan;
  }
  const step = niceStep((hi - lo) / 2);
  const min = Math.floor(lo / step) * step;
  const max = Math.ceil(hi / step) * step;
  const ticks = [];
  for (let v = min; v <= max + step / 2; v += step) ticks.push(+v.toPrecision(12));
  return { min, max: max > min ? max : min + step, ticks };
}

function niceStep(raw) {
  const pow = 10 ** Math.floor(Math.log10(raw));
  const f = raw / pow;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 5 ? 5 : 10) * pow;
}

function ago(t) {
  const s = Math.round((Date.now() - t) / 1000);
  return s < 2 ? "now" : `${s}s ago`;
}
