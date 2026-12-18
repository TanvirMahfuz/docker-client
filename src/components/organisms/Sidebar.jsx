import { EngineStatus, NavItem } from "../molecules";

export default function Sidebar({
  pages,
  current,
  onNavigate,
  engineInfo,
  engineError,
}) {
  return (
    <aside className="sidebar glass">
      <div className="sidebar__brand">
        <picture>
          <source srcSet="/brand/eyes-dark.svg" media="(prefers-color-scheme: dark)" />
          <img src="/brand/eyes-light.svg" alt="" width="34" height="34" />
        </picture>
        PortOwl
      </div>
      <nav className="sidebar__nav">
        {pages.map((p) => (
          <NavItem
            key={p.id}
            label={p.label}
            meta={p.meta}
            active={current === p.id}
            onClick={() => onNavigate(p.id)}
          />
        ))}
      </nav>
      <div className="sidebar__footer">
        <EngineStatus info={engineInfo} error={engineError} />
      </div>
    </aside>
  );
}
