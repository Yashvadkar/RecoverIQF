import "server-only";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_PAGE_SIZE, getPaginationRange } from "@/lib/ui/pagination";
import type { Database } from "@/types/database";
import type {
  AgentPerformanceRow,
  BranchLeaderboardRow,
} from "@/features/cases/types";
import type { DashboardKpisRow } from "@/features/manager/queries";

export type DashboardAgeingRow =
  Database["public"]["Views"]["dashboard_ageing"]["Row"];
export type CollectionsByDayRow =
  Database["public"]["Views"]["collections_by_day"]["Row"];
export type DashboardByBranchRow =
  Database["public"]["Views"]["dashboard_by_branch"]["Row"];
export type StateSentimentRow =
  Database["public"]["Views"]["state_sentiment"]["Row"];
export type CitySentimentRow =
  Database["public"]["Views"]["city_sentiment"]["Row"];
export type AuditLogRow = Database["public"]["Tables"]["audit_log"]["Row"];
export type ConfigRow = Database["public"]["Tables"]["config"]["Row"];

export async function getExecutiveOverview(): Promise<{
  kpis: DashboardKpisRow | null;
  ageing: DashboardAgeingRow[];
}> {
  const supabase = await createClient();
  const [kpisRes, ageingRes] = await Promise.all([
    supabase.from("dashboard_kpis").select("*").maybeSingle(),
    supabase.from("dashboard_ageing").select("*"),
  ]);
  if (kpisRes.error || ageingRes.error) {
    throw new Error("Unable to retrieve the executive summary.");
  }
  return { kpis: kpisRes.data ?? null, ageing: ageingRes.data ?? [] };
}

export async function getExecutiveBranches(): Promise<{
  branches: DashboardByBranchRow[];
  performance: AgentPerformanceRow[];
  leaderboard: BranchLeaderboardRow[];
}> {
  const supabase = await createClient();
  const [branchesRes, perfRes, lbRes] = await Promise.all([
    supabase.from("dashboard_by_branch").select("*").order("branch_name"),
    supabase
      .from("agent_performance")
      .select("*")
      .order("recovered_amount", { ascending: false }),
    supabase.rpc("branch_leaderboard", { p_days: 30 }),
  ]);

  return {
    branches: branchesRes.data ?? [],
    performance: perfRes.data ?? [],
    leaderboard: lbRes.data ?? [],
  };
}

export async function getExecutiveSentiment(): Promise<{
  states: StateSentimentRow[];
  cities: CitySentimentRow[];
}> {
  const supabase = await createClient();
  const [statesRes, citiesRes] = await Promise.all([
    supabase.from("state_sentiment").select("*").order("state"),
    supabase.from("city_sentiment").select("*").order("city"),
  ]);

  return {
    states: statesRes.data ?? [],
    cities: citiesRes.data ?? [],
  };
}

export async function getExecutiveAuditLog(rawPage: string | undefined, role?: string): Promise<{
  rows: AuditLogRow[];
  totalCount: number;
  page: number;
  pageSize: number;
}> {
  const supabase = await createClient();
  const { page, pageSize, from, to } = getPaginationRange(
    rawPage,
    DEFAULT_PAGE_SIZE
  );

  let query = supabase.from("audit_log")
    .select("*", { count: "exact" })
    .order("id", { ascending: false });

  if (role === "system") query = query.is("actor_role", null);
  else if (role) query = query.eq("actor_role", role);
  const { data, count, error } = await query.range(from, to);
  if (error) throw new Error("Unable to load the audit log.");

  return {
    rows: data ?? [],
    totalCount: count ?? 0,
    page,
    pageSize,
  };
}

export async function getExecutiveConfig(): Promise<ConfigRow[]> {
  const supabase = await createClient();
  const { data } = await supabase.from("config").select("*").order("key");
  return data ?? [];
}
