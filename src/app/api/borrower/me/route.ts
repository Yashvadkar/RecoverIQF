import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashSession } from "@/lib/borrower/crypto";
import { json, limited, sessionFail, sessionToken } from "@/lib/borrower/http";

export async function GET(req: NextRequest) {
  const rl = await limited(req, "me", 120, 600);
  if (rl) return rl;
  const token = sessionToken(req);
  if (!token) return json({ error: "session_required" }, 401);
  const h = hashSession(token);
  const admin = createAdminClient();
  const [s, p, m] = await Promise.all([
    admin.rpc("portal_summary", { p_session_hash: h }),
    admin.rpc("portal_payments", { p_session_hash: h }),
    admin.rpc("portal_messages", { p_session_hash: h }),
  ]);
  const err = s.error ?? p.error ?? m.error;
  if (err) return sessionFail(err);
  return json({ summary: s.data, payments: p.data, messages: m.data });
}
