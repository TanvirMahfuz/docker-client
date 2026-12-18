import { Icon } from "../atoms";

/**
 * A column header that sorts the table when clicked. `sort` = { key, dir }
 * from useSort; `firstDir` is the direction of the first click ("desc" for
 * sizes and dates, so the biggest / newest come first).
 */
export default function SortHeader({ label, sortKey, sort, onSort, firstDir = "asc", className = "" }) {
  const active = sort.key === sortKey;
  return (
    <th className={className} aria-sort={active ? (sort.dir === "asc" ? "ascending" : "descending") : undefined}>
      <button
        type="button"
        className={`sort-header ${active ? `sort-header--active sort-header--${sort.dir}` : ""}`}
        onClick={() => onSort(sortKey, firstDir)}
        title={`Sort by ${label.toLowerCase()}`}
      >
        {label}
        <span className="sort-header__icon">
          <Icon name="chevron" size={14} />
        </span>
      </button>
    </th>
  );
}
