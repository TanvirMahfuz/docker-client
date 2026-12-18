import { useEffect, useState } from "react";
import { IconButton } from "../atoms";

/**
 * An icon button that runs an async action, shows a spinner while it runs,
 * and reports failures through `onError`.
 * With `confirm`, the first click arms it (filled red, tooltip asks to click
 * again) and the second click runs it.
 */
export default function ActionButton({
  onAction,
  onError,
  confirm = false,
  icon,
  label,
  ...buttonProps
}) {
  const [busy, setBusy] = useState(false);
  const [armed, setArmed] = useState(false);

  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(false), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  async function handleClick() {
    if (confirm && !armed) {
      setArmed(true);
      return;
    }
    setArmed(false);
    setBusy(true);
    try {
      await onAction();
    } catch (e) {
      onError?.(String(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <IconButton
      {...buttonProps}
      icon={icon}
      label={armed ? `Click again to ${label.toLowerCase()}` : label}
      className={armed ? "btn--armed" : ""}
      busy={busy}
      disabled={busy || buttonProps.disabled}
      onClick={handleClick}
    />
  );
}
