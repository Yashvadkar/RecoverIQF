
-- RecoverIQ
-- Migration 014: Secure staff-access helper functions
--
-- These functions determine staff access using database records,
-- never client-supplied role or organisation claims.
--
-- RLS policies and table grants will be added in Migration 015.

-- ============================================================
-- 1. Check whether the current user is an active organisation member
-- ============================================================

CREATE OR REPLACE FUNCTION public.recoveriq_is_active_org_member(
    p_org_id UUID
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
    SELECT
        auth.uid() IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM public.org_members om
            JOIN public.profiles p
                ON p.id = om.user_id
            JOIN public.organisations o
                ON o.id = om.org_id
            WHERE om.org_id = p_org_id
              AND om.user_id = auth.uid()
              AND om.status = 'ACTIVE'
              AND p.status = 'ACTIVE'
              AND o.status = 'ACTIVE'
        );
$$;


-- ============================================================
-- 2. Check whether the current user has one of the specified roles
-- ============================================================

CREATE OR REPLACE FUNCTION public.recoveriq_has_org_role(
    p_org_id UUID,
    p_roles TEXT[]
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
    SELECT
        auth.uid() IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM public.org_members om
            JOIN public.profiles p
                ON p.id = om.user_id
            JOIN public.organisations o
                ON o.id = om.org_id
            WHERE om.org_id = p_org_id
              AND om.user_id = auth.uid()
              AND om.status = 'ACTIVE'
              AND p.status = 'ACTIVE'
              AND o.status = 'ACTIVE'
              AND om.role = ANY(
                  COALESCE(p_roles, ARRAY[]::TEXT[])
              )
        );
$$;


-- ============================================================
-- 3. Check whether the current user can access a branch
-- ============================================================

CREATE OR REPLACE FUNCTION public.recoveriq_has_branch_access(
    p_org_id UUID,
    p_branch_id UUID
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
    SELECT
        auth.uid() IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM public.org_members om
            JOIN public.profiles p
                ON p.id = om.user_id
            JOIN public.organisations o
                ON o.id = om.org_id
            JOIN public.branches b
                ON b.org_id = om.org_id
            WHERE om.org_id = p_org_id
              AND om.user_id = auth.uid()
              AND b.id = p_branch_id
              AND om.status = 'ACTIVE'
              AND p.status = 'ACTIVE'
              AND o.status = 'ACTIVE'
              AND b.status = 'ACTIVE'
              AND (
                  -- L1 Manager: active organisation-wide access
                  om.role = 'L1_MANAGER'

                  OR

                  -- L2 Manager: explicitly granted branch access
                  (
                      om.role = 'L2_MANAGER'
                      AND EXISTS (
                          SELECT 1
                          FROM public.data_access_grants dag
                          WHERE dag.org_id = om.org_id
                            AND dag.user_id = om.user_id
                            AND dag.org_member_id = om.id
                            AND dag.branch_id = b.id
                            AND dag.revoked_at IS NULL
                      )
                  )

                  OR

                  -- Agent: branch of an actively assigned case
                  (
                      om.role = 'AGENT'
                      AND EXISTS (
                          SELECT 1
                          FROM public.agent_profiles ap
                          JOIN public.case_assignments ca
                              ON ca.org_id = ap.org_id
                             AND ca.agent_profile_id = ap.id
                          WHERE ap.org_id = om.org_id
                            AND ap.user_id = om.user_id
                            AND ap.employment_status = 'ACTIVE'
                            AND ca.branch_id = b.id
                            AND ca.assignment_status = 'ACTIVE'
                            AND ca.ended_at IS NULL
                      )
                  )
              )
        );
$$;


-- ============================================================
-- 4. Check whether the current user can access an individual case
-- ============================================================

CREATE OR REPLACE FUNCTION public.recoveriq_can_access_case(
    p_org_id UUID,
    p_case_id UUID
)
RETURNS BOOLEAN
LANGUAGE SQL
STABLE
SECURITY DEFINER
SET search_path = pg_catalog
AS $$
    SELECT
        auth.uid() IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM public.org_members om
            JOIN public.profiles p
                ON p.id = om.user_id
            JOIN public.organisations o
                ON o.id = om.org_id
            JOIN public.recovery_cases rc
                ON rc.org_id = om.org_id
            WHERE om.org_id = p_org_id
              AND om.user_id = auth.uid()
              AND rc.id = p_case_id
              AND om.status = 'ACTIVE'
              AND p.status = 'ACTIVE'
              AND o.status = 'ACTIVE'
              AND (
                  -- L1 Manager: organisation-wide operational access
                  om.role = 'L1_MANAGER'

                  OR

                  -- L2 Manager: case must belong to a granted branch
                  (
                      om.role = 'L2_MANAGER'
                      AND EXISTS (
                          SELECT 1
                          FROM public.case_assignments ca
                          JOIN public.branches b
                              ON b.org_id = ca.org_id
                             AND b.id = ca.branch_id
                          JOIN public.data_access_grants dag
                              ON dag.org_id = om.org_id
                             AND dag.branch_id = ca.branch_id
                          WHERE ca.org_id = rc.org_id
                            AND ca.case_id = rc.id
                            AND ca.assignment_status = 'ACTIVE'
                            AND ca.ended_at IS NULL
                            AND b.status = 'ACTIVE'
                            AND dag.user_id = om.user_id
                            AND dag.org_member_id = om.id
                            AND dag.revoked_at IS NULL
                      )
                  )

                  OR

                  -- Agent: only their own actively assigned cases
                  (
                      om.role = 'AGENT'
                      AND EXISTS (
                          SELECT 1
                          FROM public.agent_profiles ap
                          JOIN public.case_assignments ca
                              ON ca.org_id = ap.org_id
                             AND ca.agent_profile_id = ap.id
                          JOIN public.branches b
                              ON b.org_id = ca.org_id
                             AND b.id = ca.branch_id
                          WHERE ap.org_id = om.org_id
                            AND ap.user_id = om.user_id
                            AND ap.employment_status = 'ACTIVE'
                            AND ca.case_id = rc.id
                            AND ca.assignment_status = 'ACTIVE'
                            AND ca.ended_at IS NULL
                            AND b.status = 'ACTIVE'
                      )
                  )
              )
        );
$$;


-- ============================================================
-- 5. Restrict function execution permissions
-- ============================================================

REVOKE ALL ON FUNCTION
    public.recoveriq_is_active_org_member(UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.recoveriq_has_org_role(UUID, TEXT[])
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.recoveriq_has_branch_access(UUID, UUID)
FROM PUBLIC, anon, authenticated;

REVOKE ALL ON FUNCTION
    public.recoveriq_can_access_case(UUID, UUID)
FROM PUBLIC, anon, authenticated;


GRANT EXECUTE ON FUNCTION
    public.recoveriq_is_active_org_member(UUID)
TO authenticated;

GRANT EXECUTE ON FUNCTION
    public.recoveriq_has_org_role(UUID, TEXT[])
TO authenticated;

GRANT EXECUTE ON FUNCTION
    public.recoveriq_has_branch_access(UUID, UUID)
TO authenticated;

GRANT EXECUTE ON FUNCTION
    public.recoveriq_can_access_case(UUID, UUID)
TO authenticated;


-- ============================================================
-- 6. Documentation
-- ============================================================

COMMENT ON FUNCTION public.recoveriq_is_active_org_member(UUID)
IS 'Returns true only for an authenticated user with active profile, membership and organisation status.';

COMMENT ON FUNCTION public.recoveriq_has_org_role(UUID, TEXT[])
IS 'Checks the current users active database membership against permitted organisation roles.';

COMMENT ON FUNCTION public.recoveriq_has_branch_access(UUID, UUID)
IS 'Checks L1 organisation access, L2 explicit branch grants, or an agents active assignment.';

COMMENT ON FUNCTION public.recoveriq_can_access_case(UUID, UUID)
IS 'Checks individual case access for L1 managers, explicitly authorised L2 managers and assigned agents.';
