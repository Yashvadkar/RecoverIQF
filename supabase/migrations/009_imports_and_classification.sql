
-- RecoverIQ
-- Migration 009: Imports and classification rules
--
-- CSV imports are staged and validated before cases are created.
-- Duplicate rows must be identified before import.
-- Classification rules are configurable and versioned.
-- Classification recommendations do not automatically execute recovery actions.

-- 1. Case import batches
CREATE TABLE public.case_import_batches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    source_file_name TEXT NOT NULL,
    source_file_hash TEXT,

    status TEXT NOT NULL DEFAULT 'UPLOADED'
        CHECK (status IN (
            'UPLOADED',
            'VALIDATING',
            'READY',
            'IMPORTING',
            'COMPLETED',
            'COMPLETED_WITH_ERRORS',
            'FAILED',
            'CANCELLED'
        )),

    total_rows INTEGER NOT NULL DEFAULT 0,
    valid_rows INTEGER NOT NULL DEFAULT 0,
    invalid_rows INTEGER NOT NULL DEFAULT 0,
    duplicate_rows INTEGER NOT NULL DEFAULT 0,
    imported_rows INTEGER NOT NULL DEFAULT 0,

    failure_summary TEXT,

    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,

    created_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT import_file_name_not_empty
        CHECK (LENGTH(TRIM(source_file_name)) > 0),

    CONSTRAINT import_file_hash_format
        CHECK (
            source_file_hash IS NULL
            OR source_file_hash ~ '^[a-fA-F0-9]{64}$'
        ),

    CONSTRAINT import_batch_nonnegative_counts
    CHECK (
        total_rows >= 0
        AND valid_rows >= 0
        AND invalid_rows >= 0
        AND duplicate_rows >= 0
        AND imported_rows >= 0
        AND valid_rows + invalid_rows + duplicate_rows <= total_rows
        AND imported_rows <= valid_rows
    ),

    CONSTRAINT import_batch_completed_timestamp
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

    CONSTRAINT unique_case_import_batch_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT import_batch_creator_fk
        FOREIGN KEY (org_id, created_by)
        REFERENCES public.org_members (org_id, user_id)
);


-- 2. Individual imported rows
-- Raw data is retained for validation and audit purposes.
CREATE TABLE public.case_import_rows (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    batch_id UUID NOT NULL,

    row_number INTEGER NOT NULL,

    external_record_id TEXT,
    duplicate_key TEXT,

    raw_data JSONB NOT NULL,
    normalized_data JSONB,

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
            'PENDING',
            'VALID',
            'INVALID',
            'DUPLICATE',
            'IMPORTED',
            'FAILED',
            'SKIPPED'
        )),

    validation_errors JSONB NOT NULL DEFAULT '[]'::JSONB,
    warning_details JSONB NOT NULL DEFAULT '[]'::JSONB,

    processed_case_id UUID,
    processed_at TIMESTAMPTZ,

    failure_message TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT import_row_positive_number
        CHECK (row_number > 0),

    CONSTRAINT import_row_external_id_not_empty
        CHECK (
            external_record_id IS NULL
            OR LENGTH(TRIM(external_record_id)) > 0
        ),

    CONSTRAINT import_row_raw_data_object
        CHECK (JSONB_TYPEOF(raw_data) = 'object'),

    CONSTRAINT import_row_normalized_data_object
        CHECK (
            normalized_data IS NULL
            OR JSONB_TYPEOF(normalized_data) = 'object'
        ),

    CONSTRAINT import_row_validation_errors_array
        CHECK (JSONB_TYPEOF(validation_errors) = 'array'),

    CONSTRAINT import_row_warning_details_array
        CHECK (JSONB_TYPEOF(warning_details) = 'array'),

    CONSTRAINT import_row_processing_consistency
        CHECK (
            (
                status = 'IMPORTED'
                AND processed_case_id IS NOT NULL
                AND processed_at IS NOT NULL
            )
            OR
            (
                status <> 'IMPORTED'
                AND processed_case_id IS NULL
                AND processed_at IS NULL
            )
        ),

    CONSTRAINT unique_import_row_number
        UNIQUE (org_id, batch_id, row_number),

    CONSTRAINT import_row_batch_fk
        FOREIGN KEY (org_id, batch_id)
        REFERENCES public.case_import_batches (org_id, id),

    CONSTRAINT import_row_processed_case_fk
        FOREIGN KEY (org_id, processed_case_id)
        REFERENCES public.recovery_cases (org_id, id)
);


-- 3. Configurable classification rules
-- Rules can use DPD, missed EMI count, or both.
-- Higher priority values take precedence only when the backend
-- explicitly applies that rule-selection policy.
CREATE TABLE public.classification_rules (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    rule_name TEXT NOT NULL,
    description TEXT,

    rule_version INTEGER NOT NULL DEFAULT 1,

    min_dpd INTEGER,
    max_dpd INTEGER,

    min_missed_emis INTEGER,
    max_missed_emis INTEGER,

    risk_level TEXT NOT NULL
        CHECK (risk_level IN (
            'LOW',
            'MEDIUM',
            'HIGH',
            'CRITICAL'
        )),

    recommended_channel TEXT NOT NULL
        CHECK (recommended_channel IN (
            'DIGITAL',
            'FIELD'
        )),

    priority INTEGER NOT NULL DEFAULT 100,

    is_active BOOLEAN NOT NULL DEFAULT TRUE,

    effective_from DATE NOT NULL DEFAULT CURRENT_DATE,
    effective_to DATE,

    created_by UUID,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT classification_rule_name_not_empty
        CHECK (LENGTH(TRIM(rule_name)) > 0),

    CONSTRAINT classification_rule_version_positive
        CHECK (rule_version > 0),

    CONSTRAINT classification_rule_priority_valid
        CHECK (priority BETWEEN 1 AND 1000),

    CONSTRAINT classification_rule_dpd_valid
        CHECK (
            (min_dpd IS NULL OR min_dpd >= 0)
            AND
            (max_dpd IS NULL OR max_dpd >= 0)
            AND
            (
                min_dpd IS NULL
                OR max_dpd IS NULL
                OR min_dpd <= max_dpd
            )
        ),

    CONSTRAINT classification_rule_missed_emis_valid
        CHECK (
            (min_missed_emis IS NULL OR min_missed_emis >= 0)
            AND
            (max_missed_emis IS NULL OR max_missed_emis >= 0)
            AND
            (
                min_missed_emis IS NULL
                OR max_missed_emis IS NULL
                OR min_missed_emis <= max_missed_emis
            )
        ),

    CONSTRAINT classification_rule_has_criteria
        CHECK (
            min_dpd IS NOT NULL
            OR max_dpd IS NOT NULL
            OR min_missed_emis IS NOT NULL
            OR max_missed_emis IS NOT NULL
        ),

    CONSTRAINT classification_rule_effective_dates
        CHECK (
            effective_to IS NULL
            OR effective_to >= effective_from
        ),

    CONSTRAINT unique_classification_rule_version
        UNIQUE (org_id, rule_name, rule_version),

    CONSTRAINT unique_classification_rule_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT classification_rule_creator_fk
        FOREIGN KEY (org_id, created_by)
        REFERENCES public.org_members (org_id, user_id)
);


-- 4. Operational indexes

CREATE INDEX idx_import_batches_org_status
    ON public.case_import_batches (org_id, status, created_at DESC);

CREATE INDEX idx_import_batches_org_created
    ON public.case_import_batches (org_id, created_at DESC);

CREATE INDEX idx_import_batches_file_hash
    ON public.case_import_batches (org_id, source_file_hash)
    WHERE source_file_hash IS NOT NULL;

CREATE INDEX idx_import_rows_batch_status
    ON public.case_import_rows (org_id, batch_id, status);

CREATE INDEX idx_import_rows_duplicate_key
    ON public.case_import_rows (org_id, duplicate_key)
    WHERE duplicate_key IS NOT NULL;

CREATE INDEX idx_import_rows_external_record
    ON public.case_import_rows (org_id, external_record_id)
    WHERE external_record_id IS NOT NULL;

CREATE INDEX idx_import_rows_processed_case
    ON public.case_import_rows (org_id, processed_case_id)
    WHERE processed_case_id IS NOT NULL;

CREATE INDEX idx_classification_rules_active_priority
    ON public.classification_rules (
        org_id,
        is_active,
        priority DESC
    );

CREATE INDEX idx_classification_rules_effective_dates
    ON public.classification_rules (
        org_id,
        effective_from,
        effective_to
    );


-- 5. Enable Row Level Security

ALTER TABLE public.case_import_batches
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.case_import_rows
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.classification_rules
    ENABLE ROW LEVEL SECURITY;
