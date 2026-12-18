import { useCallback, useEffect, useRef, useState } from "react";
import * as api from "../api/docker";

const LIMIT = 2000; // the newest are kept

/**
 * Docker's activity, collected from when the app starts (plus what Docker
 * still remembers from before). Returns { events, status, error, clear }:
 * events newest first; status "connecting" | "live" | "lost".
 */
export function useDockerEvents() {
  const [events, setEvents] = useState([]);
  const [status, setStatus] = useState("connecting");
  const [error, setError] = useState(null);
  // Ids seen, so a reconnect's repeats are dropped (also after a clear).
  const seen = useRef(new Set());

  useEffect(() => {
    let active = true;
    let retry;
    const onMessage = (m) => {
      if (!active) return;
      if (m.type === "live") {
        setStatus("live");
        setError(null);
      } else if (m.type === "lost") {
        setStatus("lost");
        setError(m.message || null);
      } else if (m.type === "events") {
        const fresh = m.events.filter((e) => !seen.current.has(e.id));
        if (fresh.length === 0) return;
        fresh.forEach((e) => seen.current.add(e.id));
        // Keep the memory of ids bounded: old ones can't come back anyway.
        if (seen.current.size > LIMIT * 5)
          seen.current = new Set(fresh.map((e) => e.id));
        setEvents((list) =>
          [...fresh.reverse(), ...list]
            .sort((a, b) => b.time - a.time)
            .slice(0, LIMIT),
        );
      }
    };
    const start = () =>
      api.watchEvents(onMessage).catch((e) => {
        // Docker not reachable yet: try again shortly.
        if (!active) return;
        setStatus("lost");
        setError(String(e));
        retry = setTimeout(start, 5000);
      });
    start();
    return () => {
      active = false;
      clearTimeout(retry);
      api.unwatchEvents().catch(() => {});
    };
  }, []);

  const clear = useCallback(() => setEvents([]), []);
  return { events, status, error, clear };
}
