-- RecoverIQ
-- Migration 015H: Compliance, audit and regulatory security
-- Read-only access controls.
-- No client writes to compliance/security/audit tables.
-- Executive role receives no direct access to raw records.

BEGIN;

-- ============================================================
-- 1. Revoke all existing table privileges
-- ============================================================

REVOKE ALL PRIVILEGES ON TABLE
    public.lender_regulatory_profiles,
    public.recovery_policies,
    public.regulatory_policy_versions,
    public.recovery_agencies,
    public.recovery_agent_credentials,
    public.agent_authorisations,
    public.borrower_notices,
    public.consent_records,
    public.grievance_tickets,
    public.privacy_requests,
    public.data_retention_jobs,
    public.vendor_register,
    public.security_incidents,
    public.audit_logs
FROM PUBLIC, anon, authenticated;

-- ============================================================
-- 2. Remove existing column-level privileges
-- ============================================================

DO $$
DECLARE
    tbl TEXT;
    col TEXT;
    role_name TEXT;
    privilege_name TEXT;
BEGIN
    FOR tbl IN
        SELECT unnest(ARRAY[
            'lender_regulatory_profiles',
            'recovery_policies',
            'regulatory_policy_versions',
            'recovery_agencies',
            'recovery_agent_credentials',
            'agent_authorisations',
            'borrower_notices',
            'consent_records',
            'grievance_tickets',
            'privacy_requests',
            'data_retention_jobs',
            'vendor_register',
            'security_incidents',
            'audit_logs'
        ])
    LOOP
        FOR col IN
            SELECT column_name
            FROM information_schema.columns
            WHERE table_schema = 'public'
              AND table_name = tbl
        LOOP
            FOREACH role_name IN ARRAY ARRAY[
                'PUBLIC', 'anon', 'authenticated'
            ]
            LOOP
                FOREACH privilege_name IN ARRAY ARRAY[
                    'SELECT', 'INSERT', 'UPDATE', 'REFERENCES'
                ]
                LOOP
                    EXECUTE format(
                        'REVOKE %s (%I) ON TABLE public.%I FROM %s',
                        privilege_name,
                        col,
                        tbl,
                        role_name
                    );
                END LOOP;
            END LOOP;
        END LOOP;
    END LOOP;
END $$;

-- ============================================================
-- 3. Enable RLS on all compliance/security tables
-- ============================================================

ALTER TABLE public.lender_regulatory_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_policies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regulatory_policy_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_agencies ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.recovery_agent_credentials ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.agent_authorisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.borrower_notices ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.consent_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.grievance_tickets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.privacy_requests ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_retention_jobs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.vendor_register ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_incidents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_logs ENABLE ROW LEVEL SECURITY;


-- ============================================================
-- 4. Limited SELECT privileges
-- ============================================================

-- Lender regulatory profiles
GRANT SELECT (
    id, org_id, lender_category, regulator_name,
    registration_reference, applicable_jurisdictions,
    configuration_status, effective_from,
    reviewed_at, reviewed_by, created_at, updated_at
)
ON public.lender_regulatory_profiles TO authenticated;


-- Recovery policies
GRANT SELECT (
    id, org_id, policy_code, policy_name,
    policy_category, status, effective_from,
    effective_until, created_by, approved_by,
    approved_at, created_at, updated_at
)
ON public.recovery_policies TO authenticated;


-- Regulatory policy versions
GRANT SELECT (
    id, org_id, policy_id, version_number,
    change_summary, published_by, published_at
)
ON public.regulatory_policy_versions TO authenticated;


-- Recovery agency register
GRANT SELECT (
    id, org_id, agency_code, agency_name,
    registration_reference, city, state,
    verification_status, verified_by, verified_at,
    contract_start_date, contract_end_date,
    created_at, updated_at
)
ON public.recovery_agencies TO authenticated;


-- Agent credentials (no credential/document references)
GRANT SELECT (
    id, org_id, agency_id, agent_user_id,
    credential_type, issuing_authority,
    issued_at, expires_at, verification_status,
    verified_by, verified_at, created_at, updated_at
)
ON public.recovery_agent_credentials TO authenticated;


-- Agent authorisations (no revocation reason)
GRANT SELECT (
    id, org_id, agent_user_id, agency_id,
    authorisation_reference, authorisation_scope,
    case_id, valid_from, valid_until, status,
    issued_by, issued_at, revoked_by, revoked_at,
    created_at
)
ON public.agent_authorisations TO authenticated;


-- Borrower notices (no message/content or provider references)
GRANT SELECT (
    id, org_id, case_id, notice_reference,
    notice_type, delivery_channel, sent_at,
    delivered_at, delivery_status, created_by, created_at
)
ON public.borrower_notices TO authenticated;


-- Consent records (no evidence reference or consent text)
GRANT SELECT (
    id, org_id, borrower_id, case_id,
    consent_type, consent_action, purpose,
    channel, consent_text_version, captured_by, captured_at
)
ON public.consent_records TO authenticated;


-- Grievances (no description, evidence or resolution narrative)
GRANT SELECT (
    id, org_id, case_id, borrower_id,
    grievance_reference, category, priority, status,
    assigned_to, received_at, acknowledgement_due_at,
    resolution_due_at, resolved_by, resolved_at,
    created_at, updated_at
)
ON public.grievance_tickets TO authenticated;


-- Privacy requests (no descriptions, decision details or evidence)
GRANT SELECT (
    id, org_id, borrower_id, request_reference,
    request_type, status, received_at, due_at,
    assigned_to, decided_by, decided_at, created_at, updated_at
)
ON public.privacy_requests TO authenticated;


-- Data retention jobs (no error summaries)
GRANT SELECT (
    id, org_id, job_reference, target_table,
    retention_policy_code, retention_cutoff, status,
    records_scanned, records_archived, records_deleted,
    started_at, completed_at, initiated_by,
    created_at, updated_at
)
ON public.data_retention_jobs TO authenticated;


-- Vendor register
GRANT SELECT (
    id, org_id, vendor_code, vendor_name,
    service_category, data_processing_role,
    data_location, processes_personal_data,
    contract_reference, created_at, updated_at
)
ON public.vendor_register TO authenticated;


-- Security incidents (no detailed incident narratives)
GRANT SELECT (
    id, org_id, incident_reference, incident_type,
    severity, status, detected_at, reported_at,
    assigned_to, resolved_by, resolved_at,
    created_at, updated_at
)
ON public.security_incidents TO authenticated;


-- Audit logs (metadata only; no snapshots, IP or user-agent)
GRANT SELECT (
    id, org_id, actor_user_id, actor_type,
    action, entity_type, entity_id, case_id,
    request_id, created_at
)
ON public.audit_logs TO authenticated;


-- ============================================================
-- 5. Lender regulatory profiles: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS lender_regulatory_profiles_select_l1
ON public.lender_regulatory_profiles;

CREATE POLICY lender_regulatory_profiles_select_l1
ON public.lender_regulatory_profiles
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


-- ============================================================
-- 6. Recovery policies: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS recovery_policies_select_l1
ON public.recovery_policies;

CREATE POLICY recovery_policies_select_l1
ON public.recovery_policies
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


-- ============================================================
-- 7. Regulatory policy versions: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS regulatory_policy_versions_select_l1
ON public.regulatory_policy_versions;

CREATE POLICY regulatory_policy_versions_select_l1
ON public.regulatory_policy_versions
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


-- ============================================================
-- 8. Recovery agencies: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS recovery_agencies_select_l1
ON public.recovery_agencies;

CREATE POLICY recovery_agencies_select_l1
ON public.recovery_agencies
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


-- ============================================================
-- 9. Agent credentials: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS recovery_agent_credentials_select_l1
ON public.recovery_agent_credentials;

CREATE POLICY recovery_agent_credentials_select_l1
ON public.recovery_agent_credentials
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


-- ============================================================
-- 10. Agent authorisations: L1 or own authorisation
-- ============================================================

DROP POLICY IF EXISTS agent_authorisations_select_authorised
ON public.agent_authorisations;

CREATE POLICY agent_authorisations_select_authorised
ON public.agent_authorisations
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
    OR (
        agent_user_id = auth.uid()
        AND public.recoveriq_is_active_org_member(org_id)
    )
);


-- ============================================================
-- 11. Borrower notices: L1 or authorised case access
-- ============================================================

DROP POLICY IF EXISTS borrower_notices_select_authorised
ON public.borrower_notices;

CREATE POLICY borrower_notices_select_authorised
ON public.borrower_notices
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
    OR public.recoveriq_can_access_case(org_id, case_id)
);


-- ============================================================
-- 12. Consent records: L1 or authorised borrower/case access
-- ============================================================

DROP POLICY IF EXISTS consent_records_select_authorised
ON public.consent_records;

CREATE POLICY consent_records_select_authorised
ON public.consent_records
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
    OR (
        case_id IS NOT NULL
        AND public.recoveriq_can_access_case(org_id, case_id)
    )
    OR (
        case_id IS NULL
        AND EXISTS (
            SELECT 1
            FROM public.recovery_cases rc
            WHERE rc.org_id = consent_records.org_id
              AND rc.borrower_id = consent_records.borrower_id
              AND public.recoveriq_can_access_case(rc.org_id, rc.id)
        )
    )
);


-- ============================================================
-- 13. Grievances: L1 or authorised case/borrower access
-- ============================================================

DROP POLICY IF EXISTS grievance_tickets_select_authorised
ON public.grievance_tickets;

CREATE POLICY grievance_tickets_select_authorised
ON public.grievance_tickets
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
    OR (
        case_id IS NOT NULL
        AND public.recoveriq_can_access_case(org_id, case_id)
    )
    OR (
        case_id IS NULL
        AND borrower_id IS NOT NULL
        AND EXISTS (
            SELECT 1
            FROM public.recovery_cases rc
            WHERE rc.org_id = grievance_tickets.org_id
              AND rc.borrower_id = grievance_tickets.borrower_id
              AND public.recoveriq_can_access_case(rc.org_id, rc.id)
        )
    )
);


-- ============================================================
-- 14. Privacy requests: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS privacy_requests_select_l1
ON public.privacy_requests;

CREATE POLICY privacy_requests_select_l1
ON public.privacy_requests
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


-- ============================================================
-- 15. Data retention jobs: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS data_retention_jobs_select_l1
ON public.data_retention_jobs;

CREATE POLICY data_retention_jobs_select_l1
ON public.data_retention_jobs
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


-- ============================================================
-- 16. Vendor register: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS vendor_register_select_l1
ON public.vendor_register;

CREATE POLICY vendor_register_select_l1
ON public.vendor_register
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


-- ============================================================
-- 17. Security incidents: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS security_incidents_select_l1
ON public.security_incidents;

CREATE POLICY security_incidents_select_l1
ON public.security_incidents
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


-- ============================================================
-- 18. Audit logs: L1 manager only
-- ============================================================

DROP POLICY IF EXISTS audit_logs_select_l1
ON public.audit_logs;

CREATE POLICY audit_logs_select_l1
ON public.audit_logs
FOR SELECT TO authenticated
USING (
    public.recoveriq_has_org_role(
        org_id, ARRAY['L1_MANAGER']::TEXT[]
    )
);


COMMIT;