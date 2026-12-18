// Small line icons (16px, currentColor) for buttons, the dock and its tabs.
const PATHS = {
  terminal: "M3 4.5h10v7H3z M5 7l1.6 1.2L5 9.4 M8 9.5h2.5",
  processes: "M3 5h10 M3 8h10 M3 11h7",
  plus: "M8 4v8 M4 8h8",
  close: "M5 5l6 6 M11 5l-6 6",
  minimize: "M4 11h8",
  maximize: "M4 4h8v8H4z",
  restore: "M6 4h6v6 M4 6h6v6H4z",
  play: "M5.5 3.8v8.4L12 8z",
  stop: "M4.5 4.5h7v7h-7z",
  restart: "M12.5 8a4.5 4.5 0 1 1-1.3-3.2 M12.5 3.2v2.6H9.9",
  search: "M7 12A5 5 0 1 0 7 2a5 5 0 0 0 0 10z M10.6 10.6L14 14",
  chevron: "M5 6.5l3 3 3-3",
  more: "M3.6 8h.1 M8 8h.1 M12.3 8h.1",
  info: "M14 8A6 6 0 1 1 2 8a6 6 0 0 1 12 0z M8 7.2v3.8 M8 5.1v.1",
  copy: "M5.5 5.5h7v7h-7z M3.5 10.5v-7h7",
  check: "M3.5 8.5l3 3 6-7",
  trash: "M3.5 4.5h9 M6.5 4.5V3h3v1.5 M4.8 4.5l.6 8.5h5.2l.6-8.5 M6.8 6.8v4 M9.2 6.8v4",
};

export default function Icon({ name, size = 16 }) {
  return (
    <svg
      className="icon"
      width={size}
      height={size}
      viewBox="0 0 16 16"
      fill="none"
      stroke="currentColor"
      strokeWidth={name === "more" ? 2.6 : 1.4}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={PATHS[name]} />
    </svg>
  );
}
