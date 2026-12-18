import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon, IconButton } from "../atoms";

const MENU_WIDTH = 210;

/**
 * A "⋯" button that opens a menu of row actions.
 *
 * items: [{ key, icon, label, onSelect, danger?, disabled?, checked?, confirm? }]
 *   confirm: the first click arms the item ("Click again to …"), the second runs it.
 *   checked: shown with a dot (e.g. the shell tab is showing).
 * busy: the row is running an action; shows a spinner on the button.
 *
 * The menu is portalled to <body> and fixed-positioned: inside the glass table
 * (whose backdrop-filter anchors fixed children) it would be clipped. It
 * opens upwards when there's no room below.
 */
export default function RowMenu({ items, label = "Actions", busy = false }) {
  const [open, setOpen] = useState(false);
  const [armed, setArmed] = useState(null);
  const [pos, setPos] = useState(null);
  const buttonRef = useRef(null);
  const menuRef = useRef(null);

  const close = () => {
    setOpen(false);
    setArmed(null);
  };

  // Place the menu under the button (right-aligned), or above it if it would
  // run off the bottom of the window.
  useLayoutEffect(() => {
    if (!open) return;
    const b = buttonRef.current.getBoundingClientRect();
    const h = menuRef.current?.offsetHeight ?? 0;
    const below = b.bottom + 6 + h < window.innerHeight - 8;
    setPos({
      left: Math.max(8, b.right - MENU_WIDTH),
      top: below ? b.bottom + 6 : b.top - 6 - h,
      up: !below,
    });
  }, [open]);

  // Outside click, Escape, scrolling or resizing closes it.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e) => {
      if (
        !menuRef.current?.contains(e.target) &&
        !buttonRef.current?.contains(e.target)
      )
        close();
    };
    const onKey = (e) => {
      if (e.key === "Escape") {
        close();
        buttonRef.current?.focus();
      } else if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        e.preventDefault();
        const enabled = [
          ...menuRef.current.querySelectorAll("[role=menuitem]:not(:disabled)"),
        ];
        const i = enabled.indexOf(document.activeElement);
        const next = e.key === "ArrowDown" ? i + 1 : i - 1;
        enabled[(next + enabled.length) % enabled.length]?.focus({
          preventScroll: true,
        });
      }
    };
    const onScroll = (e) => {
      if (!menuRef.current?.contains(e.target)) close();
    };
    document.addEventListener("pointerdown", onPointer, true);
    document.addEventListener("keydown", onKey);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", close);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      document.removeEventListener("keydown", onKey);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", close);
    };
  }, [open]);

  // Focus the first item once placed, so the arrow keys work straight away.
  useEffect(() => {
    if (open && pos)
      menuRef.current
        ?.querySelector("[role=menuitem]:not(:disabled)")
        ?.focus({ preventScroll: true });
  }, [open, pos]);

  // An armed item disarms itself after a few seconds.
  useEffect(() => {
    if (!armed) return;
    const t = setTimeout(() => setArmed(null), 3000);
    return () => clearTimeout(t);
  }, [armed]);

  const select = (item) => {
    if (item.confirm && armed !== item.key) {
      setArmed(item.key);
      return;
    }
    close();
    item.onSelect();
  };

  return (
    <>
      <IconButton
        ref={buttonRef}
        icon="more"
        label={label}
        tooltipAlign="end"
        pressed={open}
        busy={busy}
        disabled={busy}
        aria-haspopup="menu"
        aria-expanded={open}
        onClick={() => (open ? close() : setOpen(true))}
      />
      {open &&
        createPortal(
          <div
            ref={menuRef}
            role="menu"
            aria-label={label}
            className={`row-menu glass-popover ${pos?.up ? "row-menu--up" : ""}`}
            style={{
              width: MENU_WIDTH,
              left: pos?.left ?? -9999,
              top: pos?.top ?? 0,
              visibility: pos ? "visible" : "hidden",
            }}
          >
            {items.map((item) =>
              item.divider ? (
                <div
                  key={item.key}
                  className="row-menu__divider"
                  role="separator"
                />
              ) : (
                <button
                  key={item.key}
                  type="button"
                  role="menuitem"
                  disabled={item.disabled}
                  className={[
                    "row-menu__item",
                    item.danger && "row-menu__item--danger",
                    armed === item.key && "row-menu__item--armed",
                  ]
                    .filter(Boolean)
                    .join(" ")}
                  onClick={() => select(item)}
                >
                  <Icon name={item.icon} />
                  <span className="row-menu__label">
                    {armed === item.key
                      ? `Click again to ${item.label.toLowerCase()}`
                      : item.label}
                  </span>
                  {item.checked && (
                    <span className="row-menu__check" aria-label="showing" />
                  )}
                </button>
              ),
            )}
          </div>,
          document.body,
        )}
    </>
  );
}
