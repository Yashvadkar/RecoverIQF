import "server-only";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_PAGE_SIZE, getPaginationRange } from "@/lib/ui/pagination";
import type { Database } from "@/types/database";
import type {
  AgentPerformanceRow,
  BranchLeaderboardRow,
  CaseWorklistRow,
  DisputeRow,
  WorklistFilters,
} from "@/features/cases/types";

export type DashboardKpisRow =
  Database["public"]["Views"]["dashboard_kpis"]["Row"];
export type AgentWorkloadRow =
  Database["public"]["Views"]["agent_workload"]["Row"];
export type LiveFieldActivityRow =
  Database["public"]["Views"]["live_field_activity"]["Row"];
export type WeightProposalRow =
  Database["public"]["Tables"]["weight_proposals"]["Row"];

export async function getManagerPortfolio(filters: WorklistFilters): Promise<{
  kpis: DashboardKpisRow | null;
  rows: CaseWorklistRow[];
  totalCount: number;
  page: number;
  pageSize: number;
  agents: AgentWorkloadRow[];
}> {
  const supabase = await createClient();
  const { page, pageSize, from, to } = getPaginationRange(
    filters.page,
    DEFAULT_PAGE_SIZE
  );

  let casesQuery = supabase
    .from("case_worklist")
    .select("*", { count: "exact" })
    .order("risk_score", { ascending: false, nullsFirst: false })
    .order("id");

  if (filters.city) {
    casesQuery = casesQuery.ilike("city", `%${filters.city}%`);
  }
  if (filters.dpd_bucket) {
    casesQuery = casesQuery.eq("dpd_bucket", filters.dpd_bucket);
  }
  if (filters.next_action) {
    casesQuery = casesQuery.eq("next_action", filters.next_action);
  }
  if (filters.status) {
    casesQuery = casesQuery.eq(
      "status",
      filters.status as Database["public"]["Enums"]["case_status"]
    );
  }

  const [kpisRes, casesRes, agentsRes] = await Promise.all([
    supabase.from("dashboard_kpis").select("*").maybeSingle(),
    casesQuery.range(from, to),
    supabase.from("agent_workload").select("*").order("full_name"),
  ]);

  if (casesRes.error || agentsRes.error || kpisRes.error) {
    throw new Error("Unable to load the portfolio. Please try again.");
  }

  return {
    kpis: kpisRes.data ?? null,
    rows: casesRes.data ?? [],
    totalCount: casesRes.count ?? 0,
    page,
    pageSize,
    agents: agentsRes.data ?? [],
  };
}

export async function getManagerTeam(): Promise<{
  workload: AgentWorkloadRow[];
  performance: AgentPerformanceRow[];
  leaderboard: BranchLeaderboardRow[];
}> {
  const supabase = await createClient();
  const [workloadRes, perfRes, lbRes] = await Promise.all([
    supabase.from("agent_workload").select("*").order("full_name"),
    supabase.from("agent_performance").select("*").order("recovered_amount", {
      ascending: false,
    }),
    supabase.rpc("branch_leaderboard", { p_days: 30 }),
  ]);

  return {
    workload: workloadRes.data ?? [],
    performance: perfRes.data ?? [],
    leaderboard: lbRes.data ?? [],
  };
}

export async function getManagerDisputes(): Promise<DisputeRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("disputes")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(50);
  return data ?? [];
}

export async function getManagerEscalations(): Promise<{
  cases: CaseWorklistRow[];
  agents: AgentWorkloadRow[];
}> {
  const supabase = await createClient();
  const [casesRes, agentsRes] = await Promise.all([
    supabase
      .from("case_worklist")
      .select("*")
      .eq("status", "escalated")
      .order("risk_score", { ascending: false, nullsFirst: false })
      .limit(50),
    supabase.from("agent_workload").select("*").order("full_name"),
  ]);

  return {
    cases: casesRes.data ?? [],
    agents: agentsRes.data ?? [],
  };
}

export async function getLiveFieldActivity(): Promise<LiveFieldActivityRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("live_field_activity")
    .select("*")
    .order("checked_in_at", { ascending: false })
    .limit(100);
  return data ?? [];
}

export async function getWeightProposals(): Promise<WeightProposalRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("weight_proposals")
    .select("*")
    .order("created_at", { ascending: false })
    .limit(20);
  return data ?? [];
}
