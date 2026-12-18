import { useRef } from "react";
import * as api from "../../api/docker";
import { useBusy } from "../../hooks/useBusy";
import { useFitLevel } from "../../hooks/useFitLevel";
import { sortRows, useSort } from "../../hooks/useSort";
import {
  formatBytes,
  isoToSeconds,
  shortId,
  timeAgo,
} from "../../utils/format";
import { IconButton } from "../atoms";
import { RowMenu, SortHeader } from "../molecules";

const LEVELS = ["wide", "medium", "narrow"];

/**
 * `docker volume ls` as a table that fits its width, like the others:
 *   wide   Name · Driver · Mountpoint · Created · Size · Used by
 *   medium Name · Created · Size · Used by
 *   narrow Name · Size                 (also while the side bar is open)
 * `sizes` = { [name]: bytes } (polled less often; -1 = not measured).
 * `inspect` = { id, toggle(name), narrow } drives the details side bar.
 */
export default function VolumeTable({
  volumes,
  sizes,
  inspect,
  onChanged,
  onError,
}) {
  const tableRef = useRef(null);
  const fitted = useFitLevel(tableRef, LEVELS, volumes);
  const level = inspect.narrow ? "narrow" : fitted;
  const wide = level === "wide";
  const [busy, track] = useBusy();
  const [sort, onSort] = useSort();
  const sizeOf = (v) => (sizes?.[v.name] >= 0 ? sizes[v.name] : null);
  const rows = sortRows(
    volumes,
    {
      // Named volumes before anonymous ones (whose names are hashes).
      name: (v) => `${v.anonymous ? 1 : 0}${v.name}`,
      driver: (v) => v.driver,
      created: (v) => isoToSeconds(v.created),
      size: (v) => sizeOf(v),
      used: (v) => v.usedBy.length,
    },
    sort,
  );

  const menuItems = (v) => [
    {
      key: "inspect",
      icon: "info",
      label: "Inspect",
      onSelect: () => inspect.toggle(v.name),
    },
    {
      key: "copy",
      icon: "copy",
      label: "Copy name",
      onSelect: () => navigator.clipboard?.writeText(v.name),
    },
    {
      key: "copy-path",
      icon: "copy",
      label: "Copy mountpoint",
      onSelect: () => navigator.clipboard?.writeText(v.mountpoint),
    },
    { key: "d1", divider: true },
    v.usedBy.length > 0
      ? {
          key: "remove",
          icon: "trash",
          label: "In use: can't remove",
          disabled: true,
        }
      : {
          key: "remove",
          icon: "trash",
          label: "Remove",
          danger: true,
          confirm: true,
          onSelect: track(
            v.name,
            async () => {
              await api.removeVolume(v.name);
              await onChanged();
            },
            onError,
          ),
        },
  ];

  return (
    <table className={`table table--${level}`} ref={tableRef}>
      <thead>
        <tr>
          <SortHeader label="Name" sortKey="name" sort={sort} onSort={onSort} />
          {wide && (
            <SortHeader
              label="Driver"
              sortKey="driver"
              sort={sort}
              onSort={onSort}
            />
          )}
          {wide && <th>Mountpoint</th>}
          {level !== "narrow" && (
            <SortHeader
              label="Created"
              sortKey="created"
              sort={sort}
              onSort={onSort}
              firstDir="desc"
            />
          )}
          <SortHeader
            label="Size"
            sortKey="size"
            sort={sort}
            onSort={onSort}
            firstDir="desc"
          />
          {level !== "narrow" && (
            <SortHeader
              label="Used by"
              sortKey="used"
              sort={sort}
              onSort={onSort}
              firstDir="desc"
            />
          )}
          <th className="table__menu-col">Actions</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((v) => {
          const created = isoToSeconds(v.created);
          const size = sizeOf(v);
          return (
            <tr
              key={v.name}
              className={inspect.id === v.name ? "table__row--selected" : ""}
            >
              <td>
                <div
                  className="cell-title truncate truncate--name"
                  title={v.name}
                >
                  {v.anonymous ? shortId(v.name) : v.name}
                </div>
                {(v.anonymous || !wide) && (
                  <div className="cell-meta">
                    {v.anonymous && (
                      <span className="inspect-tag">anonymous</span>
                    )}
                    {!wide && <span className="muted small">{v.driver}</span>}
                  </div>
                )}
              </td>
              {wide && <td className="nowrap">{v.driver}</td>}
              {wide && (
                <td>
                  <code
                    className="mono mono--muted truncate truncate--path"
                    title={v.mountpoint}
                  >
                    {v.mountpoint}
                  </code>
                </td>
              )}
              {level !== "narrow" && (
                <td
                  className="muted nowrap"
                  title={
                    created
                      ? new Date(created * 1000).toLocaleString()
                      : undefined
                  }
                >
                  {created ? (
                    timeAgo(created)
                  ) : (
                    <span className="small">Unknown</span>
                  )}
                </td>
              )}
              <td className="nowrap">
                {size != null ? (
                  formatBytes(size)
                ) : sizes ? (
                  <span className="muted small">Not measured</span>
                ) : (
                  <span className="muted small">Measuring…</span>
                )}
              </td>
              {level !== "narrow" && (
                <td>
                  <Users list={v.usedBy} />
                </td>
              )}
              <td className="table__menu-col">
                <div className="row-actions">
                  <IconButton
                    icon="info"
                    label="Inspect"
                    pressed={inspect.id === v.name}
                    onClick={() => inspect.toggle(v.name)}
                  />
                  <RowMenu
                    label={`Actions for ${v.name}`}
                    items={menuItems(v)}
                    busy={busy.has(v.name)}
                  />
                </div>
              </td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

/** Container names, each with a dot that is green while it runs. */
export function Users({ list, empty = "Unused", detail }) {
  if (list.length === 0) return <span className="muted small">{empty}</span>;
  return (
    <div className="cell-list">
      {list.map((u) => (
        <span
          key={u.id}
          className="user-ref"
          title={`${u.name} · ${u.running ? "running" : "stopped"}${detail?.(u) ? ` · ${detail(u)}` : ""}`}
        >
          <span className={`dot ${u.running ? "dot--success" : ""}`} />
          <span className="truncate">{u.name}</span>
        </span>
      ))}
    </div>
  );
}
