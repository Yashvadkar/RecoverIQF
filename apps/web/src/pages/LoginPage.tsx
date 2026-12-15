import { useEffect, useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { signIn } from "../services/auth";
import {
  resolveWorkspaceHome,
  useSessionContext,
  type WorkspaceRole,
} from "../services/sessionHelpers";

const WORKSPACE_CHOICES: Array<{ role: WorkspaceRole; label: string; route: string; note: string }> = [
  { role: "AGENT", label: "Field / Recovery Agent", route: "/agent", note: "Assigned queue, contact attempts, follow-ups & notes" },
  { role: "L1_MANAGER", label: "L1 Manager", route: "/staff/manager", note: "Team oversight, disputes & assistance responses" },
  { role: "L2_MANAGER", label: "L2 Manager", route: "/staff/manager", note: "Escalated branch oversight & assistance queue" },
  { role: "EXECUTIVE", label: "Executive Manager", route: "/staff/executive", note: "Portfolio KPIs, collection totals & drill-downs" },
  { role: "BORROWER", label: "Borrower Self-Service", route: "/borrower", note: "Own cases, assistance requests & staff responses" },
];

export function LoginPage() {
  const { session, role, checking, error: sessionError, selectRoleOverride, logout } = useSessionContext();
  const navigate = useNavigate();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);

  useEffect(() => {
    if (session && role) {
      navigate(resolveWorkspaceHome(role), { replace: true });
    }
  }, [session, role, navigate]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    const cleanEmail = email.trim();
    if (!cleanEmail || !cleanEmail.includes("@")) {
      setFormError("Enter a valid work or borrower email address.");
      return;
    }
    if (!password) {
      setFormError("Enter your password.");
      return;
    }
    setSubmitting(true);
    setFormError(null);
    try {
      await signIn(cleanEmail, password);
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Sign-in failed. Check your credentials.");
    } finally {
      setSubmitting(false);
    }
  };

  if (checking) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px" }}>
        <p style={{ color: "var(--rq-ink-muted)" }}>Checking active session…</p>
      </div>
    );
  }

  // Session authenticated without JWT role claim & /api/v1/me not yet mounted
  if (session && !role) {
    return (
      <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px" }}>
        <div className="rq-card" style={{ width: "min(560px, 100%)", display: "grid", gap: "16px" }}>
          <div>
            <p className="rq-kpi-label">Select Authorized Workspace</p>
            <h1 style={{ margin: 0, fontSize: "20px" }}>Signed in as {session.user.email}</h1>
            <p style={{ margin: "6px 0 0", fontSize: "13.5px", color: "var(--rq-ink-muted)" }}>
              No role metadata claim was present in the session token and <code>/api/v1/me</code> is pending on the API. Choose your workspace below (backend permissions remain strictly enforced).
            </p>
          </div>
          <div style={{ display: "grid", gap: "8px" }}>
            {WORKSPACE_CHOICES.map((item) => (
              <button
                key={item.role}
                type="button"
                className="rq-btn"
                style={{ justifyContent: "space-between", minHeight: "52px", padding: "8px 14px", textAlign: "left" }}
                onClick={() => {
                  selectRoleOverride(item.role);
                  navigate(item.route, { replace: true });
                }}
              >
                <span>
                  <strong style={{ display: "block" }}>{item.label}</strong>
                  <small style={{ color: "var(--rq-ink-muted)", fontWeight: 400 }}>{item.note}</small>
                </span>
                <span className="rq-mono" style={{ fontSize: "12px", color: "var(--rq-teal)" }}>{item.route}</span>
              </button>
            ))}
          </div>
          <button type="button" className="rq-btn rq-btn--sm" onClick={() => void logout()}>
            Sign out
          </button>
        </div>
      </div>
    );
  }

  return (
    <div style={{ minHeight: "100vh", display: "grid", placeItems: "center", padding: "24px" }}>
      <div className="rq-card" style={{ width: "min(440px, 100%)", display: "grid", gap: "18px", padding: "26px" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
          <div className="rq-brand-mark" aria-hidden="true">RQ</div>
          <div>
            <h1 style={{ margin: 0, fontSize: "20px", fontWeight: 700 }}>RecoverIQ</h1>
            <p style={{ margin: 0, fontSize: "13px", color: "var(--rq-ink-muted)" }}>
              Recovery Operations & Borrower Self-Service
            </p>
          </div>
        </div>

        {formError || sessionError ? (
          <div className="rq-alert rq-alert--error" role="alert">
            <span>{formError ?? sessionError}</span>
          </div>
        ) : null}

        <form onSubmit={handleSubmit} style={{ display: "grid", gap: "14px" }} noValidate>
          <label className="rq-field">
            <span className="rq-label">Email address</span>
            <input
              type="email"
              className="rq-input"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="name@company.com"
              autoComplete="email"
              disabled={submitting}
              required
            />
          </label>

          <label className="rq-field">
            <span className="rq-label">Password</span>
            <div style={{ position: "relative" }}>
              <input
                type={showPassword ? "text" : "password"}
                className="rq-input"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
                disabled={submitting}
                style={{ paddingRight: "72px" }}
                required
              />
              <button
                type="button"
                className="rq-btn rq-btn--sm"
                style={{ position: "absolute", right: "4px", top: "3px" }}
                onClick={() => setShowPassword((v) => !v)}
              >
                {showPassword ? "Hide" : "Show"}
              </button>
            </div>
          </label>

          <button type="submit" className="rq-btn rq-btn--primary" disabled={submitting}>
            {submitting ? "Signing in…" : "Sign in"}
          </button>
        </form>
      </div>
    </div>
  );
}
