import { useRef, useState } from "react";
import { useFitLevel } from "../../hooks/useFitLevel";
import { sortRows, useSort } from "../../hooks/useSort";
import * as api from "../../api/docker";
import { formatBytes, shortId, timeAgo } from "../../utils/format";
import { IconButton, Mono } from "../atoms";
import { ContainerStateBadge, RowMenu, SortHeader } from "../molecules";

/**
 * `docker ps` as a table that fits its width: every field in its own column
 * when there's room, related columns merged and long text cut short ("…",
 * full text on hover) as it gets narrower. Shell has its own button (it's used the most); the
 * other actions (inspect, processes, start/stop/restart/remove) live in a "⋯" menu.
 * `dock` comes from useDock(). `inspect` = { id, toggle(id), narrow } for the
 * details panel on the right; while it's open (`narrow`) the Size and Network
 * columns are left out to make room, and the ports move under the name.
 */
export default function ContainerTable({ containers, sizes, dock, inspect, onChanged, onError }) {
  const [sort, onSort] = useSort();
  const sizeOf = (c) => sizes?.[c.id];
  const rows = sortRows(
    containers,
    {
      name: (c) => c.name,
      image: (c) => c.image,
      // Running first when A→Z, then paused, …, then stopped ones.
      state: (c) => `${STATE_ORDER.indexOf(c.state) + 1 || 9}${c.name}`,
      created: (c) => c.created,
      size: (c) => sizeOf(c)?.rw,
    },
    sort,
  );
  // Containers with an action in flight: their menu button shows a spinner.
  const [busy, setBusy] = useState(() => new Set());

  const run = (id, fn) => async () => {
    setBusy((s) => new Set(s).add(id));
    try {
      await fn();
      await onChanged();
    } catch (e) {
      onError(String(e));
    } finally {
      setBusy((s) => {
        const next = new Set(s);
        next.delete(id);
        return next;
      });
    }
  };

  const menuItems = (c) => {
    const running = c.state === "running";
    const procShowing = dock.isShowing("processes", c.id);
    const items = [
      {
        key: "inspect",
        icon: "info",
        label: inspect.id === c.id ? "Close details" : "Inspect",
        checked: inspect.id === c.id,
        onSelect: () => inspect.toggle(c.id),
      },
    ];
    if (running) {
      items.push(
        {
          key: "processes",
          icon: "processes",
          label: procShowing ? "Minimize processes" : "Processes",
          checked: procShowing,
          onSelect: () => dock.toggle("processes", c),
        },
        { key: "d1", divider: true },
        { key: "restart", icon: "restart", label: "Restart", onSelect: run(c.id, () => api.restartContainer(c.id)) },
        { key: "stop", icon: "stop", label: "Stop", danger: true, onSelect: run(c.id, () => api.stopContainer(c.id)) },
      );
    } else {
      items.push(
        { key: "d1", divider: true },
        { key: "start", icon: "play", label: "Start", onSelect: run(c.id, () => api.startContainer(c.id)) },
        {
          key: "remove",
          icon: "trash",
          label: "Remove",
          danger: true,
          confirm: true,
          onSelect: run(c.id, () => api.removeContainer(c.id)),
        },
      );
    }
    return items;
  };

  const tableRef = useRef(null);
  const fitted = useFitLevel(tableRef, LEVELS, containers);
  // Each step down merges related columns, then drops the extras:
  //   xl     Name · ID · Image · Command · State · Status · Created · Size · Network · IP · Ports
  //   wide   Name+ID · Image · State · Status · Created · Size · Network · IP · Ports
  //   medium Name+ID · Image · State+Status · Size · Network+IP · Ports
  //   narrow Name+ID+Ports · Image · State+Status      (also while inspecting)
  // Name, Image, State, Created and Size sort when their header is clicked.
  const level = inspect.narrow ? "narrow" : fitted;
  const split = level === "xl" || level === "wide";
  const xl = level === "xl";
  const showNet = level !== "narrow";

  return (
    <table className={`table table--${level}`} ref={tableRef}>
      <thead>
        <tr>
          <SortHeader label="Name" sortKey="name" sort={sort} onSort={onSort} />
          {xl && <th>ID</th>}
          <SortHeader label="Image" sortKey="image" sort={sort} onSort={onSort} />
          {xl && <th>Command</th>}
          <SortHeader label={split ? "State" : "Status"} sortKey="state" sort={sort} onSort={onSort} />
          {split && <th>Status</th>}
          {split && <SortHeader label="Created" sortKey="created" sort={sort} onSort={onSort} firstDir="desc" />}
          {showNet && <SortHeader label="Size" sortKey="size" sort={sort} onSort={onSort} firstDir="desc" />}
          {showNet && <th>Network</th>}
          {split && <th>IP</th>}
          {showNet && <th>Ports</th>}
          <th className="table__menu-col">Actions</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((c) => (
          <tr
            key={c.id}
            className={
              inspect.id === c.id || (dock.active?.containerId === c.id && dock.expanded)
                ? "table__row--selected"
                : ""
            }
          >
            <td>
              <div className="cell-title truncate truncate--name" title={c.name}>
                {c.name}
              </div>
              {!xl && (
                <Mono muted title={c.id}>
                  {shortId(c.id)}
                </Mono>
              )}
              {!showNet && c.ports.length > 0 && (
                <code className="mono truncate truncate--name" title={`Ports: ${c.ports.join(", ")}`}>
                  {c.ports.join(", ")}
                </code>
              )}
            </td>
            {xl && (
              <td>
                <Mono muted title={c.id}>
                  {shortId(c.id)}
                </Mono>
              </td>
            )}
            <td>
              <code className="mono truncate truncate--image" title={c.image}>
                {c.image}
              </code>
            </td>
            {xl && (
              <td>
                <code className="mono mono--muted truncate truncate--command" title={c.command}>
                  {c.command}
                </code>
              </td>
            )}
            <td>
              {split ? (
                <ContainerStateBadge state={c.state} />
              ) : (
                <div className="cell-stack">
                  <ContainerStateBadge state={c.state} />
                  <span className="muted small truncate truncate--status" title={c.status}>
                    {c.status}
                  </span>
                </div>
              )}
            </td>
            {split && <td className="muted nowrap">{c.status}</td>}
            {split && (
              <td className="muted nowrap" title={new Date(c.created * 1000).toLocaleString()}>
                {timeAgo(c.created)}
              </td>
            )}
            {showNet && (
              <td className="nowrap" title={sizeOf(c) ? `${formatBytes(sizeOf(c).rootFs)} including the image` : undefined}>
                {sizeOf(c) ? formatBytes(sizeOf(c).rw) : <span className="muted small">Measuring…</span>}
              </td>
            )}
            {showNet && (
              <td>
                <List
                  items={c.networks}
                  empty="No network"
                  render={(n) =>
                    split ? (
                      <span className="network__name truncate" title={n.name}>
                        {n.name}
                      </span>
                    ) : (
                      <div className="network">
                        <span className="network__name truncate" title={n.name}>
                          {n.name}
                        </span>
                        {n.ip && <Mono muted>{n.ip}</Mono>}
                      </div>
                    )
                  }
                  keyOf={(n) => n.name}
                />
              </td>
            )}
            {split && (
              <td>
                <List
                  items={c.networks}
                  empty="No IP"
                  render={(n) => (n.ip ? <Mono>{n.ip}</Mono> : <span className="muted small">No IP</span>)}
                  keyOf={(n) => n.name}
                />
              </td>
            )}
            {showNet && (
              <td>
                <List items={c.ports} empty="Not published" render={(p) => <Mono>{p}</Mono>} keyOf={(p) => p} />
              </td>
            )}
            <td className="table__menu-col">
              <div className="row-actions">
                {c.state === "running" ? (
                  <ShellButton container={c} dock={dock} />
                ) : (
                  <span className="row-actions__spacer" aria-hidden="true" />
                )}
                <RowMenu label={`Actions for ${c.name}`} items={menuItems(c)} busy={busy.has(c.id)} />
              </div>
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

/** One line per item, or the `empty` text when there are none. */
function List({ items, render, keyOf, empty }) {
  if (items.length === 0) return <span className="muted small">{empty}</span>;
  return (
    <div className="cell-list">
      {items.map((item) => (
        <div key={keyOf(item)}>{render(item)}</div>
      ))}
    </div>
  );
}

const LEVELS = ["xl", "wide", "medium", "narrow"];
const STATE_ORDER = ["running", "restarting", "paused", "created", "exited", "dead"];

/** Opens the container's shell tab in the dock, or minimizes it if showing. */
function ShellButton({ container: c, dock }) {
  const hasShell = dock.tabs.some((t) => t.kind === "shell" && t.containerId === c.id);
  const showing = dock.isShowing("shell", c.id);
  const allowed = dock.canOpenShell || hasShell;
  return (
    <IconButton
      icon="terminal"
      pressed={showing}
      disabled={!allowed}
      label={showing ? "Minimize shell" : allowed ? "Shell" : "Shell (4 already open)"}
      onClick={() => dock.toggle("shell", c)}
    />
  );
}
