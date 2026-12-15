import type { ApiResponse } from "@recoveriq/shared-types";
import {
  clearLocalSession,
  getAccessToken,
  refreshAccessToken,
} from "./auth";

const API_BASE_URL =
  import.meta.env.VITE_API_BASE_URL ??
  "http://localhost:4000/api/v1";

const ORGANIZATION_ID =
  import.meta.env.VITE_ORGANIZATION_ID;

export interface HealthData {
  status: string;
  service: string;
  timestamp: string;
}

/** Preserves HTTP status and backend error code across service layers. */
export class ApiRequestError extends Error {
  status: number;
  code?: string;

  constructor(message: string, status: number, code?: string) {
    super(message);
    this.name = "ApiRequestError";
    this.status = status;
    this.code = code;
  }
}

export async function checkApiHealth(): Promise<ApiResponse<HealthData>> {
  const response = await fetch(`${API_BASE_URL}/health`);
  const result: ApiResponse<HealthData> = await response.json();
  if (!response.ok) {
    throw new ApiRequestError(result.error?.message ?? "API request failed", response.status, result.error?.code);
  }
  return result;
}

async function authenticatedApiRequest<T>(
  path: string,
  options: RequestInit,
  includeOrganization: boolean
): Promise<ApiResponse<T>> {
  const accessToken = await getAccessToken();
  if (!accessToken) {
    throw new ApiRequestError("You are not logged in.", 401, "AUTHENTICATION_REQUIRED");
  }

  if (includeOrganization && !ORGANIZATION_ID) {
    throw new ApiRequestError("Missing organization ID (VITE_ORGANIZATION_ID).", 400, "ORGANIZATION_CONTEXT_REQUIRED");
  }

  const sendRequest = (token: string) => {
    const headers = new Headers(options.headers);
    headers.set("Authorization", `Bearer ${token}`);
    if (includeOrganization && ORGANIZATION_ID) {
      headers.set("X-Organization-Id", ORGANIZATION_ID);
    }
    if (options.body && !headers.has("Content-Type")) {
      headers.set("Content-Type", "application/json");
    }
    return fetch(`${API_BASE_URL}${path}`, { ...options, headers });
  };

  let response = await sendRequest(accessToken);
  let result: ApiResponse<T> = await response.json();

  if (response.status === 401 && result.error?.code === "AUTH_TOKEN_INVALID") {
    const refreshedAccessToken = await refreshAccessToken();
    if (!refreshedAccessToken) {
      await clearLocalSession();
      throw new ApiRequestError("Your session has expired. Please sign in again.", 401, "AUTH_TOKEN_INVALID");
    }

    response = await sendRequest(refreshedAccessToken);
    result = await response.json();

    if (response.status === 401 && result.error?.code === "AUTH_TOKEN_INVALID") {
      await clearLocalSession();
      throw new ApiRequestError("Your session is no longer valid. Please sign in again.", 401, "AUTH_TOKEN_INVALID");
    }
  }

  if (!response.ok || !result.success) {
    throw new ApiRequestError(
      result.error?.message ?? "API request failed",
      response.status,
      result.error?.code
    );
  }

  return result;
}

export function apiRequest<T>(path: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  return authenticatedApiRequest(path, options, true);
}

export function borrowerApiRequest<T>(path: string, options: RequestInit = {}): Promise<ApiResponse<T>> {
  return authenticatedApiRequest(path, options, false);
}
