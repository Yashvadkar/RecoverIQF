import { apiRequest } from "./api";
import type { ApiResponse, Pagination } from "@recoveriq/shared-types";

export interface RecoveryCase {
  id: string;
  case_ref: string;
  dpd: number;
  missed_emi_count: number;
  overdue_amount: number;
  status: string;
  opened_at: string;
  updated_at: string;
}

export interface RecoveryCasesData {
  cases: RecoveryCase[];
  pagination: Pagination;
}

export async function getRecoveryCases(
  page = 1,
  limit = 20
): Promise<ApiResponse<RecoveryCasesData>> {
  return apiRequest<RecoveryCasesData>(
    `/recovery-cases?page=${page}&limit=${limit}`
  );
}