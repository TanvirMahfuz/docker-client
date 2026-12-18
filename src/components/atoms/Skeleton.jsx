/** A shimmering placeholder bar shown while data loads. */
export default function Skeleton({ width = "100%", height = 10 }) {
  return <span className="skeleton" style={{ width, height }} aria-hidden="true" />;
}
