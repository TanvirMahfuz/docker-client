import { flushSync } from "react-dom";

// WebKitGTK (the webview on Linux) has the API, but these transitions can hang
// there: the dock stays invisible, or the whole window goes blank.
const BROKEN = /Linux/.test(navigator.userAgent);

const dockHeight = () => document.querySelector(".dock")?.getBoundingClientRect().height ?? 0;

/**
 * Apply a state update inside a View Transition: the layout changes at once,
 * and the browser animates between before/after snapshots on the GPU. Much
 * smoother in the webview than animating `height`, which re-lays out the
 * window and re-blurs the glass on every frame.
 *
 * Also records whether the dock grew or shrank (html[data-vt-dock]), so the
 * CSS can show one snapshot per box: glass is see-through, and stacking the
 * before and after snapshots would show both, like a double exposure.
 *
 * Falls back to an instant update on Linux, without support or with reduced motion.
 */
export function withViewTransition(update) {
  const reduced = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  if (BROKEN || !document.startViewTransition || reduced) {
    update();
    return;
  }
  const root = document.documentElement;
  const before = dockHeight();
  const transition = document.startViewTransition(() => {
    flushSync(update);
    const after = dockHeight();
    root.dataset.vtDock = after > before ? "grow" : after < before ? "shrink" : "same";
  });
  transition.finished.finally(() => delete root.dataset.vtDock);
}
