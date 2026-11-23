
-- RecoverIQ
-- Migration 008: Promises, disputes and escalations
--
-- Promise outcomes are tracked separately from payment status.
-- A promise is never treated as a confirmed payment.
-- Disputes and escalations retain their history for auditability.

-- 1. Payment promises
CREATE TABLE public.payment_promises (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,

    promised_amount NUMERIC(14,2) NOT NULL,
    currency CHAR(3) NOT NULL DEFAULT 'INR',
    promised_payment_date DATE NOT NULL,

    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN (
            'ACTIVE',
            'FULFILLED',
            'PARTIALLY_FULFILLED',
            'BROKEN',
            'CANCELLED'
        )),

    borrower_statement TEXT,
    recorded_by UUID,
    recorded_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    fulfilled_at TIMESTAMPTZ,
    cancelled_at TIMESTAMPTZ,
    cancellation_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT payment_promise_positive_amount
        CHECK (promised_amount > 0),

    CONSTRAINT payment_promise_currency_format
        CHECK (currency ~ '^[A-Z]{3}$'),

    CONSTRAINT payment_promise_fulfilled_timestamp
        CHECK (
            (status IN ('FULFILLED', 'PARTIALLY_FULFILLED')
                AND fulfilled_at IS NOT NULL)
            OR
            (status NOT IN ('FULFILLED', 'PARTIALLY_FULFILLED')
                AND fulfilled_at IS NULL)
        ),

    CONSTRAINT payment_promise_cancelled_timestamp
        CHECK (
            (status = 'CANCELLED' AND cancelled_at IS NOT NULL)
            OR
            (status <> 'CANCELLED' AND cancelled_at IS NULL)
        ),

    CONSTRAINT unique_payment_promise_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT payment_promise_case_fk
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id),

    CONSTRAINT payment_promise_recorder_fk
        FOREIGN KEY (org_id, recorded_by)
        REFERENCES public.org_members (org_id, user_id)
);


-- 2. Promise events
-- Historical events are retained instead of overwriting the promise history.
CREATE TABLE public.promise_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    promise_id UUID NOT NULL,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'CREATED',
            'UPDATED',
            'REMINDER_SENT',
            'PAYMENT_RECEIVED',
            'PARTIALLY_FULFILLED',
            'FULFILLED',
            'BROKEN',
            'CANCELLED'
        )),

    event_amount NUMERIC(14,2),
    event_details TEXT,

    actor_user_id UUID,
    event_source TEXT NOT NULL DEFAULT 'USER'
        CHECK (event_source IN (
            'USER',
            'SYSTEM',
            'PAYMENT_GATEWAY'
        )),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT promise_event_nonnegative_amount
        CHECK (event_amount IS NULL OR event_amount > 0),

    CONSTRAINT unique_promise_event_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT promise_event_promise_fk
        FOREIGN KEY (org_id, promise_id)
        REFERENCES public.payment_promises (org_id, id),

    CONSTRAINT promise_event_actor_fk
        FOREIGN KEY (org_id, actor_user_id)
        REFERENCES public.org_members (org_id, user_id)
);


-- 3. Borrower disputes
CREATE TABLE public.disputes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,

    dispute_reference TEXT NOT NULL,

    dispute_category TEXT NOT NULL
        CHECK (dispute_category IN (
            'INCORRECT_AMOUNT',
            'PAYMENT_NOT_RECOGNISED',
            'LOAN_NOT_RECOGNISED',
            'INCORRECT_CONTACT',
            'IDENTITY_CONCERN',
            'HARASSMENT_COMPLAINT',
            'OTHER'
        )),

    borrower_statement TEXT NOT NULL,
    evidence_reference TEXT,

    status TEXT NOT NULL DEFAULT 'OPEN'
        CHECK (status IN (
            'OPEN',
            'UNDER_REVIEW',
            'UPHELD',
            'REJECTED',
            'RESOLVED',
            'WITHDRAWN'
        )),

    assigned_to UUID,
    resolution_summary TEXT,
    resolved_by UUID,
    resolved_at TIMESTAMPTZ,

    raised_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_dispute_reference
        UNIQUE (org_id, dispute_reference),

    CONSTRAINT unique_dispute_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT unique_dispute_case_context
        UNIQUE (org_id, id, case_id),

    CONSTRAINT dispute_case_fk
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id),

    CONSTRAINT dispute_assignee_fk
        FOREIGN KEY (org_id, assigned_to)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT dispute_resolver_fk
        FOREIGN KEY (org_id, resolved_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT dispute_resolution_timestamp
        CHECK (
            (
                status IN ('UPHELD', 'REJECTED', 'RESOLVED', 'WITHDRAWN')
                AND resolved_at IS NOT NULL
            )
            OR
            (
                status IN ('OPEN', 'UNDER_REVIEW')
                AND resolved_at IS NULL
            )
        )
);


-- 4. Dispute events
-- Tracks assignment, review and resolution actions.
CREATE TABLE public.dispute_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    dispute_id UUID NOT NULL,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'CREATED',
            'ASSIGNED',
            'REVIEW_STARTED',
            'EVIDENCE_ADDED',
            'STATUS_CHANGED',
            'RESOLVED',
            'WITHDRAWN'
        )),

    previous_status TEXT,
    new_status TEXT,
    event_details TEXT,

    actor_user_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT dispute_event_dispute_fk
        FOREIGN KEY (org_id, dispute_id)
        REFERENCES public.disputes (org_id, id),

    CONSTRAINT dispute_event_actor_fk
        FOREIGN KEY (org_id, actor_user_id)
        REFERENCES public.org_members (org_id, user_id)
);


-- 5. Case escalations
CREATE TABLE public.escalations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,
    dispute_id UUID,

    escalation_reference TEXT NOT NULL,

    escalation_type TEXT NOT NULL
        CHECK (escalation_type IN (
            'BROKEN_PROMISE',
            'UNRESOLVED_DISPUTE',
            'COMPLIANCE_CONCERN',
            'PAYMENT_EXCEPTION',
            'AGENT_CONDUCT',
            'MANUAL',
            'OTHER'
        )),

    priority TEXT NOT NULL DEFAULT 'MEDIUM'
        CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),

    reason TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'OPEN'
        CHECK (status IN (
            'OPEN',
            'ACKNOWLEDGED',
            'IN_PROGRESS',
            'RESOLVED',
            'CANCELLED'
        )),

    assigned_to UUID,
    raised_by UUID,

    due_at TIMESTAMPTZ,
    resolved_at TIMESTAMPTZ,
    resolution_summary TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_escalation_reference
        UNIQUE (org_id, escalation_reference),

    CONSTRAINT unique_escalation_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT escalation_case_fk
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id),

    CONSTRAINT escalation_dispute_fk
        FOREIGN KEY (org_id, dispute_id, case_id)
        REFERENCES public.disputes (org_id, id, case_id),

    CONSTRAINT escalation_assignee_fk
        FOREIGN KEY (org_id, assigned_to)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT escalation_raiser_fk
        FOREIGN KEY (org_id, raised_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT escalation_resolution_timestamp
        CHECK (
            (status = 'RESOLVED' AND resolved_at IS NOT NULL)
            OR
            (status <> 'RESOLVED' AND resolved_at IS NULL)
        )
);


-- 6. Escalation events
CREATE TABLE public.escalation_events (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    escalation_id UUID NOT NULL,

    event_type TEXT NOT NULL
        CHECK (event_type IN (
            'CREATED',
            'ASSIGNED',
            'ACKNOWLEDGED',
            'PRIORITY_CHANGED',
            'STATUS_CHANGED',
            'COMMENT_ADDED',
            'RESOLVED',
            'CANCELLED'
        )),

    previous_status TEXT,
    new_status TEXT,
    event_details TEXT,

    actor_user_id UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT escalation_event_escalation_fk
        FOREIGN KEY (org_id, escalation_id)
        REFERENCES public.escalations (org_id, id),

    CONSTRAINT escalation_event_actor_fk
        FOREIGN KEY (org_id, actor_user_id)
        REFERENCES public.org_members (org_id, user_id)
);


-- 6A. Protect historical event records from modification

CREATE OR REPLACE FUNCTION public.prevent_recovery_event_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION
        'Historical recovery events are immutable. Create a new event instead.';
END;
$$;

CREATE TRIGGER promise_events_immutable
    BEFORE UPDATE OR DELETE ON public.promise_events
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_recovery_event_mutation();

CREATE TRIGGER promise_events_no_truncate
    BEFORE TRUNCATE ON public.promise_events
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.prevent_recovery_event_mutation();

CREATE TRIGGER dispute_events_immutable
    BEFORE UPDATE OR DELETE ON public.dispute_events
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_recovery_event_mutation();

CREATE TRIGGER dispute_events_no_truncate
    BEFORE TRUNCATE ON public.dispute_events
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.prevent_recovery_event_mutation();

CREATE TRIGGER escalation_events_immutable
    BEFORE UPDATE OR DELETE ON public.escalation_events
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_recovery_event_mutation();

CREATE TRIGGER escalation_events_no_truncate
    BEFORE TRUNCATE ON public.escalation_events
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.prevent_recovery_event_mutation();


-- 7. Operational indexes
CREATE INDEX idx_payment_promises_case
    ON public.payment_promises (org_id, case_id, promised_payment_date);

CREATE INDEX idx_payment_promises_status
    ON public.payment_promises (org_id, status, promised_payment_date);

CREATE INDEX idx_promise_events_promise
    ON public.promise_events (org_id, promise_id, created_at DESC);

CREATE INDEX idx_disputes_case
    ON public.disputes (org_id, case_id, raised_at DESC);

CREATE INDEX idx_disputes_status
    ON public.disputes (org_id, status, raised_at DESC);

CREATE INDEX idx_dispute_events_dispute
    ON public.dispute_events (org_id, dispute_id, created_at DESC);

CREATE INDEX idx_escalations_case
    ON public.escalations (org_id, case_id, created_at DESC);

CREATE INDEX idx_escalations_status
    ON public.escalations (org_id, status, priority, created_at DESC);

CREATE INDEX idx_escalations_assignee
    ON public.escalations (org_id, assigned_to, status);

CREATE INDEX idx_escalation_events_escalation
    ON public.escalation_events (org_id, escalation_id, created_at DESC);


-- 8. Enable Row Level Security
ALTER TABLE public.payment_promises ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.promise_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.disputes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.dispute_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.escalation_events ENABLE ROW LEVEL SECURITY;
