
// ==========================================
// RecoverIQ - Shared Type Definitions
// ==========================================

// User roles
export type UserRole =
  | "AGENT"
  | "L2_MANAGER"
  | "L1_MANAGER"
  | "EXECUTIVE";

// Permission scopes
export type AccessScope =
  | "ASSIGNED_CASES"
  | "BRANCH"
  | "ORGANISATION"
  | "AGGREGATE_ONLY";

// Recovery case status
export type CaseStatus =
  | "OPEN"
  | "IN_PROGRESS"
  | "DISPUTED"
  | "RESOLVED"
  | "CLOSED";

// Payment status
export type PaymentStatus =
  | "PENDING"
  | "PROCESSING"
  | "SUCCESS"
  | "FAILED"
  | "REFUNDED";

// Promise-to-pay status
export type PromiseStatus =
  | "ACTIVE"
  | "FULFILLED"
  | "PARTIALLY_FULFILLED"
  | "BROKEN"
  | "CANCELLED";

// Risk classification
export type RiskLevel =
  | "LOW"
  | "MEDIUM"
  | "HIGH"
  | "CRITICAL";

// Recommended recovery channel
export type RecoveryChannel =
  | "DIGITAL_SELF_CARE"
  | "CALL"
  | "FIELD_VISIT"
  | "MANAGER_REVIEW";

// API response structure
export interface ApiResponse<T> {
  success: boolean;
  data?: T;
  message?: string;
  error?: {
    code: string;
    message: string;
  };
}

// Pagination structure
export interface Pagination {
  page: number;
  limit: number;
  total: number;
  totalPages: number;
}
