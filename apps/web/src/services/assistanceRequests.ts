import type { ApiResponse } from "@recoveriq/shared-types";
import { apiRequest, borrowerApiRequest } from "./api";

export type AssistanceRequestType =
  | "REPAYMENT_ASSISTANCE"
  | "PAYMENT_DISPUTE"
  | "ACCOUNT_ISSUE"
  | "COMPLAINT"
  | "OTHER";

export type AssistanceRequestStatus =
  | "OPEN"
  | "UNDER_REVIEW"
  | "NEEDS_INFORMATION"
  | "RESOLVED"
  | "CLOSED";

export interface BorrowerPortalCase {
  case_id: string;
  case_ref: string;
}

export interface AssistanceRequestHistoryEntry {
  id: string;
  request_id: string;
  actor_role: "BORROWER" | "AGENT" | "L1_MANAGER" | "L2_MANAGER";
  actor_name: string;
  event_type: "SUBMITTED" | "STAFF_RESPONSE" | "STATUS_CHANGED" | "STAFF_UPDATE";
  message: string | null;
  new_status: AssistanceRequestStatus | null;
  created_at: string;
}

export interface AssistanceRequest {
  id: string;
  case_id: string;
  request_type: AssistanceRequestType;
  title: string;
  description: string;
  preferred_resolution: string | null;
  status: AssistanceRequestStatus;
  created_at: string;
  updated_at: string;
  history?: AssistanceRequestHistoryEntry[];
}

export interface CreateAssistanceRequestInput {
  caseId: string;
  requestType: AssistanceRequestType;
  title: string;
  description: string;
  preferredResolution?: string;
}

export async function getBorrowerPortalCases(): Promise<
  ApiResponse<{ cases: BorrowerPortalCase[] }>
> {
  return borrowerApiRequest("/borrower/cases");
}

export async function getBorrowerAssistanceRequests(): Promise<
  ApiResponse<{ requests: AssistanceRequest[] }>
> {
  return borrowerApiRequest("/borrower/assistance-requests");
}

export async function getBorrowerAssistanceRequest(
  requestId: string
): Promise<ApiResponse<{ request: AssistanceRequest; history: AssistanceRequestHistoryEntry[] }>> {
  return borrowerApiRequest(`/borrower/assistance-requests/${requestId}`);
}

export async function createBorrowerAssistanceRequest(
  input: CreateAssistanceRequestInput
): Promise<ApiResponse<{ request: AssistanceRequest }>> {
  return borrowerApiRequest("/borrower/assistance-requests", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export async function getCaseAssistanceRequests(
  caseId: string
): Promise<ApiResponse<{ case: { id: string; case_ref: string }; requests: AssistanceRequest[] }>> {
  return apiRequest(`/recovery-cases/${caseId}/assistance-requests`);
}

export async function addStaffAssistanceRequestUpdate(
  caseId: string,
  requestId: string,
  input: { response?: string; status?: AssistanceRequestStatus }
): Promise<ApiResponse<{ historyEntry: AssistanceRequestHistoryEntry }>> {
  return apiRequest(
    `/recovery-cases/${caseId}/assistance-requests/${requestId}/history`,
    {
      method: "POST",
      body: JSON.stringify(input),
    }
  );
}
