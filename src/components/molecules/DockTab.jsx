import { Icon } from "../atoms";

/** A dock tab: icon, title, close button. Middle-click also closes it. */
export default function DockTab({ icon, title, active, dimmed, onSelect, onClose }) {
  return (
    <div
      role="tab"
      aria-selected={active}
      tabIndex={0}
      className={`dock-tab ${active ? "dock-tab--active" : ""} ${dimmed ? "dock-tab--dimmed" : ""}`}
      onClick={onSelect}
      onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect()}
      onAuxClick={(e) => e.button === 1 && onClose()}
      title={title}
    >
      <Icon name={icon} size={14} />
      <span className="dock-tab__title">{title}</span>
      <button
        type="button"
        className="dock-tab__close"
        aria-label={`Close ${title}`}
        onClick={(e) => {
          e.stopPropagation();
          onClose();
        }}
      >
        <Icon name="close" size={12} />
      </button>
    </div>
  );
}
