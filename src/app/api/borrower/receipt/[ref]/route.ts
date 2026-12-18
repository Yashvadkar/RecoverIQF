import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashSession } from "@/lib/borrower/crypto";
import { json, limited, sessionFail, sessionToken } from "@/lib/borrower/http";

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export async function GET(req: NextRequest, ctx: { params: Promise<{ ref: string }> }) {
  const rl = await limited(req, "receipt", 60, 600);
  if (rl) return rl;
  const { ref } = await ctx.params;
  const token = sessionToken(req);
  if (!token) return json({ error: "session_required" }, 401);
  if (!UUID.test(ref)) return json({ error: "not_found" }, 404);
  const { data, error } = await createAdminClient().rpc("portal_receipt", { p_session_hash: hashSession(token), p_payment_id: ref });
  if (error) return sessionFail(error);
  return json(data);
}
