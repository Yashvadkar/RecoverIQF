import type { ReactNode } from "react";

export function LoadingSkeleton({ rows = 4, height = 44 }: { rows?: number; height?: number }) {
  return (
    <div style={{ display: "grid", gap: "10px" }} role="status" aria-label="Loading content">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="rq-skeleton" style={{ height }} />
      ))}
    </div>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="rq-card" style={{ textAlign: "center", padding: "32px 20px" }}>
      <p style={{ margin: 0, fontWeight: 700, fontSize: "15px" }}>{title}</p>
      <p style={{ margin: "6px auto 0", color: "var(--rq-ink-muted)", maxWidth: "46ch", fontSize: "13.5px" }}>
        {description}
      </p>
      {action ? <div style={{ marginTop: "14px" }}>{action}</div> : null}
    </div>
  );
}

export function ErrorState({
  title = "Unable to load data",
  message,
  onRetry,
}: {
  title?: string;
  message: string;
  onRetry?: () => void;
}) {
  return (
    <div className="rq-alert rq-alert--error" role="alert">
      <div>
        <strong style={{ display: "block" }}>{title}</strong>
        <span>{message}</span>
      </div>
      {onRetry ? (
        <button type="button" className="rq-btn rq-btn--sm" onClick={onRetry}>
          Retry
        </button>
      ) : null}
    </div>
  );
}

export function IntegrationNotice({
  title,
  detail,
}: {
  title: string;
  detail: string;
}) {
  return (
    <div className="rq-alert rq-alert--warning" role="note">
      <div>
        <strong style={{ display: "block" }}>{title}</strong>
        <span>{detail}</span>
      </div>
    </div>
  );
}
