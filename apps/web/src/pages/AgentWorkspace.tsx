import { useCallback, useEffect, useState } from "react";
import type { Pagination } from "@recoveriq/shared-types";
import {
  completeFollowUp,
  getCaseFollowUps,
  getRecoveryCases,
  type RecoveryCaseFollowUp,
  type RecoveryCaseListItem,
  type RecoveryCasesQuery,
} from "../services/recoveryCases";
import { useSessionContext } from "../services/sessionHelpers";
import { formatDateTime } from "../utils/format";
import { AppShell } from "../components/ui/AppShell";
import { StatusBadge } from "../components/ui/Badges";
import { EmptyState, ErrorState, LoadingSkeleton } from "../components/ui/States";
import { CaseTable } from "../components/cases/CaseTable";
import { CaseDetailDrawer } from "../components/cases/CaseDetailDrawer";

type AgentTab = "queue" | "followups";

export function AgentWorkspace() {
  const { session, logout } = useSessionContext();
  const [tab, setTab] = useState<AgentTab>("queue");

  const [cases, setCases] = useState<RecoveryCaseListItem[]>([]);
  const [pagination, setPagination] = useState<Pagination>({ page: 1, limit: 20, total: 0, totalPages: 0 });
  const [query, setQuery] = useState<RecoveryCasesQuery>({ search: "", status: "ALL", sort: "DPD_DESC" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [warning, setWarning] = useState<string | null>(null);

  const [followUps, setFollowUps] = useState<RecoveryCaseFollowUp[]>([]);
  const [followUpsLoading, setFollowUpsLoading] = useState(false);
  const [followUpsError, setFollowUpsError] = useState<string | null>(null);
  const [taskSubmittingId, setTaskSubmittingId] = useState<string | null>(null);

  const [selectedCaseId, setSelectedCaseId] = useState<string | null>(null);

  const loadCases = useCallback(async (page: number, q: RecoveryCasesQuery) => {
    setLoading(true);
    setError(null);
    setWarning(null);
    try {
      const res = await getRecoveryCases(page, 20, q);
      if (res.data) {
        setCases(res.data.cases);
        setPagination(res.data.pagination);
        setWarning(res.data.warnings?.[0] ?? null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load assigned cases.");
    } finally {
      setLoading(false);
    }
  }, []);

  const loadFollowUps = useCallback(async () => {
    setFollowUpsLoading(true);
    setFollowUpsError(null);
    try {
      const res = await getCaseFollowUps();
      setFollowUps(res.data?.followUps ?? []);
    } catch (err) {
      setFollowUpsError(err instanceof Error ? err.message : "Could not load follow-up tasks.");
    } finally {
      setFollowUpsLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadCases(1, query);
      void loadFollowUps();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadCases, loadFollowUps, query]);

  const handleCompleteTask = async (task: RecoveryCaseFollowUp) => {
    setTaskSubmittingId(task.id);
    setFollowUpsError(null);
    try {
      await completeFollowUp(task.case_id, task.id, "Completed from agent tasks view");
      await loadFollowUps();
    } catch (err) {
      setFollowUpsError(err instanceof Error ? err.message : "Could not mark task complete.");
    } finally {
      setTaskSubmittingId(null);
    }
  };

  return (
    <AppShell
      roleLabel="Recovery Agent"
      userEmail={session?.user.email}
      navItems={[{ to: "/agent", label: "My Worklist", badge: String(pagination.total) }]}
      title="Agent Worklist"
      subtitle="Mobile-first assigned cases, risk rationale, contact attempts, and due follow-ups."
      actions={
        <div style={{ display: "flex", gap: "8px" }}>
          <button
            type="button"
            className={`rq-btn rq-btn--sm${tab === "queue" ? " rq-btn--primary" : ""}`}
            onClick={() => setTab("queue")}
          >
            Cases ({pagination.total})
          </button>
          <button
            type="button"
            className={`rq-btn rq-btn--sm${tab === "followups" ? " rq-btn--primary" : ""}`}
            onClick={() => setTab("followups")}
          >
            Follow-ups ({followUps.length})
          </button>
          <button type="button" className="rq-btn rq-btn--sm" onClick={() => void loadCases(pagination.page, query)}>
            Refresh
          </button>
        </div>
      }
      onSignOut={() => void logout()}
    >
      {tab === "queue" ? (
        <section style={{ display: "grid", gap: "14px" }}>
          <div className="rq-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(170px, 1fr))", gap: "10px" }}>
            <label className="rq-field">
              <span className="rq-label">Search case ref</span>
              <input
                className="rq-input"
                value={query.search}
                onChange={(e) => setQuery((prev) => ({ ...prev, search: e.target.value }))}
                placeholder="Case reference…"
              />
            </label>
            <label className="rq-field">
              <span className="rq-label">Status</span>
              <select
                className="rq-select"
                value={query.status}
                onChange={(e) => setQuery((prev) => ({ ...prev, status: e.target.value }))}
              >
                <option value="ALL">All statuses</option>
                <option value="OPEN">Open</option>
                <option value="IN_PROGRESS">In Progress</option>
                <option value="DISPUTED">Disputed</option>
                <option value="RESOLVED">Resolved</option>
                <option value="CLOSED">Closed</option>
              </select>
            </label>
            <label className="rq-field">
              <span className="rq-label">Priority order</span>
              <select
                className="rq-select"
                value={query.sort}
                onChange={(e) => setQuery((prev) => ({ ...prev, sort: e.target.value as RecoveryCasesQuery["sort"] }))}
              >
                <option value="DPD_DESC">Highest DPD first</option>
                <option value="OVERDUE_DESC">Highest overdue first</option>
                <option value="UPDATED_DESC">Recently updated</option>
                <option value="DPD_ASC">Lowest DPD first</option>
              </select>
            </label>
          </div>

          {warning ? (
            <div className="rq-alert rq-alert--warning">
              <span>{warning}</span>
            </div>
          ) : null}

          {loading ? <LoadingSkeleton rows={5} height={56} /> : null}
          {error ? <ErrorState message={error} onRetry={() => void loadCases(pagination.page, query)} /> : null}

          {!loading && !error && cases.length === 0 ? (
            <EmptyState
              title="No matching cases in your queue"
              description="Adjust your search or status filter to see assigned recovery accounts."
              action={
                query.search || query.status !== "ALL" ? (
                  <button
                    type="button"
                    className="rq-btn rq-btn--sm"
                    onClick={() => setQuery({ search: "", status: "ALL", sort: "DPD_DESC" })}
                  >
                    Reset filters
                  </button>
                ) : undefined
              }
            />
          ) : null}

          {!loading && !error && cases.length > 0 ? (
            <>
              <CaseTable cases={cases} onSelectCase={(c) => setSelectedCaseId(c.id)} />
              {pagination.totalPages > 1 ? (
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                  <span className="rq-num" style={{ fontSize: "13px", color: "var(--rq-ink-muted)" }}>
                    Page {pagination.page} of {pagination.totalPages} ({pagination.total} total)
                  </span>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button
                      type="button"
                      className="rq-btn rq-btn--sm"
                      disabled={pagination.page <= 1}
                      onClick={() => void loadCases(pagination.page - 1, query)}
                    >
                      Previous
                    </button>
                    <button
                      type="button"
                      className="rq-btn rq-btn--sm"
                      disabled={pagination.page >= pagination.totalPages}
                      onClick={() => void loadCases(pagination.page + 1, query)}
                    >
                      Next
                    </button>
                  </div>
                </div>
              ) : null}
            </>
          ) : null}
        </section>
      ) : (
        <section style={{ display: "grid", gap: "12px" }}>
          {followUpsLoading ? <LoadingSkeleton rows={4} height={64} /> : null}
          {followUpsError ? <ErrorState message={followUpsError} onRetry={() => void loadFollowUps()} /> : null}
          {!followUpsLoading && !followUpsError && followUps.length === 0 ? (
            <EmptyState title="No follow-ups due" description="Scheduled follow-up tasks from case details will appear here." />
          ) : null}
          {!followUpsLoading && !followUpsError && followUps.length > 0
            ? followUps.map((task) => (
                <article key={task.id} className="rq-card" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                  <div>
                    <div style={{ display: "flex", alignItems: "center", gap: "8px", flexWrap: "wrap" }}>
                      <span className="rq-mono" style={{ fontWeight: 700 }}>{task.case_ref ?? task.case_id}</span>
                      <StatusBadge status={task.task_status} />
                    </div>
                    <p style={{ margin: "6px 0 2px", fontWeight: 600 }}>{task.task_description ?? task.task_title}</p>
                    <p style={{ margin: 0, fontSize: "12.5px", color: "var(--rq-ink-muted)" }}>
                      Due {formatDateTime(task.due_at)}
                    </p>
                  </div>
                  <div style={{ display: "flex", gap: "8px" }}>
                    <button type="button" className="rq-btn rq-btn--sm" onClick={() => setSelectedCaseId(task.case_id)}>
                      Open case
                    </button>
                    {task.task_status !== "COMPLETED" ? (
                      <button
                        type="button"
                        className="rq-btn rq-btn--primary rq-btn--sm"
                        disabled={taskSubmittingId === task.id}
                        onClick={() => void handleCompleteTask(task)}
                      >
                        {taskSubmittingId === task.id ? "Saving…" : "Complete"}
                      </button>
                    ) : null}
                  </div>
                </article>
              ))
            : null}
        </section>
      )}

      <CaseDetailDrawer
        caseId={selectedCaseId}
        role="AGENT"
        onClose={() => setSelectedCaseId(null)}
        onUpdated={() => {
          void loadCases(pagination.page, query);
          void loadFollowUps();
        }}
      />
    </AppShell>
  );
}
