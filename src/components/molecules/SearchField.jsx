import { useEffect, useRef } from "react";
import { Icon } from "../atoms";

/**
 * Filter box: narrows the current page's table as you type. "/" or ⌘F / Ctrl+F
 * focuses it (unless you're typing somewhere else or in a shell); Escape
 * clears it, then leaves it.
 */
export default function SearchField({
  value,
  onChange,
  placeholder = "Filter…",
  label = "Filter",
}) {
  const ref = useRef(null);

  useEffect(() => {
    const onKey = (e) => {
      // A shell keeps all its keys (Ctrl+F moves the cursor there).
      if (e.target.closest?.(".terminal")) return;
      const typing = e.target.closest?.(
        "input, textarea, select, [contenteditable]",
      );
      const find = (e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "f";
      if (find || (e.key === "/" && !typing)) {
        e.preventDefault();
        ref.current?.focus();
        ref.current?.select();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  return (
    <div
      className={`search-field glass ${value ? "search-field--filled" : ""}`}
    >
      <Icon name="search" />
      <input
        ref={ref}
        type="search"
        value={value}
        placeholder={placeholder}
        aria-label={label}
        spellCheck={false}
        autoComplete="off"
        onChange={(e) => onChange(e.target.value)}
        onKeyDown={(e) => {
          if (e.key !== "Escape") return;
          e.preventDefault(); // don't also close the side bar
          if (value) onChange("");
          else ref.current?.blur();
        }}
      />
      {value ? (
        <button
          type="button"
          className="search-field__clear"
          aria-label="Clear filter"
          onClick={() => {
            onChange("");
            ref.current?.focus();
          }}
        >
          <Icon name="close" size={14} />
        </button>
      ) : (
        <kbd className="search-field__key" aria-hidden="true">
          /
        </kbd>
      )}
    </div>
  );
}
