-- RecoverIQ
-- Migration 015I: Voice, sentiment & regional data security
-- Direct client access is read-only and column-restricted.
-- Raw audio, storage paths, transcripts and sensitive model details
-- remain backend-controlled.
-- Regional aggregates remain backend-only.

BEGIN;

-- ============================================================
-- 1. Revoke all table-level privileges
-- ============================================================

REVOKE ALL PRIVILEGES ON TABLE
    public.call_recordings,
    public.voice_note_assets,
    public.sentiment_assessments,
    public.regional_sentiment_aggregates
FROM PUBLIC, anon, authenticated;

-- ============================================================
-- 2. Revoke all column-level privileges
-- ============================================================

DO $$
DECLARE
    tbl TEXT;
    col RECORD;
    role_name TEXT;
    privilege_name TEXT;

    tables TEXT[] := ARRAY[
        'call_recordings',
        'voice_note_assets',
        'sentiment_assessments',
        'regional_sentiment_aggregates'
    ];

    roles TEXT[] := ARRAY[
        'PUBLIC',
        'anon',
        'authenticated'
    ];

    privileges TEXT[] := ARRAY[
        'SELECT',
        'INSERT',
        'UPDATE',
        'REFERENCES'
    ];
BEGIN
    FOREACH tbl IN ARRAY tables LOOP
        FOR col IN
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = tbl
        LOOP
            FOREACH role_name IN ARRAY roles LOOP
                FOREACH privilege_name IN ARRAY privileges LOOP
                    EXECUTE format(
                        'REVOKE %s (%I) ON TABLE public.%I FROM %s',
                        privilege_name,
                        col.column_name,
                        tbl,
                        role_name
                    );
                END LOOP;
            END LOOP;
        END LOOP;
    END LOOP;
END $$;

-- ============================================================
-- 3. Ensure RLS is enabled
-- ============================================================

ALTER TABLE public.call_recordings
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.voice_note_assets
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.sentiment_assessments
    ENABLE ROW LEVEL SECURITY;

ALTER TABLE public.regional_sentiment_aggregates
    ENABLE ROW LEVEL SECURITY;

-- ============================================================
-- 4. Limited SELECT grants: call recordings
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    case_id,
    recorded_by,
    mime_type,
    file_size_bytes,
    call_started_at,
    call_ended_at,
    duration_seconds,
    transcription_status,
    transcript_language,
    transcription_completed_at,
    retention_expires_at,
    created_at,
    updated_at
)
ON TABLE public.call_recordings
TO authenticated;

-- ============================================================
-- 5. Limited SELECT grants: borrower voice notes
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    case_id,
    recorded_by,
    mime_type,
    file_size_bytes,
    duration_seconds,
    speaker_type,
    transcription_status,
    transcript_language,
    transcription_completed_at,
    captured_at,
    uploaded_at,
    retention_expires_at,
    created_at,
    updated_at
)
ON TABLE public.voice_note_assets
TO authenticated;

-- ============================================================
-- 6. Limited SELECT grants: sentiment assessments
-- ============================================================

GRANT SELECT (
    id,
    org_id,
    case_id,
    borrower_id,
    source_type,
    sentiment_label,
    sentiment_score,
    emotion_labels,
    confidence_score,
    assessment_status,
    advisory_only,
    assessed_at,
    created_at
)
ON TABLE public.sentiment_assessments
TO authenticated;

-- ============================================================
-- 7. Regional aggregates remain backend-only
-- ============================================================
-- No SELECT grants and no client-facing RLS policy on this table.
-- Backend must enforce minimum cohort size and authorised scope.

-- ============================================================
-- 8. Read policies: call recordings
-- ============================================================

CREATE POLICY call_recordings_select_authorised
ON public.call_recordings
FOR SELECT
TO authenticated
USING (
    recoveriq_can_access_case(org_id, case_id)
);

-- ============================================================
-- 9. Read policies: voice notes
-- ============================================================

CREATE POLICY voice_note_assets_select_authorised
ON public.voice_note_assets
FOR SELECT
TO authenticated
USING (
    recoveriq_can_access_case(org_id, case_id)
);

-- ============================================================
-- 10. Read policies: sentiment assessments
-- ============================================================

CREATE POLICY sentiment_assessments_select_authorised
ON public.sentiment_assessments
FOR SELECT
TO authenticated
USING (
    recoveriq_can_access_case(org_id, case_id)
);

COMMIT;