
-- RecoverIQ
-- Migration 021: Payment webhook event privileges
--
-- Restricts webhook table privileges to the minimum
-- required for trusted backend event processing.
--
-- service_role is privileged and bypasses RLS.
-- This role must never be exposed to frontend clients.

BEGIN;

-- Remove unnecessary structural privileges
REVOKE TRUNCATE, REFERENCES, TRIGGER
ON TABLE public.payment_webhook_events
FROM service_role;

-- Grant only required webhook processing access
GRANT SELECT, INSERT, UPDATE
ON TABLE public.payment_webhook_events
TO service_role;

-- DELETE intentionally remains denied.

COMMIT;
