import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashSession } from "@/lib/borrower/crypto";
import { json, limited, needsHeader, readJson, sessionFail, sessionToken } from "@/lib/borrower/http";

const STATUS: Record<string, number> = {
  case_closed: 409, already_open: 409, rate_limited: 429,
  invalid_kind: 400, invalid_note: 400, invalid_window: 400, unavailable: 503,
};

export async function POST(req: NextRequest) {
  if (!needsHeader(req)) return json({ error: "bad_request" }, 400);
  const rl = await limited(req, "request", 20, 600);
  if (rl) return rl;
  const token = sessionToken(req);
  if (!token) return json({ error: "session_required" }, 401);
  const body = await readJson(req);
  const kind = typeof body?.kind === "string" ? body.kind : "";
  const note = typeof body?.note === "string" ? body.note : null;
  const window = typeof body?.window === "string" ? body.window : null;
  if ((note?.length ?? 0) > 1000) return json({ ok: false, reason: "invalid_note" }, 400);
  const { data, error } = await createAdminClient().rpc("portal_request_help", {
    p_session_hash: hashSession(token), p_kind: kind, p_note: note ?? undefined, p_window: window ?? undefined,
  });
  if (error) return sessionFail(error);
  const r = data as unknown as { ok: boolean; reason?: string; kind?: string; status?: string };
  if (r.ok) return json({ ok: true, kind: r.kind, status: r.status });
  return json({ ok: false, reason: r.reason }, STATUS[r.reason ?? ""] ?? 400);
}
