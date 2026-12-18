import { useState } from "react";
import {
  EmptyState,
  ErrorBanner,
  SegmentedControl,
  Select,
} from "../components/molecules";
import { Badge, Mono, StatusDot } from "../components/atoms";
import { PageTemplate } from "../components/templates";
import { matches } from "../hooks/useSort";
import { timeAgo } from "../utils/format";

const KINDS = [
  { value: "all", label: "All" },
  { value: "container", label: "Containers" },
  { value: "image", label: "Images" },
  { value: "volume", label: "Volumes" },
  { value: "network", label: "Networks" },
];

/** What happened, in words, and how it should look. */
function describe(e) {
  const exit = e.exitCode;
  switch (e.action) {
    case "create":
      return ["created", "info"];
    case "start":
      return ["started", "success"];
    case "restart":
      return ["restarted", "success"];
    case "unpause":
      return ["resumed", "success"];
    case "stop":
      return ["stopped", "neutral"];
    case "pause":
      return ["paused", "warning"];
    case "kill":
      return ["killed", "neutral"];
    case "die":
      return exit && exit !== "0"
        ? [`exited (code ${exit})`, "danger"]
        : ["exited", "neutral"];
    case "oom":
      return ["out of memory", "danger"];
    case "destroy":
    case "delete":
    case "remove":
      return ["removed", "danger"];
    case "rename":
      return ["renamed", "info"];
    case "health_status":
      return [
        `health: ${e.detail ?? "?"}`,
        e.detail === "healthy"
          ? "success"
          : e.detail === "unhealthy"
            ? "danger"
            : "warning",
      ];
    case "pull":
      return ["pulled", "info"];
    case "tag":
      return ["tagged", "info"];
    case "untag":
      return ["untagged", "neutral"];
    case "connect":
      return ["connected", "neutral"];
    case "disconnect":
      return ["disconnected", "neutral"];
    case "mount":
      return ["mounted", "neutral"];
    case "unmount":
      return ["unmounted", "neutral"];
    case "exec_create":
      return ["exec created", "neutral"];
    case "exec_start":
      return ["exec started", "neutral"];
    case "exec_die":
      return ["exec ended", "neutral"];
    case "top":
      return ["processes listed", "neutral"];
    default:
      return [e.action.replace(/_/g, " "), "neutral"];
  }
}

/** "Today", "Yesterday" or the date. */
function dayLabel(ms) {
  const d = new Date(ms);
  const today = new Date();
  const yesterday = new Date();
  yesterday.setDate(today.getDate() - 1);
  if (d.toDateString() === today.toDateString()) return "Today";
  if (d.toDateString() === yesterday.toDateString()) return "Yesterday";
  return d.toLocaleDateString(undefined, {
    weekday: "short",
    month: "short",
    day: "numeric",
  });
}

/**
 * A live log of what happens in Docker: containers created, started,
 * stopped, removed; images pulled and deleted; volumes and networks.
 * `activity` = { events, status, error, clear } from useDockerEvents.
 * `open(kind, id)` shows an object's details, when it still exists.
 */
export default function ActivityPage({
  activity,
  open,
  search = "",
  onClearSearch,
}) {
  const { events, status, error, clear } = activity;
  const [kind, setKind] = useState("all");
  const [project, setProject] = useState("all");
  const [background, setBackground] = useState(false);

  const projects = [
    ...new Set(events.map((e) => e.project).filter(Boolean)),
  ].sort();
  const shown = events.filter(
    (e) =>
      (background || !e.background) &&
      (kind === "all" || e.kind === kind) &&
      (project === "all" || e.project === project) &&
      matches(search, [
        e.name,
        e.kind,
        describe(e)[0],
        e.project,
        e.image,
        e.container,
        e.detail,
        e.objectId.slice(0, 12),
      ]),
  );
  const hidden = events.filter((e) => e.background).length;

  const toolbar = (
    <div className="activity-toolbar">
      <SegmentedControl
        label="Kind of object"
        options={KINDS}
        value={kind}
        onChange={setKind}
      />
      {projects.length > 0 && (
        <Select
          label="Compose project"
          value={project}
          onChange={setProject}
          options={[
            { value: "all", label: "All projects" },
            ...projects.map((p) => ({ value: p, label: p })),
          ]}
        />
      )}
      <label
        className="activity-toolbar__check"
        title="Shells, process lists, mounts and other events that come with everyday work"
      >
        <input
          type="checkbox"
          checked={background}
          onChange={(e) => setBackground(e.target.checked)}
        />
        Background events
        {hidden > 0 && <span className="muted"> ({hidden})</span>}
      </label>
      <span className="activity-toolbar__spacer" />
      <span className="activity-toolbar__status small muted">
        <StatusDot tone={status === "live" ? "success" : "warning"} />
        {status === "live"
          ? "Live"
          : status === "lost"
            ? "Reconnecting…"
            : "Connecting…"}
      </span>
      <button
        type="button"
        className="link-button"
        onClick={clear}
        disabled={events.length === 0}
      >
        Clear
      </button>
    </div>
  );

  let content;
  if (shown.length === 0) {
    const filtered =
      search.trim() || kind !== "all" || project !== "all" || events.length;
    content = (
      <EmptyState
        title={
          events.length === 0
            ? status === "connecting"
              ? "Connecting to Docker…"
              : "No activity yet"
            : "Nothing matches these filters"
        }
        hint={
          events.length === 0 ? (
            "Start, stop or create something and it shows up here."
          ) : filtered ? (
            <button
              type="button"
              className="link-button"
              onClick={() => {
                setKind("all");
                setProject("all");
                setBackground(true);
                onClearSearch?.();
              }}
            >
              Show everything
            </button>
          ) : null
        }
      />
    );
  } else {
    let lastDay = null;
    const rows = [];
    for (const e of shown) {
      const day = dayLabel(e.time);
      if (day !== lastDay) {
        lastDay = day;
        rows.push(
          <tr key={`day-${day}`} className="activity-day">
            <td colSpan={4}>{day}</td>
          </tr>,
        );
      }
      const [words, tone] = describe(e);
      const id = e.kind === "volume" ? e.name : e.objectId;
      const canOpen = open && e.action !== "destroy" && open.exists(e.kind, id);
      rows.push(
        <tr key={e.id} className={e.background ? "activity-row--quiet" : ""}>
          <td
            className="nowrap muted"
            title={`${new Date(e.time).toLocaleString()} · ${timeAgo(e.time / 1000)}`}
          >
            <Mono muted>
              {new Date(e.time).toLocaleTimeString(undefined, {
                hour12: false,
              })}
            </Mono>
          </td>
          <td className="nowrap">
            <Badge tone={tone}>{words}</Badge>
          </td>
          <td>
            <div className="cell-meta activity-object">
              <span className="inspect-tag">{e.kind}</span>
              {canOpen ? (
                <button
                  type="button"
                  className="activity-object__name activity-object__name--link"
                  title="Show details"
                  onClick={() => open.show(e.kind, id)}
                >
                  {e.name}
                </button>
              ) : (
                <span className="activity-object__name">{e.name}</span>
              )}
              {e.project && (
                <span className="inspect-tag" title="Compose project">
                  {e.project}
                </span>
              )}
            </div>
          </td>
          <td className="muted small">
            <div className="activity-detail">
              {e.container && <span>container {e.container}</span>}
              {e.image && e.kind === "container" && (
                <Mono muted>{e.image}</Mono>
              )}
              {e.detail && e.action !== "health_status" && (
                <Mono muted title={e.detail}>
                  {e.detail}
                </Mono>
              )}
            </div>
          </td>
        </tr>,
      );
    }
    content = (
      <table className="table activity-table">
        <tbody>{rows}</tbody>
      </table>
    );
  }

  return (
    <PageTemplate
      banner={<ErrorBanner message={status === "lost" ? error : null} />}
    >
      {toolbar}
      {content}
    </PageTemplate>
  );
}
