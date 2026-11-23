-- RecoverIQ
-- Migration 019: Payment ledger integrity audit
--
-- READ-ONLY AUDIT.
-- This file inspects existing ledger records.
-- It does NOT alter tables, constraints, triggers, or functions.
--
-- CREDIT = money collected by lender
-- DEBIT  = money returned to borrower
--
-- Expected:
-- PAYMENT_CAPTURE -> CREDIT
-- REFUND         -> DEBIT
-- REVERSAL       -> review individually
-- ADJUSTMENT     -> review individually

-- =========================================================
-- 1. Audit existing ledger entries by type and direction
-- =========================================================

SELECT
    entry_type,
    direction,
    COUNT(*) AS entry_count,
    SUM(amount) AS total_amount
FROM public.payment_ledger
GROUP BY entry_type, direction
ORDER BY entry_type, direction;

-- =========================================================
-- 2. Find incorrect PAYMENT_CAPTURE directions
-- PAYMENT_CAPTURE must be CREDIT
-- =========================================================

SELECT
    id,
    org_id,
    order_id,
    transaction_id,
    entry_type,
    direction,
    amount,
    currency,
    created_at
FROM public.payment_ledger
WHERE entry_type = 'PAYMENT_CAPTURE'
  AND direction <> 'CREDIT'
ORDER BY created_at DESC;

-- =========================================================
-- 3. Find incorrect REFUND directions
-- REFUND must be DEBIT
-- =========================================================

SELECT
    id,
    org_id,
    order_id,
    transaction_id,
    entry_type,
    direction,
    amount,
    currency,
    created_at
FROM public.payment_ledger
WHERE entry_type = 'REFUND'
  AND direction <> 'DEBIT'
ORDER BY created_at DESC;

-- =========================================================
-- 4. Inspect existing REVERSAL entries
-- Reversals need manual review because the original entry
-- reference is not yet formally linked in the current schema.
-- =========================================================

SELECT
    id,
    org_id,
    order_id,
    transaction_id,
    entry_type,
    direction,
    amount,
    currency,
    idempotency_key,
    description,
    created_at
FROM public.payment_ledger
WHERE entry_type = 'REVERSAL'
ORDER BY created_at DESC;