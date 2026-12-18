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
      <div className="sidebar__brand">Docker Client</div>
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
