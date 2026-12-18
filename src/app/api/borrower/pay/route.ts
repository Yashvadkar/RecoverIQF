import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { ensureSystemPaymentLink } from "@/lib/payments";
import { hashSession } from "@/lib/borrower/crypto";
import { json, limited, needsHeader, sessionFail, sessionToken } from "@/lib/borrower/http";

export async function POST(req: NextRequest) {
  if (!needsHeader(req)) return json({ error: "bad_request" }, 400);
  const rl = await limited(req, "pay", 20, 600);
  if (rl) return rl;
  const token = sessionToken(req);
  if (!token) return json({ error: "session_required" }, 401);
  const { data, error } = await createAdminClient().rpc("portal_pay_context", { p_session_hash: hashSession(token) });
  if (error) return sessionFail(error);
  const c = data as unknown as { case_id: string; case_open: boolean };
  if (!c.case_open) return json({ error: "case_closed" }, 409);
  const link = await ensureSystemPaymentLink(c.case_id); // reuses an open link if one exists
  if (!link) return json({ error: "link_unavailable" }, 503);
  return json({ url: link.shortUrl });
}
