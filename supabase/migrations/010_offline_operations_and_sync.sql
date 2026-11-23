
-- RecoverIQ
-- Migration 010: Offline operations and safe sync
--
-- Offline actions are queued locally and synchronised when connectivity
-- returns. Each action has a unique client-generated ID for idempotency.
-- Conflicts are retained for review and resolution.
-- The backend must validate permissions and business rules during sync.

-- 1. Offline sync batches
CREATE TABLE public.offline_sync_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    user_id UUID NOT NULL,
    device_id TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
            'PENDING',
            'PROCESSING',
            'COMPLETED',
            'COMPLETED_WITH_ERRORS',
            'FAILED',
            'CANCELLED'
        )),

    total_actions INTEGER NOT NULL DEFAULT 0,
    synced_actions INTEGER NOT NULL DEFAULT 0,
    conflicted_actions INTEGER NOT NULL DEFAULT 0,
    failed_actions INTEGER NOT NULL DEFAULT 0,

    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,

    failure_summary TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT offline_batch_device_not_empty
        CHECK (LENGTH(TRIM(device_id)) > 0),

    CONSTRAINT offline_batch_nonnegative_counts
        CHECK (
            total_actions >= 0
            AND synced_actions >= 0
            AND conflicted_actions >= 0
            AND failed_actions >= 0
            AND synced_actions + conflicted_actions + failed_actions
                <= total_actions
        ),

    CONSTRAINT offline_batch_completed_timestamp
        CHECK (
            (
                status IN (
                    'COMPLETED',
                    'COMPLETED_WITH_ERRORS',
                    'FAILED',
                    'CANCELLED'
                )
                AND completed_at IS NOT NULL
            )
            OR
            (
                status NOT IN (
                    'COMPLETED',
                    'COMPLETED_WITH_ERRORS',
                    'FAILED',
                    'CANCELLED'
                )
                AND completed_at IS NULL
            )
        ),

    CONSTRAINT unique_offline_batch_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT unique_offline_batch_owner_device
        UNIQUE (org_id, id, user_id, device_id),

    CONSTRAINT offline_batch_user_fk
        FOREIGN KEY (org_id, user_id)
        REFERENCES public.org_members (org_id, user_id)
);


-- 2. Individual offline actions
-- client_action_id must be generated once on the client and reused
-- for every retry of the same action.

CREATE TABLE public.offline_actions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    batch_id UUID NOT NULL,

    client_action_id UUID NOT NULL,

    user_id UUID NOT NULL,
    device_id TEXT NOT NULL,

    action_type TEXT NOT NULL,
    entity_type TEXT NOT NULL,

    case_id UUID,

    payload JSONB NOT NULL,

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
            'PENDING',
            'PROCESSING',
            'SYNCED',
            'CONFLICT',
            'FAILED',
            'REJECTED'
        )),

    client_created_at TIMESTAMPTZ NOT NULL,
    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    processed_at TIMESTAMPTZ,

    server_response JSONB,
    failure_message TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT offline_action_type_not_empty
        CHECK (LENGTH(TRIM(action_type)) > 0),

    CONSTRAINT offline_action_entity_type_not_empty
        CHECK (LENGTH(TRIM(entity_type)) > 0),

    CONSTRAINT offline_action_device_not_empty
        CHECK (LENGTH(TRIM(device_id)) > 0),

    CONSTRAINT offline_action_payload_object
        CHECK (JSONB_TYPEOF(payload) = 'object'),

    CONSTRAINT offline_action_server_response_object
        CHECK (
            server_response IS NULL
            OR JSONB_TYPEOF(server_response) = 'object'
        ),

    CONSTRAINT offline_action_processing_timestamp
        CHECK (
            (
                status IN (
                    'SYNCED',
                    'CONFLICT',
                    'FAILED',
                    'REJECTED'
                )
                AND processed_at IS NOT NULL
            )
            OR
            (
                status IN ('PENDING', 'PROCESSING')
                AND processed_at IS NULL
            )
        ),

    CONSTRAINT unique_offline_action_client_id
        UNIQUE (org_id, client_action_id),

    CONSTRAINT unique_offline_action_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT offline_action_batch_fk
    FOREIGN KEY (org_id, batch_id, user_id, device_id)
    REFERENCES public.offline_sync_batches (
        org_id,
        id,
        user_id,
        device_id
    ),

    CONSTRAINT offline_action_user_fk
        FOREIGN KEY (org_id, user_id)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT offline_action_case_fk
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
);


-- 3. Sync conflicts
-- Conflict records preserve the competing data for review.
-- Resolution must be performed by an authorised backend operation.

CREATE TABLE public.sync_conflicts (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    offline_action_id UUID NOT NULL,

    conflict_type TEXT NOT NULL
        CHECK (conflict_type IN (
            'RECORD_UPDATED',
            'RECORD_DELETED',
            'VERSION_MISMATCH',
            'DUPLICATE_ACTION',
            'PERMISSION_CHANGED',
            'BUSINESS_RULE_VIOLATION',
            'UNKNOWN'
        )),

    status TEXT NOT NULL DEFAULT 'OPEN'
        CHECK (status IN (
            'OPEN',
            'RESOLVED',
            'DISMISSED'
        )),

    client_data JSONB NOT NULL,
    server_data JSONB,

    resolution_strategy TEXT
        CHECK (
            resolution_strategy IS NULL
            OR resolution_strategy IN (
                'ACCEPT_CLIENT',
                'ACCEPT_SERVER',
                'MANUAL_REVIEW'
            )
        ),

    resolution_notes TEXT,

    detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    resolved_by UUID,
    resolved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT sync_conflict_client_data_object
        CHECK (JSONB_TYPEOF(client_data) = 'object'),

    CONSTRAINT sync_conflict_server_data_object
        CHECK (
            server_data IS NULL
            OR JSONB_TYPEOF(server_data) = 'object'
        ),

    CONSTRAINT sync_conflict_resolution_consistency
        CHECK (
            (
                status = 'OPEN'
                AND resolved_by IS NULL
                AND resolved_at IS NULL
            )
            OR
            (
                status IN ('RESOLVED', 'DISMISSED')
                AND resolved_by IS NOT NULL
                AND resolved_at IS NOT NULL
            )
        ),

    CONSTRAINT unique_sync_conflict_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT sync_conflict_action_fk
        FOREIGN KEY (org_id, offline_action_id)
        REFERENCES public.offline_actions (org_id, id),

    CONSTRAINT sync_conflict_resolver_fk
        FOREIGN KEY (org_id, resolved_by)
        REFERENCES public.org_members (org_id, user_id)
);


-- 4. Operational indexes

CREATE INDEX idx_offline_batches_org_status
    ON public.offline_sync_batches (
        org_id,
        status,
        created_at DESC
    );

CREATE INDEX idx_offline_batches_user_device
    ON public.offline_sync_batches (
        org_id,
        user_id,
        device_id,
        created_at DESC
    );

CREATE INDEX idx_offline_actions_batch_status
    ON public.offline_actions (
        org_id,
        batch_id,
        status
    );

CREATE INDEX idx_offline_actions_user_status
    ON public.offline_actions (
        org_id,
        user_id,
        status,
        received_at DESC
    );

CREATE INDEX idx_offline_actions_case
    ON public.offline_actions (
        org_id,
        case_id,
        created_at DESC
    )
    WHERE case_id IS NOT NULL;

CREATE INDEX idx_sync_conflicts_org_status
    ON public.sync_conflicts (
        org_id,
        status,
        detected_at DESC
    );

CREATE INDEX idx_sync_conflicts_action
    ON public.sync_conflicts (
        org_id,
        offline_action_id
    );


-- 5. Enable Row Level Security

ALTER TABLE public.offline_sync_batches
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.offline_actions
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.sync_conflicts
    ENABLE ROW LEVEL SECURITY;
