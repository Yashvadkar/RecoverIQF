
-- RecoverIQ
-- Migration 007: Payment processing and immutable ledger
--
-- Payment status must be confirmed by a verified gateway event.
-- Never mark a recovery case as paid or closed merely because an
-- order was created or a payment link was opened.
-- Ledger entries are append-only.

-- 1. Payment orders
CREATE TABLE public.payment_orders (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,

    order_number TEXT NOT NULL,
    provider TEXT NOT NULL,
    provider_order_id TEXT,

    amount NUMERIC(14,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',

    status TEXT NOT NULL DEFAULT 'CREATED'
        CHECK (status IN (
            'CREATED',
            'PENDING',
            'PAID',
            'FAILED',
            'CANCELLED',
            'EXPIRED'
        )),

    idempotency_key TEXT NOT NULL,
    payment_link_url TEXT,
    expires_at TIMESTAMPTZ,
    paid_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT payment_order_positive_amount
        CHECK (amount > 0),

    CONSTRAINT payment_order_currency_format
        CHECK (currency ~ '^[A-Z]{3}$'),

    CONSTRAINT payment_order_paid_timestamp
        CHECK (
            (status = 'PAID' AND paid_at IS NOT NULL)
            OR
            (status <> 'PAID' AND paid_at IS NULL)
        ),

    CONSTRAINT unique_payment_order_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT unique_payment_order_number
        UNIQUE (org_id, order_number),

    CONSTRAINT unique_payment_order_idempotency
        UNIQUE (org_id, idempotency_key),

    CONSTRAINT payment_order_case_fk
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
);

CREATE UNIQUE INDEX unique_provider_order_reference
    ON public.payment_orders (org_id, provider, provider_order_id)
    WHERE provider_order_id IS NOT NULL;


-- 2. Payment transactions
CREATE TABLE public.payment_transactions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    order_id UUID NOT NULL,

    provider TEXT NOT NULL,
    provider_payment_id TEXT,

    amount NUMERIC(14,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',

    status TEXT NOT NULL
        CHECK (status IN (
            'PENDING',
            'SUCCESS',
            'FAILED',
            'REFUNDED'
        )),

    payment_method TEXT,
    provider_reference TEXT,

    captured_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT payment_transaction_positive_amount
        CHECK (amount > 0),

    CONSTRAINT payment_transaction_currency_format
        CHECK (currency ~ '^[A-Z]{3}$'),

    CONSTRAINT payment_transaction_success_timestamp
        CHECK (
            (status IN ('SUCCESS', 'REFUNDED')
                AND captured_at IS NOT NULL)
            OR
            (status IN ('PENDING', 'FAILED')
                AND captured_at IS NULL)
        ),

    CONSTRAINT unique_payment_transaction_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT unique_payment_transaction_order_context
        UNIQUE (org_id, id, order_id),

    CONSTRAINT payment_transaction_order_fk
        FOREIGN KEY (org_id, order_id)
        REFERENCES public.payment_orders (org_id, id)
);

CREATE UNIQUE INDEX unique_provider_payment_reference
    ON public.payment_transactions (
        org_id,
        provider,
        provider_payment_id
    )
    WHERE provider_payment_id IS NOT NULL;


-- 3. Payment webhook events
CREATE TABLE public.payment_webhook_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    order_id UUID,

    provider TEXT NOT NULL,
    provider_event_id TEXT NOT NULL,
    event_type TEXT NOT NULL,

    signature_verified BOOLEAN NOT NULL DEFAULT FALSE,

    processing_status TEXT NOT NULL DEFAULT 'RECEIVED'
        CHECK (processing_status IN (
            'RECEIVED',
            'PROCESSING',
            'PROCESSED',
            'FAILED',
            'IGNORED'
        )),

    -- Store only the necessary, sanitised gateway event data.
    -- Never store card numbers, CVV, PINs or payment credentials.
    sanitized_payload JSONB NOT NULL DEFAULT '{}'::JSONB,

    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,
    processing_error TEXT,

    CONSTRAINT unique_payment_webhook_event
        UNIQUE (org_id, provider, provider_event_id),

    CONSTRAINT payment_webhook_order_fk
        FOREIGN KEY (org_id, order_id)
        REFERENCES public.payment_orders (org_id, id),

    CONSTRAINT payment_webhook_processed_timestamp
        CHECK (
            (processing_status = 'PROCESSED'
                AND processed_at IS NOT NULL
                AND signature_verified = TRUE)
            OR
            (processing_status <> 'PROCESSED'
                AND processed_at IS NULL)
        )
);


-- 4. Immutable payment ledger
CREATE TABLE public.payment_ledger (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    order_id UUID NOT NULL,
    transaction_id UUID NOT NULL,

    entry_type TEXT NOT NULL
        CHECK (entry_type IN (
            'PAYMENT_CAPTURE',
            'REFUND',
            'REVERSAL',
            'ADJUSTMENT'
        )),

    direction TEXT NOT NULL
        CHECK (direction IN ('CREDIT', 'DEBIT')),

    amount NUMERIC(14,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',

    idempotency_key TEXT NOT NULL,
    description TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT payment_ledger_positive_amount
        CHECK (amount > 0),

    CONSTRAINT payment_ledger_currency_format
        CHECK (currency ~ '^[A-Z]{3}$'),

    CONSTRAINT unique_payment_ledger_idempotency
        UNIQUE (org_id, idempotency_key),

    CONSTRAINT unique_payment_ledger_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT payment_ledger_transaction_context_fk
        FOREIGN KEY (org_id, transaction_id, order_id)
        REFERENCES public.payment_transactions (
            org_id,
            id,
            order_id
        )
);


-- 5. Digital payment receipts
CREATE TABLE public.payment_receipts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    order_id UUID NOT NULL,
    transaction_id UUID NOT NULL,

    receipt_number TEXT NOT NULL,

    amount NUMERIC(14,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',

    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    storage_path TEXT,

    CONSTRAINT payment_receipt_positive_amount
        CHECK (amount > 0),

    CONSTRAINT payment_receipt_currency_format
        CHECK (currency ~ '^[A-Z]{3}$'),

    CONSTRAINT unique_payment_receipt_number
        UNIQUE (org_id, receipt_number),

    CONSTRAINT unique_payment_receipt_transaction
        UNIQUE (org_id, transaction_id),

    CONSTRAINT payment_receipt_transaction_context_fk
        FOREIGN KEY (org_id, transaction_id, order_id)
        REFERENCES public.payment_transactions (
            org_id,
            id,
            order_id
        )
);


-- 5A. Validate ledger entries against confirmed transactions
CREATE OR REPLACE FUNCTION public.validate_payment_financial_record()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
DECLARE
    transaction_status TEXT;
    transaction_amount NUMERIC(14,2);
    transaction_currency CHAR(3);
BEGIN
    SELECT status, amount, currency
    INTO transaction_status, transaction_amount, transaction_currency
    FROM public.payment_transactions
    WHERE org_id = NEW.org_id
      AND id = NEW.transaction_id
      AND order_id = NEW.order_id;

    IF NOT FOUND THEN
        RAISE EXCEPTION 'Payment transaction not found.';
    END IF;

    IF NEW.amount <> transaction_amount
       OR NEW.currency <> transaction_currency THEN
        RAISE EXCEPTION
            'Financial record amount and currency must match the payment transaction.';
    END IF;

    IF TG_TABLE_NAME = 'payment_receipts'
       AND transaction_status <> 'SUCCESS' THEN
        RAISE EXCEPTION
            'A receipt can only be issued for a successful payment.';
    END IF;

    IF TG_TABLE_NAME = 'payment_ledger'
       AND transaction_status NOT IN ('SUCCESS', 'REFUNDED') THEN
        RAISE EXCEPTION
            'Ledger entries require a successful or refunded transaction.';
    END IF;

    RETURN NEW;
END;
$$;

CREATE TRIGGER validate_payment_ledger_record
    BEFORE INSERT ON public.payment_ledger
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_payment_financial_record();

CREATE TRIGGER validate_payment_receipt_record
    BEFORE INSERT ON public.payment_receipts
    FOR EACH ROW
    EXECUTE FUNCTION public.validate_payment_financial_record();



-- 6. Indexes for operational queries
CREATE INDEX idx_payment_orders_case
    ON public.payment_orders (org_id, case_id, created_at DESC);

CREATE INDEX idx_payment_orders_status
    ON public.payment_orders (org_id, status, created_at DESC);

CREATE INDEX idx_payment_transactions_order
    ON public.payment_transactions (org_id, order_id, created_at DESC);

CREATE INDEX idx_payment_webhook_processing
    ON public.payment_webhook_events (
        org_id,
        processing_status,
        received_at
    );

CREATE INDEX idx_payment_ledger_order
    ON public.payment_ledger (org_id, order_id, created_at DESC);

CREATE INDEX idx_payment_receipts_order
    ON public.payment_receipts (org_id, order_id, issued_at DESC);


-- 7. Prevent modification or deletion of ledger entries
CREATE OR REPLACE FUNCTION public.prevent_payment_ledger_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION
        'Payment ledger entries are immutable. Create a reversal or adjustment entry instead.';
END;
$$;

-- Block UPDATE and DELETE
CREATE TRIGGER payment_ledger_immutable
    BEFORE UPDATE OR DELETE ON public.payment_ledger
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_payment_ledger_mutation();

-- Block TRUNCATE
CREATE TRIGGER payment_ledger_no_truncate
    BEFORE TRUNCATE ON public.payment_ledger
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.prevent_payment_ledger_mutation();


-- 8. Enable Row Level Security
ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_transactions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_ledger ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_receipts ENABLE ROW LEVEL SECURITY;
