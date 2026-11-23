
-- RecoverIQ
-- Migration 006: Communications and contact policies
-- Communication attempts must pass backend compliance checks.
-- Borrower preferences, restrictions and contact decisions are auditable.
-- No automatic or unrestricted communication is authorised by this migration.

-- 1. Approved message templates
CREATE TABLE public.message_templates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    template_code TEXT NOT NULL,
    template_name TEXT NOT NULL,

    channel TEXT NOT NULL
        CHECK (
            channel IN (
                'SMS',
                'WHATSAPP',
                'EMAIL'
            )
        ),

    language_code TEXT NOT NULL DEFAULT 'en',
    subject TEXT,
    message_body TEXT NOT NULL,

    approval_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (
            approval_status IN (
                'PENDING',
                'APPROVED',
                'REJECTED',
                'ARCHIVED'
            )
        ),

    created_by_user_id UUID NOT NULL,
    reviewed_by_user_id UUID,
    reviewed_at TIMESTAMPTZ,

    is_active BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_message_template_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT unique_message_template_channel_reference
        UNIQUE (org_id, id, channel),

    CONSTRAINT unique_message_template_code
        UNIQUE (org_id, template_code, channel, language_code),

    CONSTRAINT fk_message_template_org
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_message_template_creator
        FOREIGN KEY (org_id, created_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_message_template_reviewer
        FOREIGN KEY (org_id, reviewed_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_template_review
        CHECK (
            (
                approval_status = 'APPROVED'
                AND reviewed_by_user_id IS NOT NULL
                AND reviewed_at IS NOT NULL
            )
            OR
            (
                approval_status <> 'APPROVED'
                AND reviewed_by_user_id IS NULL
                AND reviewed_at IS NULL
            )
        ),

    CONSTRAINT active_template_must_be_approved
        CHECK (
            is_active = FALSE
            OR approval_status = 'APPROVED'
        ),

    CONSTRAINT valid_email_template_subject
        CHECK (
            channel = 'EMAIL'
            OR subject IS NULL
            OR length(trim(subject)) > 0
        )
);

-- 2. Organisation-level contact policies
CREATE TABLE public.contact_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    channel TEXT NOT NULL
        CHECK (
            channel IN (
                'VOICE_CALL',
                'SMS',
                'WHATSAPP',
                'EMAIL'
            )
        ),

    is_enabled BOOLEAN NOT NULL DEFAULT FALSE,

    allowed_start_time TIME NOT NULL,
    allowed_end_time TIME NOT NULL,

    quiet_hours_start TIME,
    quiet_hours_end TIME,

    max_attempts_per_day INTEGER NOT NULL DEFAULT 2
        CHECK (max_attempts_per_day > 0),

    max_attempts_per_week INTEGER NOT NULL DEFAULT 5
        CHECK (max_attempts_per_week > 0),

    minimum_interval_minutes INTEGER NOT NULL DEFAULT 60
        CHECK (minimum_interval_minutes >= 0),

    timezone_name TEXT NOT NULL DEFAULT 'Asia/Kolkata',

    effective_from TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    effective_until TIMESTAMPTZ,

    created_by_user_id UUID NOT NULL,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_contact_policy_channel_reference
        UNIQUE (org_id, id, channel),

    CONSTRAINT unique_contact_policy_version
        UNIQUE (org_id, channel, effective_from),

    CONSTRAINT fk_contact_policy_org
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_contact_policy_creator
        FOREIGN KEY (org_id, created_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_contact_policy_window
        CHECK (allowed_start_time <> allowed_end_time),

    CONSTRAINT valid_quiet_hours
        CHECK (
            (
                quiet_hours_start IS NULL
                AND quiet_hours_end IS NULL
            )
            OR
            (
                quiet_hours_start IS NOT NULL
                AND quiet_hours_end IS NOT NULL
                AND quiet_hours_start <> quiet_hours_end
            )
        ),

    CONSTRAINT valid_contact_policy_dates
        CHECK (
            effective_until IS NULL
            OR effective_until > effective_from
        ),

    CONSTRAINT weekly_limit_not_below_daily_limit
        CHECK (
            max_attempts_per_week >= max_attempts_per_day
        )
);

-- 3. Borrower communication preferences and consent
CREATE TABLE public.communication_preferences (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    borrower_id UUID NOT NULL,

    channel TEXT NOT NULL
        CHECK (
            channel IN (
                'SMS',
                'WHATSAPP',
                'EMAIL',
                'VOICE_CALL'
            )
        ),

    preference_status TEXT NOT NULL DEFAULT 'UNKNOWN'
        CHECK (
            preference_status IN (
                'UNKNOWN',
                'OPTED_IN',
                'OPTED_OUT'
            )
        ),

    consent_source TEXT,
    consent_reference TEXT,
    consent_recorded_at TIMESTAMPTZ,
    consent_withdrawn_at TIMESTAMPTZ,

    preferred_language TEXT NOT NULL DEFAULT 'en',

    updated_by_user_id UUID,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_borrower_channel_preference
        UNIQUE (org_id, borrower_id, channel),

    CONSTRAINT fk_communication_preference_borrower
        FOREIGN KEY (org_id, borrower_id)
        REFERENCES public.borrowers (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_communication_preference_updater
        FOREIGN KEY (org_id, updated_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_preference_consent
        CHECK (
            (
                preference_status = 'OPTED_IN'
                AND consent_source IS NOT NULL
                AND consent_recorded_at IS NOT NULL
                AND consent_withdrawn_at IS NULL
            )
            OR
            (
                preference_status = 'OPTED_OUT'
                AND consent_withdrawn_at IS NOT NULL
            )
            OR
            (
                preference_status = 'UNKNOWN'
                AND consent_withdrawn_at IS NULL
            )
        )
);

-- 4. Borrower-specific contact restrictions
CREATE TABLE public.contact_restrictions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    borrower_id UUID NOT NULL,

    channel TEXT NOT NULL DEFAULT 'ALL'
        CHECK (
            channel IN (
                'ALL',
                'SMS',
                'WHATSAPP',
                'EMAIL',
                'VOICE_CALL'
            )
        ),

    restriction_type TEXT NOT NULL
        CHECK (
            restriction_type IN (
                'OPT_OUT',
                'DO_NOT_CONTACT',
                'LEGAL_RESTRICTION',
                'GRIEVANCE_HOLD',
                'DISPUTE_HOLD',
                'OTHER'
            )
        ),

    restriction_reason TEXT NOT NULL,

    source_reference TEXT,

    starts_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ends_at TIMESTAMPTZ,

    created_by_user_id UUID NOT NULL,
    revoked_by_user_id UUID,
    revoked_at TIMESTAMPTZ,
    revocation_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_contact_restriction_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT fk_contact_restriction_borrower
        FOREIGN KEY (org_id, borrower_id)
        REFERENCES public.borrowers (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_contact_restriction_creator
        FOREIGN KEY (org_id, created_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_contact_restriction_revoker
        FOREIGN KEY (org_id, revoked_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_contact_restriction_dates
        CHECK (
            ends_at IS NULL
            OR ends_at > starts_at
        ),

    CONSTRAINT valid_contact_restriction_revocation
        CHECK (
            (
                revoked_at IS NULL
                AND revoked_by_user_id IS NULL
                AND revocation_reason IS NULL
            )
            OR
            (
                revoked_at IS NOT NULL
                AND revoked_by_user_id IS NOT NULL
                AND revocation_reason IS NOT NULL
            )
        )
);

-- 5. Communication attempt and compliance audit records
CREATE TABLE public.contact_attempts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,

    channel TEXT NOT NULL
        CHECK (
            channel IN (
                'VOICE_CALL',
                'SMS',
                'WHATSAPP',
                'EMAIL'
            )
        ),

    direction TEXT NOT NULL DEFAULT 'OUTBOUND'
        CHECK (
            direction IN (
                'INBOUND',
                'OUTBOUND'
            )
        ),

    template_id UUID,
    policy_id UUID,

    compliance_decision TEXT NOT NULL
        CHECK (
            compliance_decision IN (
                'ALLOWED',
                'BLOCKED',
                'REQUIRES_REVIEW'
            )
        ),

    decision_reason TEXT,

    attempt_status TEXT NOT NULL DEFAULT 'PLANNED'
        CHECK (
            attempt_status IN (
                'PLANNED',
                'BLOCKED',
                'QUEUED',
                'SENT',
                'DELIVERED',
                'FAILED',
                'CANCELLED'
            )
        ),

    provider_name TEXT,
    provider_message_reference TEXT,
    idempotency_key TEXT NOT NULL,

    scheduled_at TIMESTAMPTZ,
    attempted_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,

    created_by_user_id UUID,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_contact_attempt_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT unique_contact_attempt_idempotency
        UNIQUE (org_id, idempotency_key),

    CONSTRAINT fk_contact_attempt_case
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_contact_attempt_template
        FOREIGN KEY (org_id, template_id, channel)
        REFERENCES public.message_templates (org_id, id, channel)
        ON DELETE RESTRICT,

    CONSTRAINT fk_contact_attempt_policy
        FOREIGN KEY (org_id, policy_id, channel)
        REFERENCES public.contact_policies (org_id, id, channel)
        ON DELETE RESTRICT,

    CONSTRAINT fk_contact_attempt_creator
        FOREIGN KEY (org_id, created_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_contact_attempt_dates
        CHECK (
            (
                completed_at IS NULL
                OR attempted_at IS NOT NULL
            )
            AND
            (
                completed_at IS NULL
                OR completed_at >= attempted_at
            )
        ),

    CONSTRAINT blocked_attempt_must_be_blocked
        CHECK (
            attempt_status <> 'BLOCKED'
            OR compliance_decision = 'BLOCKED'
        )
);

-- 6. Indexes
CREATE INDEX idx_message_templates_org_channel
    ON public.message_templates (org_id, channel, approval_status);

CREATE INDEX idx_contact_policies_org_channel
    ON public.contact_policies (org_id, channel, is_enabled);

CREATE INDEX idx_communication_preferences_borrower
    ON public.communication_preferences (org_id, borrower_id);

CREATE INDEX idx_contact_restrictions_borrower
    ON public.contact_restrictions (
        org_id,
        borrower_id,
        channel,
        starts_at DESC
    );

CREATE INDEX idx_contact_attempts_case_time
    ON public.contact_attempts (org_id, case_id, created_at DESC);

CREATE INDEX idx_contact_attempts_status
    ON public.contact_attempts (org_id, attempt_status, scheduled_at);

CREATE INDEX idx_contact_attempts_provider_reference
    ON public.contact_attempts (provider_name, provider_message_reference)
    WHERE provider_message_reference IS NOT NULL;

-- 7. Enable Row Level Security
ALTER TABLE public.message_templates ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.communication_preferences ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_restrictions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.contact_attempts ENABLE ROW LEVEL SECURITY;

-- No permissive policies are created in this migration.
-- Backend authorisation and compliance checks must govern access
-- and all actual communication execution.
