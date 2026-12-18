import { useEffect, useState } from "react";
import * as api from "../api/docker";
import { usePolling } from "./usePolling";

export const HISTORY_LENGTH = 60;
export const SAMPLE_MS = 2000;

/**
 * Samples CPU and memory every 2 seconds and keeps the last 60 samples
 * (2 minutes) for the live charts. Returns { latest, samples, error, refresh }.
 */
export function useUsageHistory() {
  const query = usePolling(api.usageSnapshot, SAMPLE_MS);
  const [samples, setSamples] = useState([]);

  useEffect(() => {
    if (!query.data) return;
    const sample = { t: Date.now(), cpu: query.data.cpuPercent, mem: query.data.memBytes };
    setSamples((prev) => [...prev.slice(-(HISTORY_LENGTH - 1)), sample]);
  }, [query.data]);

  return { latest: query.data, samples, error: query.error, refresh: query.refresh };
}
