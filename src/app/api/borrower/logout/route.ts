import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashSession } from "@/lib/borrower/crypto";
import { clearSession, json, needsHeader, sessionToken } from "@/lib/borrower/http";

export async function POST(req: NextRequest) {
  if (!needsHeader(req)) return json({ error: "bad_request" }, 400);
  const token = sessionToken(req);
  if (token) await createAdminClient().rpc("portal_end_session", { p_session_hash: hashSession(token) });
  const res = json({ ok: true });
  clearSession(res);
  return res;
}
