/**
 * Sidebar on the left. On the right: a top section (the live dashboard), then
 * the workspace: the current page with the bottom dock under it. The dock
 * lives here, not in a page, so shells keep running when you switch pages.
 * `overlay` floats above everything (the inspect panel on the right); while
 * `overlayOpen`, wide windows make room for it instead of being covered.
 */
export default function AppLayout({ sidebar, top, bottom, overlay, overlayOpen, dockMode, children }) {
  return (
    <div className={`app-layout ${overlayOpen ? "app-layout--drawer" : ""}`}>
      {/* Blurred colour blobs: the glass panels need something behind them to frost */}
      <div className="app-layout__backdrop" aria-hidden="true">
        <div className="app-layout__blob" />
        <div className="app-layout__blob" />
        <div className="app-layout__blob" />
      </div>
      {sidebar}
      <main className="app-layout__main">
        {top}
        <div className={`workspace workspace--${dockMode}`}>
          <div className="app-layout__page">{children}</div>
          {bottom}
        </div>
      </main>
      {overlay}
    </div>
  );
}
