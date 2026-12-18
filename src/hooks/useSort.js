import { useState } from "react";

/**
 * Click-to-sort state for a table: { key, dir }. `toggle(key, firstDir)`
 * sorts by a new column (names A→Z first, sizes and dates largest/newest
 * first), or flips the direction of the current one.
 */
export function useSort() {
  const [sort, setSort] = useState({ key: null, dir: "asc" });
  const toggle = (key, firstDir = "asc") =>
    setSort((s) => (s.key === key ? { key, dir: s.dir === "asc" ? "desc" : "asc" } : { key, dir: firstDir }));
  return [sort, toggle];
}

const collator = new Intl.Collator(undefined, { numeric: true, sensitivity: "base" });

/**
 * `rows` sorted by `getters[sort.key](row)`; unsorted when no key is set.
 * Strings compare naturally ("web2" before "web10"); missing values
 * (null/undefined) always go last; ties keep their original order.
 */
export function sortRows(rows, getters, sort) {
  const get = sort.key && getters[sort.key];
  if (!get) return rows;
  const sign = sort.dir === "asc" ? 1 : -1;
  return rows
    .map((row, i) => ({ row, i, v: get(row) }))
    .sort((a, b) => {
      const am = a.v == null;
      const bm = b.v == null;
      if (am || bm) return am === bm ? a.i - b.i : am ? 1 : -1;
      const c = typeof a.v === "string" ? collator.compare(a.v, b.v) : a.v - b.v;
      return c * sign || a.i - b.i;
    })
    .map((x) => x.row);
}

/** Every word of `query` appears somewhere in `fields` (case-insensitive). */
export function matches(query, fields) {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  if (words.length === 0) return true;
  const text = fields.filter(Boolean).join(" ").toLowerCase();
  return words.every((w) => text.includes(w));
}
