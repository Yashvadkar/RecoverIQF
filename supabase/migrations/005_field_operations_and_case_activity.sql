
-- RecoverIQ
-- Migration 005: Field operations and case activity
-- Activity records are retained for auditability.
-- Contact and field actions must pass backend compliance checks before execution.
-- Ensure an assignment belongs to the exact case and agent.

ALTER TABLE public.case_assignments
ADD CONSTRAINT unique_case_assignment_context
UNIQUE (org_id, id, case_id, agent_profile_id);

-- 1. Call logs
CREATE TABLE public.call_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,
    agent_profile_id UUID NOT NULL,
    assignment_id UUID,

    call_direction TEXT NOT NULL DEFAULT 'OUTBOUND'
        CHECK (
            call_direction IN (
                'OUTBOUND',
                'INBOUND'
            )
        ),

    call_outcome TEXT NOT NULL
        CHECK (
            call_outcome IN (
                'CONNECTED',
                'NO_ANSWER',
                'BUSY',
                'WRONG_NUMBER',
                'CALLBACK_REQUESTED',
                'DISPUTE_RAISED',
                'PAYMENT_DISCUSSION',
                'OTHER'
            )
        ),

    call_started_at TIMESTAMPTZ NOT NULL,
    call_ended_at TIMESTAMPTZ,
    duration_seconds INTEGER
        CHECK (duration_seconds IS NULL OR duration_seconds >= 0),

    borrower_statement TEXT,
    agent_summary TEXT,
    follow_up_required BOOLEAN NOT NULL DEFAULT FALSE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_call_log_case
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_call_log_agent
        FOREIGN KEY (org_id, agent_profile_id)
        REFERENCES public.agent_profiles (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_call_log_assignment
        FOREIGN KEY (org_id, assignment_id, case_id, agent_profile_id)
        REFERENCES public.case_assignments (
            org_id, id, case_id, agent_profile_id
        )
        ON DELETE RESTRICT,

    CONSTRAINT valid_call_time
        CHECK (
            call_ended_at IS NULL
            OR call_ended_at >= call_started_at
        )
);

-- 2. Field visit logs
CREATE TABLE public.visit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,
    agent_profile_id UUID NOT NULL,
    assignment_id UUID,

    visit_status TEXT NOT NULL DEFAULT 'SCHEDULED'
        CHECK (
            visit_status IN (
                'SCHEDULED',
                'IN_PROGRESS',
                'COMPLETED',
                'NOT_COMPLETED',
                'CANCELLED'
            )
        ),

    visit_outcome TEXT
        CHECK (
            visit_outcome IS NULL
            OR visit_outcome IN (
                'BORROWER_CONTACTED',
                'BORROWER_UNAVAILABLE',
                'ADDRESS_NOT_FOUND',
                'ADDRESS_INCORRECT',
                'CALLBACK_REQUESTED',
                'DISPUTE_RAISED',
                'OTHER'
            )
        ),

    scheduled_at TIMESTAMPTZ,
    visit_started_at TIMESTAMPTZ,
    visit_ended_at TIMESTAMPTZ,

    latitude NUMERIC(10,7),
    longitude NUMERIC(10,7),
    location_accuracy_meters NUMERIC(10,2),

    visit_notice_sent_at TIMESTAMPTZ,
    agent_authorisation_reference TEXT,

    borrower_statement TEXT,
    visit_summary TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_visit_log_case
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_visit_log_agent
        FOREIGN KEY (org_id, agent_profile_id)
        REFERENCES public.agent_profiles (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_visit_log_assignment
        FOREIGN KEY (org_id, assignment_id, case_id, agent_profile_id)
        REFERENCES public.case_assignments (
            org_id, id, case_id, agent_profile_id
        )
        ON DELETE RESTRICT,

    CONSTRAINT valid_visit_coordinates
        CHECK (
            (
                latitude IS NULL
                AND longitude IS NULL
            )
            OR
            (
                latitude IS NOT NULL
                AND longitude IS NOT NULL
                AND latitude BETWEEN -90 AND 90
                AND longitude BETWEEN -180 AND 180
            )
        ),

    CONSTRAINT valid_visit_accuracy
        CHECK (
            location_accuracy_meters IS NULL
            OR location_accuracy_meters >= 0
        ),

    CONSTRAINT valid_visit_time
        CHECK (
            visit_ended_at IS NULL
            OR (
                visit_started_at IS NOT NULL
                AND visit_ended_at >= visit_started_at
            )
        )
);

-- 3. Borrower notes and documented statements
CREATE TABLE public.borrower_notes (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,
    created_by_user_id UUID NOT NULL,

    note_type TEXT NOT NULL DEFAULT 'GENERAL'
        CHECK (
            note_type IN (
                'GENERAL',
                'BORROWER_STATEMENT',
                'DISPUTE',
                'PAYMENT_DISCUSSION',
                'FOLLOW_UP',
                'GRIEVANCE'
            )
        ),

    note_content TEXT NOT NULL,
    borrower_words_verbatim TEXT,

    visibility TEXT NOT NULL DEFAULT 'INTERNAL'
        CHECK (
            visibility IN (
                'INTERNAL',
                'MANAGER_ONLY',
                'BORROWER_VISIBLE'
            )
        ),

    source_type TEXT NOT NULL DEFAULT 'MANUAL'
        CHECK (
            source_type IN (
                'MANUAL',
                'CALL',
                'FIELD_VISIT',
                'BORROWER_PORTAL',
                'SYSTEM'
            )
        ),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_borrower_note_case
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_borrower_note_author
        FOREIGN KEY (org_id, created_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT
);

-- 4. Case follow-up tasks
CREATE TABLE public.case_tasks (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    case_id UUID NOT NULL,

    assigned_to_agent_profile_id UUID,
    created_by_user_id UUID NOT NULL,

    task_title TEXT NOT NULL,
    task_description TEXT,

    task_type TEXT NOT NULL DEFAULT 'FOLLOW_UP'
        CHECK (
            task_type IN (
                'FOLLOW_UP',
                'CALL',
                'FIELD_VISIT',
                'DOCUMENT_REVIEW',
                'MANAGER_REVIEW',
                'PAYMENT_VERIFICATION',
                'OTHER'
            )
        ),

    priority TEXT NOT NULL DEFAULT 'MEDIUM'
        CHECK (
            priority IN (
                'LOW',
                'MEDIUM',
                'HIGH',
                'URGENT'
            )
        ),

    task_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (
            task_status IN (
                'PENDING',
                'IN_PROGRESS',
                'COMPLETED',
                'CANCELLED'
            )
        ),

    due_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,
    completion_notes TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_case_task_case
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_case_task_agent
        FOREIGN KEY (org_id, assigned_to_agent_profile_id)
        REFERENCES public.agent_profiles (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_case_task_creator
        FOREIGN KEY (org_id, created_by_user_id)
        REFERENCES public.org_members (org_id, user_id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_task_completion
        CHECK (
            (
                task_status = 'COMPLETED'
                AND completed_at IS NOT NULL
            )
            OR
            (
                task_status <> 'COMPLETED'
                AND completed_at IS NULL
            )
        )
);

-- 5. Indexes
CREATE INDEX idx_call_logs_case_time
    ON public.call_logs (org_id, case_id, call_started_at DESC);

CREATE INDEX idx_call_logs_agent_time
    ON public.call_logs (org_id, agent_profile_id, call_started_at DESC);

CREATE INDEX idx_visit_logs_case_time
    ON public.visit_logs (org_id, case_id, created_at DESC);

CREATE INDEX idx_visit_logs_agent_status
    ON public.visit_logs (org_id, agent_profile_id, visit_status);

CREATE INDEX idx_borrower_notes_case_time
    ON public.borrower_notes (org_id, case_id, created_at DESC);

CREATE INDEX idx_case_tasks_assigned_status
    ON public.case_tasks (
        org_id,
        assigned_to_agent_profile_id,
        task_status,
        due_at
    );

CREATE INDEX idx_case_tasks_pending_due
    ON public.case_tasks (org_id, due_at)
    WHERE task_status = 'PENDING';

-- 6. Enable Row Level Security
ALTER TABLE public.call_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.visit_logs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.borrower_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.case_tasks ENABLE ROW LEVEL SECURITY;

-- No permissive policies are created in this migration.
-- Access policies will be introduced after the complete data model
-- and backend authorisation rules are established.
