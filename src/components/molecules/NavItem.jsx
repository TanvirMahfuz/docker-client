import { Skeleton } from "../atoms";

/** A sidebar entry: the page name with a one-line summary under it. */
export default function NavItem({ label, meta, active, onClick }) {
  return (
    <button
      type="button"
      className={`nav-item ${active ? "nav-item--active" : ""}`}
      onClick={onClick}
    >
      <span className="nav-item__label">{label}</span>
      <span className="nav-item__meta">{meta ?? <Skeleton width="70%" />}</span>
    </button>
  );
}
