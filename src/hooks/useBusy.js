import { useState } from "react";

/**
 * Tracks which rows have an action running (for the row menu's spinner).
 * `track(key, action, onError)` returns a handler that runs `action` with
 * the row marked busy, and reports a failure through `onError`.
 */
export function useBusy() {
  const [busy, setBusy] = useState(() => new Set());
  const track = (key, action, onError) => async () => {
    setBusy((s) => new Set(s).add(key));
    try {
      await action();
    } catch (e) {
      onError(String(e));
    } finally {
      setBusy((s) => {
        const next = new Set(s);
        next.delete(key);
        return next;
      });
    }
  };
  return [busy, track];
}
