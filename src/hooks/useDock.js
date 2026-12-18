import { useCallback, useMemo, useState } from "react";
import { withViewTransition } from "../utils/viewTransition";

export const MAX_SHELLS = 4;

let nextId = 1;

/**
 * State of the bottom dock (IntelliJ-style tool window): its tabs (shells and
 * process lists), which tab is in front, and whether the dock is minimized
 * (tab bar only), normal or maximized.
 */
export function useDock() {
  const [tabs, setTabs] = useState([]);
  const [activeId, setActiveId] = useState(null);
  const [mode, setMode] = useState("normal"); // "min" | "normal" | "max"
  const [notice, setNotice] = useState(null);

  const shellCount = tabs.filter((t) => t.kind === "shell").length;
  const active = tabs.find((t) => t.id === activeId) ?? null;
  const expanded = tabs.length > 0 && mode !== "min";

  const show = useCallback((id) => {
    setActiveId(id);
    setMode((m) => (m === "min" ? "normal" : m));
  }, []);

  const add = useCallback(
    (kind, container) => {
      if (kind === "shell" && shellCount >= MAX_SHELLS) {
        setNotice(`Up to ${MAX_SHELLS} shells can be open. Close one first.`);
        return;
      }
      const n =
        tabs.filter((t) => t.kind === kind && t.containerId === container.id).length + 1;
      const tab = {
        id: nextId++,
        kind,
        containerId: container.id,
        containerName: container.name,
        n,
        exited: false,
      };
      setTabs((prev) => [...prev, tab]);
      setNotice(null);
      show(tab.id);
    },
    [tabs, shellCount, show],
  );

  /**
   * The row buttons: open a tab for the container if there is none, minimize
   * the dock if that tab is already in front, otherwise bring it to the front.
   */
  const toggle = useCallback(
    (kind, container) => {
      const mine = tabs.filter((t) => t.kind === kind && t.containerId === container.id);
      if (mine.length === 0) return add(kind, container);
      const current = mine.find((t) => t.id === activeId);
      if (current && mode !== "min") return setMode("min");
      show((current ?? mine[mine.length - 1]).id);
    },
    [tabs, activeId, mode, add, show],
  );

  const close = useCallback(
    (id) => {
      const i = tabs.findIndex((t) => t.id === id);
      const rest = tabs.filter((t) => t.id !== id);
      setTabs(rest);
      if (id === activeId) {
        // Like an editor: focus the neighbour of the closed tab.
        setActiveId(rest[Math.min(i, rest.length - 1)]?.id ?? null);
      }
      if (rest.length === 0) setMode("normal");
      setNotice(null);
    },
    [tabs, activeId],
  );

  const markExited = useCallback((id) => {
    setTabs((prev) => prev.map((t) => (t.id === id ? { ...t, exited: true } : t)));
  }, []);

  /** Is this container's tab of `kind` the one showing right now? */
  const isShowing = useCallback(
    (kind, containerId) =>
      expanded && active?.kind === kind && active.containerId === containerId,
    [expanded, active],
  );

  return useMemo(
    () => ({
      tabs,
      activeId,
      active,
      mode,
      expanded,
      notice,
      shellCount,
      canOpenShell: shellCount < MAX_SHELLS,
      // Everything that changes the layout animates as a View Transition.
      setMode: (m) => withViewTransition(() => setMode(m)),
      setModeNow: setMode, // while dragging the edge: no animation
      activate: (id) => withViewTransition(() => show(id)),
      add: (kind, container) => withViewTransition(() => add(kind, container)),
      toggle: (kind, container) => withViewTransition(() => toggle(kind, container)),
      close: (id) => withViewTransition(() => close(id)),
      markExited,
      isShowing,
      dismissNotice: () => setNotice(null),
    }),
    [tabs, activeId, active, mode, expanded, notice, shellCount, show, add, toggle, close, markExited, isShowing],
  );
}
