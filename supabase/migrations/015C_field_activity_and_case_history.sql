
-- RecoverIQ
-- Migration 015C: Field activity and case history security
--
-- Staff may read permitted activity metadata for cases they
-- are authorised to access.
--
-- Sensitive statements, summaries, GPS coordinates,
-- authorisation references and note content remain
-- restricted to trusted backend operations.
--
-- All client-side writes are disabled.

BEGIN;

-- ============================================================
-- 1. Remove existing client-role table privileges
-- ============================================================

REVOKE ALL ON TABLE
    public.call_logs,
    public.visit_logs,
    public.borrower_notes
FROM PUBLIC, anon, authenticated;

-- ============================================================
-- 2. Grant limited column-level read access
-- ============================================================

-- Call logs: activity metadata only.
GRANT SELECT (
    id,
    org_id,
    case_id,
    agent_profile_id,
    assignment_id,
    call_direction,
    call_outcome,
    call_started_at,
    call_ended_at,
    duration_seconds,
    follow_up_required,
    created_at
)
ON public.call_logs
TO authenticated;

-- Visit logs: visit metadata without GPS or sensitive text.
GRANT SELECT (
    id,
    org_id,
    case_id,
    agent_profile_id,
    assignment_id,
    visit_status,
    visit_outcome,
    scheduled_at,
    visit_started_at,
    visit_ended_at,
    visit_notice_sent_at,
    created_at
)
ON public.visit_logs
TO authenticated;

-- Borrower notes: metadata only, not the note contents.
GRANT SELECT (
    id,
    org_id,
    case_id,
    created_by_user_id,
    note_type,
    visibility,
    source_type,
    created_at
)
ON public.borrower_notes
TO authenticated;

-- ============================================================
-- 3. Call logs: authorised case access
-- ============================================================

DROP POLICY IF EXISTS call_logs_select_authorised
ON public.call_logs;

CREATE POLICY call_logs_select_authorised
ON public.call_logs
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
);

-- ============================================================
-- 4. Visit logs: authorised case access
-- ============================================================

DROP POLICY IF EXISTS visit_logs_select_authorised
ON public.visit_logs;

CREATE POLICY visit_logs_select_authorised
ON public.visit_logs
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
);

-- ============================================================
-- 5. Borrower notes: role and visibility restrictions
-- ============================================================

DROP POLICY IF EXISTS borrower_notes_select_authorised
ON public.borrower_notes;

CREATE POLICY borrower_notes_select_authorised
ON public.borrower_notes
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
    AND (
        visibility IN ('INTERNAL', 'BORROWER_VISIBLE')
        OR (
            visibility = 'MANAGER_ONLY'
            AND public.recoveriq_has_org_role(
                org_id,
                ARRAY['L1_MANAGER', 'L2_MANAGER']::TEXT[]
            )
        )
    )
);

COMMIT;
