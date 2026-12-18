import { useLayoutEffect, useState } from "react";

/**
 * Picks the most detailed of `levels` (most first) at which the table fits
 * its box without scrolling sideways: start at the top and step down while
 * it overflows. Runs in layout effects, so the steps happen before anything
 * is painted.
 *
 * Re-fits only when the box's outer width changes or the rows' content does.
 * Both are compared by value, never by identity:
 *  - Width is the border box, which scrollbars don't change. Measuring the
 *    inner width made a loop: the widest level overflows, scrollbars appear,
 *    the box narrows, the fit restarts at the widest level, and so on, every
 *    frame. That kept the webview too busy to take clicks.
 *  - `content` is compared as JSON, so a freshly filtered or sorted array
 *    with the same rows doesn't restart the fit on every render.
 */
export function useFitLevel(tableRef, levels, content) {
  const [level, setLevel] = useState(levels[0]);
  const [width, setWidth] = useState(0);
  const contentKey = JSON.stringify(content);

  useLayoutEffect(() => {
    const box = tableRef.current?.parentElement;
    if (!box) return;
    const observer = new ResizeObserver(() => setWidth(Math.round(box.getBoundingClientRect().width)));
    observer.observe(box);
    return () => observer.disconnect();
  }, [tableRef]);

  // eslint-disable-next-line react-hooks/exhaustive-deps
  useLayoutEffect(() => setLevel(levels[0]), [width, contentKey]);

  useLayoutEffect(() => {
    const table = tableRef.current;
    const box = table?.parentElement;
    if (!box) return;
    const i = levels.indexOf(level);
    if (table.scrollWidth > box.clientWidth + 1 && i < levels.length - 1) setLevel(levels[i + 1]);
  });

  return level;
}
