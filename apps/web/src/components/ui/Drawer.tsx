import { useEffect, type ReactNode } from "react";

export function Drawer({
  open,
  title,
  subtitle,
  onClose,
  children,
}: {
  open: boolean;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="rq-drawer-backdrop"
      role="dialog"
      aria-modal="true"
      aria-label={title}
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="rq-drawer">
        <div
          style={{
            display: "flex",
            justifyContent: "space-between",
            alignItems: "flex-start",
            gap: "12px",
            paddingBottom: "14px",
            borderBottom: "1px solid var(--rq-border)",
          }}
        >
          <div>
            <h2 style={{ margin: 0, fontSize: "18px", fontWeight: 700 }}>{title}</h2>
            {subtitle ? (
              <p style={{ margin: "3px 0 0", fontSize: "13px", color: "var(--rq-ink-muted)" }}>
                {subtitle}
              </p>
            ) : null}
          </div>
          <button type="button" className="rq-btn rq-btn--sm" onClick={onClose} aria-label="Close drawer">
            Close
          </button>
        </div>
        {children}
      </div>
    </div>
  );
}
