/** Monospace text for ids, commands and ports. */
export default function Mono({ children, muted = false, title }) {
  return (
    <code className={`mono ${muted ? "mono--muted" : ""}`} title={title}>
      {children}
    </code>
  );
}
