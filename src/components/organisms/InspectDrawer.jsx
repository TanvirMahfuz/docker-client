import { useEffect, useRef, useState } from "react";
import * as api from "../../api/docker";
import { formatBytes, shortId, timeAgo } from "../../utils/format";
import { IconButton, Mono, Skeleton } from "../atoms";
import { ContainerStateBadge, SegmentedControl } from "../molecules";

const REFRESH_MS = 5000;

/** What each kind of object loads, and how its header and sections look. */
const KINDS = {
  container: {
    load: (id) => api.inspectContainer(id),
    title: (d) => d.Name?.replace(/^\//, ""),
    sub: (d) => (
      <>
        <ContainerStateBadge state={d.State?.Status} />
        <Mono muted title={d.Id}>
          {shortId(d.Id)}
        </Mono>
      </>
    ),
    sections: (d) => containerSections(d),
  },
  image: {
    load: (id) => api.inspectImage(id),
    title: (d) => d.RepoTags?.[0] ?? shortId(d.Id),
    sub: (d) => (
      <>
        <span className="inspect-tag">image</span>
        {d.Architecture && (
          <span className="inspect-tag">
            {[d.Os, d.Architecture, d.Variant].filter(Boolean).join("/")}
          </span>
        )}
        <Mono muted title={d.Id}>
          {shortId(d.Id)}
        </Mono>
      </>
    ),
    sections: (d) => imageSections(d),
  },
  volume: {
    load: (name) => api.inspectVolume(name),
    title: (d) =>
      d.Labels?.["com.docker.volume.anonymous"] != null
        ? shortId(d.Name)
        : d.Name,
    sub: (d) => (
      <>
        <span className="inspect-tag">volume</span>
        <span className="inspect-tag">{d.Driver}</span>
        {d.Labels?.["com.docker.volume.anonymous"] != null && (
          <span className="inspect-tag">anonymous</span>
        )}
      </>
    ),
    sections: (d, context) => volumeSections(d, context),
  },
  network: {
    load: (id) => api.inspectNetwork(id),
    title: (d) => d.Name,
    sub: (d) => (
      <>
        <span className="inspect-tag">network</span>
        <span className="inspect-tag">{d.Driver}</span>
        <Mono muted title={d.Id}>
          {shortId(d.Id)}
        </Mono>
      </>
    ),
    sections: (d) => networkSections(d),
  },
};

/**
 * `docker inspect` for one container, volume or network: the content of the
 * side bar on the right (see SideDrawer). Details are grouped into sections
 * (with a jump bar), or shown as the raw JSON.
 * `target` = { type: "container" | "volume" | "network", id } or null
 * (closed; the last one stays drawn while the panel slides out).
 * `context` = extra facts from the list that inspect doesn't give (a
 * volume's size and the containers using it).
 */
export default function InspectDrawer({ target, context, onClose }) {
  const open = Boolean(target);
  const key = target ? `${target.type}:${target.id}` : null;
  const [shown, setShown] = useState(null);
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [view, setView] = useState("details");
  const bodyRef = useRef(null);

  if (open && key !== shown?.key) {
    setShown({ ...target, key });
    setData(null);
    setError(null);
  }
  const kind = KINDS[shown?.type ?? "container"];

  // Fetch now and every few seconds while open (state, pid, health change).
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const load = () =>
      KINDS[target.type]
        .load(target.id)
        .then((d) => alive && (setData(d), setError(null)))
        .catch((e) => alive && setError(String(e)));
    load();
    const timer = setInterval(load, REFRESH_MS);
    return () => {
      alive = false;
      clearInterval(timer);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, key]);

  // Something new starts at the top.
  useEffect(() => {
    bodyRef.current?.scrollTo({ top: 0 });
  }, [shown?.key, view]);

  const sections = data ? kind.sections(data, context) : [];
  const name = (data && kind.title(data)) ?? "";

  return (
    <>
      <header className="drawer__header">
        <div className="drawer__title">
          <span className="drawer__eyebrow">Inspect</span>
          <h2>{name || (error ? "Unavailable" : "Loading…")}</h2>
          {data && <div className="drawer__sub">{kind.sub(data)}</div>}
        </div>
        <IconButton
          icon="close"
          label="Close"
          tooltipPlacement="bottom"
          tooltipAlign="end"
          onClick={onClose}
        />
      </header>

      <div className="drawer__toolbar">
        <SegmentedControl
          label="View"
          options={[
            { value: "details", label: "Details" },
            { value: "json", label: "JSON" },
          ]}
          value={view}
          onChange={setView}
        />
        {view === "details" ? (
          <nav className="drawer__jump" aria-label="Sections">
            {sections.map((s) => (
              <button
                key={s.id}
                type="button"
                className="drawer__chip"
                onClick={() =>
                  bodyRef.current
                    ?.querySelector(`#inspect-${s.id}`)
                    ?.scrollIntoView({ behavior: "smooth", block: "start" })
                }
              >
                {s.title}
              </button>
            ))}
          </nav>
        ) : (
          data && <CopyButton text={JSON.stringify(data, null, 2)} />
        )}
      </div>

      <div className="drawer__body" ref={bodyRef}>
        {error && !data && <p className="drawer__error">{error}</p>}
        {!data && !error && <DrawerSkeleton />}
        {data &&
          (view === "json" ? (
            <JsonView value={data} />
          ) : (
            sections.map((s) => (
              <section
                key={s.id}
                id={`inspect-${s.id}`}
                className="inspect-section"
              >
                <h3>
                  {s.title}
                  {s.count != null && (
                    <span className="inspect-section__count">{s.count}</span>
                  )}
                </h3>
                {s.content}
              </section>
            ))
          ))}
      </div>
    </>
  );
}

/* ---------- Sections ---------- */

function containerSections(d) {
  const state = d.State ?? {};
  const config = d.Config ?? {};
  const host = d.HostConfig ?? {};
  const net = d.NetworkSettings ?? {};
  const networks = Object.entries(net.Networks ?? {});
  const env = config.Env ?? [];
  const mounts = d.Mounts ?? [];
  const ports = Object.entries(net.Ports ?? {});
  const health = state.Health;

  return [
    {
      id: "overview",
      title: "Overview",
      content: (
        <KV
          rows={[
            ["Image", config.Image],
            [
              "Image ID",
              d.Image && <Mono title={d.Image}>{shortId(d.Image)}</Mono>,
            ],
            [
              "Command",
              [d.Path, ...(d.Args ?? [])].filter(Boolean).join(" "),
              "mono",
            ],
            ["Created", date(d.Created)],
            ["Platform", d.Platform],
            ["Storage driver", d.Driver],
            ["Restarts", d.RestartCount],
            ["Full ID", d.Id, "mono"],
          ]}
        />
      ),
    },
    {
      id: "state",
      title: "State",
      content: (
        <KV
          rows={[
            ["Status", state.Status],
            [
              "Health",
              health &&
                `${health.Status}${health.FailingStreak ? ` · ${health.FailingStreak} failing` : ""}`,
            ],
            ["PID", state.Pid || null, "mono"],
            ["Started", date(state.StartedAt)],
            ["Finished", date(state.FinishedAt)],
            ["Exit code", state.Running ? null : state.ExitCode, "mono"],
            ["OOM killed", state.OOMKilled ? "yes" : null],
            ["Paused", state.Paused ? "yes" : null],
            ["Error", state.Error],
          ]}
        />
      ),
    },
    {
      id: "network",
      title: "Network",
      count: networks.length,
      content: (
        <>
          <KV
            rows={[
              ["Mode", host.NetworkMode],
              ["Hostname", config.Hostname, "mono"],
              [
                "Ports",
                ports.length > 0 && (
                  <div className="stack">
                    {ports.map(([port, bindings]) => (
                      <Mono key={port}>{formatBinding(port, bindings)}</Mono>
                    ))}
                  </div>
                ),
              ],
            ]}
          />
          {networks.map(([netName, n]) => (
            <div key={netName} className="inspect-card">
              <div className="inspect-card__title">{netName}</div>
              <KV
                rows={[
                  [
                    "IP address",
                    n.IPAddress &&
                      `${n.IPAddress}${n.IPPrefixLen ? `/${n.IPPrefixLen}` : ""}`,
                    "mono",
                  ],
                  ["Gateway", n.Gateway, "mono"],
                  ["IPv6", n.GlobalIPv6Address, "mono"],
                  ["MAC", n.MacAddress, "mono"],
                  ["DNS names", unique(n.DNSNames).join(", "), "mono"],
                  ["Aliases", unique(n.Aliases).join(", "), "mono"],
                ]}
              />
            </div>
          ))}
        </>
      ),
    },
    {
      id: "mounts",
      title: "Mounts",
      count: mounts.length,
      content:
        mounts.length === 0 ? (
          <Empty>No mounts</Empty>
        ) : (
          mounts.map((m) => (
            <div key={m.Destination} className="inspect-card">
              <div className="inspect-card__title">
                <Mono>{m.Destination}</Mono>
                <span className="inspect-tag">{m.Type}</span>
                <span className="inspect-tag">
                  {m.RW ? "read-write" : "read-only"}
                </span>
              </div>
              <KV
                rows={[
                  ["Volume", m.Type === "volume" ? m.Name : null, "mono"],
                  ["Source", m.Source, "mono"],
                  ["Driver", m.Driver],
                ]}
              />
            </div>
          ))
        ),
    },
    {
      id: "env",
      title: "Environment",
      count: env.length,
      content:
        env.length === 0 ? <Empty>No variables</Empty> : <EnvList env={env} />,
    },
    {
      id: "config",
      title: "Config",
      content: (
        <KV
          rows={[
            ["Entrypoint", (config.Entrypoint ?? []).join(" "), "mono"],
            ["Cmd", (config.Cmd ?? []).join(" "), "mono"],
            ["Working dir", config.WorkingDir, "mono"],
            ["User", config.User, "mono"],
            ["TTY", config.Tty ? "yes" : "no"],
            [
              "Exposed",
              Object.keys(config.ExposedPorts ?? {}).join(", "),
              "mono",
            ],
            [
              "Stop timeout",
              config.StopTimeout != null && `${config.StopTimeout}s`,
            ],
          ]}
        />
      ),
    },
    {
      id: "resources",
      title: "Resources",
      content: (
        <KV
          rows={[
            ["Restart policy", restartPolicy(host.RestartPolicy)],
            [
              "Memory limit",
              host.Memory ? formatBytes(host.Memory) : "unlimited",
            ],
            [
              "CPU limit",
              host.NanoCpus ? `${host.NanoCpus / 1e9} CPUs` : "unlimited",
            ],
            ["CPU shares", host.CpuShares || null],
            ["PIDs limit", host.PidsLimit || null],
            ["Privileged", host.Privileged ? "yes" : "no"],
            ["Auto remove", host.AutoRemove ? "yes" : null],
            ["Cap add", (host.CapAdd ?? []).join(", "), "mono"],
            ["Cap drop", (host.CapDrop ?? []).join(", "), "mono"],
            ["Log driver", host.LogConfig?.Type],
          ]}
        />
      ),
    },
    labelsSection(config.Labels),
  ];
}

function imageSections(d) {
  const config = d.Config ?? {};
  const env = config.Env ?? [];
  const tags = d.RepoTags ?? [];
  const digests = d.RepoDigests ?? [];
  const layers = d.RootFS?.Layers ?? [];
  return [
    {
      id: "overview",
      title: "Overview",
      content: (
        <KV
          rows={[
            [
              "Tags",
              tags.length > 0 && (
                <div className="stack">
                  {tags.map((t) => (
                    <Mono key={t}>{t}</Mono>
                  ))}
                </div>
              ),
            ],
            ["Created", date(d.Created)],
            ["Size", d.Size != null ? formatBytes(d.Size) : null],
            [
              "Platform",
              [d.Os, d.Architecture, d.Variant].filter(Boolean).join("/"),
            ],
            ["Author", d.Author],
            ["Comment", d.Comment],
            ["Full ID", d.Id, "mono"],
            [
              "Digests",
              digests.length > 0 && (
                <div className="stack">
                  {digests.map((x) => (
                    <Mono key={x}>{x}</Mono>
                  ))}
                </div>
              ),
            ],
          ]}
        />
      ),
    },
    {
      id: "config",
      title: "Config",
      content: (
        <KV
          rows={[
            ["Entrypoint", (config.Entrypoint ?? []).join(" "), "mono"],
            ["Cmd", (config.Cmd ?? []).join(" "), "mono"],
            ["Working dir", config.WorkingDir, "mono"],
            ["User", config.User, "mono"],
            [
              "Exposed",
              Object.keys(config.ExposedPorts ?? {}).join(", "),
              "mono",
            ],
            ["Volumes", Object.keys(config.Volumes ?? {}).join(", "), "mono"],
            ["Stop signal", config.StopSignal, "mono"],
          ]}
        />
      ),
    },
    {
      id: "env",
      title: "Environment",
      count: env.length,
      content:
        env.length === 0 ? <Empty>No variables</Empty> : <EnvList env={env} />,
    },
    {
      id: "layers",
      title: "Layers",
      count: layers.length,
      content:
        layers.length === 0 ? (
          <Empty>No layers</Empty>
        ) : (
          <ol className="inspect-layers">
            {layers.map((l, i) => (
              <li key={`${l}-${i}`}>
                <Mono muted title={l}>
                  {shortId(l.replace(/^sha256:/, ""))}
                </Mono>
              </li>
            ))}
          </ol>
        ),
    },
    labelsSection(config.Labels),
  ];
}

function volumeSections(d, context) {
  const users = context?.usedBy ?? [];
  return [
    {
      id: "overview",
      title: "Overview",
      content: (
        <KV
          rows={[
            ["Name", d.Name, "mono"],
            ["Driver", d.Driver],
            ["Scope", d.Scope],
            ["Created", date(d.CreatedAt)],
            ["Size", context?.size >= 0 ? formatBytes(context.size) : null],
            ["Mountpoint", d.Mountpoint, "mono"],
            [
              "Kind",
              d.Labels?.["com.docker.volume.anonymous"] != null
                ? "Anonymous: made by Docker for an image's VOLUME or a bare -v /path"
                : "Named",
            ],
          ]}
        />
      ),
    },
    {
      id: "used",
      title: "Used by",
      count: users.length,
      content:
        users.length === 0 ? (
          <Empty>No container uses this volume</Empty>
        ) : (
          users.map((u) => (
            <div key={`${u.id}:${u.destination}`} className="inspect-card">
              <div className="inspect-card__title">
                {u.name}
                <span className="inspect-tag">
                  {u.running ? "running" : "stopped"}
                </span>
                <span className="inspect-tag">
                  {u.readOnly ? "read-only" : "read-write"}
                </span>
              </div>
              <KV
                rows={[
                  ["Mounted at", u.destination, "mono"],
                  [
                    "Container",
                    <Mono key="id" title={u.id}>
                      {shortId(u.id)}
                    </Mono>,
                  ],
                ]}
              />
            </div>
          ))
        ),
    },
    stackedSection("options", "Options", d.Options, "No driver options"),
    labelsSection(d.Labels),
  ];
}

function networkSections(d) {
  const ipam = d.IPAM ?? {};
  const pools = ipam.Config ?? [];
  const members = Object.entries(d.Containers ?? {}).sort(([, a], [, b]) =>
    (a.Name ?? "").localeCompare(b.Name ?? ""),
  );
  const yes = (v) => (v ? "yes" : "no");
  return [
    {
      id: "overview",
      title: "Overview",
      content: (
        <KV
          rows={[
            ["Driver", d.Driver],
            ["Scope", d.Scope],
            ["Created", date(d.Created)],
            [
              "Internal",
              `${yes(d.Internal)}${d.Internal ? " (no outside access)" : ""}`,
            ],
            ["Attachable", yes(d.Attachable)],
            ["IPv6", yes(d.EnableIPv6)],
            ["Ingress", d.Ingress ? "yes" : null],
            ["Full ID", d.Id, "mono"],
          ]}
        />
      ),
    },
    {
      id: "ipam",
      title: "Addresses",
      count: pools.length,
      content: (
        <>
          <KV rows={[["IPAM driver", ipam.Driver]]} />
          {pools.map((p, i) => (
            <div key={p.Subnet ?? i} className="inspect-card">
              <KV
                rows={[
                  ["Subnet", p.Subnet, "mono"],
                  ["Gateway", p.Gateway, "mono"],
                  ["IP range", p.IPRange, "mono"],
                ]}
              />
            </div>
          ))}
        </>
      ),
    },
    {
      id: "containers",
      title: "Containers",
      count: members.length,
      content:
        members.length === 0 ? (
          <Empty>No running container is connected</Empty>
        ) : (
          members.map(([id, m]) => (
            <div key={id} className="inspect-card">
              <div className="inspect-card__title">{m.Name}</div>
              <KV
                rows={[
                  ["IPv4", m.IPv4Address, "mono"],
                  ["IPv6", m.IPv6Address, "mono"],
                  ["MAC", m.MacAddress, "mono"],
                  [
                    "Container",
                    <Mono key="id" title={id}>
                      {shortId(id)}
                    </Mono>,
                  ],
                ]}
              />
            </div>
          ))
        ),
    },
    stackedSection("options", "Options", d.Options, "No driver options"),
    labelsSection(d.Labels),
  ];
}

const labelsSection = (labels) =>
  stackedSection("labels", "Labels", labels, "No labels");

/** Key/value pairs with long keys (labels, driver options): key above value. */
function stackedSection(id, title, map, emptyText) {
  const entries = Object.entries(map ?? {});
  return {
    id,
    title,
    count: entries.length,
    content:
      entries.length === 0 ? (
        <Empty>{emptyText}</Empty>
      ) : (
        <dl className="kv kv--stacked">
          {entries
            .sort(([a], [b]) => a.localeCompare(b))
            .map(([k, v]) => (
              <div key={k} className="kv__row">
                <dt className="mono">{k}</dt>
                <dd className="mono">
                  {v || <span className="muted">(empty)</span>}
                </dd>
              </div>
            ))}
        </dl>
      ),
  };
}

/* ---------- Pieces ---------- */

const isEmpty = (v) =>
  v == null || v === "" || v === false || (Array.isArray(v) && v.length === 0);

/** Label/value rows. rows: [label, value, "mono"?]; empty values are left out. */
function KV({ rows }) {
  const shown = rows.filter(([, v]) => !isEmpty(v));
  if (shown.length === 0) return <Empty>Nothing set</Empty>;
  return (
    <dl className="kv">
      {shown.map(([label, value, style]) => (
        <div key={label} className="kv__row">
          <dt>{label}</dt>
          <dd className={style === "mono" ? "mono" : undefined}>{value}</dd>
        </div>
      ))}
    </dl>
  );
}

const Empty = ({ children }) => (
  <p className="muted small inspect-empty">{children}</p>
);

// Values of these look secret: hidden until clicked.
const SECRET = /pass|secret|token|key|credential|auth|private/i;

function EnvList({ env }) {
  const [revealed, setRevealed] = useState(() => new Set());
  return (
    <dl className="kv kv--stacked">
      {env.map((entry) => {
        const i = entry.indexOf("=");
        const key = i < 0 ? entry : entry.slice(0, i);
        const value = i < 0 ? "" : entry.slice(i + 1);
        const hidden = SECRET.test(key) && value && !revealed.has(key);
        return (
          <div key={key} className="kv__row">
            <dt className="mono">{key}</dt>
            <dd className="mono">
              {hidden ? (
                <button
                  type="button"
                  className="secret"
                  onClick={() => setRevealed((s) => new Set(s).add(key))}
                >
                  ••••••••<span>show</span>
                </button>
              ) : (
                value || <span className="muted">(empty)</span>
              )}
            </dd>
          </div>
        );
      })}
    </dl>
  );
}

function CopyButton({ text }) {
  const [copied, setCopied] = useState(false);
  useEffect(() => {
    if (!copied) return;
    const t = setTimeout(() => setCopied(false), 1500);
    return () => clearTimeout(t);
  }, [copied]);
  return (
    <IconButton
      icon={copied ? "check" : "copy"}
      label={copied ? "Copied" : "Copy JSON"}
      showLabel
      onClick={() =>
        navigator.clipboard?.writeText(text).then(() => setCopied(true))
      }
    />
  );
}

/** Pretty-printed JSON with keys, strings, numbers and literals coloured. */
function JsonView({ value }) {
  const text = JSON.stringify(value, null, 2);
  const parts = [];
  const re =
    /("(?:\\.|[^"\\])*")(\s*:)?|\b(true|false|null)\b|(-?\d+(?:\.\d+)?(?:[eE][+-]?\d+)?)/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) parts.push(text.slice(last, m.index));
    const cls = m[1]
      ? m[2]
        ? "json-key"
        : "json-str"
      : m[3]
        ? "json-lit"
        : "json-num";
    parts.push(
      <span key={m.index} className={cls}>
        {m[1] ?? m[0]}
      </span>,
    );
    if (m[2]) parts.push(m[2]);
    last = re.lastIndex;
  }
  parts.push(text.slice(last));
  return <pre className="json-view">{parts}</pre>;
}

function DrawerSkeleton() {
  return (
    <div className="drawer__skeleton">
      {[0, 1, 2].map((s) => (
        <div key={s} className="inspect-section">
          <Skeleton width="30%" height={14} />
          {[0, 1, 2, 3].map((r) => (
            <div key={r} className="kv__row">
              <Skeleton width="70%" height={12} />
              <Skeleton width={`${50 + ((r * 17) % 40)}%`} height={12} />
            </div>
          ))}
        </div>
      ))}
    </div>
  );
}

/* ---------- Formatting ---------- */

function date(iso) {
  if (!iso || iso.startsWith("0001-")) return null; // Docker's "never"
  const t = Date.parse(iso);
  if (Number.isNaN(t)) return iso;
  return `${new Date(t).toLocaleString()} · ${timeAgo(t / 1000)}`;
}

const unique = (list) => [...new Set(list ?? [])];

function restartPolicy(p) {
  if (!p?.Name || p.Name === "no") return "no";
  return p.Name === "on-failure" && p.MaximumRetryCount
    ? `on-failure (max ${p.MaximumRetryCount})`
    : p.Name;
}

function formatBinding(port, bindings) {
  if (!bindings?.length) return `${port} (not published)`;
  const hostPorts = unique(bindings.map((b) => b.HostPort));
  return `${hostPorts.join(", ")} → ${port}`;
}
