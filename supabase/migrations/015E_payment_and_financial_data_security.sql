
-- RecoverIQ
-- Migration 015E: Payment and financial data security
--
-- Restricts payment information to staff with authorised case access.
-- Payment writes and webhook processing remain backend-controlled.
-- Ledger and webhook records remain inaccessible to client roles.

BEGIN;

-- ============================================================
-- 1. Revoke existing client-role privileges
-- ============================================================

REVOKE ALL ON TABLE
    public.payment_orders,
    public.payment_transactions,
    public.payment_ledger,
    public.payment_receipts,
    public.payment_webhook_events
FROM PUBLIC, anon, authenticated;


-- ============================================================
-- 2. Remove unnecessary column-level REFERENCES privileges
-- ============================================================

DO $$
DECLARE
    privilege_record RECORD;
BEGIN
    FOR privilege_record IN
        SELECT
            table_schema,
            table_name,
            column_name,
            grantee
        FROM information_schema.column_privileges
        WHERE table_schema = 'public'
          AND table_name IN (
              'payment_orders',
              'payment_transactions',
              'payment_ledger',
              'payment_receipts',
              'payment_webhook_events'
          )
          AND grantee IN ('anon', 'authenticated')
          AND privilege_type = 'REFERENCES'
    LOOP
        EXECUTE format(
            'REVOKE REFERENCES (%I) ON TABLE %I.%I FROM %I',
            privilege_record.column_name,
            privilege_record.table_schema,
            privilege_record.table_name,
            privilege_record.grantee
        );
    END LOOP;
END;
$$;


-- ============================================================
-- 3. Payment orders: limited operational read access
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    case_id,
    order_number,
    provider,
    amount,
    currency,
    status,
    expires_at,
    paid_at,
    created_at,
    updated_at
)
ON public.payment_orders
TO authenticated;

DROP POLICY IF EXISTS payment_orders_select_authorised
ON public.payment_orders;

CREATE POLICY payment_orders_select_authorised
ON public.payment_orders
FOR SELECT
TO authenticated
USING (
    public.recoveriq_can_access_case(org_id, case_id)
);


-- ============================================================
-- 4. Payment transactions: authorised order access
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    order_id,
    provider,
    amount,
    currency,
    status,
    payment_method,
    captured_at,
    created_at,
    updated_at
)
ON public.payment_transactions
TO authenticated;

DROP POLICY IF EXISTS payment_transactions_select_authorised
ON public.payment_transactions;

CREATE POLICY payment_transactions_select_authorised
ON public.payment_transactions
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.payment_orders po
        WHERE po.org_id = payment_transactions.org_id
          AND po.id = payment_transactions.order_id
          AND public.recoveriq_can_access_case(
              po.org_id,
              po.case_id
          )
    )
);


-- ============================================================
-- 5. Payment receipts: authorised order access
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    order_id,
    transaction_id,
    receipt_number,
    amount,
    currency,
    issued_at
)
ON public.payment_receipts
TO authenticated;

DROP POLICY IF EXISTS payment_receipts_select_authorised
ON public.payment_receipts;

CREATE POLICY payment_receipts_select_authorised
ON public.payment_receipts
FOR SELECT
TO authenticated
USING (
    EXISTS (
        SELECT 1
        FROM public.payment_orders po
        WHERE po.org_id = payment_receipts.org_id
          AND po.id = payment_receipts.order_id
          AND public.recoveriq_can_access_case(
              po.org_id,
              po.case_id
          )
    )
);


-- ============================================================
-- 6. Payment ledger: backend-only
-- ============================================================

-- No client-role SELECT, INSERT, UPDATE or DELETE privileges.
-- No client-role RLS policies are created.
-- Existing immutability and validation triggers are preserved.


-- ============================================================
-- 7. Payment webhook events: backend-only
-- ============================================================

-- No client-role SELECT, INSERT, UPDATE or DELETE privileges.
-- No client-role RLS policies are created.


COMMIT;
