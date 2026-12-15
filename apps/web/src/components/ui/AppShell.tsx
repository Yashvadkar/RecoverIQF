import type { ReactNode } from "react";
import { NavLink } from "react-router";
import { formatEnumLabel } from "../../utils/format";

export interface ShellNavItem {
  to: string;
  label: string;
  badge?: string;
}

export function AppShell({
  roleLabel,
  userEmail,
  navItems,
  title,
  subtitle,
  actions,
  onSignOut,
  children,
}: {
  roleLabel: string;
  userEmail?: string | null;
  navItems: ShellNavItem[];
  title: string;
  subtitle?: string;
  actions?: ReactNode;
  onSignOut: () => void;
  children: ReactNode;
}) {
  return (
    <div className="rq-shell">
      <aside className="rq-sidebar" aria-label="Workspace navigation">
        <div className="rq-brand">
          <div className="rq-brand-mark" aria-hidden="true">RQ</div>
          <div>
            <p className="rq-brand-title">RecoverIQ</p>
            <p className="rq-brand-sub">{formatEnumLabel(roleLabel)}</p>
          </div>
        </div>

        <nav className="rq-nav">
          {navItems.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end
              className={({ isActive }) =>
                `rq-nav-link${isActive ? " rq-nav-link--active" : ""}`
              }
            >
              <span>{item.label}</span>
              {item.badge ? <span className="rq-badge">{item.badge}</span> : null}
            </NavLink>
          ))}
        </nav>

        <div style={{ borderTop: "1px solid var(--rq-border)", paddingTop: "14px", display: "grid", gap: "10px" }}>
          {userEmail ? (
            <p style={{ margin: 0, fontSize: "12.5px", color: "var(--rq-ink-muted)", wordBreak: "break-all" }}>
              {userEmail}
            </p>
          ) : null}
          <button type="button" className="rq-btn rq-btn--sm" onClick={onSignOut}>
            Sign out
          </button>
        </div>
      </aside>

      <main className="rq-main">
        <header className="rq-topbar">
          <div>
            <h1 className="rq-page-title">{title}</h1>
            {subtitle ? <p className="rq-page-sub">{subtitle}</p> : null}
          </div>
          {actions ? (
            <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", alignItems: "center" }}>
              {actions}
            </div>
          ) : null}
        </header>

        {children}
      </main>

      <nav className="rq-mobile-nav" aria-label="Mobile navigation">
        {navItems.slice(0, 4).map((item) => (
          <NavLink key={item.to} to={item.to} end>
            {item.label}
          </NavLink>
        ))}
        <button type="button" onClick={onSignOut}>
          Sign out
        </button>
      </nav>
    </div>
  );
}
