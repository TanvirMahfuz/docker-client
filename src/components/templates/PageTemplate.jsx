/** A page: optional banner (errors) above a glass card with scrollable content. */
export default function PageTemplate({ banner, children }) {
  return (
    <div className="page">
      {banner}
      {/* The glass card is a static frame and the table scrolls inside it:
          WebKit (the app's webview) can fail to paint a scrolling element
          that has a backdrop blur, together with sticky blurred children. */}
      <section className="page__content glass" style={{ viewTransitionName: "page-content" }}>
        <div className="page__scroll">{children}</div>
      </section>
    </div>
  );
}
