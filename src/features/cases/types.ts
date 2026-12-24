import type { Database } from "@/types/database";

export type CaseWorklistRow = Database["public"]["Views"]["case_worklist"]["Row"];
export type CaseRow = Database["public"]["Tables"]["cases"]["Row"];
export type RiskScoreRow = Database["public"]["Tables"]["risk_scores"]["Row"];
export type CaseEventRow = Database["public"]["Tables"]["case_events"]["Row"];
export type VisitRow = Database["public"]["Tables"]["visits"]["Row"];
export type CallLogRow = Database["public"]["Tables"]["call_logs"]["Row"];
export type BorrowerNoteRow = Database["public"]["Tables"]["borrower_notes"]["Row"];
export type PromiseToPayRow = Database["public"]["Tables"]["promises_to_pay"]["Row"];
export type NudgeRow = Database["public"]["Tables"]["nudges"]["Row"];
export type PaymentRow = Database["public"]["Tables"]["payments"]["Row"];
export type DisputeRow = Database["public"]["Tables"]["disputes"]["Row"];
export type BorrowerPiiRow = Database["public"]["Tables"]["borrower_pii"]["Row"];
export type LoanAccountRow = Database["public"]["Tables"]["loan_accounts"]["Row"];
export type AgentPerformanceRow =
  Database["public"]["Views"]["agent_performance"]["Row"];
export type BranchLeaderboardRow =
  Database["public"]["Functions"]["branch_leaderboard"]["Returns"][number];

export interface RiskReasonItem {
  factor: string;
  points: number;
  detail: string;
}

export interface CaseDetailData {
  worklist: CaseWorklistRow;
  caseRow: CaseRow;
  riskScore: RiskScoreRow | null;
  events: CaseEventRow[];
  notes: BorrowerNoteRow[];
  visits: VisitRow[];
  callLogs: CallLogRow[];
  promises: PromiseToPayRow[];
  nudges: NudgeRow[];
  payments: PaymentRow[];
  disputes: DisputeRow[];
  borrowerPii: BorrowerPiiRow | null;
  loanAccount: LoanAccountRow | null;
}

export interface WorklistFilters {
  city?: string;
  dpd_bucket?: string;
  next_action?: string;
  status?: string;
  page?: number;
}
