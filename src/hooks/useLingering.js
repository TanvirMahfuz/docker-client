import { useEffect, useRef, useState } from "react";

/**
 * Follows `value`, but turns false only `ms` after it does: for layout that
 * should stay in its "open" shape until a closing animation has finished.
 */
export function useLingering(value, ms) {
  const [lingering, setLingering] = useState(value);
  useEffect(() => {
    if (value) {
      setLingering(true);
      return;
    }
    const t = setTimeout(() => setLingering(false), ms);
    return () => clearTimeout(t);
  }, [value, ms]);
  return value || lingering;
}

/** `value`, or the last non-null one: what a closing panel keeps showing. */
export function useLastValue(value) {
  const last = useRef(value);
  if (value != null) last.current = value;
  return last.current;
}
