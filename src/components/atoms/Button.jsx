// Glass treatment per variant: plain frosted glass, or a tinted glass lens
// (green for primary, red for danger), as in alumni-client's navbar buttons.
const SURFACE = {
  default: "glass",
  primary: "glass-tint",
  danger: "glass-tint",
  ghost: "",
};

/** variant: "default" | "primary" | "danger" | "ghost"; size: "md" | "sm" */
export default function Button({
  variant = "default",
  size = "md",
  className = "",
  children,
  ...props
}) {
  return (
    <button
      type="button"
      className={`btn btn--${variant} btn--${size} ${SURFACE[variant]} ${className}`}
      {...props}
    >
      {children}
    </button>
  );
}
