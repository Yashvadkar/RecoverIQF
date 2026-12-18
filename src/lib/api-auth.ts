import "server-only";
import { getProfile, type Role } from "@/lib/auth";
import { createAdminClient } from "@/lib/supabase/admin";

export type ApiUser = { id: string; role: Role; regionId: string | null; branchId: string | null };

export async function authenticateRequest(request: Request): Promise<ApiUser | null> {
  const bearer = request.headers.get("authorization")?.match(/^Bearer (.+)$/i)?.[1];
  if (bearer) {
    const admin = createAdminClient();
    const { data: { user } } = await admin.auth.getUser(bearer);
    if (!user) return null;
    const { data: p } = await admin.from("profiles").select("id, role, is_active, region_id, branch_id").eq("id", user.id).maybeSingle();
    return p && p.is_active ? { id: p.id, role: p.role, regionId: p.region_id, branchId: p.branch_id } : null;
  }
  const p = await getProfile();
  return p ? { id: p.id, role: p.role, regionId: p.region_id, branchId: p.branch_id } : null;
}

// Cookie-authenticated browsers always send Origin on cross-site POSTs; scripts send none.
export function sameOrigin(request: Request): boolean {
  const origin = request.headers.get("origin");
  if (!origin) return true;
  try {
    return new URL(origin).host === request.headers.get("host");
  } catch {
    return false;
  }
}