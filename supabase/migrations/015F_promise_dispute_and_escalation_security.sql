
-- RecoverIQ
-- Migration 015F: Promise, dispute and escalation security
--
-- Authenticated users receive limited read access to records
-- associated with recovery cases they are authorised to access.
--
-- All writes remain backend-controlled.
-- Historical event records remain immutable.

BEGIN;

-- ============================================================
-- 1. Revoke unnecessary privileges
-- ============================================================

REVOKE ALL PRIVILEGES ON TABLE
    public.payment_promises,
    public.promise_events,
    public.disputes,
    public.dispute_events,
    public.escalations,
    public.escalation_events
FROM PUBLIC, anon, authenticated;


-- Remove all existing column-level privileges.
DO $$
DECLARE
    r RECORD;
BEGIN
    FOR r IN
        SELECT DISTINCT
            table_name,
            column_name
        FROM information_schema.column_privileges
        WHERE table_schema = 'public'
          AND table_name IN (
              'payment_promises',
              'promise_events',
              'disputes',
              'dispute_events',
              'escalations',
              'escalation_events'
          )
          AND grantee IN ('PUBLIC', 'anon', 'authenticated')
    LOOP
        EXECUTE format(
            'REVOKE ALL PRIVILEGES (%I) ON TABLE public.%I FROM PUBLIC, anon, authenticated',
            r.column_name,
            r.table_name
        );
    END LOOP;
END;
$$;


-- ============================================================
-- 2. Ensure RLS is enabled
-- ============================================================

ALTER TABLE public.payment_promises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promise_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispute_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalation_events ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 3. Limited read permissions: payment promises
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    case_id,
    promised_amount,
    currency,
    promised_payment_date,
    status,
    recorded_at,
    fulfilled_at,
    cancelled_at,
    created_at,
    updated_at
)
ON public.payment_promises
TO authenticated;


-- ============================================================
-- 4. Limited read permissions: promise events
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    promise_id,
    event_type,
    event_source,
    event_amount,
    actor_user_id,
    created_at
)
ON public.promise_events
TO authenticated;


-- ============================================================
-- 5. Limited read permissions: disputes
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    case_id,
    dispute_reference,
    dispute_category,
    status,
    assigned_to,
    raised_at,
    resolved_at,
    created_at,
    updated_at
)
ON public.disputes
TO authenticated;


-- ============================================================
-- 6. Limited read permissions: dispute events
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    dispute_id,
    event_type,
    previous_status,
    new_status,
    actor_user_id,
    created_at
)
ON public.dispute_events
TO authenticated;


-- ============================================================
-- 7. Limited read permissions: escalations
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    case_id,
    dispute_id,
    escalation_reference,
    escalation_type,
    priority,
    status,
    assigned_to,
    raised_by,
    due_at,
    resolved_at,
    created_at,
    updated_at
)
ON public.escalations
TO authenticated;


-- ============================================================
-- 8. Limited read permissions: escalation events
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    escalation_id,
    event_type,
    previous_status,
    new_status,
    actor_user_id,
    created_at
)
ON public.escalation_events
TO authenticated;


-- ============================================================
-- 9. Remove any policies with these names before recreation
-- ============================================================

DROP POLICY IF EXISTS payment_promises_select_authorised
ON public.payment_promises;

DROP POLICY IF EXISTS promise_events_select_authorised
ON public.promise_events;

DROP POLICY IF EXISTS disputes_select_authorised
ON public.disputes;

DROP POLICY IF EXISTS dispute_events_select_authorised
ON public.dispute_events;

DROP POLICY IF EXISTS escalations_select_authorised
ON public.escalations;

DROP POLICY IF EXISTS escalation_events_select_authorised
ON public.escalation_events;


-- ============================================================
-- 10. Payment promises: case-authorised read access
-- ============================================================

CREATE POLICY payment_promises_select_authorised
ON public.payment_promises
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
);


-- ============================================================
-- 11. Promise events: access through parent promise and case
-- ============================================================

CREATE POLICY promise_events_select_authorised
ON public.promise_events
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.payment_promises pp
        WHERE pp.org_id = promise_events.org_id
          AND pp.id = promise_events.promise_id
          AND public.recoveriq_can_access_case(
              pp.org_id,
              pp.case_id
          )
    )
);


-- ============================================================
-- 12. Disputes: case-authorised read access
-- ============================================================

CREATE POLICY disputes_select_authorised
ON public.disputes
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
);


-- ============================================================
-- 13. Dispute events: access through parent dispute and case
-- ============================================================

CREATE POLICY dispute_events_select_authorised
ON public.dispute_events
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.disputes d
        WHERE d.org_id = dispute_events.org_id
          AND d.id = dispute_events.dispute_id
          AND public.recoveriq_can_access_case(
              d.org_id,
              d.case_id
          )
    )
);


-- ============================================================
-- 14. Escalations: case-authorised read access
-- ============================================================

CREATE POLICY escalations_select_authorised
ON public.escalations
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
);


-- ============================================================
-- 15. Escalation events: access through parent escalation and case
-- ============================================================

CREATE POLICY escalation_events_select_authorised
ON public.escalation_events
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.escalations e
        WHERE e.org_id = escalation_events.org_id
          AND e.id = escalation_events.escalation_id
          AND public.recoveriq_can_access_case(
              e.org_id,
              e.case_id
          )
    )
);


COMMIT;
