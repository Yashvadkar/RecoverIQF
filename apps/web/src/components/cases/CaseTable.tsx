import type { RecoveryCaseListItem } from "../../services/recoveryCases";
import { formatCurrency, formatDate } from "../../utils/format";
import { RiskBadge, StatusBadge } from "../ui/Badges";

export function CaseTable({
  cases,
  onSelectCase,
}: {
  cases: RecoveryCaseListItem[];
  onSelectCase: (caseItem: RecoveryCaseListItem) => void;
}) {
  return (
    <>
      {/* Desktop Table */}
      <div className="rq-table-wrap rq-cases-desktop">
        <table className="rq-table">
          <thead>
            <tr>
              <th>Case Ref</th>
              <th>Overdue Amount</th>
              <th>DPD</th>
              <th>Missed EMIs</th>
              <th>Risk</th>
              <th>Status</th>
              <th>Updated</th>
              <th style={{ textAlign: "right" }}>Action</th>
            </tr>
          </thead>
          <tbody>
            {cases.map((item) => (
              <tr key={item.id}>
                <td>
                  <span className="rq-mono" style={{ fontWeight: 600 }}>
                    {item.case_ref}
                  </span>
                </td>
                <td className="rq-num" style={{ fontWeight: 600 }}>
                  {formatCurrency(item.overdue_amount, item.currency)}
                </td>
                <td className="rq-num">{item.dpd}d</td>
                <td className="rq-num">{item.missed_emi_count}</td>
                <td>
                  <RiskBadge
                    level={item.riskAssessment?.riskLevel}
                    score={item.riskAssessment?.riskScore}
                  />
                </td>
                <td>
                  <StatusBadge status={item.status} />
                </td>
                <td className="rq-num" style={{ color: "var(--rq-ink-muted)" }}>
                  {formatDate(item.updated_at)}
                </td>
                <td style={{ textAlign: "right" }}>
                  <button
                    type="button"
                    className="rq-btn rq-btn--sm"
                    onClick={() => onSelectCase(item)}
                  >
                    Open case
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Mobile Cards */}
      <div className="rq-cases-mobile">
        {cases.map((item) => (
          <article key={item.id} className="rq-card rq-card--interactive" style={{ display: "grid", gap: "10px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
              <span className="rq-mono" style={{ fontWeight: 700 }}>{item.case_ref}</span>
              <StatusBadge status={item.status} />
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "8px" }}>
              <span className="rq-num" style={{ fontSize: "19px", fontWeight: 700 }}>
                {formatCurrency(item.overdue_amount, item.currency)}
              </span>
              <span className="rq-num" style={{ fontSize: "13px", color: "var(--rq-ink-muted)" }}>
                {item.dpd} DPD · {item.missed_emi_count} missed
              </span>
            </div>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
              <RiskBadge
                level={item.riskAssessment?.riskLevel}
                score={item.riskAssessment?.riskScore}
              />
              <button
                type="button"
                className="rq-btn rq-btn--primary rq-btn--sm"
                onClick={() => onSelectCase(item)}
              >
                Review
              </button>
            </div>
          </article>
        ))}
      </div>

      <style>{`
        .rq-cases-mobile { display: none; }
        @media (max-width: 780px) {
          .rq-cases-desktop { display: none; }
          .rq-cases-mobile { display: grid; gap: 10px; }
        }
      `}</style>
    </>
  );
}
