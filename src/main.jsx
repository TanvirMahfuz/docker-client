import React from "react";
import ReactDOM from "react-dom/client";
import { getCurrentWindow } from "@tauri-apps/api/window";
import App from "./App";
import { CrashScreen } from "./components/templates";

ReactDOM.createRoot(document.getElementById("root")).render(
  <React.StrictMode>
    <CrashScreen>
      <App />
    </CrashScreen>
  </React.StrictMode>,
);

// The window starts hidden (tauri.conf.json). Show it once the first frame,
// with the splash, has been painted: two animation frames after rendering.
// The backend shows it anyway after a moment, should this not run.
requestAnimationFrame(() =>
  requestAnimationFrame(async () => {
    try {
      await getCurrentWindow().show();
    } catch {
      // Not inside the app (e.g. a plain browser): nothing to show.
    }
  }),
);
