
import { useState } from "react";
import type { RecoveryCase } from "../services/recoveryCases";

interface DashboardProps {
  cases: RecoveryCase[];
  onRefresh: () => void;
  refreshing: boolean;
  onLogout: () => void;
}
function formatCurrency(amount: number) {
  return new Intl.NumberFormat("en-IN", {
    style: "currency",
    currency: "INR",
    maximumFractionDigits: 0,
  }).format(amount);
}

export default function Dashboard({
  cases,
  onRefresh,
  refreshing,
  onLogout,
}: DashboardProps) {
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [activeSection, setActiveSection] = useState("Dashboard");
  const totalOverdue = cases.reduce(
    (sum, item) => sum + item.overdue_amount,
    0
  );

  const totalMissedEMIs = cases.reduce(
    (sum, item) => sum + item.missed_emi_count,
    0
  );
  const priorityCases = cases.filter((item) => item.dpd >= 60);

const openCases = cases.filter(
  (item) => item.status.toUpperCase() === "OPEN"
);

const atRiskCases = cases.filter((item) => item.dpd >= 30);
const earlyCases = cases.filter((item) => item.dpd < 30);
const mediumCases = cases.filter(
  (item) => item.dpd >= 30 && item.dpd < 60
);
const priorityOverdue = priorityCases.reduce(
  (sum, item) => sum + item.overdue_amount,
  0
);
  const filteredCases = cases.filter((item) => {
  const matchesSearch = item.case_ref
    .toLowerCase()
    .includes(search.toLowerCase());

  const matchesStatus =
    statusFilter === "ALL" ||
    item.status.toUpperCase() === statusFilter;

  return matchesSearch && matchesStatus;
});

  return (
    <div className="dashboard">
      <aside className="sidebar">
        <div className="brand">
          <div className="brand-mark">R</div>
          <div>
            <h2>RecoverIQ</h2>
            <span>Recovery Operations</span>
          </div>
        </div>

        <p className="nav-label">WORKSPACE</p>

        <nav className="nav-menu">
  <button
    className={`nav-item ${activeSection === "Dashboard" ? "active" : ""}`}
    onClick={() => setActiveSection("Dashboard")}
  >
    <span>▦</span> Dashboard
  </button>

  <button
    className={`nav-item ${activeSection === "Recovery Cases" ? "active" : ""}`}
    onClick={() => setActiveSection("Recovery Cases")}
  >
    <span>▤</span> Recovery Cases
  </button>

  <button
  className={`nav-item ${activeSection === "Follow-ups" ? "active" : ""}`}
  onClick={() => setActiveSection("Follow-ups")}
>
  <span>◷</span> Follow-ups
</button>

  <button className="nav-item">
    <span>♧</span> Customers
  </button>
</nav>

        <div className="sidebar-bottom">
  <div className="user-avatar">A</div>

  <div className="user-info">
    <strong>Recovery Agent</strong>
    <span>Agent Workspace</span>
  </div>

  <button
    className="logout-button"
    onClick={onLogout}
    title="Sign out"
  >
    Sign out
  </button>
</div>
      </aside>

      <main className="dashboard-main">
        <header className="topbar">
          <div>
  <span className="breadcrumb">
    Workspace / {activeSection}
  </span>
  <h1>{activeSection}</h1>
</div>

          <button
            className="refresh-button"
            onClick={onRefresh}
            disabled={refreshing}
          >
            {refreshing ? "Refreshing..." : "↻ Refresh data"}
          </button>
        </header>

        <section className="dashboard-content">
          <div className="welcome-section">
            <div>
              <h2>Recovery overview</h2>
              <p>Monitor assigned cases and outstanding collections.</p>
            </div>
            <span className="live-indicator">
              <span className="live-dot"></span>
              Live data
            </span>
          </div>
          {activeSection === "Dashboard" && (
          <section className="stats-grid">
            <article className="stat-card">
              <span className="stat-label">Assigned cases</span>
              <strong className="stat-value">{cases.length}</strong>
              <span className="stat-note">Cases in your queue</span>
            </article>

            <article className="stat-card">
              <span className="stat-label">Total overdue</span>
              <strong className="stat-value">
                {formatCurrency(totalOverdue)}
              </strong>
              <span className="stat-note">Outstanding amount</span>
            </article>

            <article className="stat-card">
              <span className="stat-label">Missed EMIs</span>
              <strong className="stat-value">{totalMissedEMIs}</strong>
              <span className="stat-note">Across assigned cases</span>
            </article>

            <article className="stat-card">
              <span className="stat-label">High DPD cases</span>
              <strong className="stat-value">
                {cases.filter((item) => item.dpd >= 60).length}
              </strong>
              <span className="stat-note">60+ days overdue</span>
            </article>
          </section>
)}

{activeSection === "Dashboard" && (
  <section className="insights-section">
    <div className="cases-heading">
      <div>
        <h2>Agent insights</h2>
        <p>A quick view of your current recovery portfolio.</p>
      </div>
    </div>

    <div className="insights-grid">
      <article className="insight-card">
        <span className="insight-label">Open cases</span>
        <strong>{openCases.length}</strong>
        <p>Currently marked open</p>
      </article>

      <article className="insight-card">
        <span className="insight-label">30+ DPD cases</span>
        <strong>{atRiskCases.length}</strong>
        <p>Accounts needing closer monitoring</p>
      </article>

      <article className="insight-card">
        <span className="insight-label">Priority exposure</span>
        <strong>{formatCurrency(priorityOverdue)}</strong>
        <p>Overdue amount in 60+ DPD cases</p>
      </article>
    </div>
  </section>
)}
  {activeSection === "Dashboard" && (
  <section className="dpd-distribution-section">
    <div className="cases-heading">
      <div>
        <h2>DPD distribution</h2>
        <p>Assigned cases grouped by overdue days.</p>
      </div>
    </div>

    <div className="dpd-distribution">
      <div className="dpd-row">
        <div className="dpd-info">
          <span>Early · 0–29 days</span>
          <strong>{earlyCases.length}</strong>
        </div>
        <div className="dpd-track">
          <div
            className="dpd-fill dpd-early"
            style={{
              width: `${
                cases.length ? (earlyCases.length / cases.length) * 100 : 0
              }%`,
            }}
          />
        </div>
      </div>

      <div className="dpd-row">
        <div className="dpd-info">
          <span>Medium · 30–59 days</span>
          <strong>{mediumCases.length}</strong>
        </div>
        <div className="dpd-track">
          <div
            className="dpd-fill dpd-medium-fill"
            style={{
              width: `${
                cases.length ? (mediumCases.length / cases.length) * 100 : 0
              }%`,
            }}
          />
        </div>
      </div>

      <div className="dpd-row">
        <div className="dpd-info">
          <span>Priority · 60+ days</span>
          <strong>{priorityCases.length}</strong>
        </div>
        <div className="dpd-track">
          <div
            className="dpd-fill dpd-high-fill"
            style={{
              width: `${
                cases.length ? (priorityCases.length / cases.length) * 100 : 0
              }%`,
            }}
          />
        </div>
      </div>
    </div>
  </section>

)}
{activeSection === "Dashboard" && (
 <section className="cases-section priority-cases-section">
    <div className="cases-heading">
      <div>
        <h2>Priority cases</h2>
        <p>Accounts requiring closer review (60+ days overdue).</p>
      </div>
      <span className="case-count">
        {cases.filter((item) => item.dpd >= 60).length} cases
      </span>
    </div>

    <div className="table-wrapper">
      <table className="cases-table priority-cases-table">
        <thead>
          <tr>
            <th>Case reference</th>
            <th>DPD</th>
            <th>Missed EMIs</th>
            <th>Overdue amount</th>
            <th>Status</th>
          </tr>
        </thead>
        <tbody>
          {cases.filter((item) => item.dpd >= 60).length > 0 ? (
            cases
              .filter((item) => item.dpd >= 60)
              .map((item) => (
                <tr key={item.id}>
                  <td className="case-reference">{item.case_ref}</td>
                  <td>
                    <span className="dpd-badge dpd-high">
                      {item.dpd} days
                    </span>
                  </td>
                  <td>{item.missed_emi_count}</td>
                  <td className="amount-cell">
                    {formatCurrency(item.overdue_amount)}
                  </td>
                  <td>
                    <span className="status-badge">
                      {item.status.replace(/_/g, " ")}
                    </span>
                  </td>
                </tr>
              ))
          ) : (
            <tr>
              <td colSpan={5} className="empty-state">
                No high-priority cases currently.
              </td>
            </tr>
          )}
        </tbody>
      </table>
    </div>
  </section>
)}
          {activeSection === "Recovery Cases" && (
  <section className="cases-section recovery-cases-section">
            <div className="cases-heading">
              <div>
                <h2>Recovery cases</h2>
                <p>Review and monitor assigned borrower accounts.</p>
              </div>

              <span className="case-count">
                {filteredCases.length} cases
              </span>
            </div>

            <div className="cases-toolbar">
  <input
    type="text"
    placeholder="Search case reference..."
    value={search}
    onChange={(e) => setSearch(e.target.value)}
  />

  <select
    value={statusFilter}
    onChange={(e) => setStatusFilter(e.target.value)}
  >
    <option value="ALL">All statuses</option>

    {[...new Set(cases.map((item) => item.status.toUpperCase()))].map(
      (status) => (
        <option key={status} value={status}>
          {status}
        </option>
      )
    )}
  </select>
</div>

            <div className="table-wrapper">
              <table className="cases-table">
                <thead>
                  <tr>
                    <th>Case reference</th>
                    <th>DPD</th>
                    <th>Missed EMIs</th>
                    <th>Overdue amount</th>
                    <th>Status</th>
                  </tr>
                </thead>

              <tbody>
  {filteredCases.length > 0 ? (
    filteredCases.map((item) => (
      <tr key={item.id}>
        <td className="case-reference">{item.case_ref}</td>

        <td>
          <span
            className={`dpd-badge ${
              item.dpd >= 60
                ? "dpd-high"
                : item.dpd >= 30
                ? "dpd-medium"
                : "dpd-low"
            }`}
          >
            {item.dpd} days
          </span>
        </td>

        <td>{item.missed_emi_count}</td>

        <td className="amount-cell">
          {formatCurrency(item.overdue_amount)}
        </td>

        <td>
          <span className="status-badge">
            {item.status.replace(/_/g, " ")}
          </span>
        </td>
      </tr>
    ))
  ) : (
    <tr>
      <td colSpan={5} className="empty-state">
        {cases.length === 0
          ? "No recovery cases assigned."
          : "No cases match your search or status filter."}
      </td>
    </tr>
  )}
</tbody>
              </table>


            </div>
          </section>)}
        </section>
        {activeSection === "Follow-ups" && (
  <section className="cases-section followups-section">
    <div className="cases-heading">
      <div>
        <h2>Follow-up schedule</h2>
        <p>Track upcoming borrower follow-up activities.</p>
      </div>
    </div>

    <div className="followups-empty-state">
      <div className="followups-empty-icon">◷</div>
      <h3>No follow-ups scheduled</h3>
      <p>
        Follow-up commitments and reminders will appear here
        once they are recorded.
      </p>
    </div>
  </section>
)}
      </main>
    </div>
  );
}
