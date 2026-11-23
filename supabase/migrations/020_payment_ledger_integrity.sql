
-- RecoverIQ
-- Migration 020: Payment ledger integrity (safe phase 1)
--
-- CREDIT = money collected by lender
-- DEBIT  = money returned to borrower
--
-- PAYMENT_CAPTURE: one full capture entry per transaction, CREDIT only.
-- REFUND: one full refund entry per transaction, DEBIT only.
-- REFUND requires an existing capture and REFUNDED transaction status.
-- REFUND amount must match the original full capture.
-- REVERSAL: disabled until its lifecycle is safely implemented.
-- ADJUSTMENT: requires a valid transaction state and description.
--
-- Partial refunds are not supported.
-- Ledger entries remain immutable.

BEGIN;

-- =========================================================
-- 1. Prevent duplicate capture entries per transaction
-- =========================================================

CREATE UNIQUE INDEX IF NOT EXISTS
payment_ledger_one_capture_per_transaction
ON public.payment_ledger (org_id, transaction_id)
WHERE entry_type = 'PAYMENT_CAPTURE';

-- =========================================================
-- 2. Prevent duplicate full refund entries per transaction
-- =========================================================

CREATE UNIQUE INDEX IF NOT EXISTS
payment_ledger_one_refund_per_transaction
ON public.payment_ledger (org_id, transaction_id)
WHERE entry_type = 'REFUND';

-- =========================================================
-- 3. Ledger integrity validation function
-- =========================================================

CREATE OR REPLACE FUNCTION public.recoveriq_validate_ledger_integrity()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY INVOKER
SET search_path = pg_catalog
AS $$
DECLARE
    v_tx_status TEXT;
    v_capture_amount NUMERIC(14,2);
BEGIN
    -- Lock transaction to serialize financial ledger inserts.
    SELECT status
    INTO v_tx_status
    FROM public.payment_transactions
    WHERE org_id = NEW.org_id
      AND id = NEW.transaction_id
      AND order_id = NEW.order_id
    FOR UPDATE;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment transaction not found';
    END IF;

    -- Capture entries must represent successful collections.
    IF NEW.entry_type = 'PAYMENT_CAPTURE' THEN

        IF NEW.direction <> 'CREDIT' THEN
            RAISE EXCEPTION
                'PAYMENT_CAPTURE must use CREDIT direction';
        END IF;

        IF v_tx_status <> 'SUCCESS' THEN
            RAISE EXCEPTION
                'PAYMENT_CAPTURE requires SUCCESS transaction status';
        END IF;

    END IF;

    -- Full refund entries only.
    IF NEW.entry_type = 'REFUND' THEN

        IF NEW.direction <> 'DEBIT' THEN
            RAISE EXCEPTION
                'REFUND must use DEBIT direction';
        END IF;

        IF v_tx_status <> 'REFUNDED' THEN
            RAISE EXCEPTION
                'REFUND requires REFUNDED transaction status';
        END IF;

        -- Find the original capture amount.
        SELECT capture_entry.amount
        INTO v_capture_amount
        FROM public.payment_ledger AS capture_entry
        WHERE capture_entry.org_id = NEW.org_id
          AND capture_entry.transaction_id = NEW.transaction_id
          AND capture_entry.order_id = NEW.order_id
          AND capture_entry.entry_type = 'PAYMENT_CAPTURE';

        IF NOT FOUND THEN
            RAISE EXCEPTION
                'REFUND requires an existing payment capture';
        END IF;

        -- Partial refunds are not supported.
        IF NEW.amount <> v_capture_amount THEN
            RAISE EXCEPTION
                'Refund amount must match the original full capture amount';
        END IF;

    END IF;

    -- Reversal functionality intentionally disabled.
    IF NEW.entry_type = 'REVERSAL' THEN
        RAISE EXCEPTION
            'REVERSAL entries are disabled until reversal lifecycle support is implemented';
    END IF;

    -- Adjustments require a valid transaction state and a reason.
    IF NEW.entry_type = 'ADJUSTMENT' THEN

        IF v_tx_status NOT IN ('SUCCESS', 'REFUNDED') THEN
            RAISE EXCEPTION
                'ADJUSTMENT requires SUCCESS or REFUNDED transaction status';
        END IF;

        IF NEW.description IS NULL
           OR btrim(NEW.description) = '' THEN
            RAISE EXCEPTION
                'ADJUSTMENT requires a non-empty description';
        END IF;

    END IF;

    RETURN NEW;
END;
$$;

-- =========================================================
-- 4. Replace integrity trigger transactionally
-- =========================================================

DROP TRIGGER IF EXISTS payment_ledger_integrity_guard
ON public.payment_ledger;

CREATE TRIGGER payment_ledger_integrity_guard
BEFORE INSERT
ON public.payment_ledger
FOR EACH ROW
EXECUTE FUNCTION public.recoveriq_validate_ledger_integrity();

-- =========================================================
-- 5. Restrict direct execution of the trigger function
-- =========================================================

REVOKE EXECUTE ON FUNCTION
public.recoveriq_validate_ledger_integrity()
FROM PUBLIC, anon, authenticated, service_role;

COMMIT;
