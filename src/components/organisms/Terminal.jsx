import { useEffect, useRef } from "react";
import { Terminal as XTerm } from "@xterm/xterm";
import { FitAddon } from "@xterm/addon-fit";
import "@xterm/xterm/css/xterm.css";
import * as api from "../../api/docker";

// Below this the dock is minimized or animating: don't shrink the shell's TTY.
const MIN_FIT_HEIGHT = 48;

/**
 * Interactive shell in a container (like `docker exec -it <id> sh`).
 * Stays alive while hidden; refits and takes focus when `active` turns on.
 */
export default function Terminal({ containerId, active = true, onExit }) {
  const hostRef = useRef(null);
  const onExitRef = useRef(onExit);
  onExitRef.current = onExit;
  // Set by the main effect so the `active` effect can refit and focus.
  const fitRef = useRef(null);
  const activeRef = useRef(active);
  activeRef.current = active;

  useEffect(() => {
    const host = hostRef.current;
    const term = new XTerm({
      cursorBlink: true,
      fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
      fontSize: 13,
      theme: { background: "#0F1417", cursor: "#3DB48A", selectionBackground: "#3DB48A55" },
    });
    const fit = new FitAddon();
    term.loadAddon(fit);
    term.open(host);

    let session = null;
    let disposed = false;
    let lastSize = "";

    // Fit to the visible area and tell the container's TTY, if the size changed.
    const refit = () => {
      if (host.clientHeight < MIN_FIT_HEIGHT || host.clientWidth < 100) return;
      fit.fit();
      const size = `${term.cols}x${term.rows}`;
      if (session && size !== lastSize) {
        lastSize = size;
        api.resizeShell(session, term.cols, term.rows).catch(() => {});
      }
    };
    fitRef.current = { refit, focus: () => term.focus() };
    refit();

    api
      .openShell(containerId, term.cols, term.rows, (event) => {
        if (event.type === "data") {
          term.write(new Uint8Array(event.data));
        } else if (event.type === "error") {
          term.write(`\r\n\x1b[31m${event.message}\x1b[0m\r\n`);
        } else if (event.type === "exit") {
          term.write("\r\n\x1b[90m[shell exited — close this tab]\x1b[0m\r\n");
          onExitRef.current?.();
        }
      })
      .then((id) => {
        // The component may have unmounted while the shell was starting.
        if (disposed) {
          api.closeShell(id);
          return;
        }
        session = id;
        lastSize = `${term.cols}x${term.rows}`;
        refit();
        term.focus();
      })
      .catch((e) => term.write(`\x1b[31mCould not start shell: ${e}\x1b[0m\r\n`));

    const input = term.onData((data) => {
      if (session) api.writeShell(session, data).catch(() => {});
    });

    // Resize the TTY only once the dock has settled (not on every animation
    // frame), and only for the shell in front; others refit when shown.
    let settle;
    const observer = new ResizeObserver(() => {
      clearTimeout(settle);
      settle = setTimeout(() => activeRef.current && refit(), 200);
    });
    observer.observe(host);

    return () => {
      disposed = true;
      fitRef.current = null;
      clearTimeout(settle);
      observer.disconnect();
      input.dispose();
      if (session) api.closeShell(session);
      term.dispose();
    };
  }, [containerId]);

  // Coming to the front: refit once the dock has finished opening, and focus.
  useEffect(() => {
    if (!active) return;
    const id = setTimeout(() => {
      fitRef.current?.refit();
      fitRef.current?.focus();
    }, 340);
    return () => clearTimeout(id);
  }, [active]);

  return <div className="terminal" ref={hostRef} />;
}
