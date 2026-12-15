import { useEffect, useState, type ReactNode } from "react";
import type { Session } from "@supabase/supabase-js";
import { supabase } from "../lib/supabase";
import { getSession, signOut } from "./auth";
import {
  extractRoleFromSession,
  SessionContext,
  type WorkspaceRole,
} from "./sessionHelpers";

export function SessionProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<Session | null>(null);
  const [roleOverride, setRoleOverride] = useState<WorkspaceRole | null>(null);
  const [checking, setChecking] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    void getSession()
      .then((current) => {
        if (active) setSession(current);
      })
      .catch((err) => {
        if (active) {
          setError(err instanceof Error ? err.message : "Could not restore session.");
        }
      })
      .finally(() => {
        if (active) setChecking(false);
      });

    const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, next) => {
      setSession(next);
      if (!next) setRoleOverride(null);
    });

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);

  const derivedRole = extractRoleFromSession(session) ?? roleOverride;

  const logout = async () => {
    await signOut();
    setRoleOverride(null);
  };

  return (
    <SessionContext.Provider
      value={{
        session,
        role: derivedRole,
        checking,
        error,
        selectRoleOverride: setRoleOverride,
        logout,
      }}
    >
      {children}
    </SessionContext.Provider>
  );
}
