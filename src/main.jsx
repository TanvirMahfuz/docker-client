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

// The window starts hidden (tauri.conf.json), so it never shows empty
// before this page has loaded. Show it now, as the app starts: not after an
// animation frame, since a hidden window draws none (the splash would then
// play unseen). The backend shows it anyway after a moment, should this fail.
getCurrentWindowSafe()
  ?.show()
  .catch(() => {});

function getCurrentWindowSafe() {
  try {
    return getCurrentWindow();
  } catch {
    return null; // not inside the app (e.g. a plain browser)
  }
}
