import { useRef } from "react";
import * as api from "../../api/docker";
import { useBusy } from "../../hooks/useBusy";
import { useFitLevel } from "../../hooks/useFitLevel";
import { sortRows, useSort } from "../../hooks/useSort";
import { isoToSeconds, shortId, timeAgo } from "../../utils/format";
import { IconButton, Mono } from "../atoms";
import { RowMenu, SortHeader } from "../molecules";
import { Users } from "./VolumeTable";

const LEVELS = ["wide", "medium", "narrow"];

/**
 * `docker network ls` as a table that fits its width, like the others:
 *   wide   Name+ID · Driver · Scope · Subnet · Gateway · Created · Containers
 *   medium Name+ID · Driver · Subnet · Containers
 *   narrow Name+ID · Containers        (also while the side bar is open)
 * Docker's own networks (bridge, host, none) are marked and can't be removed.
 * `inspect` = { id, toggle(id), narrow } drives the details side bar.
 */
export default function NetworkTable({
  networks,
  inspect,
  onChanged,
  onError,
}) {
  const tableRef = useRef(null);
  const fitted = useFitLevel(tableRef, LEVELS, networks);
  const level = inspect.narrow ? "narrow" : fitted;
  const wide = level === "wide";
  const [busy, track] = useBusy();
  const [sort, onSort] = useSort();
  const rows = sortRows(
    networks,
    {
      name: (n) => n.name,
      driver: (n) => n.driver,
      subnet: (n) => n.subnets[0] ?? null,
      created: (n) => isoToSeconds(n.created),
      containers: (n) => n.containers.length,
    },
    sort,
  );

  const removeItem = (n) => {
    if (n.builtIn)
      return {
        key: "remove",
        icon: "trash",
        label: "Built-in: can't remove",
        disabled: true,
      };
    if (n.containers.some((c) => c.running))
      return {
        key: "remove",
        icon: "trash",
        label: "In use: can't remove",
        disabled: true,
      };
    return {
      key: "remove",
      icon: "trash",
      label: "Remove",
      danger: true,
      confirm: true,
      onSelect: track(
        n.id,
        async () => {
          await api.removeNetwork(n.id);
          await onChanged();
        },
        onError,
      ),
    };
  };

  const menuItems = (n) => [
    {
      key: "inspect",
      icon: "info",
      label: "Inspect",
      onSelect: () => inspect.toggle(n.id),
    },
    {
      key: "copy",
      icon: "copy",
      label: "Copy network ID",
      onSelect: () => navigator.clipboard?.writeText(n.id),
    },
    ...(n.subnets[0]
      ? [
          {
            key: "copy-subnet",
            icon: "copy",
            label: "Copy subnet",
            onSelect: () => navigator.clipboard?.writeText(n.subnets[0]),
          },
        ]
      : []),
    { key: "d1", divider: true },
    removeItem(n),
  ];

  const list = (items, mono = true) =>
    items.length === 0 ? (
      <span className="muted small">None</span>
    ) : (
      <div className="cell-list">
        {items.map((x) =>
          mono ? <Mono key={x}>{x}</Mono> : <span key={x}>{x}</span>,
        )}
      </div>
    );

  return (
    <table className={`table table--${level}`} ref={tableRef}>
      <thead>
        <tr>
          <SortHeader label="Name" sortKey="name" sort={sort} onSort={onSort} />
          {level !== "narrow" && (
            <SortHeader
              label="Driver"
              sortKey="driver"
              sort={sort}
              onSort={onSort}
            />
          )}
          {wide && <th>Scope</th>}
          {level !== "narrow" && (
            <SortHeader
              label="Subnet"
              sortKey="subnet"
              sort={sort}
              onSort={onSort}
            />
          )}
          {wide && <th>Gateway</th>}
          {wide && (
            <SortHeader
              label="Created"
              sortKey="created"
              sort={sort}
              onSort={onSort}
              firstDir="desc"
            />
          )}
          <SortHeader
            label="Containers"
            sortKey="containers"
            sort={sort}
            onSort={onSort}
            firstDir="desc"
          />
          <th className="table__menu-col">Actions</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((n) => {
          const created = isoToSeconds(n.created);
          return (
            <tr
              key={n.id}
              className={inspect.id === n.id ? "table__row--selected" : ""}
            >
              <td>
                <div
                  className="cell-title truncate truncate--name"
                  title={n.name}
                >
                  {n.name}
                </div>
                <div className="cell-meta">
                  <Mono muted title={n.id}>
                    {shortId(n.id)}
                  </Mono>
                  {n.builtIn && <span className="inspect-tag">built-in</span>}
                  {n.internal && <span className="inspect-tag">internal</span>}
                </div>
              </td>
              {level !== "narrow" && <td className="nowrap">{n.driver}</td>}
              {wide && <td className="nowrap muted">{n.scope}</td>}
              {level !== "narrow" && <td>{list(n.subnets)}</td>}
              {wide && <td>{list(n.gateways)}</td>}
              {wide && (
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
              <td>
                <Users
                  list={n.containers}
                  empty="No containers"
                  detail={(c) => c.ip}
                />
              </td>
              <td className="table__menu-col">
                <div className="row-actions">
                  <IconButton
                    icon="info"
                    label="Inspect"
                    pressed={inspect.id === n.id}
                    onClick={() => inspect.toggle(n.id)}
                  />
                  <RowMenu
                    label={`Actions for ${n.name}`}
                    items={menuItems(n)}
                    busy={busy.has(n.id)}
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
