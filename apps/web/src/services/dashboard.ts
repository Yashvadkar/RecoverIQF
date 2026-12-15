import { apiRequest } from "./api";
import type { ApiResponse } from "@recoveriq/shared-types";

export interface CurrencyCollectionTotal {
  currency: string;
  collectedAmount: number;
  pendingAmount: number;
  successfulOrders: number;
  pendingOrders: number;
  failedOrders: number;
}

export interface DashboardCollectionSummary {
  totalOrders: number;
  successfulOrders: number;
  pendingOrders: number;
  failedOrders: number;
  byCurrency: CurrencyCollectionTotal[];
}

export interface DashboardActivityItem {
  id: string;
  type: "Call" | "Visit" | "Promise" | "Dispute";
  caseId: string;
  caseRef: string | null;
  title: string;
  detail: string;
  timestamp: string;
}

export interface DashboardSummary {
  totalCases: number;
  activeCases: number;
  overdueCases: number;
  collectionSummary: DashboardCollectionSummary | null;
  recentActivity: DashboardActivityItem[];
}

export async function getDashboardSummary(): Promise<
  ApiResponse<DashboardSummary>
> {
  return apiRequest<DashboardSummary>("/dashboard/summary");
}
