import "server-only";
import { cache } from "react";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import type { Database } from "@/types/database";

export type Role = Database["public"]["Enums"]["user_role"];

export const HOME_BY_ROLE: Record<Role, string> = {
  agent: "/agent",
  l2_manager: "/manager",
  l1_manager: "/manager",
  executive: "/executive",
};

export const getProfile = cache(async () => {
  const [supabase, headerStore] = await Promise.all([createClient(), headers()]);
  let userId = headerStore.get("x-recoveriq-uid");
  if (!userId) {
    const { data: { user } } = await supabase.auth.getUser();
    userId = user?.id ?? null;
  }
  if (!userId) return null;
  const { data } = await supabase
    .from("profiles")
    .select("id, full_name, role, branch_id, region_id, is_active")
    .eq("id", userId)
    .maybeSingle();
  return data && data.is_active ? data : null;
});

export async function requireRole(...roles: Role[]) {
  const profile = await getProfile();
  if (!profile) redirect("/auth/no-access");
  if (!roles.includes(profile.role)) redirect("/");
  return profile;
}