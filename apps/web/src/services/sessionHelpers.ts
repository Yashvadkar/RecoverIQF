import { createContext, useContext } from "react";
import type { Session } from "@supabase/supabase-js";
import type { UserRole } from "@recoveriq/shared-types";

export type WorkspaceRole = UserRole | "BORROWER";

const VALID_ROLES = new Set<WorkspaceRole>([
  "BORROWER",
  "AGENT",
  "L1_MANAGER",
  "L2_MANAGER",
  "EXECUTIVE",
]);

export function resolveWorkspaceHome(role: WorkspaceRole): string {
  switch (role) {
    case "BORROWER":
      return "/borrower";
    case "AGENT":
      return "/agent";
    case "L1_MANAGER":
    case "L2_MANAGER":
      return "/staff/manager";
    case "EXECUTIVE":
      return "/staff/executive";
  }
}

export function extractRoleFromSession(session: Session | null): WorkspaceRole | null {
  if (!session) return null;
  const candidate =
    session.user?.app_metadata?.role ??
    session.user?.user_metadata?.role;
  if (typeof candidate === "string") {
    const upper = candidate.trim().toUpperCase() as WorkspaceRole;
    if (VALID_ROLES.has(upper)) return upper;
  }
  return null;
}

export interface SessionContextValue {
  session: Session | null;
  role: WorkspaceRole | null;
  checking: boolean;
  error: string | null;
  selectRoleOverride: (role: WorkspaceRole) => void;
  logout: () => Promise<void>;
}

export const SessionContext = createContext<SessionContextValue | null>(null);

export function useSessionContext(): SessionContextValue {
  const ctx = useContext(SessionContext);
  if (!ctx) {
    throw new Error("useSessionContext must be used inside SessionProvider");
  }
  return ctx;
}
