import type { RiskAssessment } from "@recoveriq/shared-types";
import { formatDateTime, formatEnumLabel } from "../../utils/format";
import { RiskBadge } from "../ui/Badges";

export function RiskRationaleCard({
  assessment,
  warning,
}: {
  assessment: RiskAssessment | null;
  warning?: string | null;
}) {
  if (!assessment) {
    return (
      <div className="rq-card">
        <p className="rq-kpi-label">Risk Assessment</p>
        <p style={{ margin: 0, fontSize: "13.5px", color: "var(--rq-ink-muted)" }}>
          {warning ?? "No backend risk assessment available for this case."}
        </p>
      </div>
    );
  }

  return (
    <div className="rq-card" style={{ display: "grid", gap: "12px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
        <div>
          <p className="rq-kpi-label" style={{ marginBottom: "2px" }}>Explainable Risk Rationale</p>
          <p style={{ margin: 0, fontSize: "12px", color: "var(--rq-ink-subtle)" }}>
            Model <span className="rq-mono">{assessment.modelVersion}</span> · Assessed {formatDateTime(assessment.assessedAt)}
          </p>
        </div>
        <RiskBadge level={assessment.riskLevel} score={assessment.riskScore} />
      </div>

      {assessment.factors.length > 0 ? (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "grid", gap: "8px" }}>
          {assessment.factors.map((factor) => (
            <li
              key={factor.code}
              style={{
                padding: "9px 11px",
                borderRadius: "var(--rq-radius-sm)",
                background: "var(--rq-bg-muted)",
                border: "1px solid var(--rq-border)",
                display: "flex",
                justifyContent: "space-between",
                gap: "12px",
                alignItems: "flex-start",
              }}
            >
              <div>
                <p style={{ margin: 0, fontWeight: 600, fontSize: "13px" }}>{factor.name}</p>
                <p style={{ margin: "2px 0 0", fontSize: "12.5px", color: "var(--rq-ink-muted)" }}>
                  {factor.description}
                </p>
              </div>
              <span className="rq-badge rq-num" style={{ flexShrink: 0 }}>
                {factor.contributionPoints > 0 ? `+${factor.contributionPoints}` : factor.contributionPoints} pts
              </span>
            </li>
          ))}
        </ul>
      ) : null}

      {assessment.recommendedChannels.length > 0 ? (
        <div style={{ display: "flex", flexWrap: "wrap", gap: "6px", alignItems: "center" }}>
          <span style={{ fontSize: "12px", fontWeight: 600, color: "var(--rq-ink-muted)" }}>
            Recommended channels:
          </span>
          {assessment.recommendedChannels.map((ch) => (
            <span key={ch} className="rq-badge rq-badge--teal">
              {formatEnumLabel(ch)}
            </span>
          ))}
        </div>
      ) : null}
    </div>
  );
}
