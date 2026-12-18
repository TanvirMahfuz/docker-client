/** A small colour key for a chart series. */
export default function Swatch({ color }) {
  return <span className="swatch" style={{ background: color }} aria-hidden="true" />;
}
