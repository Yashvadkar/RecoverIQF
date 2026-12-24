import "server-only";
import { createClient } from "@/lib/supabase/server";
import { DEFAULT_PAGE_SIZE, getPaginationRange } from "@/lib/ui/pagination";
import type { Database } from "@/types/database";
import type {
  AgentPerformanceRow,
  BranchLeaderboardRow,
  CaseDetailData,
  CaseWorklistRow,
  PromiseToPayRow,
  VisitRow,
  CallLogRow,
  WorklistFilters,
} from "./types";

export async function getDemoModeFlag(): Promise<boolean> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("config")
    .select("value")
    .eq("key", "demo_data")
    .maybeSingle();

  return data?.value === true;
}

export async function getAgentWorklist(filters: WorklistFilters): Promise<{
  rows: CaseWorklistRow[];
  totalCount: number;
  page: number;
  pageSize: number;
}> {
  const supabase = await createClient();
  const { page, pageSize, from, to } = getPaginationRange(
    filters.page,
    DEFAULT_PAGE_SIZE
  );

  let query = supabase
    .from("case_worklist")
    .select("*", { count: "exact" })
    .order("risk_score", { ascending: false, nullsFirst: false })
    .order("id");

  if (filters.city) {
    query = query.ilike("city", `%${filters.city}%`);
  }
  if (filters.dpd_bucket) {
    query = query.eq("dpd_bucket", filters.dpd_bucket);
  }
  if (filters.next_action) {
    query = query.eq("next_action", filters.next_action);
  }
  if (filters.status) {
    query = query.eq(
      "status",
      filters.status as Database["public"]["Enums"]["case_status"]
    );
  }

  const { data, count, error } = await query.range(from, to);

  if (error) {
    throw new Error("Unable to load assigned cases.");
  }

  return {
    rows: data ?? [],
    totalCount: count ?? 0,
    page,
    pageSize,
  };
}

export async function getCaseDetail(
  caseId: string,
  includePii: boolean
): Promise<CaseDetailData | null> {
  const supabase = await createClient();

  const [worklistRes, caseRes] = await Promise.all([
    supabase.from("case_worklist").select("*").eq("id", caseId).maybeSingle(),
    supabase.from("cases").select("*").eq("id", caseId).maybeSingle(),
  ]);

  if (worklistRes.error || caseRes.error || !worklistRes.data || !caseRes.data) {
    return null;
  }

  const caseRow = caseRes.data;

  const [
    riskRes,
    eventsRes,
    notesRes,
    visitsRes,
    callsRes,
    promisesRes,
    nudgesRes,
    paymentsRes,
    disputesRes,
    piiRes,
    accountRes,
  ] = await Promise.all([
    supabase
      .from("risk_scores")
      .select("*")
      .eq("case_id", caseId)
      .order("computed_at", { ascending: false })
      .limit(1)
      .maybeSingle(),
    supabase
      .from("case_events")
      .select("*")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false })
      .limit(100),
    supabase
      .from("borrower_notes")
      .select("*")
      .eq("case_id", caseId)
      .order("recorded_at", { ascending: false })
      .limit(50),
    supabase
      .from("visits")
      .select("*")
      .eq("case_id", caseId)
      .order("checked_in_at", { ascending: false })
      .limit(50),
    supabase
      .from("call_logs")
      .select("*")
      .eq("case_id", caseId)
      .order("called_at", { ascending: false })
      .limit(50),
    supabase
      .from("promises_to_pay")
      .select("*")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("nudges")
      .select("*")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("payments")
      .select("*")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false })
      .limit(25),
    supabase
      .from("disputes")
      .select("*")
      .eq("case_id", caseId)
      .order("created_at", { ascending: false })
      .limit(25),
    includePii
      ? supabase
          .from("borrower_pii")
          .select("*")
          .eq("borrower_id", caseRow.borrower_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
    includePii
      ? supabase
          .from("loan_accounts")
          .select("*")
          .eq("id", caseRow.account_id)
          .maybeSingle()
      : Promise.resolve({ data: null, error: null }),
  ]);

  return {
    worklist: worklistRes.data,
    caseRow,
    riskScore: riskRes.data ?? null,
    events: eventsRes.data ?? [],
    notes: notesRes.data ?? [],
    visits: visitsRes.data ?? [],
    callLogs: callsRes.data ?? [],
    promises: promisesRes.data ?? [],
    nudges: nudgesRes.data ?? [],
    payments: paymentsRes.data ?? [],
    disputes: disputesRes.data ?? [],
    borrowerPii: piiRes.data ?? null,
    loanAccount: accountRes.data ?? null,
  };
}

export async function getAgentActivityLists(agentId: string): Promise<{
  visits: VisitRow[];
  callLogs: CallLogRow[];
}> {
  const supabase = await createClient();
  const [visitsRes, callsRes] = await Promise.all([
    supabase
      .from("visits")
      .select("*")
      .eq("agent_id", agentId)
      .order("checked_in_at", { ascending: false })
      .limit(50),
    supabase
      .from("call_logs")
      .select("*")
      .eq("agent_id", agentId)
      .order("called_at", { ascending: false })
      .limit(50),
  ]);

  return {
    visits: visitsRes.data ?? [],
    callLogs: callsRes.data ?? [],
  };
}

export async function getAgentPromises(agentId: string): Promise<PromiseToPayRow[]> {
  const supabase = await createClient();
  const { data } = await supabase
    .from("promises_to_pay")
    .select("*")
    .eq("created_by", agentId)
    .order("promised_date", { ascending: true })
    .limit(50);

  return data ?? [];
}

export async function getAgentProgress(agentId: string): Promise<{
  performance: AgentPerformanceRow | null;
  leaderboard: BranchLeaderboardRow[];
}> {
  const supabase = await createClient();
  const [perfRes, lbRes] = await Promise.all([
    supabase
      .from("agent_performance")
      .select("*")
      .eq("agent_id", agentId)
      .maybeSingle(),
    supabase.rpc("branch_leaderboard", { p_days: 30 }),
  ]);

  return {
    performance: perfRes.data ?? null,
    leaderboard: lbRes.data ?? [],
  };
}
