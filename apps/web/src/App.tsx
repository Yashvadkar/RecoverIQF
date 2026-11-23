import Dashboard from "./components/Dashboard";
import {
  getRecoveryCases,
  type RecoveryCase,
} from "./services/recoveryCases";

import { useEffect, useState } from "react";
import "./App.css";
import {
  signIn,
  signOut,
  getSession,
} from "./services/auth";
import { supabase } from "./lib/supabase";
import type { Session } from "@supabase/supabase-js";

function App() {
  async function handleLogout() {
  try {
    await signOut();
  } catch (err) {
    setError(
      err instanceof Error
        ? err.message
        : "Logout failed."
    );
  }
}
  const [cases, setCases] = useState<RecoveryCase[]>([]);
  const [casesLoading, setCasesLoading] = useState(false);
  const [casesError, setCasesError] = useState<string | null>(null);
  const [session, setSession] = useState<Session | null>(null);
  const [checkingSession, setCheckingSession] = useState(true);

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);


  // Fetch real recovery cases when authenticated
useEffect(() => {
  if (!session) {
    setCases([]);
    setCasesError(null);
    return;
  }

  let active = true;

  async function loadCases() {
    setCasesLoading(true);
    setCasesError(null);

    try {
      const result = await getRecoveryCases(1, 20);

      if (active && result.data) {
        setCases(result.data.cases);
      }
    } catch (err) {
      if (active) {
        setCasesError(
          err instanceof Error
            ? err.message
            : "Unable to load recovery cases"
        );
      }
    } finally {
      if (active) {
        setCasesLoading(false);
      }
    }
  }

  void loadCases();

  return () => {
    active = false;
  };
}, [session]);
  // Restore existing login session
  useEffect(() => {
    let active = true;

    async function loadSession() {
      try {
        const currentSession = await getSession();

        if (active) {
          setSession(currentSession);
        }
      } catch {
        if (active) {
          setError("Unable to restore your session.");
        }
      } finally {
        if (active) {
          setCheckingSession(false);
        }
      }
    }

    void loadSession();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(
      (_event, newSession) => {
        setSession(newSession);
      }
    );

    return () => {
      active = false;
      subscription.unsubscribe();
    };
  }, []);


  async function handleRefreshCases() {
  setCasesLoading(true);
  setCasesError(null);

  try {
    const result = await getRecoveryCases();

    if (!result.success || !result.data) {
      throw new Error("Unable to load recovery cases.");
    }

    setCases(result.data.cases);
  } catch (err) {
    setCasesError(
      err instanceof Error
        ? err.message
        : "Failed to refresh recovery cases."
    );
  } finally {
    setCasesLoading(false);
  }
}

  async function handleLogin(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setError(null);
    setLoading(true);

    try {
      await signIn(email.trim(), password);
      setPassword("");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Login failed. Please try again."
      );
    } finally {
      setLoading(false);
    }
  }



  if (checkingSession) {
    return (
      <main className="app">
        <p>Checking your session...</p>
      </main>
    );
  }

  // Login screen
  if (!session) {
    return (
      <main className="app">
        <header className="header">
          <h1>RecoverIQ</h1>
          <p>Recovery Operations Platform</p>
        </header>

        <section className="connection-panel">
          <h2>Sign in</h2>
          <p>Sign in to access your RecoverIQ workspace.</p>

          <form onSubmit={handleLogin}>
            <div>
              <label htmlFor="email">Email</label>
              <input
                id="email"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                required
                autoComplete="email"
              />
            </div>

            <div>
              <label htmlFor="password">Password</label>
              <input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="current-password"
              />
            </div>

            <button type="submit" disabled={loading}>
              {loading ? "Signing in..." : "Sign in"}
            </button>

            {error && (
              <p className="error" role="alert">
                {error}
              </p>
            )}
          </form>
        </section>
      </main>
    );
  }


  // Logged-in dashboard
  return (
    <>
      {casesError && (
        <div className="error" role="alert">
          {casesError}
        </div>
      )}

      <Dashboard
  cases={cases}
  onRefresh={handleRefreshCases}
  refreshing={casesLoading}
  onLogout={handleLogout}
/>
    </>
  );

}
export default App;