
-- RecoverIQ
-- Migration 002: Borrowers, loan accounts, EMI records and recovery cases
-- All records are organisation-scoped.
-- RLS is enabled; access policies will be added in a later migration.

-- 1. Borrowers
CREATE TABLE public.borrowers (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL
        REFERENCES public.organisations(id) ON DELETE RESTRICT,

    borrower_ref TEXT NOT NULL,
    full_name TEXT NOT NULL,
    phone_e164 TEXT,
    email TEXT,
    preferred_language TEXT NOT NULL DEFAULT 'en',

    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'INACTIVE', 'RESTRICTED')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_borrower_ref_per_org
        UNIQUE (org_id, borrower_ref),

    CONSTRAINT unique_borrower_org_reference
        UNIQUE (org_id, id)
);

-- 2. Loan accounts
CREATE TABLE public.loan_accounts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    borrower_id UUID NOT NULL,

    account_ref TEXT NOT NULL,
    account_number_masked TEXT,
    product_type TEXT NOT NULL,

    currency CHAR(3) NOT NULL DEFAULT 'INR',
    sanctioned_amount NUMERIC(14,2) NOT NULL
        CHECK (sanctioned_amount >= 0),
    outstanding_principal NUMERIC(14,2) NOT NULL
        CHECK (outstanding_principal >= 0),

    disbursement_date DATE,
    maturity_date DATE,

    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'CLOSED', 'WRITTEN_OFF')),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_loan_borrower
        FOREIGN KEY (org_id, borrower_id)
        REFERENCES public.borrowers (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT unique_loan_ref_per_org
        UNIQUE (org_id, account_ref),

    CONSTRAINT unique_loan_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT unique_loan_borrower_reference
        UNIQUE (org_id, id, borrower_id),

    CONSTRAINT valid_loan_dates
        CHECK (
            maturity_date IS NULL
            OR disbursement_date IS NULL
            OR maturity_date >= disbursement_date
        )
);

-- 3. EMI records
CREATE TABLE public.emi_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    loan_id UUID NOT NULL,

    installment_number INTEGER NOT NULL
        CHECK (installment_number > 0),

    due_date DATE NOT NULL,
    due_amount NUMERIC(14,2) NOT NULL
        CHECK (due_amount >= 0),

    principal_component NUMERIC(14,2) NOT NULL DEFAULT 0
        CHECK (principal_component >= 0),

    interest_component NUMERIC(14,2) NOT NULL DEFAULT 0
        CHECK (interest_component >= 0),

    paid_amount NUMERIC(14,2) NOT NULL DEFAULT 0
        CHECK (paid_amount >= 0),

    paid_at TIMESTAMPTZ,

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (
            status IN (
                'PENDING',
                'PARTIALLY_PAID',
                'PAID',
                'OVERDUE',
                'WAIVED'
            )
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_emi_loan
        FOREIGN KEY (org_id, loan_id)
        REFERENCES public.loan_accounts (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT unique_emi_installment
        UNIQUE (org_id, loan_id, installment_number)
);

-- 4. Recovery cases
CREATE TABLE public.recovery_cases (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    loan_id UUID NOT NULL,
    borrower_id UUID NOT NULL,

    case_ref TEXT NOT NULL,

    dpd INTEGER NOT NULL DEFAULT 0
        CHECK (dpd >= 0),

    missed_emi_count INTEGER NOT NULL DEFAULT 0
        CHECK (missed_emi_count >= 0),

    overdue_amount NUMERIC(14,2) NOT NULL DEFAULT 0
        CHECK (overdue_amount >= 0),

    status TEXT NOT NULL DEFAULT 'OPEN'
        CHECK (
            status IN (
                'OPEN',
                'IN_PROGRESS',
                'DISPUTED',
                'RESOLVED',
                'CLOSED'
            )
        ),

    opened_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    resolved_at TIMESTAMPTZ,
    closed_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_case_loan_borrower
        FOREIGN KEY (org_id, loan_id, borrower_id)
        REFERENCES public.loan_accounts (org_id, id, borrower_id)
        ON DELETE RESTRICT,

    CONSTRAINT unique_case_ref_per_org
        UNIQUE (org_id, case_ref),

    CONSTRAINT valid_case_resolution
        CHECK (resolved_at IS NULL OR resolved_at >= opened_at),

    CONSTRAINT valid_case_closure
        CHECK (closed_at IS NULL OR closed_at >= opened_at)
);

-- 5. Prevent multiple active recovery cases for the same loan.
-- DISPUTED cases remain active and cannot be duplicated.
CREATE UNIQUE INDEX one_active_case_per_loan
    ON public.recovery_cases (org_id, loan_id)
    WHERE status IN ('OPEN', 'IN_PROGRESS', 'DISPUTED');

-- 6. Indexes for common queries
CREATE INDEX idx_borrowers_org
    ON public.borrowers (org_id);

CREATE INDEX idx_borrowers_phone
    ON public.borrowers (org_id, phone_e164);

CREATE INDEX idx_loans_borrower
    ON public.loan_accounts (org_id, borrower_id);

CREATE INDEX idx_emi_loan_due_date
    ON public.emi_records (org_id, loan_id, due_date);

CREATE INDEX idx_emi_status_due_date
    ON public.emi_records (org_id, status, due_date);

CREATE INDEX idx_cases_org_status
    ON public.recovery_cases (org_id, status);

CREATE INDEX idx_cases_org_dpd
    ON public.recovery_cases (org_id, dpd DESC);

CREATE INDEX idx_cases_borrower
    ON public.recovery_cases (org_id, borrower_id);

-- 7. Enable Row Level Security
ALTER TABLE public.borrowers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.loan_accounts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.emi_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_cases ENABLE ROW LEVEL SECURITY;

-- No permissive policies are created in this migration.
-- Ordinary API roles cannot access these tables until policies are added.
