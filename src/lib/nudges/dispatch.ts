import "server-only";
import { issuePortalUrl } from "@/lib/borrower/link";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureSystemPaymentLink } from "@/lib/payments";
import { demoAllows } from "./demo";
import { SendError, sendEmail, sendSms } from "./providers";
import { normaliseLang, renderEmail, renderSms, type NudgeKind } from "./templates";

type Claimed = {
  id: string;
  channel: string;
  kind: NudgeKind;
  language: string;
  to: string;
  name: string;
  account: string;
  amount: number;
  link: string | null;
  receipt: string | null;
  lender: string;
};

const istDate = () => new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);

export async function dispatchClaimed(limit = 25, caseIds?: string[]) {
  const admin = createAdminClient();
  const { data, error } = await admin.rpc("claim_nudges", { p_limit: limit, p_case_ids: caseIds });
  if (error) throw new Error(error.message);

  const items = (data ?? []) as unknown as Claimed[];
  const out = { claimed: items.length, sent: 0, failed: 0, retried: 0, blocked: 0 };

  for (const it of items) {
    const mark = async (status: string, providerId?: string | null, detail?: string | null) => {
      const { error } = await admin.rpc("mark_nudge", {
        p_id: it.id,
        p_status: status,
        p_provider_id: providerId ?? undefined,
        p_detail: detail ?? undefined,
      });
      if (error) throw new Error(error.message);
    };

    if (it.channel !== "sms" && it.channel !== "email") {
      await mark("blocked", null, "channel_unavailable");
      out.blocked++;
      continue;
    }
    const guard = demoAllows(it.channel, it.to);
    if (!guard.allowed) {
      await mark("blocked", null, guard.reason);
      out.blocked++;
      continue;
    }
    const link = it.link?.startsWith("https://") ? it.link : null;
    let sendLink = link;
    if (it.kind === "payment_link") {
      const { data: n, error: lookupError } = await admin.from("nudges").select("case_id").eq("id", it.id).maybeSingle();
      if (lookupError) throw new Error(lookupError.message);
      const portal = n?.case_id ? await issuePortalUrl(n.case_id) : null;
      if (portal) sendLink = portal; // falls back to the direct payment link when the portal is not configured
    }
    if (it.kind === "payment_link" && !sendLink) {
      await mark("blocked", null, "link_unavailable");
      out.blocked++;
      continue;
    }

    const vars = { lender: it.lender, name: it.name, account: it.account, amount: Number(it.amount), link: sendLink, receipt: it.receipt };
    const lang = normaliseLang(it.language);
    let providerId: string | null;
    try {
      const res =
        it.channel === "sms"
          ? await sendSms({ to: it.to, body: renderSms(it.kind, lang, vars) })
          : await sendEmail({ to: it.to, ...renderEmail(it.kind, lang, vars), idempotencyKey: `nudge:${it.id}` });
      providerId = res.id;
    } catch (e) {
      const err = e instanceof SendError ? e : new SendError(true, "unexpected_error");
      await mark(err.retryable ? "retry" : "failed", null, err.code);
      if (err.retryable) out.retried++;
      else out.failed++;
      continue;
    }
    await mark("sent", providerId);
    out.sent++;
  }
  return out;
}

export async function runNudgeCycle(opts: { caseIds?: string[]; limit?: number } = {}) {
  const admin = createAdminClient();
  const stats = { considered: 0, queued: 0, blocked: 0, skipped: 0, linkFailures: 0, skippedReason: null as string | null };

  let query = admin
    .from("cases").select("id")
    .eq("channel", "digital").in("status", ["new", "digital_nudged"])
    .order("risk_score", { ascending: false })
    .limit(opts.limit ?? 50);
  if (opts.caseIds?.length) query = query.in("id", opts.caseIds);
  const { data: cases, error } = await query;
  if (error) throw new Error(error.message);

  const today = istDate();
  for (const c of cases ?? []) {
    stats.considered++;

    // First channel (SMS, then email) that has a contact on file.
    let channel: "sms" | "email" | null = null;
    let reason: string | null = null;
    for (const ch of ["sms", "email"] as const) {
      const { data: r, error: e } = await admin.rpc("can_nudge", { p_case_id: c.id, p_channel: ch, p_kind: "payment_link" });
      if (e) throw new Error(e.message);
      if (r === "no_contact_channel") continue;
      channel = ch;
      reason = r;
      break;
    }
    if (!channel) { stats.skipped++; continue; }
    if (reason === "quiet_hours") { stats.skippedReason = "quiet_hours"; break; } // global rule: stop the cycle

    const key = `link:${c.id}:${channel}:${today}`;
    if (reason) {
      // Not allowed (cap, consent, dispute...). Record it once per day so it is visible.
      const { error: enqueueError } = await admin.rpc("enqueue_nudge", {
        p_case_id: c.id, p_channel: channel, p_kind: "payment_link", p_idempotency_key: key,
      });
      if (enqueueError) throw new Error(enqueueError.message);
      stats.blocked++;
      continue;
    }

    const link = await ensureSystemPaymentLink(c.id);
    if (!link) { stats.linkFailures++; continue; }
    const { data: q, error: enqueueError } = await admin.rpc("enqueue_nudge", {
      p_case_id: c.id, p_channel: channel, p_kind: "payment_link", p_payment_id: link.paymentId, p_idempotency_key: key,
    });
    if (enqueueError) throw new Error(enqueueError.message);
    const status = (q as unknown as { status?: string } | null)?.status;
    if (status === "queued") stats.queued++;
    else stats.blocked++;
  }

  const dispatched = await dispatchClaimed(50, opts.caseIds);
  return { ...stats, dispatched };
}

export async function queueReceiptNudges(receiptNo: string) {
  const admin = createAdminClient();
  const { data: pay, error: paymentError } = await admin.from("payments").select("id, case_id").eq("receipt_no", receiptNo).maybeSingle();
  if (paymentError) throw new Error(paymentError.message);
  if (!pay) return;
  for (const ch of ["sms", "email"] as const) {
    const { error } = await admin.rpc("enqueue_nudge", {
      p_case_id: pay.case_id, p_channel: ch, p_kind: "receipt", p_payment_id: pay.id,
      p_idempotency_key: `receipt:${pay.id}:${ch}`,
    });
    if (error) throw new Error(error.message);
  }
  await dispatchClaimed(10, [pay.case_id]);
}