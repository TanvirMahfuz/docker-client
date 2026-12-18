import { useEffect, useState } from "react";
import { Owl } from "../atoms";

const MIN_MS = 1100; // long enough to be seen, not just to flash
const MAX_MS = 6000; // a slow Docker never keeps the app covered
const FADE_MS = 300; // same as .splash in app.css

/** Covers the window at startup until `ready` (the first answer from Docker). */
export default function Splash({ ready }) {
  const [minDone, setMinDone] = useState(false);
  const [maxDone, setMaxDone] = useState(false);
  const [gone, setGone] = useState(false);
  const leaving = maxDone || (minDone && ready);

  useEffect(() => {
    const min = setTimeout(() => setMinDone(true), MIN_MS);
    const max = setTimeout(() => setMaxDone(true), MAX_MS);
    return () => {
      clearTimeout(min);
      clearTimeout(max);
    };
  }, []);

  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setGone(true), FADE_MS);
    return () => clearTimeout(t);
  }, [leaving]);

  if (gone) return null;
  return (
    <div className={`splash ${leaving ? "splash--leaving" : ""}`} role="status" aria-label="Starting PortOwl">
      <Owl size={168} />
      <div className="splash__name" aria-hidden="true">
        Port<span>Owl</span>
      </div>
      <div className="splash__tagline" aria-hidden="true">An eye for your containers.</div>
    </div>
  );
}
