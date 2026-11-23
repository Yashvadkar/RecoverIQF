
-- RecoverIQ
-- Migration 012: Voice, sentiment and regional analysis
--
-- Stores voice asset metadata, call recording references,
-- transcription details, explainable sentiment assessments
-- and privacy-conscious regional sentiment aggregates.
--
-- Audio files must be stored in controlled object storage.
-- Sentiment results are advisory and must never automatically
-- trigger recovery, escalation or borrower-contact actions.

-- ============================================================
-- 1. Voice note assets
-- ============================================================
-- Ensure consent records can be linked to their exact borrower.
ALTER TABLE public.consent_records
ADD CONSTRAINT unique_consent_borrower_context
UNIQUE (org_id, id, borrower_id);
CREATE TABLE public.voice_note_assets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    case_id UUID NOT NULL,
    borrower_id UUID NOT NULL,

    recorded_by UUID NOT NULL,

    consent_record_id UUID,

    storage_bucket TEXT NOT NULL,
    storage_object_key TEXT NOT NULL,

    mime_type TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL,
    duration_seconds NUMERIC(10,2),

    speaker_type TEXT NOT NULL DEFAULT 'BORROWER'
        CHECK (speaker_type IN (
            'BORROWER',
            'AGENT',
            'OTHER'
        )),

    transcription_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (transcription_status IN (
            'PENDING',
            'PROCESSING',
            'COMPLETED',
            'FAILED',
            'REVIEW_REQUIRED'
        )),

    transcript_text TEXT,
    transcript_language TEXT,
    transcription_completed_at TIMESTAMPTZ,

    captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    uploaded_at TIMESTAMPTZ,

    retention_expires_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_voice_note_storage_object
        UNIQUE (org_id, storage_bucket, storage_object_key),

    CONSTRAINT unique_voice_note_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT voice_note_case_borrower_fk
        FOREIGN KEY (org_id, case_id, borrower_id)
        REFERENCES public.recovery_cases (org_id, id, borrower_id),

    CONSTRAINT voice_note_recorder_fk
        FOREIGN KEY (org_id, recorded_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT voice_note_consent_fk
    FOREIGN KEY (org_id, consent_record_id, borrower_id)
    REFERENCES public.consent_records (org_id, id, borrower_id),

    CONSTRAINT voice_note_file_size_check
        CHECK (file_size_bytes > 0),

    CONSTRAINT voice_note_duration_check
        CHECK (
            duration_seconds IS NULL
            OR duration_seconds > 0
        ),

    CONSTRAINT voice_note_transcription_check
        CHECK (
            transcription_status NOT IN (
                'COMPLETED',
                'REVIEW_REQUIRED'
            )
            OR (
                transcript_text IS NOT NULL
                AND transcription_completed_at IS NOT NULL
            )
        ),

    CONSTRAINT voice_note_retention_check
        CHECK (
            retention_expires_at IS NULL
            OR retention_expires_at > captured_at
        )
);


-- ============================================================
-- 2. Call recordings
-- ============================================================

CREATE TABLE public.call_recordings (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    case_id UUID NOT NULL,
    borrower_id UUID NOT NULL,

    recorded_by UUID NOT NULL,
    consent_record_id UUID,

    storage_bucket TEXT NOT NULL,
    storage_object_key TEXT NOT NULL,

    mime_type TEXT NOT NULL,
    file_size_bytes BIGINT NOT NULL,

    call_started_at TIMESTAMPTZ NOT NULL,
    call_ended_at TIMESTAMPTZ,

    duration_seconds NUMERIC(10,2),

    transcription_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (transcription_status IN (
            'PENDING',
            'PROCESSING',
            'COMPLETED',
            'FAILED',
            'REVIEW_REQUIRED'
        )),

    transcript_text TEXT,
    transcript_language TEXT,
    transcription_completed_at TIMESTAMPTZ,

    retention_expires_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_call_recording_storage_object
        UNIQUE (org_id, storage_bucket, storage_object_key),

    CONSTRAINT unique_call_recording_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT call_recording_case_borrower_fk
        FOREIGN KEY (org_id, case_id, borrower_id)
        REFERENCES public.recovery_cases (org_id, id, borrower_id),

    CONSTRAINT call_recording_recorder_fk
        FOREIGN KEY (org_id, recorded_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT call_recording_consent_fk
        FOREIGN KEY (org_id, consent_record_id, borrower_id)
        REFERENCES public.consent_records (org_id, id, borrower_id),

    CONSTRAINT call_recording_file_size_check
        CHECK (file_size_bytes > 0),

    CONSTRAINT call_recording_duration_check
        CHECK (
            duration_seconds IS NULL
            OR duration_seconds > 0
        ),

    CONSTRAINT call_recording_time_check
        CHECK (
            call_ended_at IS NULL
            OR call_ended_at >= call_started_at
        ),

    CONSTRAINT call_recording_transcription_check
        CHECK (
            transcription_status NOT IN (
                'COMPLETED',
                'REVIEW_REQUIRED'
            )
            OR (
                transcript_text IS NOT NULL
                AND transcription_completed_at IS NOT NULL
            )
        ),

    CONSTRAINT call_recording_retention_check
        CHECK (
            retention_expires_at IS NULL
            OR retention_expires_at > call_started_at
        )
);


-- ============================================================
-- 3. Sentiment assessments
-- ============================================================

CREATE TABLE public.sentiment_assessments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    case_id UUID NOT NULL,
    borrower_id UUID NOT NULL,

    source_type TEXT NOT NULL
        CHECK (source_type IN (
            'VOICE_NOTE',
            'CALL_RECORDING',
            'TEXT_NOTE',
            'GRIEVANCE'
        )),

    source_reference_id UUID NOT NULL,

    source_text TEXT NOT NULL,

    sentiment_label TEXT NOT NULL
        CHECK (sentiment_label IN (
            'POSITIVE',
            'NEUTRAL',
            'NEGATIVE',
            'DISTRESSED',
            'UNCERTAIN'
        )),

    sentiment_score NUMERIC(6,5),

    emotion_labels TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[],

    confidence_score NUMERIC(6,5),

    explanation TEXT,

    model_name TEXT,
    model_version TEXT,

    assessment_status TEXT NOT NULL DEFAULT 'PENDING_REVIEW'
        CHECK (assessment_status IN (
            'PENDING_REVIEW',
            'REVIEWED',
            'DISMISSED'
        )),

    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,
    reviewer_notes TEXT,

    advisory_only BOOLEAN NOT NULL DEFAULT TRUE
        CHECK (advisory_only = TRUE),

    assessed_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_sentiment_assessment_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT sentiment_assessment_case_borrower_fk
        FOREIGN KEY (org_id, case_id, borrower_id)
        REFERENCES public.recovery_cases (org_id, id, borrower_id),

    CONSTRAINT sentiment_assessment_reviewer_fk
        FOREIGN KEY (org_id, reviewed_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT sentiment_score_range_check
        CHECK (
            sentiment_score IS NULL
            OR sentiment_score BETWEEN -1 AND 1
        ),

    CONSTRAINT sentiment_confidence_range_check
        CHECK (
            confidence_score IS NULL
            OR confidence_score BETWEEN 0 AND 1
        ),

    CONSTRAINT sentiment_review_check
        CHECK (
            (
                assessment_status = 'REVIEWED'
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL
            )
            OR
            (
                assessment_status <> 'REVIEWED'
                AND reviewed_by IS NULL
                AND reviewed_at IS NULL
            )
        )
);


-- ============================================================
-- 4. Regional sentiment aggregates
-- ============================================================

CREATE TABLE public.regional_sentiment_aggregates (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    region_level TEXT NOT NULL
        CHECK (region_level IN (
            'CITY',
            'STATE'
        )),

    region_code TEXT NOT NULL,
    region_name TEXT NOT NULL,

    period_start DATE NOT NULL,
    period_end DATE NOT NULL,

    total_assessments INTEGER NOT NULL DEFAULT 0,

    positive_count INTEGER NOT NULL DEFAULT 0,
    neutral_count INTEGER NOT NULL DEFAULT 0,
    negative_count INTEGER NOT NULL DEFAULT 0,
    distressed_count INTEGER NOT NULL DEFAULT 0,
    uncertain_count INTEGER NOT NULL DEFAULT 0,

    average_sentiment_score NUMERIC(6,5),

    generated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_regional_sentiment_period
        UNIQUE (
            org_id,
            region_level,
            region_code,
            period_start,
            period_end
        ),

    CONSTRAINT regional_sentiment_org_fk
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id),

    CONSTRAINT regional_sentiment_period_check
        CHECK (period_end >= period_start),

    CONSTRAINT regional_sentiment_counts_check
        CHECK (
            total_assessments >= 0
            AND positive_count >= 0
            AND neutral_count >= 0
            AND negative_count >= 0
            AND distressed_count >= 0
            AND uncertain_count >= 0
            AND (
                positive_count
                + neutral_count
                + negative_count
                + distressed_count
                + uncertain_count
            ) = total_assessments
        ),

    CONSTRAINT regional_sentiment_score_check
        CHECK (
            average_sentiment_score IS NULL
            OR average_sentiment_score BETWEEN -1 AND 1
        )
);


-- ============================================================
-- 5. Operational indexes
-- ============================================================

CREATE INDEX idx_voice_note_case
    ON public.voice_note_assets (org_id, case_id, captured_at DESC);

CREATE INDEX idx_voice_note_transcription
    ON public.voice_note_assets (org_id, transcription_status, created_at DESC);

CREATE INDEX idx_voice_note_retention
    ON public.voice_note_assets (org_id, retention_expires_at)
    WHERE retention_expires_at IS NOT NULL;


CREATE INDEX idx_call_recordings_case
    ON public.call_recordings (org_id, case_id, call_started_at DESC);

CREATE INDEX idx_call_recordings_transcription
    ON public.call_recordings (org_id, transcription_status, created_at DESC);

CREATE INDEX idx_call_recordings_retention
    ON public.call_recordings (org_id, retention_expires_at)
    WHERE retention_expires_at IS NOT NULL;


CREATE INDEX idx_sentiment_assessments_case
    ON public.sentiment_assessments (org_id, case_id, assessed_at DESC);

CREATE INDEX idx_sentiment_assessments_review
    ON public.sentiment_assessments (org_id, assessment_status, assessed_at DESC);

CREATE INDEX idx_sentiment_assessments_region_source
    ON public.sentiment_assessments (org_id, source_type, assessed_at DESC);


CREATE INDEX idx_regional_sentiment_region
    ON public.regional_sentiment_aggregates (
        org_id,
        region_level,
        region_code,
        period_start DESC
    );


-- ============================================================
-- 6. Enable Row Level Security
-- ============================================================

ALTER TABLE public.voice_note_assets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.call_recordings ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.sentiment_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regional_sentiment_aggregates ENABLE ROW LEVEL SECURITY;
