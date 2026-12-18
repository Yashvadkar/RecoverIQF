import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TOKEN_RE, hashOtp, hashSession, hashToken, newSession } from "@/lib/borrower/crypto";
import { json, limited, needsHeader, readJson, setSession } from "@/lib/borrower/http";

export async function POST(req: NextRequest) {
  if (!needsHeader(req)) return json({ error: "bad_request" }, 400);
  const rl = await limited(req, "otp-verify", 30, 600);
  if (rl) return rl;
  const body = await readJson(req);
  const token = typeof body?.token === "string" ? body.token : "";
  const code = typeof body?.code === "string" ? body.code.trim() : "";
  if (!TOKEN_RE.test(token) || !/^\d{6}$/.test(code)) return json({ ok: false, reason: "invalid" });

  const admin = createAdminClient();
  const { data: link } = await admin.rpc("portal_resolve_link", { p_token_hash: hashToken(token) });
  const l = link as unknown as { status?: string; link_id?: string; retry_after_s?: number } | null;
  if (!l || l.status !== "ok" || !l.link_id) return json({ ok: false, reason: l?.status ?? "invalid", retry_after_s: l?.retry_after_s });

  const session = newSession();
  const { data, error } = await admin.rpc("portal_verify_otp", {
    p_link_id: l.link_id, p_code_hash: hashOtp(l.link_id, code), p_session_hash: hashSession(session),
  });
  if (error || !data) return json({ error: "unavailable" }, 503);
  const v = data as unknown as { ok: boolean; reason?: string; attempts_left?: number; retry_after_s?: number };
  if (!v.ok) return json({ ok: false, reason: v.reason, attempts_left: v.attempts_left, retry_after_s: v.retry_after_s });
  const res = json({ ok: true });
  setSession(res, session);
  return res;
}
