
-- RecoverIQ
-- Migration 016: Payment state transition guards
--
-- Prevent invalid payment order and transaction status transitions.
-- Retries must create a new transaction attempt.
-- Verified gateway events and trusted backend logic are still required
-- to authorize successful payments and refunds.

-- ============================================================
-- 1. Payment order state transition guard
-- ============================================================

CREATE OR REPLACE FUNCTION public.recoveriq_guard_payment_order_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
    -- Allow updates that do not change the status.
    IF OLD.status = NEW.status THEN
        RETURN NEW;
    END IF;

    IF OLD.status = 'CREATED'
       AND NEW.status IN (
           'PENDING',
           'PAID',
           'FAILED',
           'CANCELLED',
           'EXPIRED'
       ) THEN
        RETURN NEW;
    END IF;

    IF OLD.status = 'PENDING'
       AND NEW.status IN (
           'PAID',
           'FAILED',
           'CANCELLED',
           'EXPIRED'
       ) THEN
        RETURN NEW;
    END IF;

    RAISE EXCEPTION
        'Invalid payment order status transition: % -> %',
        OLD.status,
        NEW.status
        USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER payment_orders_status_transition_guard
    BEFORE UPDATE OF status
    ON public.payment_orders
    FOR EACH ROW
    EXECUTE FUNCTION public.recoveriq_guard_payment_order_status();


-- ============================================================
-- 2. Payment transaction state transition guard
-- ============================================================

CREATE OR REPLACE FUNCTION public.recoveriq_guard_payment_transaction_status()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
BEGIN
    -- Allow updates that do not change the status.
    IF OLD.status = NEW.status THEN
        RETURN NEW;
    END IF;

    IF OLD.status = 'PENDING'
       AND NEW.status IN ('SUCCESS', 'FAILED') THEN
        RETURN NEW;
    END IF;

    IF OLD.status = 'SUCCESS'
       AND NEW.status = 'REFUNDED' THEN
        RETURN NEW;
    END IF;

    RAISE EXCEPTION
        'Invalid payment transaction status transition: % -> %',
        OLD.status,
        NEW.status
        USING ERRCODE = '23514';
END;
$$;

CREATE TRIGGER payment_transactions_status_transition_guard
    BEFORE UPDATE OF status
    ON public.payment_transactions
    FOR EACH ROW
    EXECUTE FUNCTION public.recoveriq_guard_payment_transaction_status();
