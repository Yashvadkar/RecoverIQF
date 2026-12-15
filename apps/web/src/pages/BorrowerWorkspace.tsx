import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  createBorrowerAssistanceRequest,
  getBorrowerAssistanceRequest,
  getBorrowerAssistanceRequests,
  getBorrowerPortalCases,
  type AssistanceRequest,
  type AssistanceRequestHistoryEntry,
  type AssistanceRequestType,
  type BorrowerPortalCase,
} from "../services/assistanceRequests";
import { useSessionContext } from "../services/sessionHelpers";
import { formatDateTime, formatEnumLabel } from "../utils/format";
import { AppShell } from "../components/ui/AppShell";
import { StatusBadge } from "../components/ui/Badges";
import { Drawer } from "../components/ui/Drawer";
import { EmptyState, ErrorState, IntegrationNotice, LoadingSkeleton } from "../components/ui/States";

const REQUEST_TYPES: Array<{ value: AssistanceRequestType; label: string }> = [
  { value: "REPAYMENT_ASSISTANCE", label: "Help with repayments" },
  { value: "PAYMENT_DISPUTE", label: "Payment or balance dispute" },
  { value: "ACCOUNT_ISSUE", label: "Incorrect account information" },
  { value: "COMPLAINT", label: "Concern about communication or conduct" },
  { value: "OTHER", label: "Something else" },
];

export function BorrowerWorkspace() {
  const { session, logout } = useSessionContext();

  const [cases, setCases] = useState<BorrowerPortalCase[]>([]);
  const [requests, setRequests] = useState<AssistanceRequest[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [caseId, setCaseId] = useState("");
  const [requestType, setRequestType] = useState<AssistanceRequestType>("REPAYMENT_ASSISTANCE");
  const [title, setTitle] = useState("");
  const [description, setDescription] = useState("");
  const [preferredResolution, setPreferredResolution] = useState("");
  const [saving, setSaving] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const [selectedReq, setSelectedReq] = useState<AssistanceRequest | null>(null);
  const [selectedHistory, setSelectedHistory] = useState<AssistanceRequestHistoryEntry[]>([]);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);

  const loadBorrowerData = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [casesRes, reqRes] = await Promise.all([
        getBorrowerPortalCases(),
        getBorrowerAssistanceRequests(),
      ]);
      const loadedCases = casesRes.data?.cases ?? [];
      setCases(loadedCases);
      setCaseId((prev) => prev || loadedCases[0]?.case_id || "");
      setRequests(reqRes.data?.requests ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load your account and assistance requests.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      void loadBorrowerData();
    }, 0);
    return () => window.clearTimeout(t);
  }, [loadBorrowerData]);

  const openRequestDetail = async (id: string) => {
    setDetailLoading(true);
    setDetailError(null);
    try {
      const res = await getBorrowerAssistanceRequest(id);
      if (res.data) {
        setSelectedReq(res.data.request);
        setSelectedHistory(res.data.history);
      }
    } catch (err) {
      setDetailError(err instanceof Error ? err.message : "Could not load request history.");
    } finally {
      setDetailLoading(false);
    }
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!caseId) {
      setFormError("Select your case reference.");
      return;
    }
    if (title.trim().length < 4) {
      setFormError("Enter a concise summary (at least 4 characters).");
      return;
    }
    if (description.trim().length < 10) {
      setFormError("Describe your request or dispute in at least 10 characters.");
      return;
    }

    setSaving(true);
    setFormError(null);
    setSuccessMsg(null);
    try {
      await createBorrowerAssistanceRequest({
        caseId,
        requestType,
        title: title.trim(),
        description: description.trim(),
        preferredResolution: preferredResolution.trim() || undefined,
      });
      setTitle("");
      setDescription("");
      setPreferredResolution("");
      setSuccessMsg("Your request has been recorded and sent to the recovery support team.");
      await loadBorrowerData();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Unable to submit request.");
    } finally {
      setSaving(false);
    }
  };

  return (
    <AppShell
      roleLabel="Borrower Self-Service"
      userEmail={session?.user.email}
      navItems={[{ to: "/borrower", label: "My Requests", badge: String(requests.length) }]}
      title="Borrower Support & Requests"
      subtitle="Review linked case references, raise assistance or dispute requests, and track staff responses."
      actions={
        <button type="button" className="rq-btn rq-btn--sm" onClick={() => void loadBorrowerData()}>
          Refresh
        </button>
      }
      onSignOut={() => void logout()}
    >
      <IntegrationNotice
        title="Payment Options & EMI Breakdown Pending Borrower Endpoint"
        detail="GET /api/v1/borrower/cases currently returns linked case references only. Self-service payment initiation will connect once the backend borrower payment endpoint is added."
      />

      {loading ? <LoadingSkeleton rows={4} height={60} /> : null}
      {error ? <ErrorState message={error} onRetry={() => void loadBorrowerData()} /> : null}

      {!loading && !error ? (
        <div style={{ display: "grid", gap: "18px" }}>
          <section className="rq-card" style={{ display: "grid", gap: "10px" }}>
            <p className="rq-kpi-label" style={{ margin: 0 }}>Linked Cases ({cases.length})</p>
            {cases.length === 0 ? (
              <p style={{ margin: 0, fontSize: "13.5px", color: "var(--rq-ink-muted)" }}>
                No active cases are linked to this borrower account.
              </p>
            ) : (
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                {cases.map((c) => (
                  <span key={c.case_id} className="rq-badge rq-badge--teal rq-mono">
                    {c.case_ref}
                  </span>
                ))}
              </div>
            )}
          </section>

          <form className="rq-card" onSubmit={handleSubmit} style={{ display: "grid", gap: "12px" }} noValidate>
            <p className="rq-kpi-label" style={{ margin: 0 }}>Submit Assistance Request or Dispute</p>
            {formError ? <div className="rq-alert rq-alert--error"><span>{formError}</span></div> : null}
            {successMsg ? <div className="rq-alert rq-alert--success"><span>{successMsg}</span></div> : null}

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(210px, 1fr))", gap: "10px" }}>
              <label className="rq-field">
                <span className="rq-label">Case reference</span>
                <select className="rq-select" value={caseId} onChange={(e) => setCaseId(e.target.value)} disabled={saving || cases.length === 0}>
                  {cases.map((c) => (
                    <option key={c.case_id} value={c.case_id}>{c.case_ref}</option>
                  ))}
                </select>
              </label>

              <label className="rq-field">
                <span className="rq-label">Request category</span>
                <select
                  className="rq-select"
                  value={requestType}
                  onChange={(e) => setRequestType(e.target.value as AssistanceRequestType)}
                  disabled={saving}
                >
                  {REQUEST_TYPES.map((t) => (
                    <option key={t.value} value={t.value}>{t.label}</option>
                  ))}
                </select>
              </label>
            </div>

            <label className="rq-field">
              <span className="rq-label">Subject</span>
              <input
                className="rq-input"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Brief summary of your request"
                disabled={saving}
              />
            </label>

            <label className="rq-field">
              <span className="rq-label">Details</span>
              <textarea
                className="rq-textarea"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Share details, payment reference numbers, or hardship timeline…"
                disabled={saving}
              />
            </label>

            <label className="rq-field">
              <span className="rq-label">Preferred resolution (optional)</span>
              <input
                className="rq-input"
                value={preferredResolution}
                onChange={(e) => setPreferredResolution(e.target.value)}
                placeholder="e.g. Revise due date or reconcile receipt"
                disabled={saving}
              />
            </label>

            <button type="submit" className="rq-btn rq-btn--primary" disabled={saving || cases.length === 0}>
              {saving ? "Submitting…" : "Submit request"}
            </button>
          </form>

          <section style={{ display: "grid", gap: "10px" }}>
            <p className="rq-kpi-label" style={{ margin: 0 }}>Request History ({requests.length})</p>
            {requests.length === 0 ? (
              <EmptyState title="No assistance requests submitted" description="Submitted requests and staff updates will be tracked here." />
            ) : (
              requests.map((item) => (
                <article key={item.id} className="rq-card rq-card--interactive" style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                  <div>
                    <div style={{ display: "flex", gap: "8px", alignItems: "center", flexWrap: "wrap" }}>
                      <strong>{item.title}</strong>
                      <StatusBadge status={item.status} />
                    </div>
                    <p style={{ margin: "4px 0 0", fontSize: "13px", color: "var(--rq-ink-muted)" }}>
                      {formatEnumLabel(item.request_type)} · Updated {formatDateTime(item.updated_at)}
                    </p>
                  </div>
                  <button type="button" className="rq-btn rq-btn--sm" onClick={() => void openRequestDetail(item.id)}>
                    View timeline
                  </button>
                </article>
              ))
            )}
          </section>
        </div>
      ) : null}

      <Drawer
        open={Boolean(selectedReq) || detailLoading}
        title={selectedReq ? selectedReq.title : "Request timeline"}
        subtitle={selectedReq ? formatEnumLabel(selectedReq.request_type) : undefined}
        onClose={() => {
          setSelectedReq(null);
          setSelectedHistory([]);
          setDetailError(null);
        }}
      >
        {detailLoading ? <LoadingSkeleton rows={3} height={48} /> : null}
        {detailError ? <ErrorState message={detailError} /> : null}
        {selectedReq ? (
          <div style={{ display: "grid", gap: "14px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
              <StatusBadge status={selectedReq.status} />
              <span className="rq-num" style={{ fontSize: "12.5px", color: "var(--rq-ink-muted)" }}>
                Created {formatDateTime(selectedReq.created_at)}
              </span>
            </div>
            <p style={{ margin: 0, fontSize: "14px" }}>{selectedReq.description}</p>
            <div style={{ display: "grid", gap: "8px", borderTop: "1px solid var(--rq-border)", paddingTop: "12px" }}>
              <p className="rq-kpi-label" style={{ margin: 0 }}>Staff & Request Timeline</p>
              {selectedHistory.length === 0 ? (
                <p style={{ margin: 0, fontSize: "13px", color: "var(--rq-ink-muted)" }}>No timeline events yet.</p>
              ) : (
                selectedHistory.map((h) => (
                  <div key={h.id} className="rq-card" style={{ padding: "10px 12px" }}>
                    <div style={{ display: "flex", justifyContent: "space-between", fontSize: "12px", color: "var(--rq-ink-muted)" }}>
                      <strong>{h.actor_name} ({formatEnumLabel(h.actor_role)})</strong>
                      <span className="rq-num">{formatDateTime(h.created_at)}</span>
                    </div>
                    {h.message ? <p style={{ margin: "6px 0 0", fontSize: "13.5px" }}>{h.message}</p> : null}
                  </div>
                ))
              )}
            </div>
          </div>
        ) : null}
      </Drawer>
    </AppShell>
  );
}
