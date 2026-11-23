import type { ApiResponse } from "@recoveriq/shared-types";
import { getAccessToken } from "./auth";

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

// Backend health check (public)
export async function checkApiHealth(): Promise<
  ApiResponse<HealthData>
> {
  const response = await fetch(
    `${API_BASE_URL}/health`
  );

  const result: ApiResponse<HealthData> =
    await response.json();

  if (!response.ok) {
    throw new Error(
      result.error?.message ?? "API request failed"
    );
  }

  return result;
}

// Authenticated API request helper
export async function apiRequest<T>(
  path: string,
  options: RequestInit = {}
): Promise<ApiResponse<T>> {
  const accessToken = await getAccessToken();

  if (!accessToken) {
    throw new Error("You are not logged in.");
  }

  if (!ORGANIZATION_ID) {
    throw new Error("Missing organization ID.");
  }

  const headers = new Headers(options.headers);

  headers.set("Authorization", `Bearer ${accessToken}`);
  headers.set("X-Organization-Id", ORGANIZATION_ID);

  if (options.body && !headers.has("Content-Type")) {
    headers.set("Content-Type", "application/json");
  }

  const response = await fetch(
    `${API_BASE_URL}${path}`,
    {
      ...options,
      headers,
    }
  );

  const result: ApiResponse<T> =
    await response.json();

  if (!response.ok || !result.success) {
    throw new Error(
      result.error?.message ?? "API request failed"
    );
  }

  return result;
}