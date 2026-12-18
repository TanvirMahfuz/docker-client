import { useEffect, useRef, useState } from "react";
import * as api from "../../api/docker";
import { shortId } from "../../utils/format";
import { Icon, IconButton, Mono, Spinner } from "../atoms";
import { SegmentedControl, Select } from "../molecules";

const NAME_RE = /^[a-zA-Z0-9][a-zA-Z0-9_.-]*$/;
const SHELL_RE = /(^|\/)(ba|z|a|da)?sh$/;
const PROTOCOLS = [
  { value: "tcp", label: "tcp" },
  { value: "udp", label: "udp" },
];
const RESTART = [
  { value: "no", label: "No" },
  { value: "always", label: "Always" },
  { value: "unless-stopped", label: "Unless stopped" },
  { value: "on-failure", label: "On failure" },
];

let nextKey = 0;
const key = () => ++nextKey;

/**
 * `docker run` as a form: the content of the side bar on the right (see
 * SideDrawer). Prefilled from what the image declares (exposed ports, its
 * shell). `image` is the image row ({ id, tags }); `usedPorts` maps host ports
 * already published to the container using them, so they aren't prefilled;
 * `onStarted(id)` runs once the container is up.
 */
export default function RunPanel({ image, usedPorts = {}, onClose, onStarted }) {
  const ref = image.tags[0] ?? image.id;
  const [defaults, setDefaults] = useState(null);
  const [networks, setNetworks] = useState([]);
  const [form, setForm] = useState(() => emptyForm());
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState(null);
  const [touched, setTouched] = useState(false);
  const bodyRef = useRef(null);
  const usedRef = useRef(usedPorts);
  usedRef.current = usedPorts;
  // Exposed ports left unpublished-by-default because the host port is taken.
  const [taken, setTaken] = useState([]);

  // A new image: fresh form, prefilled from the image's own settings.
  useEffect(() => {
    let alive = true;
    setForm(emptyForm());
    setDefaults(null);
    setError(null);
    setTouched(false);
    setTaken([]);
    bodyRef.current?.scrollTo({ top: 0 });
    api
      .imageDefaults(image.id)
      .then((d) => {
        if (!alive) return;
        setDefaults(d);
        const command = [...d.entrypoint, ...d.cmd];
        const busy = [];
        // Same port on the host, unless another container has it.
        const ports = d.exposedPorts.map((p) => {
          const [port, protocol = "tcp"] = p.split("/");
          const user = usedRef.current[port];
          if (user) busy.push({ port, user });
          return { key: key(), hostPort: user ? "" : port, containerPort: port, protocol };
        });
        setForm((f) => ({
          ...f,
          ports,
          // An image that just starts a shell exits at once without a TTY.
          interactive: SHELL_RE.test(command[command.length - 1] ?? ""),
        }));
        setTaken(busy);
      })
      .catch(() => alive && setDefaults({ exposedPorts: [], env: [], cmd: [], entrypoint: [], volumes: [], workingDir: "" }));
    api.listNetworks().then((n) => alive && setNetworks(n)).catch(() => {});
    return () => {
      alive = false;
    };
  }, [image.id]);

  const set = (patch) => setForm((f) => ({ ...f, ...patch }));
  const setRow = (list, k, patch) => set({ [list]: form[list].map((r) => (r.key === k ? { ...r, ...patch } : r)) });
  const addRow = (list, row) => set({ [list]: [...form[list], { key: key(), ...row }] });
  const removeRow = (list, k) => set({ [list]: form[list].filter((r) => r.key !== k) });

  const problems = validate(form);
  const showProblem = (field) => touched && problems[field];

  async function submit(e) {
    e.preventDefault();
    setTouched(true);
    if (Object.keys(problems).length) return;
    setSubmitting(true);
    setError(null);
    try {
      const result = await api.runContainer(toSpec(ref, form));
      onStarted(result.id);
    } catch (err) {
      setError(String(err));
    } finally {
      setSubmitting(false);
    }
  }

  const defaultCommand = defaults ? [...defaults.entrypoint, ...defaults.cmd].join(" ") : "";

  return (
    <form className="run-form" onSubmit={submit} noValidate>
      <header className="drawer__header">
        <div className="drawer__title">
          <span className="drawer__eyebrow">Run container</span>
          <h2 title={ref}>{image.tags[0] ?? "Untagged image"}</h2>
          <div className="drawer__sub">
            <Mono muted title={image.id}>
              {shortId(image.id)}
            </Mono>
          </div>
        </div>
        <IconButton icon="close" label="Close" tooltipPlacement="bottom" tooltipAlign="end" onClick={onClose} />
      </header>

      <div className="drawer__body run-form__body" ref={bodyRef}>
        <section className="inspect-section">
          <h3>General</h3>
          <Field label="Name" hint="Optional; Docker picks one if empty" error={showProblem("name")}>
            <input
              className="input"
              value={form.name}
              placeholder="e.g. my-web"
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => set({ name: e.target.value })}
            />
          </Field>
          <Field label="Command" hint={defaultCommand ? "Leave empty for the image's default" : null}>
            <input
              className="input input--mono"
              value={form.command}
              placeholder={defaultCommand || "image default"}
              spellCheck={false}
              autoComplete="off"
              onChange={(e) => set({ command: e.target.value })}
            />
          </Field>
        </section>

        <section className="inspect-section">
          <h3>
            Ports <span className="inspect-section__count">{form.ports.length}</span>
          </h3>
          {form.ports.map((p) => (
            <div key={p.key} className="row-fields row-fields--ports">
              <input
                className="input input--mono"
                aria-label="Host port"
                placeholder="host"
                inputMode="numeric"
                value={p.hostPort}
                onChange={(e) => setRow("ports", p.key, { hostPort: e.target.value })}
              />
              <span className="row-fields__sep">→</span>
              <input
                className="input input--mono"
                aria-label="Container port"
                placeholder="container"
                inputMode="numeric"
                value={p.containerPort}
                onChange={(e) => setRow("ports", p.key, { containerPort: e.target.value })}
              />
              <SegmentedControl
                label="Protocol"
                options={PROTOCOLS}
                value={p.protocol}
                onChange={(protocol) => setRow("ports", p.key, { protocol })}
              />
              <RemoveRow onClick={() => removeRow("ports", p.key)} />
            </div>
          ))}
          {showProblem("ports") && <p className="field__error">{problems.ports}</p>}
          <AddRow onClick={() => addRow("ports", { hostPort: "", containerPort: "", protocol: "tcp" })}>Add port</AddRow>
          <p className="field__hint">
            Host port empty = any free port. {exposedHint(defaults)}
            {taken.map((t) => (
              <span key={t.port}>
                {" "}
                {t.port} is already used by {t.user}, so it's left for Docker to pick.
              </span>
            ))}
          </p>
        </section>

        <section className="inspect-section">
          <h3>
            Environment <span className="inspect-section__count">{form.env.length}</span>
          </h3>
          {form.env.map((v) => (
            <div key={v.key} className="row-fields row-fields--env">
              <input
                className="input input--mono"
                aria-label="Variable name"
                placeholder="KEY"
                spellCheck={false}
                value={v.name}
                onChange={(e) => setRow("env", v.key, { name: e.target.value })}
              />
              <span className="row-fields__sep">=</span>
              <input
                className="input input--mono"
                aria-label="Value"
                placeholder="value"
                spellCheck={false}
                value={v.value}
                onChange={(e) => setRow("env", v.key, { value: e.target.value })}
              />
              <RemoveRow onClick={() => removeRow("env", v.key)} />
            </div>
          ))}
          {showProblem("env") && <p className="field__error">{problems.env}</p>}
          <AddRow onClick={() => addRow("env", { name: "", value: "" })}>Add variable</AddRow>
          {defaults?.env.length > 0 && (
            <p className="field__hint">
              The image already sets {defaults.env.map((e) => e.split("=")[0]).join(", ")}.
            </p>
          )}
        </section>

        <section className="inspect-section">
          <h3>
            Volumes <span className="inspect-section__count">{form.volumes.length}</span>
          </h3>
          {form.volumes.map((v) => (
            <div key={v.key} className="row-fields row-fields--volumes">
              <input
                className="input input--mono"
                aria-label="Host path or volume name"
                placeholder="~/data or volume-name"
                spellCheck={false}
                value={v.source}
                onChange={(e) => setRow("volumes", v.key, { source: e.target.value })}
              />
              <span className="row-fields__sep">→</span>
              <input
                className="input input--mono"
                aria-label="Path in container"
                placeholder="/path/in/container"
                spellCheck={false}
                value={v.target}
                onChange={(e) => setRow("volumes", v.key, { target: e.target.value })}
              />
              <label className="check check--compact" title="Read-only">
                <input
                  type="checkbox"
                  checked={v.readOnly}
                  onChange={(e) => setRow("volumes", v.key, { readOnly: e.target.checked })}
                />
                ro
              </label>
              <RemoveRow onClick={() => removeRow("volumes", v.key)} />
            </div>
          ))}
          {showProblem("volumes") && <p className="field__error">{problems.volumes}</p>}
          <AddRow onClick={() => addRow("volumes", { source: "", target: "", readOnly: false })}>Add volume</AddRow>
          {defaults?.volumes.length > 0 && (
            <div className="field__hint">
              The image stores data in{" "}
              {defaults.volumes.map((path, i) => (
                <span key={path}>
                  {i > 0 && ", "}
                  <button
                    type="button"
                    className="link-button"
                    title="Mount a volume here"
                    onClick={() => addRow("volumes", { source: "", target: path, readOnly: false })}
                  >
                    {path}
                  </button>
                </span>
              ))}
              . Click one to mount it; otherwise Docker creates an anonymous volume.
            </div>
          )}
        </section>

        <section className="inspect-section">
          <h3>Network & restart</h3>
          <Field label="Network" group>
            <Select
              label="Network"
              value={form.network}
              onChange={(network) => set({ network })}
              options={[
                { value: "", label: "bridge", hint: "default" },
                ...networks
                  .filter((n) => n.name !== "bridge")
                  .map((n) => ({ value: n.name, label: n.name, hint: networkHint(n) })),
              ]}
            />
          </Field>
          <Field label="Restart" group error={showProblem("restart")}>
            <SegmentedControl
              label="Restart policy"
              options={RESTART}
              value={form.restart}
              onChange={(restart) => set({ restart })}
            />
          </Field>
        </section>

        <section className="inspect-section">
          <h3>Options</h3>
          <label className="check">
            <input type="checkbox" checked={form.interactive} onChange={(e) => set({ interactive: e.target.checked })} />
            <span>
              Interactive with a terminal <Mono muted>-it</Mono>
              <small>Keeps shell images (like ubuntu or alpine) running instead of exiting at once.</small>
            </span>
          </label>
          <label className="check">
            <input type="checkbox" checked={form.autoRemove} onChange={(e) => set({ autoRemove: e.target.checked })} />
            <span>
              Remove when it stops <Mono muted>--rm</Mono>
              <small>For throwaway containers. Can't be combined with a restart policy.</small>
            </span>
          </label>
        </section>
      </div>

      <footer className="run-form__footer">
        {error && <p className="drawer__error run-form__error">{error}</p>}
        <div className="run-form__actions">
          <button type="button" className="btn btn--md btn--ghost" onClick={onClose}>
            Cancel
          </button>
          <button type="submit" className="btn btn--md btn--primary glass-tint" disabled={submitting}>
            {submitting ? <Spinner /> : <Icon name="play" />}
            {submitting ? "Starting…" : "Create & start"}
          </button>
        </div>
      </footer>
    </form>
  );
}

/* ---------- Pieces ---------- */

/** A labelled control. `group`: the control is a set of buttons, so a plain
 *  <label> (which would click the first one) is not used. */
function Field({ label, hint, error, group = false, children }) {
  const Tag = group ? "div" : "label";
  return (
    <Tag className="field" role={group ? "group" : undefined} aria-label={group ? label : undefined}>
      <span className="field__label">{label}</span>
      {children}
      {error ? <span className="field__error">{error}</span> : hint && <span className="field__hint">{hint}</span>}
    </Tag>
  );
}

const AddRow = ({ onClick, children }) => (
  <button type="button" className="add-row" onClick={onClick}>
    <Icon name="plus" /> {children}
  </button>
);

const RemoveRow = ({ onClick }) => (
  <button type="button" className="remove-row" aria-label="Remove row" title="Remove" onClick={onClick}>
    <Icon name="close" />
  </button>
);

/* ---------- Form logic ---------- */

function emptyForm() {
  return {
    name: "",
    command: "",
    ports: [],
    env: [],
    volumes: [],
    network: "",
    restart: "no",
    autoRemove: false,
    interactive: false,
  };
}

const isPort = (v) => /^\d+$/.test(v) && +v >= 1 && +v <= 65535;

/** { field: message } for whatever would make `docker run` fail. */
function validate(f) {
  const problems = {};
  if (f.name && !NAME_RE.test(f.name)) {
    problems.name = "Letters, digits, _ . - only, starting with a letter or digit";
  }
  const ports = f.ports.filter((p) => p.hostPort || p.containerPort);
  if (ports.some((p) => !isPort(p.containerPort) || (p.hostPort && !isPort(p.hostPort)))) {
    problems.ports = "Ports are numbers from 1 to 65535 (container port required)";
  }
  if (f.env.some((v) => (v.name || v.value) && !/^[^=\s]+$/.test(v.name))) {
    problems.env = "Every variable needs a name without spaces or =";
  }
  const volumes = f.volumes.filter((v) => v.source || v.target);
  if (volumes.some((v) => !v.source.trim() || !v.target.trim().startsWith("/"))) {
    problems.volumes = "Each volume needs a source, and a container path starting with /";
  }
  if (f.autoRemove && f.restart !== "no") {
    problems.restart = "Turn off “Remove when it stops”, or choose No";
  }
  return problems;
}

function toSpec(image, f) {
  const cmd = splitCommand(f.command);
  return {
    image,
    name: f.name.trim() || null,
    cmd: cmd.length ? cmd : null,
    env: f.env.filter((v) => v.name).map((v) => `${v.name}=${v.value}`),
    ports: f.ports
      .filter((p) => p.containerPort)
      .map((p) => ({ hostPort: p.hostPort.trim(), containerPort: p.containerPort.trim(), protocol: p.protocol })),
    volumes: f.volumes
      .filter((v) => v.source || v.target)
      .map((v) => ({ source: v.source.trim(), target: v.target.trim(), readOnly: v.readOnly })),
    network: f.network || null,
    restart: f.restart,
    autoRemove: f.autoRemove,
    interactive: f.interactive,
  };
}

/** Splits a command line like a shell would: spaces, with '…' and "…" quoting. */
export function splitCommand(line) {
  const args = [];
  let cur = "";
  let quote = null;
  let has = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (quote) {
      if (ch === quote) quote = null;
      else if (ch === "\\" && quote === '"' && i + 1 < line.length) cur += line[++i];
      else cur += ch;
    } else if (ch === "'" || ch === '"') {
      quote = ch;
      has = true;
    } else if (ch === "\\" && i + 1 < line.length) {
      cur += line[++i];
      has = true;
    } else if (/\s/.test(ch)) {
      if (has || cur) args.push(cur);
      cur = "";
      has = false;
    } else {
      cur += ch;
    }
  }
  if (has || cur) args.push(cur);
  return args;
}

function exposedHint(d) {
  if (!d) return "";
  if (d.exposedPorts.length === 0) return "The image exposes no ports.";
  return `Prefilled from the image (${d.exposedPorts.join(", ")}).`;
}

function networkHint(n) {
  if (n.name === "host") return "shares the host's network";
  if (n.name === "none") return "no network";
  return n.driver && n.driver !== "bridge" ? n.driver : null;
}
