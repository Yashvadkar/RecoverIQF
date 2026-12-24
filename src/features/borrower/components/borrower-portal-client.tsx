"use client";

import { RevealText } from "@/components/ui/reveal-text";
import * as React from "react";
import {
  AlertTriangle,
  CheckCircle2,
  CreditCard,
  FileText,
  HelpCircle,
  Lock,
  LogOut,
  Mail,
  MessageSquare,
  Phone,
  Receipt,
  RefreshCw,
  ShieldCheck,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { InputField } from "@/components/ui/input";
import { VaultLogo } from "@/components/ui/vault-logo";
import styles from "./borrower.module.css";
import { AccountGuide } from "./account-guide";
import { BorrowerFields } from "./borrower-fields";
import { TextareaField } from "@/components/ui/textarea";
import { getDayKeyIST, formatDateIST, formatDateTimeIST, formatINR } from "@/lib/format";

interface LinkResponse {
  status: "ok" | "invalid" | "expired" | "revoked" | "locked";
  masked_phone?: string;
  has_email?: boolean;
  retry_after_s?: number;
}

interface BorrowerSummary {
  lender_name: string;
  status: "payment_due" | "promise_recorded" | "dispute_under_review" | "paid" | "closed";
  case_open: boolean;
  account_masked: string;
  masked_name: string;
  language: string;
  product: string;
  emi_amount: number;
  outstanding_amount: number;
  overdue_amount: number;
  amount_recovered: number;
  amount_remaining: number;
  missed_emis: number;
  overdue_since: string | null;
  days_past_due: number;
  open_promise: { date: string; amount: number } | null;
  dispute: { status: string; raised_at: string; resolved_at: string | null } | null;
  pending_payment: { amount: number; created_at: string; url: string | null } | null;
  requests: Array<{
    kind: "callback" | "hardship" | "extension" | "settlement";
    status: "open" | "in_progress" | "resolved" | "declined";
    created_at: string;
    resolved_at: string | null;
  }>;
  contact_window: { start: string; end: string; tz: string };
  reminder_limits: { per_day: number; per_week: number };
}

interface BorrowerPayment {
  ref: string;
  amount: number;
  method: string;
  status: "confirmed" | "initiated";
  receipt_no: string | null;
  at: string;
}

interface BorrowerMessage {
  at: string;
  channel: string;
  kind: string;
}

interface ReceiptDetail {
  receipt_no: string;
  amount: number;
  method: string;
  paid_at: string;
  account_masked: string;
  lender_name: string;
}

const PORTAL_HEADERS = {
  "Content-Type": "application/json",
  "x-riq-portal": "1",
};

function friendlyReason(reason?: string, retryAfterS?: number): string {
  const wait = retryAfterS ? ` Please try again in ${Math.ceil(retryAfterS / 60)} minute(s).` : "";
  switch (reason) {
    case "invalid":
      return "This link is not valid. Please check the link in your latest reminder.";
    case "expired":
      return "This link has expired. Please request a fresh reminder from your lender.";
    case "revoked":
      return "This link is no longer active.";
    case "locked":
      return `Too many incorrect attempts. This link is temporarily locked.${wait}`;
    case "rate_limited":
    case "too_many_requests":
      return `Too many requests. Please wait a moment before trying again.${wait}`;
    case "no_contact":
      return "No registered phone or email is available for this channel.";
    case "send_failed":
      return "We could not send the verification code right now. Please try again.";
    case "link_unavailable":
      return "Payment link is temporarily unavailable. Please try again shortly.";
    case "wrong_code":
      return "That 6-digit code did not match. Please check and try again.";
    case "no_active_code":
      return "Your verification code has expired. Please request a new code.";
    case "invalid_reason":
      return "Please enter a dispute reason between 5 and 500 characters.";
    case "invalid_kind":
      return "Please select a valid help request type.";
    case "invalid_note":
      return "Your note must be 300 characters or fewer.";
    case "invalid_window":
      return "Please select a valid preferred time window.";
    case "already_open":
      return "You already have an open request of this type.";
    case "case_closed":
      return "This account is already settled or closed.";
    case "unavailable":
      return "Service is temporarily unavailable. Please try again shortly.";
    default:
      return "Something went wrong. Please try again.";
  }
}

export function BorrowerPortalClient({ token }: { token: string }) {
  const [stage, setStage] = React.useState<"loading" | "link_error" | "otp" | "portal">("loading");
  const [linkInfo, setLinkInfo] = React.useState<LinkResponse | null>(null);
  const [errorMsg, setErrorMsg] = React.useState<string | null>(null);

  // OTP state
  const [channel, setChannel] = React.useState<"sms" | "email">("sms");
  const [sentTo, setSentTo] = React.useState<string | null>(null);
  const [demoNotice, setDemoNotice] = React.useState<string | null>(null);
  const [demoCode, setDemoCode] = React.useState<string | null>(null);
  const [resendLeft, setResendLeft] = React.useState(0);
  const [otpCode, setOtpCode] = React.useState("");
  const [attemptsLeft, setAttemptsLeft] = React.useState<number | null>(null);
  const [pending, setPending] = React.useState<string | null>(null);
  const busy = pending !== null;
  const [promiseNotice,setPromiseNotice]=React.useState("");
  const [today]=React.useState(()=>getDayKeyIST(Date.now()));
  const [tab, setTab] = React.useState("Activity");
  const [paymentNotice, setPaymentNotice] = React.useState("");
  const receiptRef = React.useRef<HTMLDivElement>(null);

  // Portal data
  const [summary, setSummary] = React.useState<BorrowerSummary | null>(null);
  const [payments, setPayments] = React.useState<BorrowerPayment[]>([]);
  const [messages, setMessages] = React.useState<BorrowerMessage[]>([]);
  const [receipt, setReceipt] = React.useState<ReceiptDetail | null>(null);

  // Forms
  const [disputeReason, setDisputeReason] = React.useState("");
  const [disputeFeedback, setDisputeFeedback] = React.useState<string | null>(null);
  const [reqKind, setReqKind] = React.useState<"callback" | "hardship" | "extension" | "settlement">("callback");
  const [reqWindow, setReqWindow] = React.useState<"morning" | "afternoon" | "evening">("morning");
  const [reqNote, setReqNote] = React.useState("");
  const [reqFeedback, setReqFeedback] = React.useState<string | null>(null);

  const loadMe = React.useCallback(async (): Promise<boolean> => {
    const res = await fetch("/api/borrower/me", { cache: "no-store" });
    if (res.status === 401) {
      return false;
    }
    if (!res.ok) {
      setErrorMsg(friendlyReason("unavailable"));
      return false;
    }
    const data = await res.json();
    setSummary(data.summary);
    setPayments(data.payments ?? []);
    setMessages(data.messages ?? []);
    setStage("portal");
    return true;
  }, []);

  React.useEffect(() => {
    if (receipt) receiptRef.current?.focus();
  }, [receipt]);

  React.useEffect(() => {
    let active = true;
    async function init() {
      const hasSession = await loadMe();
      if (hasSession || !active) return;

      const res = await fetch("/api/borrower/link", {
        method: "POST",
        headers: PORTAL_HEADERS,
        body: JSON.stringify({ token }),
      });
      if (!active) return;
      if (!res.ok) {
        const body = await res.json().catch(() => ({}));
        setErrorMsg(friendlyReason(body.error ?? "unavailable"));
        setStage("link_error");
        return;
      }
      const data: LinkResponse = await res.json();
      setLinkInfo(data);
      if (data.status !== "ok") {
        setErrorMsg(friendlyReason(data.status, data.retry_after_s));
        setStage("link_error");
        return;
      }
      setStage("otp");
    }
    void init().catch(() => {
      if (active) {
        setErrorMsg(friendlyReason("unavailable"));
        setStage("link_error");
      }
    });
    return () => {
      active = false;
    };
  }, [token, loadMe]);

  React.useEffect(() => {
    if (resendLeft <= 0) return;
    const t = window.setTimeout(() => setResendLeft((s) => Math.max(0, s - 1)), 1000);
    return () => window.clearTimeout(t);
  }, [resendLeft]);

  async function handleRequestOtp(selectedChannel: "sms" | "email" = channel) {
    setPending("send");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/borrower/otp/request", {
        method: "POST",
        headers: PORTAL_HEADERS,
        body: JSON.stringify({ token, channel: selectedChannel }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setErrorMsg(friendlyReason(data.reason ?? data.error, data.retry_after_s));
        return;
      }
      setOtpCode("");
      setAttemptsLeft(null);
      setSentTo(data.sent_to ?? null);
      setDemoNotice(data.demo_notice ?? null);
      setDemoCode(data.demo_code ?? null);
      setResendLeft(30);
    } catch {
      setErrorMsg(friendlyReason("unavailable"));
    } finally {
      setPending(null);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (otpCode.trim().length !== 6) {
      setErrorMsg("Please enter the 6-digit verification code.");
      return;
    }
    setPending("verify");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/borrower/otp/verify", {
        method: "POST",
        headers: PORTAL_HEADERS,
        body: JSON.stringify({ token, code: otpCode.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        if (typeof data.attempts_left === "number") {
          setAttemptsLeft(data.attempts_left);
        }
        setErrorMsg(friendlyReason(data.reason ?? data.error, data.retry_after_s));
        return;
      }
      if (!await loadMe()) setErrorMsg(friendlyReason("unavailable"));
    } catch {
      setErrorMsg(friendlyReason("unavailable"));
    } finally {
      setPending(null);
    }
  }

  async function handlePayNow() {
    setPending("pay");
    setErrorMsg(null);
    try {
      const res = await fetch("/api/borrower/pay", {
        method: "POST",
        headers: PORTAL_HEADERS,
        body: JSON.stringify({}),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.url) {
        setErrorMsg(friendlyReason(data.reason ?? data.error));
        return;
      }
      setPaymentNotice("Refresh your balance after checkout to check for confirmation.");
      window.open(data.url, "_blank", "noopener,noreferrer");
    } catch {
      setErrorMsg(friendlyReason("unavailable"));
    } finally {
      setPending(null);
    }
  }

  async function handleOpenReceipt(ref: string) {
    setPending("receipt-" + ref);
    setErrorMsg(null);
    try {
      const res = await fetch(`/api/borrower/receipt/${encodeURIComponent(ref)}`, { cache: "no-store" });
      if (!res.ok) throw new Error();
      setReceipt(await res.json());
    } catch {
      setErrorMsg("Receipt could not be loaded.");
    } finally {
      setPending(null);
    }
  }

  async function handleDisputeSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (disputeReason.trim().length < 5) {
      setDisputeFeedback(friendlyReason("invalid_reason"));
      return;
    }
    setPending("dispute");
    setDisputeFeedback(null);
    try {
      const res = await fetch("/api/borrower/dispute", {
        method: "POST",
        headers: PORTAL_HEADERS,
        body: JSON.stringify({ reason: disputeReason.trim() }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setDisputeFeedback(friendlyReason(data.reason ?? data.error));
        return;
      }
      setDisputeReason("");
      setDisputeFeedback("Your dispute has been submitted for review.");
      await loadMe();
    } catch {
      setErrorMsg(friendlyReason("unavailable"));
    } finally {
      setPending(null);
    }
  }

  async function handleHelpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setPending("help");
    setReqFeedback(null);
    try {
      const res = await fetch("/api/borrower/request", {
        method: "POST",
        headers: PORTAL_HEADERS,
        body: JSON.stringify({
          kind: reqKind,
          window: reqWindow,
          note: reqNote.trim() || undefined,
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.ok) {
        setReqFeedback(friendlyReason(data.reason ?? data.error));
        return;
      }
      setReqNote("");
      setReqFeedback("Your help request has been recorded.");
      await loadMe();
    } catch {
      setErrorMsg(friendlyReason("unavailable"));
    } finally {
      setPending(null);
    }
  }

  async function submitPromise(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const form = new FormData(e.currentTarget);
    setPending("promise");
    setPromiseNotice("");
    try {
      const response = await fetch("/api/borrower/promise", {
        method:"POST", headers:PORTAL_HEADERS,
        body:JSON.stringify({amount:Number(form.get("amount")), date:form.get("date")}),
      });
      const result = await response.json().catch(() => null);
      if (!response.ok || result?.ok !== true) {
        setPromiseNotice("Unable to save. Refresh your balance and check for an existing promise.");
        return;
      }
      setPromiseNotice("Promise recorded. No automatic debit has been scheduled.");
      await loadMe();
    } catch {
      setPromiseNotice("Refresh your balance to check before retrying.");
    } finally { setPending(null); }
  }

  async function refreshBalance() {
    setErrorMsg(null);
    setPaymentNotice("");
    setPending("refresh");
    try {
      if (!await loadMe()) {
        setSummary(null);
        setStage("link_error");
        setErrorMsg("Please reopen your reminder link to verify your account.");
      }
    } catch {
      setErrorMsg(friendlyReason("unavailable"));
    } finally {
      setPending(null);
    }
  }

  async function handleLogout() {
    setPending("logout");
    try {
      const result = await fetch("/api/borrower/logout", {
        method: "POST",
        headers: PORTAL_HEADERS,
        body: JSON.stringify({}),
      });
      if (!result.ok) throw new Error();
      window.location.reload();
    } catch {
      setErrorMsg("Unable to sign out. Check your connection and try again.");
      setPending(null);
    }
  }

  return (
    <div className={styles.portal}>
      <header className={styles.top}>
        <VaultLogo />
        <div className="flex items-center gap-2">
          <span className={styles.secure}>
            <Lock className="size-3.5" aria-hidden="true" />
            Borrower portal
          </span>
          {stage === "portal" && (
            <Button variant="ghost" size="sm" disabled={busy} aria-busy={pending === "logout"} onClick={handleLogout}>
              <LogOut className="size-4" aria-hidden="true" />
              Sign out
            </Button>
          )}
        </div>
      </header>
      <main key={stage} className={stage !== "portal" ? styles.gate : undefined}>
        {stage !== "portal" && (
          <section className={styles.intro}>
            <span className={styles.label}>Borrower services</span>
            <h1><RevealText text="Your account." tone="plain" /><br /><em><RevealText text="Your next step." tone="light" delay={145} /></em></h1>
            <p>Check your balance, view receipts or ask your lender for help.</p>
          </section>
        )}
        <div className={stage === "portal" ? undefined : styles.access}>
        {stage === "loading" ? (
          <Card>
            <CardContent role="status" className="py-12 text-center text-sm text-muted-foreground">
              Verifying your secure link…
            </CardContent>
          </Card>
        ) : null}

        {stage === "link_error" ? (
          <Card>
            <CardHeader>
              <CardTitle className="flex items-center gap-2 text-base">
                <AlertTriangle className="size-5 text-warning" aria-hidden="true" />
                Link unavailable
              </CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm text-muted-foreground">
              <p>{errorMsg ?? "This link cannot be used."}</p>
            </CardContent>
          </Card>
        ) : null}

        {stage === "otp" ? (
          <Card className="mx-auto max-w-md">
            <CardHeader>
              <CardTitle className="flex items-center gap-2">
                <ShieldCheck className="size-5 text-primary" aria-hidden="true" />
                Verify your identity
              </CardTitle>
              <p className="text-body-sm text-muted-foreground">
                We will send a 6-digit verification code to your registered contact.
              </p>
            </CardHeader>
            <CardContent className="space-y-4">
              {errorMsg ? (
                <div role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger-ink">
                  {errorMsg}
                </div>
              ) : null}

              {demoNotice ? (
                <div className="rounded-lg border border-border bg-muted/50 px-3 py-2 text-xs text-foreground">
                  <p>{demoNotice}</p>
                  {demoCode ? (
                    <p className="mt-1 font-mono font-semibold">
                      Demo code: {demoCode}
                    </p>
                  ) : null}
                </div>
              ) : null}

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  variant={channel === "sms" ? "default" : "secondary"}
                  size="sm"
                  disabled={busy || resendLeft > 0} aria-pressed={channel === "sms"} onClick={() => setChannel("sms")}
                >
                  <Phone className="size-3.5" aria-hidden="true" />
                  SMS {linkInfo?.masked_phone ? `(${linkInfo.masked_phone})` : ""}
                </Button>
                {linkInfo?.has_email ? (
                  <Button
                    type="button"
                    variant={channel === "email" ? "default" : "secondary"}
                    size="sm"
                    disabled={busy || resendLeft > 0} aria-pressed={channel === "email"} onClick={() => setChannel("email")}
                  >
                    <Mail className="size-3.5" aria-hidden="true" />
                    Email
                  </Button>
                ) : null}
              </div>

              <Button
                type="button"
                variant="secondary"
                className="w-full"
                disabled={busy || resendLeft > 0} aria-busy={pending === "send"}
                onClick={() => handleRequestOtp(channel)}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                {pending === "send" ? "Sending code…" : resendLeft > 0
                  ? `Resend code in ${resendLeft}s`
                  : sentTo
                    ? `Resend code to ${sentTo}`
                    : "Send 6-digit code"}
              </Button>

              {sentTo ? (
                <p className="text-caption text-muted-foreground">
                  Code sent to <span className="font-medium text-foreground">{sentTo}</span>.
                </p>
              ) : null}

              <form onSubmit={handleVerifyOtp} className="space-y-3 border-t border-border pt-4">
                <div className="space-y-1.5">
                  <InputField
                    id="otp-code" autoComplete="one-time-code" required
                    label="6-digit verification code"
                    inputMode="numeric"
                    maxLength={6}
                    placeholder="Enter 6-digit code"
                    value={otpCode}
                    onChange={(e: React.ChangeEvent<HTMLInputElement>) =>
                      setOtpCode(e.target.value.replace(/\D/g, ""))
                    }
                  />
                  {attemptsLeft !== null ? (
                    <p className="text-caption text-muted-foreground">
                      Attempts remaining: {attemptsLeft}
                    </p>
                  ) : null}
                </div>
                <Button type="submit" className="w-full" disabled={busy} aria-busy={pending === "verify"}>
                  {pending === "verify" ? "Verifying…" : "Verify & open account"}
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : null}

        {stage === "portal" && summary ? (
          <div className="space-y-6">
            {errorMsg ? (
              <div role="alert" className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger-ink">
                {errorMsg}
              </div>
            ) : null}

            <section className={styles.hero}>
              <div>
                <span className={styles.label}>{summary.lender_name} · {summary.product}</span>
                <h1><RevealText text={summary.case_open ? "Remaining balance" : "Account " + summary.status.replaceAll("_", " ")} /></h1>
                <strong className={styles.amount}>{formatINR(summary.amount_remaining)}</strong>
                <p className={styles.meta}>
                  Original overdue {formatINR(summary.overdue_amount)} · Confirmed payments {formatINR(summary.amount_recovered)}
                </p>
                {summary.case_open && (
                  <>
                    <div className={styles.progress} aria-hidden="true"><i style={{
                      width: Math.min(100, summary.amount_recovered / Math.max(summary.overdue_amount, 1) * 100) + "%"
                    }} /></div>
                    <div className="flex flex-wrap items-center gap-2">
                      {summary.amount_remaining > 0 && <Button onClick={handlePayNow} disabled={busy} aria-busy={pending === "pay"}>
                        <CreditCard className="size-4" aria-hidden="true" />
                        {pending === "pay" ? "Opening checkout…" : summary.pending_payment ? "Continue checkout" : "Pay now"}
                      </Button>}
                      <Button variant="outline" onClick={refreshBalance} disabled={busy} aria-busy={pending === "refresh"}>
                        <RefreshCw className="size-4" aria-hidden="true" />{pending === "refresh" ? "Checking…" : "Refresh balance"}
                      </Button>
                    </div>
                  </>
                )}
                {summary.open_promise && <p className={styles.meta}>Promised {formatINR(summary.open_promise.amount)} on {formatDateIST(summary.open_promise.date)}</p>}
                {summary.pending_payment && <p className={styles.pending} role="status">
                  Awaiting confirmation · {formatINR(summary.pending_payment.amount)}<br />
                  If you have paid, refresh your balance before trying again.
                </p>}
                {paymentNotice && !summary.pending_payment && <p role="status">{paymentNotice}</p>}
              </div>
              <dl className="rounded-3xl bg-[#103339] px-6 py-4 text-white">
                {[
                  ["Loan account",summary.account_masked],
                  ["Borrower",summary.masked_name],
                  ["Monthly EMI",formatINR(summary.emi_amount)],
                  ["Missed instalments",String(summary.missed_emis)],
                  ["Days past due",String(summary.days_past_due)],
                ].map(([field,value])=><div key={field} className="flex justify-between gap-3 border-b border-white/15 py-3 text-sm last:border-0">
                  <dt className="text-white/75">{field}</dt><dd className="text-right">{value}</dd>
                </div>)}
              </dl>
            </section>
            <AccountGuide />
            {summary.case_open && (
              <div className={styles.tabs} role="group" aria-label="Account sections">
                {["Activity", "Promise to pay", "Get help", "Dispute"].map(label => (
                  <button type="button" key={label} aria-pressed={tab === label}
                    onClick={() => setTab(label)}>{label}</button>
                ))}
              </div>
            )}
            <div className={styles.workspace} key={tab}>
            {summary.case_open && tab==="Promise to pay" && <Card>
              <CardHeader><CardTitle>Promise to pay</CardTitle></CardHeader>
              <CardContent>
                {summary.open_promise ? <p>You already have an open promise for {formatDateIST(summary.open_promise.date)}.</p> :
                  <form onSubmit={submitPromise} className="grid gap-4">
                    <p>Choose a payment date within 60 days. This will not debit your account.</p>
                    <BorrowerFields limit={summary.amount_remaining} today={today} />
                    <Button type="submit" disabled={busy} aria-busy={pending==="promise"}>{pending==="promise" ? "Saving…" : "Confirm promise"}</Button>
                  </form>}
                {promiseNotice && <p role="status">{promiseNotice}</p>}
              </CardContent>
            </Card>}
            <div hidden={summary.case_open && tab !== "Activity"}>
            {receipt ? (
              <Card ref={receiptRef} tabIndex={-1} className="mb-4 border-primary/40">
                <CardHeader className="flex flex-row items-center justify-between">
                  <CardTitle className="flex items-center gap-2 text-base">
                    <Receipt className="size-4 text-primary" aria-hidden="true" />
                    Payment Receipt · {receipt.receipt_no}
                  </CardTitle>
                  <Button variant="ghost" size="sm" onClick={() => setReceipt(null)}>
                    Close
                  </Button>
                </CardHeader>
                <CardContent className="grid gap-2 text-sm sm:grid-cols-2">
                  <p>Lender: <span className="font-medium">{receipt.lender_name}</span></p>
                  <p>Account: <span className="font-mono">{receipt.account_masked}</span></p>
                  <p>Amount: <span className="font-semibold">{formatINR(receipt.amount)}</span></p>
                  <p>Method: <span className="capitalize">{receipt.method}</span></p>
                  <p>Paid at: <span>{formatDateTimeIST(receipt.paid_at)}</span></p>
                </CardContent>
              </Card>
            ) : null}

            <div className="grid gap-4 lg:grid-cols-2">
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <FileText className="size-4 text-primary" aria-hidden="true" />
                    Payments &amp; receipts
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {payments.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No payments recorded yet.</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {payments.map((p) => (
                        <div key={p.ref} className="flex items-center justify-between py-2.5 text-sm">
                          <div>
                            <p className="font-semibold tabular-nums">{formatINR(p.amount)}</p>
                            <p className="text-caption text-muted-foreground">
                              {p.method} · {formatDateTimeIST(p.at)}
                            </p>
                          </div>
                          {p.status === "confirmed" && p.receipt_no ? (
                            <Button
                              variant="secondary"
                              size="sm"
                              disabled={busy} aria-busy={pending === "receipt-" + p.ref} onClick={() => handleOpenReceipt(p.ref)}
                            >
                              {pending === "receipt-" + p.ref ? "Opening…" : "Receipt"}
                            </Button>
                          ) : (
                            <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs capitalize">
                              {p.status}
                            </span>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>

              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <MessageSquare className="size-4 text-primary" aria-hidden="true" />
                    Reminders sent
                  </CardTitle>
                </CardHeader>
                <CardContent>
                  {messages.length === 0 ? (
                    <p className="text-sm text-muted-foreground">No reminders logged.</p>
                  ) : (
                    <div className="divide-y divide-border">
                      {messages.map((m, idx) => (
                        <div key={idx} className="flex items-center justify-between py-2 text-sm">
                          <span className="capitalize font-medium">
                            {m.channel} · {m.kind.replaceAll("_", " ")}
                          </span>
                          <span className="text-caption text-muted-foreground">
                            {formatDateTimeIST(m.at)}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </CardContent>
              </Card>
            </div>

            </div>
            {summary.case_open ? (
              <div className={styles.forms}>
                <Card hidden={tab !== "Get help"}>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <HelpCircle className="size-4 text-primary" aria-hidden="true" />
                      Request help
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleHelpSubmit} className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        {(["callback", "hardship", "extension", "settlement"] as const).map((k) => (
                          <Button
                            key={k}
                            type="button"
                            size="sm"
                            variant={reqKind === k ? "default" : "secondary"}
                            aria-pressed={reqKind === k} onClick={() => { setReqKind(k); setReqFeedback(null); }}
                            className="capitalize"
                          >
                            {k}
                          </Button>
                        ))}
                      </div>
                      <div className="flex flex-wrap gap-2">
                        {(["morning", "afternoon", "evening"] as const).map((w) => (
                          <Button
                            key={w}
                            type="button"
                            size="sm"
                            variant={reqWindow === w ? "default" : "outline"}
                            aria-pressed={reqWindow === w} onClick={() => setReqWindow(w)}
                            className="capitalize"
                          >
                            {w}
                          </Button>
                        ))}
                      </div>
                      <TextareaField
                        label="Note (optional)"
                        maxLength={300}
                        placeholder="Optional note (up to 300 characters)"
                        value={reqNote}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                          setReqNote(e.target.value)
                        }
                      />
                      {reqFeedback ? (
                        <p role="status" className="text-xs text-foreground">{reqFeedback}</p>
                      ) : null}
                      <Button type="submit" disabled={busy} aria-busy={pending === "help"}>
                        Submit request
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card hidden={tab !== "Dispute"}>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <AlertTriangle className="size-4 text-warning" aria-hidden="true" />
                      Raise a dispute
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleDisputeSubmit} className="space-y-3">
                      <TextareaField
                        label="Dispute reason" required
                        minLength={5}
                        error={disputeReason && disputeReason.trim().length < 5 ? "Enter at least five characters." : undefined}
                        maxLength={500}
                        placeholder="Describe your dispute (5 to 500 characters)"
                        value={disputeReason}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                          setDisputeReason(e.target.value)
                        }
                      />
                      {disputeFeedback ? (
                        <p role="status" className="text-xs text-foreground">{disputeFeedback}</p>
                      ) : null}
                      <Button type="submit" disabled={busy} aria-busy={pending === "dispute"}>
                        Submit dispute
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </div>
            ) : null}

            </div>
            {summary.requests?.length > 0 ? (
              <Card>
                <CardHeader>
                  <CardTitle className="flex items-center gap-2 text-base">
                    <CheckCircle2 className="size-4 text-primary" aria-hidden="true" />
                    Your help requests
                  </CardTitle>
                </CardHeader>
                <CardContent className="divide-y divide-border">
                  {summary.requests.map((r, idx) => (
                    <div key={idx} className="flex items-center justify-between py-2.5 text-sm">
                      <div>
                        <p className="font-medium capitalize">{r.kind}</p>
                        <p className="text-caption text-muted-foreground">
                          Requested {formatDateIST(r.created_at)}
                        </p>
                      </div>
                      <span className="inline-flex items-center rounded-full border border-border px-2 py-0.5 text-xs capitalize">
                        {r.status.replaceAll("_", " ")}
                      </span>
                    </div>
                  ))}
                </CardContent>
              </Card>
            ) : null}
          </div>
        ) : null}
        </div>
      </main>
    </div>
  );
}
