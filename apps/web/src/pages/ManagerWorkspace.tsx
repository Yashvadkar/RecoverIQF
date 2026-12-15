import { useCallback, useEffect, useState } from "react";
import { useSearchParams } from "react-router";
import type { Pagination } from "@recoveriq/shared-types";
import { getDashboardSummary, type DashboardSummary } from "../services/dashboard";
import {
  getRecoveryCases,
  type RecoveryCaseListItem,
  type RecoveryCasesQuery,
} from "../services/recoveryCases";
import { useSessionContext } from "../services/sessionHelpers";
import { formatCurrency } from "../utils/format";
import { AppShell } from "../components/ui/AppShell";
import { KpiCard } from "../components/ui/KpiCard";
import { EmptyState, ErrorState, IntegrationNotice, LoadingSkeleton } from "../components/ui/States";
import { CaseTable } from "../components/cases/CaseTable";
import { CaseDetailDrawer } from "../components/cases/CaseDetailDrawer";

export function ManagerWorkspace() {
  const { session, role, logout } = useSessionContext();
  const [searchParams, setSearchParams] = useSearchParams();
  const initialStatus = searchParams.get("status") ?? "ALL";

  const [summary, setSummary] = useState<DashboardSummary | null>(null);
  const [summaryError, setSummaryError] = useState<string | null>(null);

  const [cases, setCases] = useState<RecoveryCaseListItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [query, setQuery] = useState<RecoveryCasesQuery>({ search: "", status: initialStatus, sort: "DPD_DESC" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  const effectiveRole = role === "L2_MANAGER" ? "L2_MANAGER" : "L1_MANAGER";

  const loadPortfolio = useCallback(async (page: number, q: RecoveryCasesQuery) => {
    setLoading(true);
    setError(null);
    setSummaryError(null);
    try {
      const [casesRes, summaryRes] = await Promise.allSettled([
        getRecoveryCases(page, 20, q),
        getDashboardSummary(),
      ]);

      if (casesRes.status === "fulfilled" && casesRes.value.data) {
        setCases(casesRes.value.data.cases);
        setPagination(casesRes.value.data.pagination);
      } else if (casesRes.status === "rejected") {
        setError(casesRes.reason instanceof Error ? casesRes.reason.message : "Could not load portfolio cases.");
      }

      if (summaryRes.status === "fulfilled" && summaryRes.value.data) {
        setSummary(summaryRes.value.data);
      } else if (summaryRes.status === "rejected") {
        setSummaryError(summaryRes.reason instanceof Error ? summaryRes.reason.message : "Summary unavailable.");
      }
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadPortfolio(1, query);
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadPortfolio, query]);

  const primaryCollection = summary?.collectionSummary?.byCurrency[0];

  return (
    <AppShell
      roleLabel={effectiveRole === "L2_MANAGER" ? "L2 Manager (Escalated)" : "L1 Manager"}
      userEmail={session?.user.email}
      navItems={[
        { to: "/staff/manager", label: "Portfolio Oversight" },
        { to: "/staff/executive", label: "Executive View" },
      ]}
      title="Manager Operations Workspace"
      subtitle={
        effectiveRole === "L2_MANAGER"
          ? "Escalated branch oversight, dispute resolution, and assistance review."
          : "Team portfolio monitoring, exception triage, and borrower request follow-up."
      }
      actions={
        <button type="button" className="rq-btn rq-btn--sm" onClick={() => void loadPortfolio(pagination.page, query)}>
          Refresh
        </button>
      }
      onSignOut={() => void logout()}
    >
      {summary ? (
        <div className="rq-kpi-grid">
          <KpiCard label="Total Portfolio Cases" value={summary.totalCases} />
          <KpiCard label="Active Cases" value={summary.activeCases} />
          <KpiCard label="Overdue Cases" value={summary.overdueCases} />
          <KpiCard
            label="Collected"
            value={primaryCollection ? formatCurrency(primaryCollection.collectedAmount, primaryCollection.currency) : "Unavailable"}
            note={
              primaryCollection
                ? `${primaryCollection.successfulOrders} settled · ${primaryCollection.pendingOrders} pending`
                : "No currency totals returned"
            }
          />
        </div>
      ) : summaryError ? (
        <ErrorState title="Portfolio metrics unavailable" message={summaryError} onRetry={() => void loadPortfolio(pagination.page, query)} />
      ) : null}

      <IntegrationNotice
        title="Case Assignment & Workload Metrics Pending Backend Routes"
        detail="Reassignment (POST /recovery-cases/:caseId/assign) and agent workload capacity endpoints are not mounted in apps/api yet (see docs/INTEGRATION_GAPS.md). Use case drawers below for oversight and borrower request responses."
      />

      <div className="rq-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(180px, 1fr))", gap: "10px" }}>
        <label className="rq-field">
          <span className="rq-label">Search cases</span>
          <input
            className="rq-input"
            value={query.search}
            onChange={(e) => setQuery((prev) => ({ ...prev, search: e.target.value }))}
            placeholder="Case ref…"
          />
        </label>
        <label className="rq-field">
          <span className="rq-label">Status filter</span>
          <select
            className="rq-select"
            value={query.status}
            onChange={(e) => {
              const next = e.target.value;
              setQuery((prev) => ({ ...prev, status: next }));
              setSearchParams(next === "ALL" ? {} : { status: next });
            }}
          >
            <option value="ALL">All statuses</option>
            <option value="OPEN">Open</option>
            <option value="IN_PROGRESS">In Progress</option>
            <option value="DISPUTED">Disputed / Exceptions</option>
            <option value="RESOLVED">Resolved</option>
            <option value="CLOSED">Closed</option>
          </select>
        </label>
        <label className="rq-field">
          <span className="rq-label">Sort order</span>
          <select
            className="rq-select"
            value={query.sort}
            onChange={(e) => setQuery((prev) => ({ ...prev, sort: e.target.value as RecoveryCasesQuery["sort"] }))}
          >
            <option value="DPD_DESC">Highest DPD</option>
            <option value="OVERDUE_DESC">Highest Overdue</option>
            <option value="UPDATED_DESC">Recently Updated</option>
            <option value="DPD_ASC">Lowest DPD</option>
          </select>
        </label>
      </div>

      {loading ? <LoadingSkeleton rows={6} height={48} /> : null}
      {error ? <ErrorState message={error} onRetry={() => void loadPortfolio(pagination.page, query)} /> : null}
      {!loading && !error && cases.length === 0 ? (
        <EmptyState
          title="No portfolio cases match these filters"
          description="Clear filters to inspect the full authorized portfolio."
          action={
            <button
              type="button"
              className="rq-btn rq-btn--sm"
              onClick={() => {
                setQuery({ search: "", status: "ALL", sort: "DPD_DESC" });
                setSearchParams({});
              }}
            >
              Reset filters
            </button>
          }
        />
      ) : null}

      {!loading && !error && cases.length > 0 ? (
        <>
          <CaseTable cases={cases} onSelectCase={(c) => setSelectedCaseId(c.id)} />
          {pagination.totalPages > 1 ? (
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <span className="rq-num" style={{ fontSize: "13px", color: "var(--rq-ink-muted)" }}>
                Page {pagination.page} of {pagination.totalPages}
              </span>
              <div style={{ display: "flex", gap: "8px" }}>
                <button
                  type="button"
                  className="rq-btn rq-btn--sm"
                  disabled={pagination.page <= 1}
                  onClick={() => void loadPortfolio(pagination.page - 1, query)}
                >
                  Previous
                </button>
                <button
                  type="button"
                  className="rq-btn rq-btn--sm"
                  disabled={pagination.page >= pagination.totalPages}
                  onClick={() => void loadPortfolio(pagination.page + 1, query)}
                >
                  Next
                </button>
              </div>
            </div>
          ) : null}
        </>
      ) : null}

      <CaseDetailDrawer
        caseId={selectedCaseId}
        role={effectiveRole}
        onClose={() => setSelectedCaseId(null)}
        onUpdated={() => void loadPortfolio(pagination.page, query)}
      />
    </AppShell>
  );
}
