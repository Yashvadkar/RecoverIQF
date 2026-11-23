
-- RecoverIQ
-- Migration 003: Risk assessments, explainable risk factors and channel decisions
-- Risk recommendations are advisory. They do not automatically trigger recovery actions.

-- 1. Add a composite reference for organisation-scoped case relationships.
ALTER TABLE public.recovery_cases
ADD CONSTRAINT unique_recovery_case_org_reference
UNIQUE (org_id, id);

-- 2. Risk assessments
-- Each assessment is a historical snapshot; new assessments do not overwrite old ones.
CREATE TABLE public.risk_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,

    risk_score NUMERIC(5,2) NOT NULL
        CHECK (risk_score >= 0 AND risk_score <= 100),

    risk_level TEXT NOT NULL
        CHECK (risk_level IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),

    assessment_method TEXT NOT NULL DEFAULT 'RULE_BASED',
    model_version TEXT,
    explanation TEXT NOT NULL,

    assessed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    assessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_risk_assessment_case
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT unique_risk_assessment_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT unique_risk_assessment_reference
        UNIQUE (org_id, case_id, id)
);

-- 3. Individual explainable risk factors
CREATE TABLE public.risk_factors (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    risk_assessment_id UUID NOT NULL,

    factor_code TEXT NOT NULL,
    factor_name TEXT NOT NULL,
    description TEXT NOT NULL,

    contribution_points NUMERIC(7,2) NOT NULL DEFAULT 0,
    factor_direction TEXT NOT NULL
        CHECK (factor_direction IN ('INCREASES_RISK', 'REDUCES_RISK', 'NEUTRAL')),

    evidence_reference TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_risk_factor_assessment
        FOREIGN KEY (org_id, risk_assessment_id)
        REFERENCES public.risk_assessments (org_id, id)
        ON DELETE RESTRICT
);

-- 4. Channel decisions
-- Records recommended channels and human review.
CREATE TABLE public.channel_decisions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,
    risk_assessment_id UUID NOT NULL,

    recommended_channel TEXT NOT NULL
        CHECK (
            recommended_channel IN (
                'DIGITAL_SELF_CARE',
                'CALL',
                'FIELD_VISIT',
                'MANAGER_REVIEW'
            )
        ),

    decision_reason TEXT NOT NULL,

    decision_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW'
        CHECK (
            decision_status IN (
                'PENDING_REVIEW',
                'APPROVED',
                'REJECTED',
                'SUPERSEDED'
            )
        ),

    reviewed_by UUID REFERENCES public.profiles(id) ON DELETE RESTRICT,
    reviewed_at TIMESTAMPTZ,
    review_reason TEXT,

    policy_version TEXT,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_channel_decision_case
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_channel_decision_assessment
        FOREIGN KEY (org_id, case_id, risk_assessment_id)
        REFERENCES public.risk_assessments (org_id, case_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_channel_review
        CHECK (
            (
                decision_status IN ('APPROVED', 'REJECTED')
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL
            )
            OR
            (
                decision_status IN ('PENDING_REVIEW', 'SUPERSEDED')
                AND reviewed_by IS NULL
                AND reviewed_at IS NULL
            )
        )
);

-- 5. Indexes
CREATE INDEX idx_risk_assessments_case
    ON public.risk_assessments (org_id, case_id, assessed_at DESC);

CREATE INDEX idx_risk_assessments_level
    ON public.risk_assessments (org_id, risk_level, assessed_at DESC);

CREATE INDEX idx_risk_factors_assessment
    ON public.risk_factors (org_id, risk_assessment_id);

CREATE INDEX idx_channel_decisions_case
    ON public.channel_decisions (org_id, case_id, created_at DESC);

CREATE INDEX idx_channel_decisions_pending
    ON public.channel_decisions (org_id, decision_status)
    WHERE decision_status = 'PENDING_REVIEW';

-- 6. Enable Row Level Security
ALTER TABLE public.risk_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risk_factors ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.channel_decisions ENABLE ROW LEVEL SECURITY;

-- No permissive policies are created in this migration.
-- Access policies will be introduced after the complete data model is established.
