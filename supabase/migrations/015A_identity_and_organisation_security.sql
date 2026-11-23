
-- RecoverIQ
-- Migration 015A: Identity and organisation read access
--
-- Authenticated staff may read only their own identity records,
-- active organisation information and permitted branch information.
-- No client-side role, membership or access-grant modifications.

BEGIN;

-- 1. Remove existing direct privileges from client roles.
REVOKE ALL ON TABLE
    public.profiles,
    public.org_members,
    public.organisations,
    public.branches,
    public.agent_profiles,
    public.data_access_grants
FROM PUBLIC, anon, authenticated;

-- 2. Grant read access only.
GRANT SELECT ON TABLE
    public.profiles,
    public.org_members,
    public.organisations,
    public.branches,
    public.agent_profiles,
    public.data_access_grants
TO authenticated;

-- 3. Profiles: users can read their own profile only.
DROP POLICY IF EXISTS profiles_select_own
ON public.profiles;

CREATE POLICY profiles_select_own
ON public.profiles
FOR SELECT
TO authenticated
USING (id = (SELECT auth.uid()));

-- 4. Organisation memberships: users can read their own membership.
DROP POLICY IF EXISTS org_members_select_own
ON public.org_members;

CREATE POLICY org_members_select_own
ON public.org_members
FOR SELECT
TO authenticated
USING (user_id = (SELECT auth.uid()));

-- 5. Organisations: active members can read their organisation.
DROP POLICY IF EXISTS organisations_select_active_member
ON public.organisations;

CREATE POLICY organisations_select_active_member
ON public.organisations
FOR SELECT
TO authenticated
USING (
    public.recoveriq_is_active_org_member(id)
);

-- 6. Branches: users can read only branches they can access.
DROP POLICY IF EXISTS branches_select_authorised_access
ON public.branches;

CREATE POLICY branches_select_authorised_access
ON public.branches
FOR SELECT
TO authenticated
USING (
    public.recoveriq_has_branch_access(org_id, id)
);

-- 7. Agent profiles: agents can read their own profile.
DROP POLICY IF EXISTS agent_profiles_select_own
ON public.agent_profiles;

CREATE POLICY agent_profiles_select_own
ON public.agent_profiles
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    AND public.recoveriq_is_active_org_member(org_id)
);

-- 8. Access grants: users can read their own grant records.
DROP POLICY IF EXISTS data_access_grants_select_own
ON public.data_access_grants;

CREATE POLICY data_access_grants_select_own
ON public.data_access_grants
FOR SELECT
TO authenticated
USING (
    user_id = (SELECT auth.uid())
    AND public.recoveriq_is_active_org_member(org_id)
);

COMMIT;
