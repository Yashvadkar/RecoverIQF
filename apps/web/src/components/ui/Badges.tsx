import type { RiskLevel } from "@recoveriq/shared-types";
import { formatEnumLabel } from "../../utils/format";

const RISK_CLASSES: Record<RiskLevel, string> = {
  LOW: "rq-badge rq-badge--teal",
  MEDIUM: "rq-badge rq-badge--gold",
  HIGH: "rq-badge rq-badge--amber",
  CRITICAL: "rq-badge rq-badge--danger",
};

export function RiskBadge({
  level,
  score,
}: {
  level?: RiskLevel | string | null;
  score?: number | null;
}) {
  if (!level) {
    return <span className="rq-badge">Unscored</span>;
  }
  const normalized = level.toUpperCase() as RiskLevel;
  const cls = RISK_CLASSES[normalized] ?? "rq-badge";
  return (
    <span className={cls}>
      <span>{formatEnumLabel(normalized)}</span>
      {typeof score === "number" ? <span className="rq-num">· {score}</span> : null}
    </span>
  );
}

const STATUS_CLASS_MAP: Record<string, string> = {
  OPEN: "rq-badge rq-badge--gold",
  IN_PROGRESS: "rq-badge rq-badge--teal",
  UNDER_REVIEW: "rq-badge rq-badge--amber",
  NEEDS_INFORMATION: "rq-badge rq-badge--amber",
  DISPUTED: "rq-badge rq-badge--danger",
  BROKEN: "rq-badge rq-badge--danger",
  FAILED: "rq-badge rq-badge--danger",
  RESOLVED: "rq-badge rq-badge--teal",
  CLOSED: "rq-badge",
  SUCCESS: "rq-badge rq-badge--teal",
  FULFILLED: "rq-badge rq-badge--teal",
  PENDING: "rq-badge rq-badge--gold",
};

export function StatusBadge({ status }: { status?: string | null }) {
  if (!status) return <span className="rq-badge">—</span>;
  const key = status.trim().toUpperCase();
  return <span className={STATUS_CLASS_MAP[key] ?? "rq-badge"}>{formatEnumLabel(key)}</span>;
}
