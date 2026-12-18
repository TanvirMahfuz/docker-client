import { useCallback, useEffect, useRef, useState } from "react";

/**
 * Calls `fetcher` now and every `intervalMs`. Returns { data, error, loading, refresh }.
 * `deps` restart polling when they change (e.g. a "show all" toggle).
 * `refresh()` (after an action, e.g. a removal) always fetches, even while a
 * scheduled poll is still running; a reply that comes back after a newer one
 * is dropped, so the list never jumps back to an older state.
 */
export function usePolling(fetcher, intervalMs, deps = []) {
  const [data, setData] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(true);
  const fetcherRef = useRef(fetcher);
  fetcherRef.current = fetcher;
  const inFlight = useRef(false);
  // Bumped when `deps` change: a reply to the old deps is dropped, and the
  // new deps fetch at once even if an old call is still running.
  const generation = useRef(0);
  // Each call is numbered; only replies newer than the last one shown count.
  const sent = useRef(0);
  const shown = useRef(0);

  const refresh = useCallback(async (force) => {
    // A slow call (e.g. stats) never piles up behind itself.
    if (inFlight.current && !force) return;
    inFlight.current = true;
    const gen = generation.current;
    const n = ++sent.current;
    const stale = () => gen !== generation.current || n < shown.current;
    try {
      const result = await fetcherRef.current();
      if (stale()) return;
      shown.current = n;
      setData(result);
      setError(null);
    } catch (e) {
      if (stale()) return;
      shown.current = n;
      setError(String(e));
    } finally {
      if (gen === generation.current) {
        inFlight.current = false;
        setLoading(false);
      }
    }
  }, []);

  useEffect(() => {
    generation.current += 1;
    refresh(true);
    const timer = setInterval(() => refresh(false), intervalMs);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [refresh, intervalMs, ...deps]);

  const refreshNow = useCallback(() => refresh(true), [refresh]);
  return { data, error, loading, refresh: refreshNow };
}
