import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { Icon } from "../atoms";

/**
 * A dropdown in the app's glass style (instead of the browser's native
 * <select>). options: [{ value, label, hint? }].
 *
 * Keyboard: Enter/Space/↓ opens; ↑↓ move; Enter picks; Escape closes; typing
 * a letter jumps to the next option starting with it. The list is portalled
 * to <body> so a scrolling panel can't clip it, opens upwards when there's no
 * room below, and follows its button when the panel scrolls.
 */
export default function Select({ value, options, onChange, label, placeholder = "Choose…" }) {
  const [open, setOpen] = useState(false);
  const [active, setActiveState] = useState(0);
  // Read by key handlers, which can run before a re-render.
  const activeRef = useRef(0);
  const setActive = (next) => {
    const v = typeof next === "function" ? next(activeRef.current) : next;
    activeRef.current = v;
    setActiveState(v);
  };
  const [pos, setPos] = useState(null);
  const buttonRef = useRef(null);
  const listRef = useRef(null);
  const listId = useId();

  const selectedIndex = options.findIndex((o) => o.value === value);
  const selected = options[selectedIndex];

  const openList = () => {
    setActive(Math.max(selectedIndex, 0));
    setOpen(true);
  };
  const close = (refocus = true) => {
    setOpen(false);
    setPos(null);
    if (refocus) buttonRef.current?.focus({ preventScroll: true });
  };
  const pick = (i) => {
    onChange(options[i].value);
    close();
  };

  // Place the list under the button, same width (at least 200px), or above
  // it. Returns false when the button has scrolled out of sight.
  const place = () => {
    const b = buttonRef.current?.getBoundingClientRect();
    if (!b || b.bottom < 0 || b.top > window.innerHeight) return false;
    const h = listRef.current?.offsetHeight ?? 0;
    const below = b.bottom + 4 + h < window.innerHeight - 8;
    setPos({
      left: b.left,
      width: Math.max(b.width, 200),
      top: below ? b.bottom + 4 : b.top - 4 - h,
      up: !below,
    });
    return true;
  };

  useLayoutEffect(() => {
    if (open) place();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  // Outside click, scrolling elsewhere or resizing closes it.
  useEffect(() => {
    if (!open) return;
    const onPointer = (e) => {
      if (!listRef.current?.contains(e.target) && !buttonRef.current?.contains(e.target)) close(false);
    };
    // Scrolling the page under it: follow the button, or close once it's gone.
    const onScroll = (e) => {
      if (!listRef.current?.contains(e.target) && !place()) close(false);
    };
    const onResize = () => close(false);
    document.addEventListener("pointerdown", onPointer, true);
    window.addEventListener("scroll", onScroll, true);
    window.addEventListener("resize", onResize);
    return () => {
      document.removeEventListener("pointerdown", onPointer, true);
      window.removeEventListener("scroll", onScroll, true);
      window.removeEventListener("resize", onResize);
    };
  }, [open]);

  // Keep the highlighted option in view, scrolling only the list itself
  // (scrollIntoView would also scroll the side bar, which closes the list).
  useEffect(() => {
    const list = listRef.current;
    const item = list?.children[active];
    if (!item) return;
    if (item.offsetTop < list.scrollTop) list.scrollTop = item.offsetTop;
    else if (item.offsetTop + item.offsetHeight > list.scrollTop + list.clientHeight)
      list.scrollTop = item.offsetTop + item.offsetHeight - list.clientHeight;
  }, [open, active, pos]);

  const onKeyDown = (e) => {
    if (!open) {
      if (["Enter", " ", "ArrowDown", "ArrowUp"].includes(e.key)) {
        e.preventDefault();
        openList();
      }
      return;
    }
    if (e.key === "Escape") {
      e.preventDefault(); // don't also close the side bar
      close();
    } else if (e.key === "ArrowDown") {
      e.preventDefault();
      setActive((i) => Math.min(i + 1, options.length - 1));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setActive((i) => Math.max(i - 1, 0));
    } else if (e.key === "Home" || e.key === "End") {
      e.preventDefault();
      setActive(e.key === "Home" ? 0 : options.length - 1);
    } else if (e.key === "Enter" || e.key === " ") {
      e.preventDefault();
      pick(activeRef.current);
    } else if (e.key === "Tab") {
      close(false);
    } else if (e.key.length === 1) {
      const ch = e.key.toLowerCase();
      const n = options.length;
      for (let step = 1; step <= n; step++) {
        const i = (activeRef.current + step) % n;
        if (String(options[i].label).toLowerCase().startsWith(ch)) {
          setActive(i);
          break;
        }
      }
    }
  };

  return (
    <>
      <button
        ref={buttonRef}
        type="button"
        className={`select input ${open ? "select--open" : ""}`}
        role="combobox"
        aria-label={label}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={open ? listId : undefined}
        aria-activedescendant={open ? `${listId}-${active}` : undefined}
        onClick={() => (open ? close() : openList())}
        onKeyDown={onKeyDown}
      >
        <span className={`select__value ${selected ? "" : "select__value--placeholder"}`}>
          {selected ? selected.label : placeholder}
        </span>
        {selected?.hint && <span className="select__hint">{selected.hint}</span>}
        <Icon name="chevron" />
      </button>
      {open &&
        createPortal(
          <ul
            ref={listRef}
            id={listId}
            role="listbox"
            aria-label={label}
            className={`select__list glass-popover ${pos?.up ? "select__list--up" : ""}`}
            style={{
              left: pos?.left ?? -9999,
              top: pos?.top ?? 0,
              width: pos?.width,
              visibility: pos ? "visible" : "hidden",
            }}
          >
            {options.map((o, i) => (
              <li
                key={String(o.value)}
                id={`${listId}-${i}`}
                role="option"
                aria-selected={o.value === value}
                className={`select__option ${i === active ? "select__option--active" : ""}`}
                onPointerEnter={() => setActive(i)}
                onPointerDown={(e) => e.preventDefault()} // keep focus on the button
                onClick={() => pick(i)}
              >
                <span className="select__check">{o.value === value && <Icon name="check" />}</span>
                <span className="select__label">{o.label}</span>
                {o.hint && <span className="select__hint">{o.hint}</span>}
              </li>
            ))}
          </ul>,
          document.body,
        )}
    </>
  );
}
