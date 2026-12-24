"use client";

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
import { AccountGuide } from "./account-guide";
import { RecoverIQLogo } from "@/components/ui/logo";
import { TextareaField } from "@/components/ui/textarea";
import { formatDateIST, formatDateTimeIST, formatINR } from "@/lib/format";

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
  const [busy, setBusy] = React.useState(false);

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
    void init();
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
    setBusy(true);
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
      setSentTo(data.sent_to ?? null);
      setDemoNotice(data.demo_notice ?? null);
      setDemoCode(data.demo_code ?? null);
      setResendLeft(30);
    } finally {
      setBusy(false);
    }
  }

  async function handleVerifyOtp(e: React.FormEvent) {
    e.preventDefault();
    if (otpCode.trim().length !== 6) {
      setErrorMsg("Please enter the 6-digit verification code.");
      return;
    }
    setBusy(true);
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
      await loadMe();
    } finally {
      setBusy(false);
    }
  }

  async function handlePayNow() {
    setBusy(true);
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
      window.open(data.url, "_blank", "noopener,noreferrer");
    } finally {
      setBusy(false);
    }
  }

  async function handleOpenReceipt(ref: string) {
    const res = await fetch(`/api/borrower/receipt/${encodeURIComponent(ref)}`, {
      cache: "no-store",
    });
    if (!res.ok) {
      setErrorMsg("Receipt could not be loaded.");
      return;
    }
    const data: ReceiptDetail = await res.json();
    setReceipt(data);
  }

  async function handleDisputeSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  }

  async function handleHelpSubmit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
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
    } finally {
      setBusy(false);
    }
  }

  async function handleLogout() {
    await fetch("/api/borrower/logout", {
      method: "POST",
      headers: PORTAL_HEADERS,
      body: JSON.stringify({}),
    });
    setSummary(null);
    setOtpCode("");
    setStage("otp");
  }

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="border-b border-border bg-card/80 backdrop-blur-sm">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between px-4">
          <RecoverIQLogo markClassName="text-primary" textClassName="text-foreground" />
          <div className="flex items-center gap-2">
            <span className="inline-flex items-center gap-1 rounded-full border border-border bg-background px-2.5 py-1 text-[11px] font-medium text-muted-foreground">
              <Lock className="size-3" aria-hidden="true" />
              Secure Borrower Portal
            </span>
            {stage === "portal" ? (
              <Button variant="ghost" size="sm" onClick={handleLogout}>
                <LogOut className="size-4" aria-hidden="true" />
                Sign out
              </Button>
            ) : null}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-4xl px-4 py-8">
        {stage === "loading" ? (
          <Card>
            <CardContent className="py-12 text-center text-sm text-muted-foreground">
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
                <div className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger-ink">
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

              <div className="flex gap-2">
                <Button
                  type="button"
                  variant={channel === "sms" ? "default" : "secondary"}
                  size="sm"
                  onClick={() => setChannel("sms")}
                >
                  <Phone className="size-3.5" aria-hidden="true" />
                  SMS {linkInfo?.masked_phone ? `(${linkInfo.masked_phone})` : ""}
                </Button>
                {linkInfo?.has_email ? (
                  <Button
                    type="button"
                    variant={channel === "email" ? "default" : "secondary"}
                    size="sm"
                    onClick={() => setChannel("email")}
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
                disabled={busy || resendLeft > 0}
                onClick={() => handleRequestOtp(channel)}
              >
                <RefreshCw className="size-4" aria-hidden="true" />
                {resendLeft > 0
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
                  <label htmlFor="otp-code" className="text-xs font-medium text-foreground">
                    6-digit verification code
                  </label>
                  <InputField
                    id="otp-code"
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
                <Button type="submit" className="w-full" disabled={busy}>
                  Verify &amp; open account
                </Button>
              </form>
            </CardContent>
          </Card>
        ) : null}

        {stage === "portal" && summary ? (
          <div className="space-y-6">
            {errorMsg ? (
              <div className="rounded-lg border border-danger/30 bg-danger-soft px-3 py-2 text-xs text-danger-ink">
                {errorMsg}
              </div>
            ) : null}

            <Card>
              <CardHeader className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div>
                  <p className="label-caps text-muted-foreground">{summary.lender_name}</p>
                  <CardTitle className="mt-1">
                    {summary.masked_name} · {summary.account_masked}
                  </CardTitle>
                  <p className="text-caption text-muted-foreground">
                    {summary.product} · {summary.days_past_due} days past due
                  </p>
                </div>
                <span className="inline-flex w-fit items-center rounded-full border border-border bg-background px-2.5 py-0.5 text-xs font-medium capitalize">
                  {summary.status.replaceAll("_", " ")}
                </span>
              </CardHeader>
              <CardContent className="grid gap-4 sm:grid-cols-3">
                  <div className="sm:col-span-3"><AccountGuide /></div>
                <div className="rounded-lg border border-border bg-background/70 p-3">
                  <p className="label-caps text-muted-foreground">Amount remaining</p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {formatINR(summary.amount_remaining)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background/70 p-3">
                  <p className="label-caps text-muted-foreground">Overdue amount</p>
                  <p className="mt-1 text-xl font-bold tabular-nums">
                    {formatINR(summary.overdue_amount)}
                  </p>
                </div>
                <div className="rounded-lg border border-border bg-background/70 p-3">
                  <p className="label-caps text-muted-foreground">Recovered</p>
                  <p className="mt-1 text-xl font-bold tabular-nums text-success">
                    {formatINR(summary.amount_recovered)}
                  </p>
                </div>
              </CardContent>
              {summary.case_open ? (
                <CardContent className="border-t border-border pt-4">
                  <Button onClick={handlePayNow} disabled={busy}>
                    <CreditCard className="size-4" aria-hidden="true" />
                    Pay now
                  </Button>
                </CardContent>
              ) : null}
            </Card>

            {receipt ? (
              <Card className="border-primary/40">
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
                              onClick={() => handleOpenReceipt(p.ref)}
                            >
                              Receipt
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

            {summary.case_open ? (
              <div className="grid gap-4 lg:grid-cols-2">
                <Card>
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
                            onClick={() => setReqKind(k)}
                            className="capitalize"
                          >
                            {k}
                          </Button>
                        ))}
                      </div>
                      <div className="flex gap-2">
                        {(["morning", "afternoon", "evening"] as const).map((w) => (
                          <Button
                            key={w}
                            type="button"
                            size="sm"
                            variant={reqWindow === w ? "default" : "outline"}
                            onClick={() => setReqWindow(w)}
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
                        <p className="text-xs text-foreground">{reqFeedback}</p>
                      ) : null}
                      <Button type="submit" disabled={busy}>
                        Submit request
                      </Button>
                    </form>
                  </CardContent>
                </Card>

                <Card>
                  <CardHeader>
                    <CardTitle className="flex items-center gap-2 text-base">
                      <AlertTriangle className="size-4 text-warning" aria-hidden="true" />
                      Raise a dispute
                    </CardTitle>
                  </CardHeader>
                  <CardContent>
                    <form onSubmit={handleDisputeSubmit} className="space-y-3">
                      <TextareaField
                        label="Dispute reason"
                        minLength={5}
                        maxLength={500}
                        placeholder="Describe your dispute (5 to 500 characters)"
                        value={disputeReason}
                        onChange={(e: React.ChangeEvent<HTMLTextAreaElement>) =>
                          setDisputeReason(e.target.value)
                        }
                      />
                      {disputeFeedback ? (
                        <p className="text-xs text-foreground">{disputeFeedback}</p>
                      ) : null}
                      <Button type="submit" variant="secondary" disabled={busy}>
                        Submit dispute
                      </Button>
                    </form>
                  </CardContent>
                </Card>
              </div>
            ) : null}

            {summary.requests.length > 0 ? (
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
      </main>
    </div>
  );
}
