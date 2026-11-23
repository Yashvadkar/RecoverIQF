
-- RecoverIQ
-- Migration 013: Dashboards and reporting
--
-- Stores precomputed operational and executive dashboard metrics.
-- Snapshots contain aggregated reporting data, not borrower-level PII.
-- Source operational tables remain the system of record.

-- ============================================================
-- 1. Dashboard snapshots
-- ============================================================

CREATE TABLE public.dashboard_snapshots (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),

    org_id UUID NOT NULL,

    dashboard_type TEXT NOT NULL
        CHECK (dashboard_type IN (
            'MANAGER',
            'EXECUTIVE'
        )),

    scope_type TEXT NOT NULL
        CHECK (scope_type IN (
            'ORG',
            'BRANCH'
        )),

    branch_id UUID,

    period_type TEXT NOT NULL
        CHECK (period_type IN (
            'DAILY',
            'WEEKLY',
            'MONTHLY'
        )),

    period_start DATE NOT NULL,
    period_end DATE NOT NULL,

    metrics JSONB NOT NULL DEFAULT '{}'::JSONB,

    metric_schema_version INTEGER NOT NULL DEFAULT 1,

    generated_by UUID,
    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_dashboard_snapshot_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT dashboard_snapshot_org_fk
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id),

    CONSTRAINT dashboard_snapshot_branch_fk
        FOREIGN KEY (org_id, branch_id)
        REFERENCES public.branches (org_id, id),

    CONSTRAINT dashboard_snapshot_generator_fk
        FOREIGN KEY (org_id, generated_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT dashboard_snapshot_scope_check
        CHECK (
            (
                scope_type = 'ORG'
                AND branch_id IS NULL
            )
            OR
            (
                scope_type = 'BRANCH'
                AND branch_id IS NOT NULL
            )
        ),

    CONSTRAINT dashboard_snapshot_period_check
        CHECK (period_end >= period_start),

    CONSTRAINT dashboard_snapshot_metrics_check
        CHECK (jsonb_typeof(metrics) = 'object'),

    CONSTRAINT dashboard_snapshot_schema_version_check
        CHECK (metric_schema_version > 0)
);


-- ============================================================
-- 2. Prevent duplicate organisation-level snapshots
-- ============================================================

CREATE UNIQUE INDEX unique_org_dashboard_snapshot
    ON public.dashboard_snapshots (
        org_id,
        dashboard_type,
        period_type,
        period_start,
        period_end
    )
    WHERE scope_type = 'ORG';


-- ============================================================
-- 3. Prevent duplicate branch-level snapshots
-- ============================================================

CREATE UNIQUE INDEX unique_branch_dashboard_snapshot
    ON public.dashboard_snapshots (
        org_id,
        branch_id,
        dashboard_type,
        period_type,
        period_start,
        period_end
    )
    WHERE scope_type = 'BRANCH';


-- ============================================================
-- 4. Operational indexes
-- ============================================================

CREATE INDEX idx_dashboard_snapshots_org_period
    ON public.dashboard_snapshots (
        org_id,
        period_type,
        period_start DESC
    );

CREATE INDEX idx_dashboard_snapshots_branch_period
    ON public.dashboard_snapshots (
        org_id,
        branch_id,
        period_start DESC
    )
    WHERE branch_id IS NOT NULL;

CREATE INDEX idx_dashboard_snapshots_generated_at
    ON public.dashboard_snapshots (
        org_id,
        generated_at DESC
    );


-- ============================================================
-- 5. Enable Row Level Security
-- ============================================================

ALTER TABLE public.dashboard_snapshots
ENABLE ROW LEVEL SECURITY;
