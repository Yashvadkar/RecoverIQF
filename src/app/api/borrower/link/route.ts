import { type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { TOKEN_RE, hashToken } from "@/lib/borrower/crypto";
import { json, limited, needsHeader, readJson } from "@/lib/borrower/http";

export async function POST(req: NextRequest) {
  if (!needsHeader(req)) return json({ error: "bad_request" }, 400);
  const rl = await limited(req, "link", 60, 600);
  if (rl) return rl;
  const body = await readJson(req);
  const token = typeof body?.token === "string" ? body.token : "";
  if (!TOKEN_RE.test(token)) return json({ status: "invalid" });
  const { data, error } = await createAdminClient().rpc("portal_resolve_link", { p_token_hash: hashToken(token) });
  if (error || !data) return json({ error: "unavailable" }, 503);
  const r = data as unknown as { status: string; masked_phone?: string; has_email?: boolean; retry_after_s?: number };
  if (r.status !== "ok") return json({ status: r.status, retry_after_s: r.retry_after_s });
  return json({ status: "ok", masked_phone: r.masked_phone ?? null, has_email: !!r.has_email });
}
