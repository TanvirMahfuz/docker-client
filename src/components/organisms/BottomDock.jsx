import { useEffect, useRef, useState } from "react";
import { MAX_SHELLS } from "../../hooks/useDock";
import { Icon } from "../atoms";
import { DockTab } from "../molecules";
import ProcessTable from "./ProcessTable";
import Terminal from "./Terminal";

const BAR_HEIGHT = 38; // the tab bar: all that shows when minimized
const MIN_HEIGHT = 160;
const PAGE_MIN = 120; // keep this much of the page visible when resizing

/**
 * IntelliJ-style tool window at the bottom: shells and process lists as tabs.
 * Minimize leaves only the tab bar; maximize covers the page; drag the top
 * edge to resize. Tabs stay mounted while hidden, so shells keep running.
 */
export default function BottomDock({ dock }) {
  const ref = useRef(null);
  const [space, setSpace] = useState(0); // height of the area the dock lives in
  const [normalHeight, setNormalHeight] = useState(null);
  const [dragging, setDragging] = useState(false);
  const { tabs, activeId, mode } = dock;

  useEffect(() => {
    const parent = ref.current.parentElement;
    const ro = new ResizeObserver(([entry]) => setSpace(entry.contentRect.height));
    ro.observe(parent);
    return () => ro.disconnect();
  }, []);

  const clamp = (h) => Math.min(Math.max(h, MIN_HEIGHT), Math.max(space - PAGE_MIN, MIN_HEIGHT));
  const normal = clamp(normalHeight ?? space * 0.6);
  const height =
    tabs.length === 0 ? 0 : mode === "min" ? BAR_HEIGHT : mode === "max" ? space : normal;

  function startResize(e) {
    e.preventDefault();
    const startY = e.clientY;
    const startH = mode === "max" ? space : normal;
    setDragging(true);
    if (mode !== "normal") dock.setModeNow("normal");
    const move = (ev) => setNormalHeight(clamp(startH + (startY - ev.clientY)));
    const up = () => {
      setDragging(false);
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
    };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
  }

  const activeTab = tabs.find((t) => t.id === activeId);
  const canAddShell = activeTab?.kind === "shell" && dock.canOpenShell;

  return (
    <section
      ref={ref}
      className={`dock glass-popover dock--${mode} ${tabs.length ? "" : "dock--empty"} ${dragging ? "dock--dragging" : ""}`}
      style={{ height, viewTransitionName: "dock" }}
      aria-label="Shells and processes"
    >
      {mode !== "min" && <div className="dock__resize" onPointerDown={startResize} />}

      <div
        className="dock__bar"
        onDoubleClick={(e) =>
          e.target === e.currentTarget && dock.setMode(mode === "max" ? "normal" : "max")
        }
      >
        <div className="dock__tabs" role="tablist">
          {tabs.map((t) => (
            <DockTab
              key={t.id}
              icon={t.kind === "shell" ? "terminal" : "processes"}
              title={`${t.kind === "shell" ? "" : "Processes · "}${t.containerName}${t.n > 1 ? ` #${t.n}` : ""}${t.exited ? " (exited)" : ""}`}
              active={t.id === activeId}
              dimmed={t.exited}
              onSelect={() => dock.activate(t.id)}
              onClose={() => dock.close(t.id)}
            />
          ))}
          {activeTab?.kind === "shell" && (
            <button
              type="button"
              className="dock__icon-btn"
              disabled={!canAddShell}
              aria-label="New shell"
              data-tooltip={
                canAddShell
                  ? `New shell in ${activeTab.containerName}`
                  : `Up to ${MAX_SHELLS} shells`
              }
              onClick={() =>
                dock.add("shell", { id: activeTab.containerId, name: activeTab.containerName })
              }
            >
              <Icon name="plus" />
            </button>
          )}
        </div>

        {dock.notice && (
          <button type="button" className="dock__notice" onClick={dock.dismissNotice}>
            {dock.notice}
          </button>
        )}

        <div className="dock__controls">
          <span className="dock__count">
            {dock.shellCount}/{MAX_SHELLS} shells
          </span>
          {mode === "min" ? (
            <button type="button" className="dock__icon-btn" aria-label="Restore" data-tooltip="Restore" data-tooltip-align="end" onClick={() => dock.setMode("normal")}>
              <Icon name="restore" />
            </button>
          ) : (
            <button type="button" className="dock__icon-btn" aria-label="Minimize" data-tooltip="Minimize" data-tooltip-align="end" onClick={() => dock.setMode("min")}>
              <Icon name="minimize" />
            </button>
          )}
          <button
            type="button"
            className="dock__icon-btn"
            aria-label={mode === "max" ? "Restore" : "Maximize"}
            data-tooltip={mode === "max" ? "Restore" : "Maximize"}
            data-tooltip-align="end"
            onClick={() => dock.setMode(mode === "max" ? "normal" : "max")}
          >
            <Icon name={mode === "max" ? "restore" : "maximize"} />
          </button>
        </div>
      </div>

      <div className="dock__body">
        {tabs.map((t) => {
          const visible = t.id === activeId && mode !== "min";
          return (
            <div
              key={t.id}
              className={`dock__pane ${visible ? "dock__pane--visible" : ""}`}
              role="tabpanel"
              aria-hidden={!visible}
            >
              {t.kind === "shell" ? (
                <Terminal
                  containerId={t.containerId}
                  active={visible}
                  onExit={() => dock.markExited(t.id)}
                />
              ) : (
                <ProcessTable containerId={t.containerId} />
              )}
            </div>
          );
        })}
      </div>
    </section>
  );
}
