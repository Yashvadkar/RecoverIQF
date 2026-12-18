import "server-only";
import { createAdminClient } from "@/lib/supabase/admin";
import { hashToken, newToken } from "./crypto";

// Personal portal link for one case, or null when the portal is not configured (callers fall back).
export async function issuePortalUrl(caseId: string): Promise<string | null> {
  const base = (process.env.APP_URL ?? process.env.NEXT_PUBLIC_APP_URL ?? "").replace(/\/$/, "");
  const ok = base.startsWith("https://") || (process.env.NODE_ENV !== "production" && base.startsWith("http://localhost"));
  if (!ok) return null;
  const token = newToken();
  const { error } = await createAdminClient().rpc("portal_issue_link", { p_case_id: caseId, p_token_hash: hashToken(token) });
  if (error) { console.error("portal link not issued", error.code); return null; }
  return `${base}/p/${token}`;
}
