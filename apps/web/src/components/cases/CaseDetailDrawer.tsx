import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  addCaseNote,
  completeFollowUp,
  getBorrowerInteractions,
  getRecoveryCaseDetail,
  logBorrowerInteraction,
  recordContactAttempt,
  scheduleFollowUp,
  type BorrowerInteraction,
  type ContactAttemptInput,
  type RecoveryCaseDetail,
} from "../../services/recoveryCases";
import {
  addStaffAssistanceRequestUpdate,
  getCaseAssistanceRequests,
  type AssistanceRequest,
  type AssistanceRequestStatus,
} from "../../services/assistanceRequests";
import type { WorkspaceRole } from "../../services/sessionHelpers";
import { formatCurrency, formatDate, formatDateTime, formatEnumLabel } from "../../utils/format";
import { Drawer } from "../ui/Drawer";
import { StatusBadge } from "../ui/Badges";
import { EmptyState, ErrorState, LoadingSkeleton } from "../ui/States";
import { RiskRationaleCard } from "./RiskRationaleCard";

type DetailTab = "overview" | "actions" | "payments" | "assistance";

export function CaseDetailDrawer({
  caseId,
  role,
  onClose,
  onUpdated,
}: {
  caseId: string | null;
  role: WorkspaceRole;
  onClose: () => void;
  onUpdated?: () => void;
}) {
  const [tab, setTab] = useState<DetailTab>("overview");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [detail, setDetail] = useState<RecoveryCaseDetail | null>(null);
  const [interactions, setInteractions] = useState<BorrowerInteraction[]>([]);
  const [requests, setRequests] = useState<AssistanceRequest[]>([]);

  // Action states (preserved on failure)
  const [actionBanner, setActionBanner] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  const [interactionChannel, setInteractionChannel] = useState<BorrowerInteraction["channel"]>("CALL");
  const [interactionOutcome, setInteractionOutcome] = useState<BorrowerInteraction["outcome"]>("ANSWERED");
  const [interactionNotes, setInteractionNotes] = useState("");
  const [nextAction, setNextAction] = useState("");

  const [contactChannel, setContactChannel] = useState<ContactAttemptInput["channel"]>("VOICE_CALL");
  const [contactOutcome, setContactOutcome] = useState<ContactAttemptInput["outcome"]>("ANSWERED");
  const [contactRemarks, setContactRemarks] = useState("");
  const [followUpDue, setFollowUpDue] = useState("");
  const [followUpDesc, setFollowUpDesc] = useState("");
  const [noteText, setNoteText] = useState("");

  const [replyDrafts, setReplyDrafts] = useState<Record<string, { response: string; status: AssistanceRequestStatus }>>({});

  const loadAll = useCallback(async (id: string) => {
    setLoading(true);
    setError(null);
    try {
      const [detailRes, interactionsRes, requestsRes] = await Promise.all([
        getRecoveryCaseDetail(id),
        getBorrowerInteractions(id),
        getCaseAssistanceRequests(id),
      ]);
      if (detailRes.data) setDetail(detailRes.data);
      setInteractions(interactionsRes.data?.interactions ?? []);
      setRequests(requestsRes.data?.requests ?? []);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not load case details.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const t = window.setTimeout(() => {
      if (!caseId) {
        setDetail(null);
        setActionBanner(null);
        return;
      }
      setTab("overview");
      void loadAll(caseId);
    }, 0);
    return () => window.clearTimeout(t);
  }, [caseId, loadAll]);

  const handleInteractionSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!caseId) return;
    if (!interactionNotes.trim()) {
      setActionBanner({ kind: "error", text: "Enter notes before recording the interaction." });
      return;
    }
    setSubmitting(true);
    setActionBanner(null);
    try {
      await logBorrowerInteraction(caseId, {
        channel: interactionChannel,
        outcome: interactionOutcome,
        notes: interactionNotes.trim(),
        nextAction: nextAction.trim() || null,
      });
      setInteractionNotes("");
      setNextAction("");
      setActionBanner({ kind: "success", text: "Interaction logged to case timeline." });
      await loadAll(caseId);
      onUpdated?.();
    } catch (err) {
      setActionBanner({ kind: "error", text: err instanceof Error ? err.message : "Interaction failed." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleContactAttempt = async (e: FormEvent) => {
    e.preventDefault();
    if (!caseId) return;
    if (!contactRemarks.trim()) {
      setActionBanner({ kind: "error", text: "Enter remarks for this contact attempt." });
      return;
    }
    setSubmitting(true);
    setActionBanner(null);
    try {
      await recordContactAttempt(caseId, {
        channel: contactChannel,
        attemptedAt: new Date().toISOString(),
        outcome: contactOutcome,
        remarks: contactRemarks.trim(),
        followUpRequired: contactOutcome !== "ANSWERED",
      });
      setContactRemarks("");
      setActionBanner({ kind: "success", text: "Contact attempt recorded under contact policy." });
      await loadAll(caseId);
      onUpdated?.();
    } catch (err) {
      setActionBanner({
        kind: "error",
        text: err instanceof Error ? err.message : "Blocked by contact policy or API validation.",
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleNoteSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!caseId || !noteText.trim()) return;
    setSubmitting(true);
    setActionBanner(null);
    try {
      await addCaseNote(caseId, noteText.trim());
      setNoteText("");
      setActionBanner({ kind: "success", text: "Case note added." });
      await loadAll(caseId);
    } catch (err) {
      setActionBanner({ kind: "error", text: err instanceof Error ? err.message : "Failed to save note." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleScheduleFollowUp = async (e: FormEvent) => {
    e.preventDefault();
    if (!caseId || !followUpDue || !followUpDesc.trim()) {
      setActionBanner({ kind: "error", text: "Provide both due date/time and task description." });
      return;
    }
    setSubmitting(true);
    setActionBanner(null);
    try {
      await scheduleFollowUp(caseId, {
        dueAt: new Date(followUpDue).toISOString(),
        description: followUpDesc.trim(),
      });
      setFollowUpDue("");
      setFollowUpDesc("");
      setActionBanner({ kind: "success", text: "Follow-up task scheduled." });
      await loadAll(caseId);
      onUpdated?.();
    } catch (err) {
      setActionBanner({ kind: "error", text: err instanceof Error ? err.message : "Failed to schedule follow-up." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleCompleteTask = async (taskId: string) => {
    if (!caseId) return;
    setSubmitting(true);
    setActionBanner(null);
    try {
      await completeFollowUp(caseId, taskId, "Completed in workspace");
      setActionBanner({ kind: "success", text: "Follow-up marked complete." });
      await loadAll(caseId);
      onUpdated?.();
    } catch (err) {
      setActionBanner({ kind: "error", text: err instanceof Error ? err.message : "Could not complete follow-up." });
    } finally {
      setSubmitting(false);
    }
  };

  const handleReplyAssistance = async (reqItem: AssistanceRequest) => {
    if (!caseId) return;
    const draft = replyDrafts[reqItem.id] ?? { response: "", status: "UNDER_REVIEW" as AssistanceRequestStatus };
    if (!draft.response.trim()) {
      setActionBanner({ kind: "error", text: "Enter a response message before saving." });
      return;
    }
    setSubmitting(true);
    setActionBanner(null);
    try {
      await addStaffAssistanceRequestUpdate(caseId, reqItem.id, {
        response: draft.response.trim(),
        status: draft.status,
      });
      setReplyDrafts((prev) => ({ ...prev, [reqItem.id]: { ...draft, response: "" } }));
      setActionBanner({ kind: "success", text: "Assistance request updated." });
      await loadAll(caseId);
    } catch (err) {
      setActionBanner({ kind: "error", text: err instanceof Error ? err.message : "Failed to update request." });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Drawer
      open={Boolean(caseId)}
      title={detail ? `Case ${detail.case.case_ref}` : "Case details"}
      subtitle={detail?.borrower ? `${detail.borrower.full_name} · ${detail.borrower.borrower_ref}` : undefined}
      onClose={onClose}
    >
      {loading ? <LoadingSkeleton rows={5} height={54} /> : null}
      {error && caseId ? <ErrorState message={error} onRetry={() => void loadAll(caseId)} /> : null}

      {!loading && !error && detail ? (
        <>
          <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }} role="tablist" aria-label="Case sections">
            {(
              [
                ["overview", "Overview & Risk"],
                ["actions", "Timeline & Actions"],
                ["payments", "Payments & EMIs"],
                ["assistance", `Assistance (${requests.length})`],
              ] as const
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                role="tab"
                aria-selected={tab === key}
                className={`rq-btn rq-btn--sm${tab === key ? " rq-btn--primary" : ""}`}
                onClick={() => setTab(key)}
              >
                {label}
              </button>
            ))}
          </div>

          {actionBanner ? (
            <div className={`rq-alert ${actionBanner.kind === "error" ? "rq-alert--error" : "rq-alert--success"}`} role="status">
              <span>{actionBanner.text}</span>
            </div>
          ) : null}

          {tab === "overview" ? (
            <div style={{ display: "grid", gap: "14px" }}>
              <div className="rq-card" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))", gap: "12px" }}>
                <div>
                  <p className="rq-kpi-label">Overdue</p>
                  <p className="rq-num" style={{ margin: 0, fontWeight: 700, fontSize: "18px" }}>
                    {formatCurrency(detail.case.overdue_amount, detail.loan?.currency)}
                  </p>
                </div>
                <div>
                  <p className="rq-kpi-label">DPD / Missed EMIs</p>
                  <p className="rq-num" style={{ margin: 0, fontWeight: 700, fontSize: "18px" }}>
                    {detail.case.dpd}d · {detail.case.missed_emi_count}
                  </p>
                </div>
                <div>
                  <p className="rq-kpi-label">Status</p>
                  <StatusBadge status={detail.case.status} />
                </div>
              </div>

              {detail.borrower ? (
                <div className="rq-card" style={{ display: "grid", gap: "6px", fontSize: "13.5px" }}>
                  <p className="rq-kpi-label">Borrower & Loan Context</p>
                  <p style={{ margin: 0 }}>
                    <strong>{detail.borrower.full_name}</strong> · Lang: {detail.borrower.preferred_language}
                  </p>
                  <p style={{ margin: 0, color: "var(--rq-ink-muted)" }}>
                    Phone: <span className="rq-mono">{detail.borrower.phone_e164 ?? "—"}</span> · Email: {detail.borrower.email ?? "—"}
                  </p>
                  {detail.loan ? (
                    <p style={{ margin: 0, color: "var(--rq-ink-muted)" }}>
                      Account <span className="rq-mono">{detail.loan.account_number_masked ?? detail.loan.account_ref}</span> ({detail.loan.product_type}) · Principal {formatCurrency(detail.loan.outstanding_principal, detail.loan.currency)}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <RiskRationaleCard assessment={detail.riskAssessment} warning={detail.riskAssessmentWarning} />
            </div>
          ) : null}

          {tab === "actions" ? (
            <div style={{ display: "grid", gap: "16px" }}>
              {role === "AGENT" ? (
                <form className="rq-card" onSubmit={handleInteractionSubmit} style={{ display: "grid", gap: "10px" }}>
                  <p className="rq-kpi-label" style={{ margin: 0 }}>Record Borrower Interaction</p>
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                    <label className="rq-field">
                      <span className="rq-label">Channel</span>
                      <select
                        className="rq-select"
                        value={interactionChannel}
                        onChange={(e) => setInteractionChannel(e.target.value as BorrowerInteraction["channel"])}
                      >
                        <option value="CALL">Call</option>
                        <option value="SMS">SMS</option>
                        <option value="EMAIL">Email</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </label>
                    <label className="rq-field">
                      <span className="rq-label">Outcome</span>
                      <select
                        className="rq-select"
                        value={interactionOutcome}
                        onChange={(e) => setInteractionOutcome(e.target.value as BorrowerInteraction["outcome"])}
                      >
                        <option value="ANSWERED">Answered</option>
                        <option value="NO_RESPONSE">No response</option>
                        <option value="PROMISE_TO_PAY">Promise to pay</option>
                        <option value="DISPUTE">Dispute</option>
                        <option value="ASSISTANCE_REQUESTED">Assistance requested</option>
                        <option value="OTHER">Other</option>
                      </select>
                    </label>
                  </div>
                  <label className="rq-field">
                    <span className="rq-label">Interaction notes</span>
                    <textarea
                      className="rq-textarea"
                      value={interactionNotes}
                      onChange={(e) => setInteractionNotes(e.target.value)}
                      placeholder="Summarize what the borrower shared and next commitment..."
                    />
                  </label>
                  <label className="rq-field">
                    <span className="rq-label">Next action (optional)</span>
                    <input
                      className="rq-input"
                      value={nextAction}
                      onChange={(e) => setNextAction(e.target.value)}
                      placeholder="e.g. Confirm UPI payment receipt"
                    />
                  </label>
                  <button type="submit" className="rq-btn rq-btn--primary" disabled={submitting}>
                    {submitting ? "Saving..." : "Log interaction"}
                  </button>
                </form>
              ) : (
                <div className="rq-alert">
                  <span>Viewing timeline in manager oversight mode. Field interaction logging & task completion are restricted to assigned agents.</span>
                </div>
              )}

              <form className="rq-card" onSubmit={handleContactAttempt} style={{ display: "grid", gap: "10px" }}>
                <p className="rq-kpi-label" style={{ margin: 0 }}>Contact Policy Attempt Check</p>
                <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "10px" }}>
                  <label className="rq-field">
                    <span className="rq-label">Channel</span>
                    <select
                      className="rq-select"
                      value={contactChannel}
                      onChange={(e) => setContactChannel(e.target.value as ContactAttemptInput["channel"])}
                    >
                      <option value="VOICE_CALL">Voice call</option>
                      <option value="SMS">SMS (Policy gated)</option>
                      <option value="WHATSAPP">WhatsApp (Policy gated)</option>
                      <option value="EMAIL">Email</option>
                    </select>
                  </label>
                  <label className="rq-field">
                    <span className="rq-label">Outcome</span>
                    <select
                      className="rq-select"
                      value={contactOutcome}
                      onChange={(e) => setContactOutcome(e.target.value as ContactAttemptInput["outcome"])}
                    >
                      <option value="ANSWERED">Answered</option>
                      <option value="UNANSWERED">Unanswered</option>
                      <option value="BUSY">Busy</option>
                      <option value="INVALID_NUMBER">Invalid number</option>
                    </select>
                  </label>
                </div>
                <label className="rq-field">
                  <span className="rq-label">Remarks</span>
                  <input
                    className="rq-input"
                    value={contactRemarks}
                    onChange={(e) => setContactRemarks(e.target.value)}
                    placeholder="Call or contact remarks..."
                  />
                </label>
                <button type="submit" className="rq-btn" disabled={submitting}>
                  {submitting ? "Submitting..." : "Submit contact attempt"}
                </button>
              </form>

              <form className="rq-card" onSubmit={handleScheduleFollowUp} style={{ display: "grid", gap: "10px" }}>
                <p className="rq-kpi-label" style={{ margin: 0 }}>Schedule Follow-Up Task</p>
                <label className="rq-field">
                  <span className="rq-label">Due date & time</span>
                  <input
                    type="datetime-local"
                    className="rq-input"
                    value={followUpDue}
                    onChange={(e) => setFollowUpDue(e.target.value)}
                  />
                </label>
                <label className="rq-field">
                  <span className="rq-label">Task description</span>
                  <input
                    className="rq-input"
                    value={followUpDesc}
                    onChange={(e) => setFollowUpDesc(e.target.value)}
                    placeholder="Follow up on repayment arrangement"
                  />
                </label>
                <button type="submit" className="rq-btn" disabled={submitting}>
                  Schedule follow-up
                </button>
              </form>

              <form className="rq-card" onSubmit={handleNoteSubmit} style={{ display: "grid", gap: "8px" }}>
                <label className="rq-field">
                  <span className="rq-label">Quick Case Note</span>
                  <textarea
                    className="rq-textarea"
                    value={noteText}
                    onChange={(e) => setNoteText(e.target.value)}
                    placeholder="Add internal audit note..."
                  />
                </label>
                <button type="submit" className="rq-btn" disabled={submitting}>
                  Save note
                </button>
              </form>

              <div className="rq-card" style={{ display: "grid", gap: "10px" }}>
                <p className="rq-kpi-label" style={{ margin: 0 }}>Recorded Interactions ({interactions.length})</p>
                {interactions.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "13px", color: "var(--rq-ink-muted)" }}>No interactions logged yet.</p>
                ) : (
                  interactions.map((item) => (
                    <div key={item.id} style={{ borderTop: "1px solid var(--rq-border)", paddingTop: "8px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", gap: "8px", fontSize: "12.5px" }}>
                        <strong>{formatEnumLabel(item.channel)} · {formatEnumLabel(item.outcome)}</strong>
                        <span className="rq-num" style={{ color: "var(--rq-ink-muted)" }}>{formatDateTime(item.interaction_at)}</span>
                      </div>
                      <p style={{ margin: "4px 0 0", fontSize: "13px" }}>{item.notes}</p>
                    </div>
                  ))
                )}
              </div>

              {detail.activity.tasks.length > 0 ? (
                <div className="rq-card" style={{ display: "grid", gap: "8px" }}>
                  <p className="rq-kpi-label" style={{ margin: 0 }}>Case Tasks</p>
                  {detail.activity.tasks.map((task) => {
                    const tId = String(task.id ?? "");
                    const status = String(task.task_status ?? "OPEN");
                    return (
                      <div key={tId} style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px", borderTop: "1px solid var(--rq-border)", paddingTop: "8px" }}>
                        <div>
                          <p style={{ margin: 0, fontWeight: 600, fontSize: "13px" }}>{String(task.task_title ?? task.task_description ?? "Task")}</p>
                          <p style={{ margin: "2px 0 0", fontSize: "12px", color: "var(--rq-ink-muted)" }}>
                            Due {formatDateTime(task.due_at as string | null)} · {status}
                          </p>
                        </div>
                        {role === "AGENT" && status !== "COMPLETED" ? (
                          <button type="button" className="rq-btn rq-btn--sm" disabled={submitting} onClick={() => void handleCompleteTask(tId)}>
                            Complete
                          </button>
                        ) : null}
                      </div>
                    );
                  })}
                </div>
              ) : null}
            </div>
          ) : null}

          {tab === "payments" ? (
            <div style={{ display: "grid", gap: "14px" }}>
              <div className="rq-card" style={{ display: "grid", gap: "8px" }}>
                <p className="rq-kpi-label" style={{ margin: 0 }}>EMI Schedule ({detail.emis.length})</p>
                {detail.emis.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "13px", color: "var(--rq-ink-muted)" }}>No EMI records returned for this loan.</p>
                ) : (
                  detail.emis.map((emi) => (
                    <div key={emi.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", borderTop: "1px solid var(--rq-border)", paddingTop: "6px" }}>
                      <span>EMI #{emi.installment_number} · Due {formatDate(emi.due_date)}</span>
                      <span className="rq-num">{formatCurrency(emi.paid_amount)} / {formatCurrency(emi.due_amount)} ({emi.status})</span>
                    </div>
                  ))
                )}
              </div>

              <div className="rq-card" style={{ display: "grid", gap: "8px" }}>
                <p className="rq-kpi-label" style={{ margin: 0 }}>Payment Orders ({detail.payments.orders.length})</p>
                {detail.payments.orders.length === 0 ? (
                  <p style={{ margin: 0, fontSize: "13px", color: "var(--rq-ink-muted)" }}>No payment orders created yet.</p>
                ) : (
                  detail.payments.orders.map((order) => (
                    <div key={order.id} style={{ display: "flex", justifyContent: "space-between", fontSize: "13px", borderTop: "1px solid var(--rq-border)", paddingTop: "6px" }}>
                      <span className="rq-mono">{order.order_number} ({order.provider})</span>
                      <span className="rq-num">{formatCurrency(order.amount, order.currency)} · {order.status}</span>
                    </div>
                  ))
                )}
              </div>
            </div>
          ) : null}

          {tab === "assistance" ? (
            <div style={{ display: "grid", gap: "12px" }}>
              {requests.length === 0 ? (
                <EmptyState title="No assistance requests" description="No borrower assistance requests or disputes are linked to this case." />
              ) : (
                requests.map((reqItem) => {
                  const draft = replyDrafts[reqItem.id] ?? { response: "", status: reqItem.status };
                  return (
                    <div key={reqItem.id} className="rq-card" style={{ display: "grid", gap: "10px" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "8px" }}>
                        <strong>{reqItem.title}</strong>
                        <StatusBadge status={reqItem.status} />
                      </div>
                      <p style={{ margin: 0, fontSize: "13px", color: "var(--rq-ink-muted)" }}>{reqItem.description}</p>
                      <div style={{ display: "grid", gap: "8px", borderTop: "1px solid var(--rq-border)", paddingTop: "8px" }}>
                        <select
                          className="rq-select"
                          value={draft.status}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [reqItem.id]: { ...draft, status: e.target.value as AssistanceRequestStatus },
                            }))
                          }
                        >
                          <option value="OPEN">Open</option>
                          <option value="UNDER_REVIEW">Under Review</option>
                          <option value="NEEDS_INFORMATION">Needs Information</option>
                          <option value="RESOLVED">Resolved</option>
                          <option value="CLOSED">Closed</option>
                        </select>
                        <textarea
                          className="rq-textarea"
                          value={draft.response}
                          onChange={(e) =>
                            setReplyDrafts((prev) => ({
                              ...prev,
                              [reqItem.id]: { ...draft, response: e.target.value },
                            }))
                          }
                          placeholder="Write respectful staff response visible to borrower..."
                        />
                        <button
                          type="button"
                          className="rq-btn rq-btn--primary rq-btn--sm"
                          disabled={submitting}
                          onClick={() => void handleReplyAssistance(reqItem)}
                        >
                          Send update
                        </button>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          ) : null}
        </>
      ) : null}
    </Drawer>
  );
}
