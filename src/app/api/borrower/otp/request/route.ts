import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TOKEN_RE, hashOtp, hashToken, newOtp } from "@/lib/borrower/crypto";
import { json, limited, needsHeader, readJson } from "@/lib/borrower/http";
import { deliverOtp } from "@/lib/borrower/otp";

const maskEmail = (e: string) => `${e[0] ?? ""}***@${e.split("@")[1] ?? ""}`;

export async function POST(req: NextRequest) {
  if (!needsHeader(req)) return json({ error: "bad_request" }, 400);
  const rl = await limited(req, "otp-request", 10, 600);
  if (rl) return rl;
  const body = await readJson(req);
  const token = typeof body?.token === "string" ? body.token : "";
  if (!TOKEN_RE.test(token)) return json({ ok: false, reason: "invalid" });

  const admin = createAdminClient();
  const { data: link } = await admin.rpc("portal_resolve_link", { p_token_hash: hashToken(token) });
  const l = link as unknown as { status?: string; link_id?: string; retry_after_s?: number } | null;
  if (!l || l.status !== "ok" || !l.link_id) return json({ ok: false, reason: l?.status ?? "invalid", retry_after_s: l?.retry_after_s });

  const { data: tgt } = await admin.rpc("portal_contact_target", { p_link_id: l.link_id });
  const t = tgt as unknown as { phone?: string | null; email?: string | null } | null;
  const order: ("sms" | "email")[] = body?.channel === "email" ? ["email", "sms"] : ["sms", "email"];
  const channel = order.find((c) => (c === "sms" ? !!t?.phone : !!t?.email));
  if (!channel || !t) return json({ ok: false, reason: "no_contact" });
  const to = (channel === "sms" ? t.phone : t.email)!;

  const code = newOtp();
  const { data: rq, error } = await admin.rpc("portal_request_otp", {
    p_link_id: l.link_id, p_code_hash: hashOtp(l.link_id, code), p_channel: channel,
  });
  if (error || !rq) return json({ error: "unavailable" }, 503);
  const r = rq as unknown as { ok: boolean; reason?: string; retry_after_s?: number; otp_id?: string };
  if (!r.ok) return json({ ok: false, reason: r.reason, retry_after_s: r.retry_after_s });

  const { data: cfg } = await admin.from("config").select("value").eq("key", "lender_name").maybeSingle();
  const lender = typeof cfg?.value === "string" ? cfg.value : "Your lender";
  const d = await deliverOtp({ channel, to, code, lender, otpId: r.otp_id! });
  if (!d.delivered && !d.blocked) return json({ ok: false, reason: "send_failed" });
  return json({
    ok: true,
    channel,
    sent_to: channel === "sms" ? `******${to.slice(-4)}` : maskEmail(to),
    ...(d.blocked ? { demo_notice: "Demo mode: no real message was sent." } : {}),
    ...(d.echo ? { demo_code: d.echo } : {}),
  });
}
