
-- RecoverIQ
-- Migration 004: Agent profiles, case assignments and workload tracking
-- Assignments are historical records. Reassignment never deletes prior history.
-- Branch scope and agent eligibility must also be validated by the backend.

-- 1. Agent profiles
CREATE TABLE public.agent_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    user_id UUID NOT NULL,

    employee_code TEXT,
    employment_status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (
            employment_status IN (
                'ACTIVE',
                'INACTIVE',
                'SUSPENDED'
            )
        ),

    max_active_cases INTEGER NOT NULL DEFAULT 25
        CHECK (max_active_cases > 0),

    serviceable_pin_codes TEXT[] NOT NULL DEFAULT '{}',

    recovery_agent_certification_status TEXT NOT NULL DEFAULT 'NOT_VERIFIED'
        CHECK (
            recovery_agent_certification_status IN (
                'NOT_VERIFIED',
                'PENDING',
                'VERIFIED',
                'EXPIRED',
                'NOT_APPLICABLE'
            )
        ),

    certification_expiry_date DATE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_agent_profile_org_member
        FOREIGN KEY (org_id, user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT unique_agent_profile_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT unique_agent_profile_org_user
        UNIQUE (org_id, user_id),

    CONSTRAINT unique_agent_employee_code
        UNIQUE (org_id, employee_code)
);

-- 2. Case assignment history
CREATE TABLE public.case_assignments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,
    agent_profile_id UUID NOT NULL,
    branch_id UUID NOT NULL,

    assigned_by_user_id UUID NOT NULL,

    assignment_status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (
            assignment_status IN (
                'ACTIVE',
                'ENDED',
                'CANCELLED'
            )
        ),

    assignment_reason TEXT NOT NULL,
    assignment_source TEXT NOT NULL DEFAULT 'MANUAL'
        CHECK (
            assignment_source IN (
                'MANUAL',
                'RULE_BASED',
                'SYSTEM'
            )
        ),

    assigned_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    ended_at TIMESTAMPTZ,
    ending_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_case_assignment_case
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_case_assignment_agent
        FOREIGN KEY (org_id, agent_profile_id)
        REFERENCES public.agent_profiles (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_case_assignment_branch
        FOREIGN KEY (org_id, branch_id)
        REFERENCES public.branches (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_case_assignment_manager
        FOREIGN KEY (org_id, assigned_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_assignment_end
        CHECK (
            (
                assignment_status = 'ACTIVE'
                AND ended_at IS NULL
            )
            OR
            (
                assignment_status IN ('ENDED', 'CANCELLED')
                AND ended_at IS NOT NULL
            )
        ),

    CONSTRAINT unique_case_assignment_org_reference
        UNIQUE (org_id, id)
);

-- Only one active assignment is allowed per recovery case.
CREATE UNIQUE INDEX one_active_assignment_per_case
    ON public.case_assignments (org_id, case_id)
    WHERE assignment_status = 'ACTIVE';

-- 3. Agent workload snapshots
-- Historical snapshots support workload analysis and allocation decisions.
CREATE TABLE public.agent_workload_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    agent_profile_id UUID NOT NULL,

    snapshot_date DATE NOT NULL DEFAULT CURRENT_DATE,

    active_case_count INTEGER NOT NULL DEFAULT 0
        CHECK (active_case_count >= 0),

    overdue_case_count INTEGER NOT NULL DEFAULT 0
        CHECK (overdue_case_count >= 0),

    completed_case_count INTEGER NOT NULL DEFAULT 0
        CHECK (completed_case_count >= 0),

    max_active_cases INTEGER NOT NULL
        CHECK (max_active_cases > 0),

    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_workload_agent
        FOREIGN KEY (org_id, agent_profile_id)
        REFERENCES public.agent_profiles (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT unique_agent_workload_snapshot
        UNIQUE (org_id, agent_profile_id, snapshot_date)
);

-- 4. Indexes
CREATE INDEX idx_agent_profiles_org_status
    ON public.agent_profiles (org_id, employment_status);

CREATE INDEX idx_case_assignments_agent
    ON public.case_assignments (
        org_id,
        agent_profile_id,
        assignment_status
    );

CREATE INDEX idx_case_assignments_branch
    ON public.case_assignments (
        org_id,
        branch_id,
        assignment_status
    );

CREATE INDEX idx_case_assignments_case_history
    ON public.case_assignments (
        org_id,
        case_id,
        assigned_at DESC
    );

CREATE INDEX idx_workload_snapshots_agent_date
    ON public.agent_workload_snapshots (
        org_id,
        agent_profile_id,
        snapshot_date DESC
    );

-- 5. Enable Row Level Security
ALTER TABLE public.agent_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_assignments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_workload_snapshots ENABLE ROW LEVEL SECURITY;

-- No permissive policies are created in this migration.
-- Access policies will be introduced after the complete data model
-- and backend authorisation rules are established.
