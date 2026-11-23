
-- RecoverIQ
-- Migration 017: Restrict payment guard function execution
--
-- These functions are intended to run through database triggers only.
-- Direct client execution privileges are revoked.

REVOKE EXECUTE ON FUNCTION
    public.recoveriq_guard_payment_order_status()
FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION
    public.recoveriq_guard_payment_transaction_status()
FROM PUBLIC, anon, authenticated, service_role;
