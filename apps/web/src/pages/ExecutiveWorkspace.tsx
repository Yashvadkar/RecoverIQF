import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router";
import { ApiRequestError } from "../services/api";
import { getDashboardSummary, type DashboardSummary } from "../services/dashboard";
import { useSessionContext } from "../services/sessionHelpers";
import { formatCurrency, formatDateTime } from "../utils/format";
import { AppShell } from "../components/ui/AppShell";
import { KpiCard } from "../components/ui/KpiCard";
import { EmptyState, ErrorState, IntegrationNotice, LoadingSkeleton } from "../components/ui/States";

export function ExecutiveWorkspace() {
  const { session, logout } = useSessionContext();
  const navigate = useNavigate();

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [roleBlocked, setRoleBlocked] = useState(false);

  const loadExecutiveSummary = useCallback(async () => {
    setLoading(true);
    setError(null);
    setRoleBlocked(false);
    try {
      const res = await getDashboardSummary();
      if (res.data) setSummary(res.data);
    } catch (err) {
      if (err instanceof ApiRequestError && err.status === 403) {
        setRoleBlocked(true);
      }
      setError(err instanceof Error ? err.message : "Could not load executive dashboard summary.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadExecutiveSummary();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadExecutiveSummary]);

  return (
    <AppShell
      roleLabel="Executive Manager"
      userEmail={session?.user.email}
      navItems={[
        { to: "/staff/executive", label: "Executive Summary" },
        { to: "/staff/manager", label: "Drill-Down Portfolio" },
      ]}
      title="Executive Portfolio Overview"
      subtitle="Aggregate recovery KPIs, currency collections, and recent operational activity."
      actions={
        <button type="button" className="rq-btn rq-btn--sm" onClick={() => void loadExecutiveSummary()}>
          Refresh
        </button>
      }
      onSignOut={() => void logout()}
    >
      {loading ? <LoadingSkeleton rows={4} height={80} /> : null}

      {!loading && roleBlocked ? (
        <IntegrationNotice
          title="Backend Role Authorization Notice (403)"
          detail="apps/api/src/routes/dashboard.ts currently restricts /api/v1/dashboard/summary to AGENT, L1_MANAGER, and L2_MANAGER. No mock metrics are shown; update requireRoles on apps/api with the integration owner to enable EXECUTIVE read access."
        />
      ) : null}

      {!loading && !roleBlocked && error ? (
        <ErrorState message={error} onRetry={() => void loadExecutiveSummary()} />
      ) : null}

      {!loading && summary ? (
        <div style={{ display: "grid", gap: "18px" }}>
          <div className="rq-kpi-grid">
            <KpiCard
              label="Total Cases"
              value={summary.totalCases}
              note="Click to inspect full portfolio"
              onClick={() => navigate("/staff/manager")}
            />
            <KpiCard
              label="Active Cases"
              value={summary.activeCases}
              note="Click to filter open/in-progress"
              onClick={() => navigate("/staff/manager?status=IN_PROGRESS")}
            />
            <KpiCard
              label="Overdue Cases"
              value={summary.overdueCases}
              note="Click to filter open cases"
              onClick={() => navigate("/staff/manager?status=OPEN")}
            />
          </div>

          <section className="rq-card" style={{ display: "grid", gap: "10px" }}>
            <p className="rq-kpi-label" style={{ margin: 0 }}>Collections by Currency</p>
            {!summary.collectionSummary || summary.collectionSummary.byCurrency.length === 0 ? (
              <p style={{ margin: 0, fontSize: "13.5px", color: "var(--rq-ink-muted)" }}>
                Collection summary is currently unavailable or has no settled orders.
              </p>
            ) : (
              <div className="rq-table-wrap">
                <table className="rq-table">
                  <thead>
                    <tr>
                      <th>Currency</th>
                      <th>Collected Amount</th>
                      <th>Pending Amount</th>
                      <th>Settled Orders</th>
                      <th>Pending</th>
                      <th>Failed</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summary.collectionSummary.byCurrency.map((row) => (
                      <tr key={row.currency}>
                        <td className="rq-mono">{row.currency}</td>
                        <td className="rq-num" style={{ fontWeight: 700 }}>{formatCurrency(row.collectedAmount, row.currency)}</td>
                        <td className="rq-num">{formatCurrency(row.pendingAmount, row.currency)}</td>
                        <td className="rq-num">{row.successfulOrders}</td>
                        <td className="rq-num">{row.pendingOrders}</td>
                        <td className="rq-num">{row.failedOrders}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="rq-card" style={{ display: "grid", gap: "10px" }}>
            <p className="rq-kpi-label" style={{ margin: 0 }}>Recent Operational Activity</p>
            {summary.recentActivity.length === 0 ? (
              <EmptyState title="No recent activity" description="Operational calls, visits, promises, and disputes will appear here as teams record outcomes." />
            ) : (
              summary.recentActivity.map((item) => (
                <div key={item.id} style={{ display: "flex", justifyContent: "space-between", gap: "10px", borderTop: "1px solid var(--rq-border)", paddingTop: "8px", flexWrap: "wrap" }}>
                  <div>
                    <span className="rq-badge" style={{ marginRight: "8px" }}>{item.type}</span>
                    <strong>{item.title}</strong>
                    <p style={{ margin: "3px 0 0", fontSize: "13px", color: "var(--rq-ink-muted)" }}>{item.detail}</p>
                  </div>
                  <span className="rq-num" style={{ fontSize: "12.5px", color: "var(--rq-ink-muted)" }}>
                    {formatDateTime(item.timestamp)}
                  </span>
                </div>
              ))
            )}
          </section>
        </div>
      ) : null}
    </AppShell>
  );
}
