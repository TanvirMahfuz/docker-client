import { useEffect } from "react";

/**
 * The right-hand side bar frame: slides in when `open`, and closes on Escape
 * (unless the key is meant for a shell). The content (inspect details, the
 * run form) brings its own header; it stays drawn while the bar slides out.
 */
export default function SideDrawer({ open, label, onClose, children }) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e) => {
      if (e.key === "Escape" && !e.defaultPrevented && !e.target.closest?.(".terminal")) onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  return (
    <aside
      className={`drawer glass ${open ? "drawer--open" : ""}`}
      aria-label={label}
      aria-hidden={!open}
      inert={!open}
    >
      {children}
    </aside>
  );
}
