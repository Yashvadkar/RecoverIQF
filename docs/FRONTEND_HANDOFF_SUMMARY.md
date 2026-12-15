# RecoverIQ Frontend Handoff Summary

Deliverable checklist matching **Frontend Workflow & Product Implementation Report (§16)**.

## 1. Architecture Note
- **Routes (`apps/web/src/App.tsx`):** `/login`, `/agent`, `/staff/manager`, `/staff/executive`, `/borrower`, protected by `<ProtectedRoute>` role checks and safe unauthorized boundary views.
- **Design Lock (`apps/web/DESIGN.md` & `src/styles/tokens.css`):** Warm Paper `#F5F0E6`, Surface `#FFFCF5`, Border `#DDD5C7`, Espresso Ink `#1F1B16`, Deep Teal `#1F5C4D`, Muted Olive/Gold `#8A7432`, tabular numeric alignment (`.rq-num`), 2 radii (`6px`, `10px`), zero purple gradients or ungrounded AI decorations.
- **Reusable Components (`apps/web/src/components/`):** `AppShell` (desktop sidebar + responsive mobile bottom nav), `KpiCard`, `RiskBadge`, `StatusBadge`, `Drawer`, `LoadingSkeleton`, `EmptyState`, `ErrorState`, `IntegrationNotice`, `CaseTable` (table + responsive card list), `RiskRationaleCard`, and `CaseDetailDrawer`.
- **Service Layer (`apps/web/src/services/`):** Uses `apiRequest` / `borrowerApiRequest` with `ApiRequestError` preserving HTTP status and backend codes (`401 AUTH_TOKEN_INVALID`, `403 ROLE_ACCESS_DENIED`), plus `SessionProvider` & `sessionHelpers.ts`.

## 2. Implemented Workspaces & End-to-End Flows
- **Authentication (`/login`):** Client validation, password show/hide toggle, loading states, automatic workspace routing when role claim exists, and explicit workspace selector fallback when `/api/v1/me` is pending.
- **Agent Workspace (`/agent`):** Filterable/sortable/paginated queue, due follow-ups tab, quick complete task, and multi-tab `CaseDetailDrawer` supporting `RiskAssessment` factor explanation, `logBorrowerInteraction`, `recordContactAttempt`, `addCaseNote`, `scheduleFollowUp`, and staff assistance responses while preserving entered form data on API failure.
- **Manager Workspace (`/staff/manager`):** Distinct L1/L2 oversight banner, live `getDashboardSummary()` KPIs, searchable/paginated case table, assistance review via drawer, and honest `IntegrationNotice` for assignment/workload API boundaries.
- **Borrower Portal (`/borrower`):** Case linkage badges, assistance/dispute request submission with inline validation, double-submit protection, and request timeline drawer showing timestamped staff updates.
- **Executive Workspace (`/staff/executive`):** Live summary KPIs + currency collections + clickable drill-downs into `/staff/manager?status=...`, gracefully handling `403 ROLE_ACCESS_DENIED` without fake KPIs.

## 3. Documented Integration Gaps
See [INTEGRATION_GAPS.md](INTEGRATION_GAPS.md) (`GET /api/v1/me`, `EXECUTIVE` `requireRoles` restriction, case assignment/workload endpoints, borrower payment initiation endpoint). Backend code and Supabase migrations were left untouched.

## 4. Run Instructions
```powershell
npm install
npm run build --workspace=packages/shared-types
npm --workspace=apps/web run dev
npm --workspace=apps/api run dev
```
