
-- RecoverIQ
-- Migration 015D: Communications and contact controls security
--
-- Limits staff access to communication history, preferences,
-- restrictions, policies and approved message templates.
--
-- Contact decisions and message delivery remain backend-controlled.

BEGIN;

-- ============================================================
-- 1. Remove existing client-role table privileges
-- ============================================================

REVOKE ALL ON TABLE
    public.contact_attempts,
    public.communication_preferences,
    public.contact_restrictions,
    public.contact_policies,
    public.message_templates
FROM PUBLIC, anon, authenticated;

-- ============================================================
-- 2. Grant limited column-level SELECT permissions
-- ============================================================

-- Contact attempts: operational history only.
GRANT SELECT (
    id,
    org_id,
    case_id,
    channel,
    direction,
    compliance_decision,
    attempt_status,
    scheduled_at,
    attempted_at,
    completed_at,
    created_by_user_id,
    created_at
)
ON public.contact_attempts
TO authenticated;

-- Communication preferences: consent status, not consent references.
GRANT SELECT (
    id,
    org_id,
    borrower_id,
    channel,
    preference_status,
    preferred_language,
    created_at,
    updated_at
)
ON public.communication_preferences
TO authenticated;

-- Contact restrictions: restriction status and applicable dates.
GRANT SELECT (
    id,
    org_id,
    borrower_id,
    channel,
    restriction_type,
    starts_at,
    ends_at,
    revoked_at,
    created_at
)
ON public.contact_restrictions
TO authenticated;

-- Contact policies: configuration visible to authorised managers.
GRANT SELECT (
    id,
    org_id,
    channel,
    is_enabled,
    allowed_start_time,
    allowed_end_time,
    quiet_hours_start,
    quiet_hours_end,
    max_attempts_per_day,
    max_attempts_per_week,
    minimum_interval_minutes,
    timezone_name,
    effective_from,
    effective_until,
    created_at,
    updated_at
)
ON public.contact_policies
TO authenticated;

-- Message templates: content is visible only through approved policies.
GRANT SELECT (
    id,
    org_id,
    template_code,
    template_name,
    channel,
    language_code,
    subject,
    message_body,
    approval_status,
    is_active,
    created_at,
    updated_at
)
ON public.message_templates
TO authenticated;

-- ============================================================
-- 3. Contact attempts: authorised case access
-- ============================================================

DROP POLICY IF EXISTS contact_attempts_select_authorised
ON public.contact_attempts;

CREATE POLICY contact_attempts_select_authorised
ON public.contact_attempts
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
);

-- ============================================================
-- 4. Communication preferences: accessible borrower cases
-- ============================================================

DROP POLICY IF EXISTS communication_preferences_select_authorised
ON public.communication_preferences;

CREATE POLICY communication_preferences_select_authorised
ON public.communication_preferences
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.recovery_cases rc
        WHERE rc.org_id = communication_preferences.org_id
          AND rc.borrower_id = communication_preferences.borrower_id
          AND public.recoveriq_can_access_case(rc.org_id, rc.id)
    )
);

-- ============================================================
-- 5. Contact restrictions: accessible borrower cases
-- ============================================================

DROP POLICY IF EXISTS contact_restrictions_select_authorised
ON public.contact_restrictions;

CREATE POLICY contact_restrictions_select_authorised
ON public.contact_restrictions
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.recovery_cases rc
        WHERE rc.org_id = contact_restrictions.org_id
          AND rc.borrower_id = contact_restrictions.borrower_id
          AND public.recoveriq_can_access_case(rc.org_id, rc.id)
    )
);

-- ============================================================
-- 6. Contact policies: L1 and L2 managers only
-- ============================================================

DROP POLICY IF EXISTS contact_policies_select_managers
ON public.contact_policies;

CREATE POLICY contact_policies_select_managers
ON public.contact_policies
FOR SELECT
TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id,
        ARRAY['L1_MANAGER', 'L2_MANAGER']::TEXT[]
    )
);

-- ============================================================
-- 7. Message templates: managers and agents
-- ============================================================

DROP POLICY IF EXISTS message_templates_select_authorised
ON public.message_templates;

CREATE POLICY message_templates_select_authorised
ON public.message_templates
FOR SELECT
TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id,
        ARRAY['L1_MANAGER', 'L2_MANAGER']::TEXT[]
    )
    OR (
        approval_status = 'APPROVED'
        AND is_active = TRUE
        AND public.recoveriq_has_org_role(
            org_id,
            ARRAY['AGENT']::TEXT[]
        )
    )
);

COMMIT;
