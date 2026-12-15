import type { ReactNode } from "react";
import { Navigate, Route, Routes, useNavigate } from "react-router";
import { SessionProvider } from "./services/sessionContext";
import {
  resolveWorkspaceHome,
  useSessionContext,
  type WorkspaceRole,
} from "./services/sessionHelpers";
import { LoginPage } from "./pages/LoginPage";
import { AgentWorkspace } from "./pages/AgentWorkspace";
import { ManagerWorkspace } from "./pages/ManagerWorkspace";
import { ExecutiveWorkspace } from "./pages/ExecutiveWorkspace";
import { BorrowerWorkspace } from "./pages/BorrowerWorkspace";

function ProtectedRoute({
  allowedRoles,
  children,
}: {
  allowedRoles: WorkspaceRole[];
  children: ReactNode;
}) {
  const { session, role, checking, logout } = useSessionContext();
  const navigate = useNavigate();

  if (checking) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px" }}>
        <p style={{ color: "var(--rq-ink-muted)" }}>Verifying session…</p>
      </div>
    );
  }

  if (!session || !role) {
    return <Navigate to="/login" replace />;
  }

  if (!allowedRoles.includes(role)) {
    const home = resolveWorkspaceHome(role);
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px" }}>
        <div className="rq-card" style={{ width: "min(460px, 100%)", display: "grid", gap: "12px" }} role="alert">
          <p className="rq-kpi-label" style={{ margin: 0 }}>Access Denied</p>
          <h1 style={{ margin: 0, fontSize: "20px" }}>Workspace not permitted for your role</h1>
          <p style={{ margin: 0, fontSize: "13.5px", color: "var(--rq-ink-muted)" }}>
            Your current role is restricted from this route. Return to your assigned workspace or sign out.
          </p>
          <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
            <button type="button" className="rq-btn rq-btn--primary" onClick={() => navigate(home, { replace: true })}>
              Go to my workspace
            </button>
            <button type="button" className="rq-btn" onClick={() => void logout()}>
              Sign out
            </button>
          </div>
        </div>
      </div>
    );
  }

  return <>{children}</>;
}

export function AppRoutes() {
  const { session, role, checking } = useSessionContext();
  const rootTarget = !checking && session && role ? resolveWorkspaceHome(role) : "/login";

  return (
    <Routes>
      <Route path="/" element={<Navigate to={rootTarget} replace />} />
      <Route path="/login" element={<LoginPage />} />
      <Route
        path="/agent"
        element={
          <ProtectedRoute allowedRoles={["AGENT"]}>
            <AgentWorkspace />
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/manager"
        element={
          <ProtectedRoute allowedRoles={["L1_MANAGER", "L2_MANAGER", "EXECUTIVE"]}>
            <ManagerWorkspace />
          </ProtectedRoute>
        }
      />
      <Route
        path="/staff/executive"
        element={
          <ProtectedRoute allowedRoles={["EXECUTIVE", "L1_MANAGER", "L2_MANAGER"]}>
            <ExecutiveWorkspace />
          </ProtectedRoute>
        }
      />
      <Route
        path="/borrower"
        element={
          <ProtectedRoute allowedRoles={["BORROWER"]}>
            <BorrowerWorkspace />
          </ProtectedRoute>
        }
      />
      <Route path="*" element={<Navigate to={rootTarget} replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <SessionProvider>
      <AppRoutes />
    </SessionProvider>
  );
}
