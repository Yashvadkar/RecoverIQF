# RecoverIQ Frontend–Backend Integration Gaps

Documented during Phase 0 Recon of `apps/api/src/routes/` (`RecoverIQ - Copy` baseline) in compliance with **Frontend Workflow & Product Implementation Report (§§8, 10, 15)**. Neither `apps/api` routes nor `supabase/migrations/*` were modified by frontend work.

## 1. Planned `/api/v1/me` Role & Profile Endpoint Not Mounted
- **Expected by Handoff Report (§5A, §8):** `GET /api/v1/me` returning the authenticated user's role (`BORROWER | AGENT | L1_MANAGER | L2_MANAGER | EXECUTIVE`) and organization context for automatic post-login workspace routing.
- **Current API state (`apps/api/src/routes/v1.ts`):** Not mounted yet.
- **Current Frontend Handling:** Resolves staff organization via `VITE_ORGANIZATION_ID` and Supabase session metadata (`user.app_metadata.role` / `user.user_metadata.role`) with explicit workspace selector/guard fallback on `/login`. Once `/api/v1/me` is added, `apps/web/src/services/me.ts` can read it directly with zero UI changes.

## 2. `EXECUTIVE` Blocked by `requireRoles(...)` on Core Routes
- **Expected by Handoff Report (§2, §4, §5G):** Executive Manager (`EXECUTIVE`) can view aggregate portfolio KPIs (`GET /api/v1/dashboard/summary`) and authorized regional/portfolio summaries.
- **Current API state (`dashboard.ts:55`, `recoveryCases.ts:160+`, `assistanceRequests.ts:326+`):** `requireRoles("AGENT", "L1_MANAGER", "L2_MANAGER")` explicitly excludes `"EXECUTIVE"`, returning `403 ROLE_ACCESS_DENIED`.
- **Current Frontend Handling:** `/staff/executive` queries `GET /api/v1/dashboard/summary` honestly and surfaces a clean `403` permission/integration-gap notice rather than displaying hardcoded KPI numbers.

## 3. Case Assignment / Reassignment & Agent Workload Endpoints Not Mounted
- **Expected by Handoff Report (§3 Stage 3, §5E):** Manager workspace supports allocating/reassignment (`POST/PATCH /recovery-cases/:caseId/assign`) and viewing real agent workload/capacity.
- **Current API state (`recoveryCases.ts`):** No case assignment mutation or agent workload summary route exists yet.
- **Current Frontend Handling:** `/staff/manager` displays case details, filters, pagination, and the assistance/dispute review queue cleanly, with an explicit integration-pending notice where assignment & workload controls connect.

## 4. Borrower Self-Service Payment Execution Endpoint Not Mounted
- **Expected by Handoff Report (§3 Stage 7, §4):** `/borrower` displays account/loan details, repayment history, and a clearly labelled sandbox payment flow.
- **Current API state (`assistanceRequests.ts:94`):** `GET /api/v1/borrower/cases` returns `{ cases: [{ case_id, case_ref }] }` only; no borrower-scoped loan summary, EMI schedule, or payment initiation endpoint is mounted under `/borrower/*` yet.
- **Current Frontend Handling:** `/borrower` implements the complete live `assistance-requests` workflow (`cases`, submit request, track request history & staff responses) and clearly notes awaiting borrower payment/account endpoints rather than simulating payments.
