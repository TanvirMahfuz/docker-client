/** tone: "success" | "warning" | "danger" | "neutral" */
export default function StatusDot({ tone = "neutral" }) {
  return <span className={`dot dot--${tone}`} aria-hidden="true" />;
}
