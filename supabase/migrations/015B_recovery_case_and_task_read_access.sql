
-- RecoverIQ
-- Migration 015B: Recovery case and task read access
--
-- Staff can read only operational records within their
-- authorised case scope.
--
-- All writes remain backend-controlled.
-- Executives receive no direct case-level access.

BEGIN;

-- 1. Remove existing client-role privileges.
REVOKE ALL ON TABLE
    public.recovery_cases,
    public.case_assignments,
    public.case_tasks
FROM PUBLIC, anon, authenticated;

-- 2. Grant read-only access to authenticated staff.
GRANT SELECT ON TABLE
    public.recovery_cases,
    public.case_assignments,
    public.case_tasks
TO authenticated;

-- 3. Recovery cases: only users authorised for the case.
DROP POLICY IF EXISTS recovery_cases_select_authorised
ON public.recovery_cases;

CREATE POLICY recovery_cases_select_authorised
ON public.recovery_cases
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, id)
);

-- 4. Case assignments: only authorised case records.
DROP POLICY IF EXISTS case_assignments_select_authorised
ON public.case_assignments;

CREATE POLICY case_assignments_select_authorised
ON public.case_assignments
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
);

-- 5. Case tasks: managers can see tasks for accessible cases.
-- Agents can see only tasks assigned to their own agent profile.
DROP POLICY IF EXISTS case_tasks_select_authorised
ON public.case_tasks;

CREATE POLICY case_tasks_select_authorised
ON public.case_tasks
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
    AND (
        public.recoveriq_has_org_role(
            org_id,
            ARRAY['L1_MANAGER', 'L2_MANAGER']::TEXT[]
        )
        OR assigned_to_agent_profile_id IN (
            SELECT ap.id
            FROM public.agent_profiles ap
            WHERE ap.org_id = case_tasks.org_id
              AND ap.user_id = (SELECT auth.uid())
        )
    )
);

COMMIT;
