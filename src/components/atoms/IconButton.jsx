import Icon from "./Icon";
import Spinner from "./Spinner";

/**
 * An icon button. `label` is its accessible name and the tooltip shown on
 * hover / keyboard focus; with `showLabel` the label is also written beside
 * the icon (and the tooltip is dropped as redundant).
 * variant: "default" | "primary" | "danger" · pressed: toggle that is on
 * tooltipPlacement: "top" | "bottom" · tooltipAlign: "center" | "end"
 */
export default function IconButton({
  icon,
  label,
  variant = "default",
  pressed,
  busy = false,
  showLabel = false,
  tooltipPlacement = "top",
  tooltipAlign = "center",
  className = "",
  ...props
}) {
  return (
    <button
      type="button"
      className={`btn ${showLabel ? "btn--icon-text" : "btn--icon"} btn--${variant} ${variant === "default" ? "glass" : "glass-tint"} ${className}`}
      aria-label={label}
      aria-pressed={pressed}
      data-tooltip={showLabel ? undefined : label}
      data-tooltip-placement={tooltipPlacement}
      data-tooltip-align={tooltipAlign}
      {...props}
    >
      {busy ? <Spinner /> : <Icon name={icon} />}
      {showLabel && <span>{label}</span>}
    </button>
  );
}
