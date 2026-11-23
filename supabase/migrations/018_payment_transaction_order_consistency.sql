
-- RecoverIQ
-- Migration 018: Payment transaction-order consistency
--
-- Ensures each transaction matches its original order amount and currency.
-- Locks the order during transaction validation.
-- Prevents financial order details from changing after transaction attempts exist.
-- Trusted backend verification is still required for successful payments.

-- ============================================================
-- 1. Validate transaction against its payment order
-- ============================================================

CREATE OR REPLACE FUNCTION public.recoveriq_validate_payment_transaction_order()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
    v_order_amount NUMERIC;
    v_order_currency TEXT;
BEGIN
    SELECT po.amount, po.currency
    INTO v_order_amount, v_order_currency
    FROM public.payment_orders AS po
    WHERE po.org_id = NEW.org_id
      AND po.id = NEW.order_id
    FOR SHARE;

    IF NOT FOUND THEN
        RAISE EXCEPTION
            'Payment transaction references an invalid payment order';
    END IF;

    IF NEW.amount <> v_order_amount THEN
        RAISE EXCEPTION
            'Payment transaction amount does not match payment order';
    END IF;

    IF NEW.currency <> v_order_currency THEN
        RAISE EXCEPTION
            'Payment transaction currency does not match payment order';
    END IF;

    RETURN NEW;
END;
$$;


-- ============================================================
-- 2. Transaction consistency trigger
-- ============================================================

CREATE TRIGGER payment_transactions_order_consistency_guard
    BEFORE INSERT OR UPDATE
    ON public.payment_transactions
    FOR EACH ROW
    EXECUTE FUNCTION public.recoveriq_validate_payment_transaction_order();


-- ============================================================
-- 3. Prevent order financial details changing after transactions
-- ============================================================

CREATE OR REPLACE FUNCTION public.recoveriq_guard_payment_order_financial_details()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
    IF OLD.amount IS NOT DISTINCT FROM NEW.amount
       AND OLD.currency IS NOT DISTINCT FROM NEW.currency THEN
        RETURN NEW;
    END IF;

    IF EXISTS (
        SELECT 1
        FROM public.payment_transactions AS pt
        WHERE pt.org_id = OLD.org_id
          AND pt.order_id = OLD.id
    ) THEN
        RAISE EXCEPTION
            'Payment order amount or currency cannot change after transaction attempts exist';
    END IF;

    RETURN NEW;
END;
$$;


CREATE TRIGGER payment_orders_financial_details_guard
    BEFORE UPDATE OF amount, currency
    ON public.payment_orders
    FOR EACH ROW
    EXECUTE FUNCTION public.recoveriq_guard_payment_order_financial_details();


-- ============================================================
-- 4. Restrict direct function execution
-- ============================================================

REVOKE EXECUTE ON FUNCTION
    public.recoveriq_validate_payment_transaction_order()
FROM PUBLIC, anon, authenticated, service_role;

REVOKE EXECUTE ON FUNCTION
    public.recoveriq_guard_payment_order_financial_details()
FROM PUBLIC, anon, authenticated, service_role;
