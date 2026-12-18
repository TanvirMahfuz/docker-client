import { useRef, useState } from "react";
import * as api from "../../api/docker";
import { useFitLevel } from "../../hooks/useFitLevel";
import { sortRows, useSort } from "../../hooks/useSort";
import { formatBytes, shortId, timeAgo } from "../../utils/format";
import { IconButton, Mono } from "../atoms";
import { RowMenu, SortHeader } from "../molecules";

const LEVELS = ["wide", "medium", "narrow"];

/** "ghcr.io:443/org/app:1.2" -> ["ghcr.io:443/org/app", "1.2"] (a registry port is not a tag). */
function splitTag(ref) {
  const i = ref.lastIndexOf(":");
  return i > ref.lastIndexOf("/")
    ? [ref.slice(0, i), ref.slice(i + 1)]
    : [ref, "latest"];
}

/**
 * `docker images` as a table that fits its width, like the containers table:
 *   wide   Repository · Tag · ID · Created · Size · In use
 *   medium Image (repo:tag + ID) · Created · Size
 *   narrow Image (repo:tag + ID) · Size            (also while a panel is open)
 * Each row has a Run button (opens the run form in the side bar) and a "⋯"
 * menu. `run` = { image, open(img), narrow }; `inspect` = { id, toggle(id) }
 * opens the image's details in the side bar. Click a header to sort by it.
 */
export default function ImageTable({
  images,
  run,
  inspect,
  onChanged,
  onError,
}) {
  const tableRef = useRef(null);
  const fitted = useFitLevel(tableRef, LEVELS, images);
  const level = run.narrow ? "narrow" : fitted;
  const isOpen = (img) => run.image?.id === img.id || inspect.id === img.id;
  const wide = level === "wide";
  const [busy, setBusy] = useState(() => new Set());
  const [sort, onSort] = useSort();
  // Untagged images have no name or tag, so they sort last.
  const rows = sortRows(
    images,
    {
      name: (img) => img.tags[0] ?? null,
      tag: (img) => (img.tags[0] ? splitTag(img.tags[0])[1] : null),
      created: (img) => img.created,
      size: (img) => img.size,
      used: (img) => img.containers,
    },
    sort,
  );

  const remove = (img) => async () => {
    setBusy((s) => new Set(s).add(img.id));
    try {
      await api.removeImage(img.id);
      await onChanged();
    } catch (e) {
      onError(String(e));
    } finally {
      setBusy((s) => {
        const next = new Set(s);
        next.delete(img.id);
        return next;
      });
    }
  };

  const menuItems = (img) => [
    {
      key: "inspect",
      icon: "info",
      label: "Inspect",
      onSelect: () => inspect.toggle(img.id),
    },
    {
      key: "run",
      icon: "play",
      label: "Run container…",
      onSelect: () => run.open(img),
    },
    {
      key: "copy",
      icon: "copy",
      label: "Copy image ID",
      onSelect: () =>
        navigator.clipboard?.writeText(img.id.replace(/^sha256:/, "")),
    },
    { key: "d1", divider: true },
    {
      key: "remove",
      icon: "trash",
      label: "Remove",
      danger: true,
      confirm: true,
      onSelect: remove(img),
    },
  ];

  return (
    <table className={`table table--${level}`} ref={tableRef}>
      <thead>
        <tr>
          <SortHeader
            label={wide ? "Repository" : "Image"}
            sortKey="name"
            sort={sort}
            onSort={onSort}
          />
          {wide && (
            <SortHeader label="Tag" sortKey="tag" sort={sort} onSort={onSort} />
          )}
          {wide && <th>ID</th>}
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
          {wide && (
            <SortHeader
              label="In use"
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
        {rows.map((img) => {
          const refs = img.tags.map(splitTag);
          return (
            <tr
              key={img.id}
              className={isOpen(img) ? "table__row--selected" : ""}
            >
              <td>
                {refs.length === 0 ? (
                  <div className="cell-title muted">Untagged</div>
                ) : (
                  refs.map(([repo, tag]) => (
                    <div
                      key={`${repo}:${tag}`}
                      className="cell-title truncate truncate--image-ref"
                      title={`${repo}:${tag}`}
                    >
                      {repo}
                      {!wide && <span className="muted">:{tag}</span>}
                    </div>
                  ))
                )}
                {!wide && (
                  <Mono muted title={img.id}>
                    {shortId(img.id)}
                  </Mono>
                )}
              </td>
              {wide && (
                <td>
                  {refs.length === 0 ? (
                    <span className="muted small">No tag</span>
                  ) : (
                    <div className="cell-list">
                      {refs.map(([repo, tag]) => (
                        <code
                          key={`${repo}:${tag}`}
                          className="mono truncate"
                          title={tag}
                        >
                          {tag}
                        </code>
                      ))}
                    </div>
                  )}
                </td>
              )}
              {wide && (
                <td>
                  <Mono muted title={img.id}>
                    {shortId(img.id)}
                  </Mono>
                </td>
              )}
              {level !== "narrow" && (
                <td
                  className="muted nowrap"
                  title={new Date(img.created * 1000).toLocaleString()}
                >
                  {timeAgo(img.created)}
                </td>
              )}
              <td className="nowrap">{formatBytes(img.size)}</td>
              {wide && (
                <td className="nowrap">
                  {img.containers > 0 ? (
                    `${img.containers} container${img.containers === 1 ? "" : "s"}`
                  ) : (
                    <span className="muted small">Unused</span>
                  )}
                </td>
              )}
              <td className="table__menu-col">
                <div className="row-actions">
                  <IconButton
                    icon="info"
                    label="Inspect"
                    pressed={inspect.id === img.id}
                    onClick={() => inspect.toggle(img.id)}
                  />
                  <IconButton
                    icon="play"
                    label="Run container"
                    pressed={run.image?.id === img.id}
                    onClick={() => run.open(img)}
                  />
                  <RowMenu
                    label={`Actions for ${img.tags[0] ?? shortId(img.id)}`}
                    items={menuItems(img)}
                    busy={busy.has(img.id)}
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
