import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashSession } from "@/lib/borrower/crypto";
import { json, limited, needsHeader, readJson, sessionFail, sessionToken } from "@/lib/borrower/http";

const STATUS: Record<string, number> = { case_closed: 409, already_open: 409, invalid_reason: 400, unavailable: 503 };

export async function POST(req: NextRequest) {
  if (!needsHeader(req)) return json({ error: "bad_request" }, 400);
  const rl = await limited(req, "dispute", 10, 600);
  if (rl) return rl;
  const token = sessionToken(req);
  if (!token) return json({ error: "session_required" }, 401);
  const body = await readJson(req);
  const reason = typeof body?.reason === "string" ? body.reason : "";
  if (reason.length > 1000) return json({ ok: false, reason: "invalid_reason" }, 400);
  const { data, error } = await createAdminClient().rpc("portal_raise_dispute", {
    p_session_hash: hashSession(token), p_reason: reason,
  });
  if (error) return sessionFail(error);
  const r = data as unknown as { ok: boolean; reason?: string; status?: string };
  if (r.ok) return json({ ok: true, status: r.status });
  return json({ ok: false, reason: r.reason }, STATUS[r.reason ?? ""] ?? 400);
}
