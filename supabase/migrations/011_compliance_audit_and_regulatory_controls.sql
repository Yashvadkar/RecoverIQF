
-- RecoverIQ
-- Migration 011: Compliance, audit and regulatory controls
--
-- Establishes organisation-level regulatory configuration,
-- recovery agency verification, agent authorisations,
-- borrower notices and consent, grievances, privacy requests,
-- retention operations, vendor records and security incidents.
--
-- Compliance decisions must be enforced by trusted backend services.
-- Database records alone do not establish legal or regulatory compliance.

-- ============================================================
-- 1. Lender regulatory profiles
-- ============================================================
-- Ensure case and borrower relationships can be validated together.
ALTER TABLE public.recovery_cases
ADD CONSTRAINT unique_recovery_case_borrower_context
UNIQUE (org_id, id, borrower_id);
CREATE TABLE public.lender_regulatory_profiles (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    lender_category TEXT NOT NULL
        CHECK (lender_category IN (
            'BANK',
            'NBFC',
            'HFC',
            'OTHER_REGULATED_ENTITY'
        )),

    regulator_name TEXT NOT NULL DEFAULT 'RBI',
    registration_reference TEXT,

    applicable_jurisdictions TEXT[] NOT NULL DEFAULT ARRAY['IN'],

    compliance_contact_name TEXT,
    compliance_contact_email TEXT,
    grievance_officer_name TEXT,
    grievance_officer_email TEXT,

    configuration_status TEXT NOT NULL DEFAULT 'DRAFT'
        CHECK (configuration_status IN (
            'DRAFT',
            'UNDER_REVIEW',
            'ACTIVE',
            'SUSPENDED'
        )),

    effective_from DATE,
    reviewed_at TIMESTAMPTZ,
    reviewed_by UUID,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_lender_regulatory_profile
        UNIQUE (org_id),

    CONSTRAINT lender_regulatory_profile_org_fk
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id),

    CONSTRAINT lender_regulatory_reviewer_fk
        FOREIGN KEY (org_id, reviewed_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT lender_regulatory_effective_date
        CHECK (
            configuration_status <> 'ACTIVE'
            OR effective_from IS NOT NULL
        )
);


-- ============================================================
-- 2. Recovery policies
-- ============================================================

CREATE TABLE public.recovery_policies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    policy_code TEXT NOT NULL,
    policy_name TEXT NOT NULL,

    policy_category TEXT NOT NULL
        CHECK (policy_category IN (
            'CONTACT_HOURS',
            'CONTACT_FREQUENCY',
            'FIELD_VISIT',
            'AGENT_CONDUCT',
            'GRIEVANCE_HANDLING',
            'DATA_PRIVACY',
            'DATA_RETENTION',
            'PAYMENT_HANDLING',
            'GENERAL'
        )),

    description TEXT,

    policy_rules JSONB NOT NULL DEFAULT '{}'::JSONB,

    status TEXT NOT NULL DEFAULT 'DRAFT'
        CHECK (status IN (
            'DRAFT',
            'UNDER_REVIEW',
            'ACTIVE',
            'RETIRED'
        )),

    effective_from TIMESTAMPTZ,
    effective_until TIMESTAMPTZ,

    created_by UUID,
    approved_by UUID,
    approved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_recovery_policy_code
        UNIQUE (org_id, policy_code),

    CONSTRAINT unique_recovery_policy_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT recovery_policy_org_fk
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id),

    CONSTRAINT recovery_policy_creator_fk
        FOREIGN KEY (org_id, created_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT recovery_policy_approver_fk
        FOREIGN KEY (org_id, approved_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT recovery_policy_approval_check
        CHECK (
            (
                status = 'ACTIVE'
                AND approved_by IS NOT NULL
                AND approved_at IS NOT NULL
                AND effective_from IS NOT NULL
            )
            OR
            (
                status <> 'ACTIVE'
                AND approved_by IS NULL
                AND approved_at IS NULL
            )
        ),

    CONSTRAINT recovery_policy_effective_period
        CHECK (
            effective_until IS NULL
            OR effective_from IS NULL
            OR effective_until > effective_from
        )
);


-- ============================================================
-- 3. Regulatory policy versions
-- ============================================================

CREATE TABLE public.regulatory_policy_versions (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    policy_id UUID NOT NULL,

    version_number INTEGER NOT NULL,

    policy_snapshot JSONB NOT NULL,
    change_summary TEXT,

    published_by UUID NOT NULL,
    published_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT positive_policy_version
        CHECK (version_number > 0),

    CONSTRAINT unique_regulatory_policy_version
        UNIQUE (org_id, policy_id, version_number),

    CONSTRAINT unique_regulatory_policy_version_reference
        UNIQUE (org_id, id),

    CONSTRAINT regulatory_policy_version_fk
        FOREIGN KEY (org_id, policy_id)
        REFERENCES public.recovery_policies (org_id, id),

    CONSTRAINT regulatory_policy_publisher_fk
        FOREIGN KEY (org_id, published_by)
        REFERENCES public.org_members (org_id, user_id)
);


-- ============================================================
-- 4. Recovery agencies
-- ============================================================

CREATE TABLE public.recovery_agencies (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    agency_code TEXT NOT NULL,
    agency_name TEXT NOT NULL,

    registration_reference TEXT,
    address TEXT,
    city TEXT,
    state TEXT,
    pin_code TEXT,

    contact_person TEXT,
    contact_phone TEXT,
    contact_email TEXT,

    verification_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (verification_status IN (
            'PENDING',
            'UNDER_REVIEW',
            'VERIFIED',
            'REJECTED',
            'SUSPENDED',
            'EXPIRED'
        )),

    verification_reference TEXT,
    verified_by UUID,
    verified_at TIMESTAMPTZ,

    contract_start_date DATE,
    contract_end_date DATE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_recovery_agency_code
        UNIQUE (org_id, agency_code),

    CONSTRAINT unique_recovery_agency_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT recovery_agency_org_fk
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id),

    CONSTRAINT recovery_agency_verifier_fk
        FOREIGN KEY (org_id, verified_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT recovery_agency_verification_check
        CHECK (
            (
                verification_status = 'VERIFIED'
                AND verified_by IS NOT NULL
                AND verified_at IS NOT NULL
            )
            OR
            (
                verification_status <> 'VERIFIED'
                AND verified_by IS NULL
                AND verified_at IS NULL
            )
        ),

    CONSTRAINT recovery_agency_contract_period
        CHECK (
            contract_end_date IS NULL
            OR contract_start_date IS NULL
            OR contract_end_date >= contract_start_date
        )
);


-- ============================================================
-- 5. Recovery agent credentials
-- ============================================================

CREATE TABLE public.recovery_agent_credentials (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    agency_id UUID NOT NULL,

    agent_user_id UUID NOT NULL,

    credential_type TEXT NOT NULL
        CHECK (credential_type IN (
            'IIBF_DRA',
            'IDENTITY_PROOF',
            'BACKGROUND_VERIFICATION',
            'OTHER'
        )),

    credential_reference TEXT NOT NULL,
    document_reference TEXT,

    issuing_authority TEXT,
    issued_at DATE,
    expires_at DATE,

    verification_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (verification_status IN (
            'PENDING',
            'VERIFIED',
            'REJECTED',
            'EXPIRED'
        )),

    verified_by UUID,
    verified_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_agent_credential_reference
        UNIQUE (org_id, credential_reference),

    CONSTRAINT unique_agent_credential_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT recovery_agent_credential_agency_fk
        FOREIGN KEY (org_id, agency_id)
        REFERENCES public.recovery_agencies (org_id, id),

    CONSTRAINT recovery_agent_credential_agent_fk
        FOREIGN KEY (org_id, agent_user_id)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT recovery_agent_credential_verifier_fk
        FOREIGN KEY (org_id, verified_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT recovery_agent_credential_verification_check
        CHECK (
            (
                verification_status = 'VERIFIED'
                AND verified_by IS NOT NULL
                AND verified_at IS NOT NULL
            )
            OR
            (
                verification_status <> 'VERIFIED'
                AND verified_by IS NULL
                AND verified_at IS NULL
            )
        ),

    CONSTRAINT recovery_agent_credential_dates
        CHECK (
            expires_at IS NULL
            OR issued_at IS NULL
            OR expires_at >= issued_at
        )
);


-- ============================================================
-- 6. Agent authorisations
-- ============================================================

CREATE TABLE public.agent_authorisations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    agent_user_id UUID NOT NULL,
    agency_id UUID,

    authorisation_reference TEXT NOT NULL,

    authorisation_scope TEXT NOT NULL
        CHECK (authorisation_scope IN (
            'GENERAL_RECOVERY',
            'FIELD_VISIT',
            'CALL_OPERATIONS',
            'SPECIFIC_CASE'
        )),

    case_id UUID,

    valid_from TIMESTAMPTZ NOT NULL,
    valid_until TIMESTAMPTZ,

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
            'PENDING',
            'ACTIVE',
            'REVOKED',
            'EXPIRED'
        )),

    issued_by UUID NOT NULL,
    issued_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    revoked_by UUID,
    revoked_at TIMESTAMPTZ,
    revocation_reason TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_agent_authorisation_reference
        UNIQUE (org_id, authorisation_reference),

    CONSTRAINT unique_agent_authorisation_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT agent_authorisation_agent_fk
        FOREIGN KEY (org_id, agent_user_id)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT agent_authorisation_agency_fk
        FOREIGN KEY (org_id, agency_id)
        REFERENCES public.recovery_agencies (org_id, id),

    CONSTRAINT agent_authorisation_case_fk
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id),

    CONSTRAINT agent_authorisation_issuer_fk
        FOREIGN KEY (org_id, issued_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT agent_authorisation_revoker_fk
        FOREIGN KEY (org_id, revoked_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT agent_authorisation_scope_check
        CHECK (
            (authorisation_scope = 'SPECIFIC_CASE' AND case_id IS NOT NULL)
            OR
            (authorisation_scope <> 'SPECIFIC_CASE' AND case_id IS NULL)
        ),

    CONSTRAINT agent_authorisation_validity_check
        CHECK (
            valid_until IS NULL
            OR valid_until > valid_from
        ),

    CONSTRAINT agent_authorisation_revocation_check
        CHECK (
            (
                status = 'REVOKED'
                AND revoked_by IS NOT NULL
                AND revoked_at IS NOT NULL
            )
            OR
            (
                status <> 'REVOKED'
                AND revoked_by IS NULL
                AND revoked_at IS NULL
            )
        )
);


-- ============================================================
-- 7. Borrower notices
-- ============================================================

CREATE TABLE public.borrower_notices (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    case_id UUID NOT NULL,

    notice_reference TEXT NOT NULL,

    notice_type TEXT NOT NULL
        CHECK (notice_type IN (
            'RECOVERY_ASSIGNMENT',
            'FIRST_FIELD_VISIT',
            'PAYMENT_REMINDER',
            'GRIEVANCE_ACKNOWLEDGEMENT',
            'PRIVACY_NOTICE',
            'OTHER'
        )),

    delivery_channel TEXT NOT NULL
        CHECK (delivery_channel IN (
            'SMS',
            'WHATSAPP',
            'EMAIL',
            'LETTER',
            'IN_PERSON',
            'PORTAL'
        )),

    notice_content_reference TEXT,

    sent_at TIMESTAMPTZ,
    delivered_at TIMESTAMPTZ,

    delivery_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (delivery_status IN (
            'PENDING',
            'SENT',
            'DELIVERED',
            'FAILED',
            'ACKNOWLEDGED'
        )),

    provider_reference TEXT,
    created_by UUID,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_borrower_notice_reference
        UNIQUE (org_id, notice_reference),

    CONSTRAINT unique_borrower_notice_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT borrower_notice_case_fk
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id),

    CONSTRAINT borrower_notice_creator_fk
        FOREIGN KEY (org_id, created_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT borrower_notice_delivery_timestamps
        CHECK (
            delivered_at IS NULL
            OR sent_at IS NOT NULL
        )
);


-- ============================================================
-- 8. Consent records
-- ============================================================

CREATE TABLE public.consent_records (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    borrower_id UUID NOT NULL,
    case_id UUID,

    consent_type TEXT NOT NULL
        CHECK (consent_type IN (
            'COMMUNICATION',
            'WHATSAPP',
            'EMAIL',
            'VOICE_RECORDING',
            'DATA_PROCESSING',
            'DATA_SHARING',
            'OTHER'
        )),

    consent_action TEXT NOT NULL
        CHECK (consent_action IN (
            'GRANTED',
            'WITHDRAWN',
            'RENEWED'
        )),

    purpose TEXT NOT NULL,

    channel TEXT
        CHECK (
            channel IS NULL
            OR channel IN (
                'SMS',
                'WHATSAPP',
                'EMAIL',
                'PHONE',
                'VOICE',
                'PORTAL',
                'IN_PERSON',
                'OTHER'
            )
        ),

    consent_text_version TEXT,
    evidence_reference TEXT,

    captured_by UUID,
    captured_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT consent_record_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT consent_record_borrower_fk
        FOREIGN KEY (org_id, borrower_id)
        REFERENCES public.borrowers (org_id, id),

    CONSTRAINT consent_record_case_fk
    FOREIGN KEY (org_id, case_id, borrower_id)
    REFERENCES public.recovery_cases (org_id, id, borrower_id),

    CONSTRAINT consent_record_actor_fk
        FOREIGN KEY (org_id, captured_by)
        REFERENCES public.org_members (org_id, user_id)
);


-- ============================================================
-- 9. Grievance tickets
-- ============================================================

CREATE TABLE public.grievance_tickets (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    case_id UUID,
    borrower_id UUID,

    grievance_reference TEXT NOT NULL,

    category TEXT NOT NULL
        CHECK (category IN (
            'HARASSMENT',
            'INCORRECT_AMOUNT',
            'PAYMENT_ISSUE',
            'AGENT_CONDUCT',
            'PRIVACY',
            'UNAUTHORISED_CONTACT',
            'OTHER'
        )),

    description TEXT NOT NULL,
    evidence_reference TEXT,

    priority TEXT NOT NULL DEFAULT 'MEDIUM'
        CHECK (priority IN ('LOW', 'MEDIUM', 'HIGH', 'CRITICAL')),

    status TEXT NOT NULL DEFAULT 'OPEN'
        CHECK (status IN (
            'OPEN',
            'ACKNOWLEDGED',
            'UNDER_REVIEW',
            'RESOLVED',
            'REJECTED',
            'CLOSED'
        )),

    assigned_to UUID,

    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    acknowledgement_due_at TIMESTAMPTZ,
    resolution_due_at TIMESTAMPTZ,

    resolution_summary TEXT,
    resolved_by UUID,
    resolved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_grievance_reference
        UNIQUE (org_id, grievance_reference),

    CONSTRAINT unique_grievance_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT grievance_case_fk
    FOREIGN KEY (org_id, case_id, borrower_id)
    REFERENCES public.recovery_cases (org_id, id, borrower_id),

    CONSTRAINT grievance_borrower_fk
        FOREIGN KEY (org_id, borrower_id)
        REFERENCES public.borrowers (org_id, id),

    CONSTRAINT grievance_assignee_fk
        FOREIGN KEY (org_id, assigned_to)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT grievance_resolver_fk
        FOREIGN KEY (org_id, resolved_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT grievance_resolution_check
        CHECK (
            (
                status IN ('RESOLVED', 'REJECTED', 'CLOSED')
                AND resolved_by IS NOT NULL
                AND resolved_at IS NOT NULL
            )
            OR
            (
                status NOT IN ('RESOLVED', 'REJECTED', 'CLOSED')
                AND resolved_by IS NULL
                AND resolved_at IS NULL
            )
        ),

       CONSTRAINT grievance_subject_check
        CHECK (
            case_id IS NOT NULL
            OR borrower_id IS NOT NULL
        ),

    CONSTRAINT grievance_case_requires_borrower_check
        CHECK (
            case_id IS NULL
            OR borrower_id IS NOT NULL
        )
);


-- ============================================================
-- 10. Privacy requests
-- ============================================================

CREATE TABLE public.privacy_requests (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    borrower_id UUID NOT NULL,

    request_reference TEXT NOT NULL,

    request_type TEXT NOT NULL
        CHECK (request_type IN (
            'ACCESS',
            'CORRECTION',
            'ERASURE',
            'WITHDRAW_CONSENT',
            'GRIEVANCE',
            'OTHER'
        )),

    request_description TEXT,

    status TEXT NOT NULL DEFAULT 'RECEIVED'
        CHECK (status IN (
            'RECEIVED',
            'IDENTITY_VERIFICATION',
            'UNDER_REVIEW',
            'FULFILLED',
            'REJECTED',
            'CLOSED'
        )),

    received_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    due_at TIMESTAMPTZ,

    assigned_to UUID,

    decision_summary TEXT,
    decided_by UUID,
    decided_at TIMESTAMPTZ,

    evidence_reference TEXT,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_privacy_request_reference
        UNIQUE (org_id, request_reference),

    CONSTRAINT unique_privacy_request_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT privacy_request_borrower_fk
        FOREIGN KEY (org_id, borrower_id)
        REFERENCES public.borrowers (org_id, id),

    CONSTRAINT privacy_request_assignee_fk
        FOREIGN KEY (org_id, assigned_to)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT privacy_request_decider_fk
        FOREIGN KEY (org_id, decided_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT privacy_request_decision_check
        CHECK (
            (
                status IN ('FULFILLED', 'REJECTED', 'CLOSED')
                AND decided_by IS NOT NULL
                AND decided_at IS NOT NULL
            )
            OR
            (
                status NOT IN ('FULFILLED', 'REJECTED', 'CLOSED')
                AND decided_by IS NULL
                AND decided_at IS NULL
            )
        )
);


-- ============================================================
-- 11. Data retention jobs
-- ============================================================

CREATE TABLE public.data_retention_jobs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    job_reference TEXT NOT NULL,

    target_table TEXT NOT NULL,
    retention_policy_code TEXT NOT NULL,

    retention_cutoff TIMESTAMPTZ NOT NULL,

    status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (status IN (
            'PENDING',
            'RUNNING',
            'COMPLETED',
            'FAILED',
            'CANCELLED'
        )),

    records_scanned BIGINT NOT NULL DEFAULT 0,
    records_archived BIGINT NOT NULL DEFAULT 0,
    records_deleted BIGINT NOT NULL DEFAULT 0,

    started_at TIMESTAMPTZ,
    completed_at TIMESTAMPTZ,

    error_summary TEXT,

    initiated_by UUID,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_data_retention_job_reference
        UNIQUE (org_id, job_reference),

    CONSTRAINT data_retention_job_org_fk
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id),

    CONSTRAINT data_retention_job_actor_fk
        FOREIGN KEY (org_id, initiated_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT data_retention_job_counts_check
    CHECK (
        records_scanned >= 0
        AND records_archived >= 0
        AND records_deleted >= 0
        AND records_archived + records_deleted <= records_scanned
    ),

    CONSTRAINT data_retention_job_completion_check
        CHECK (
            status <> 'COMPLETED'
            OR completed_at IS NOT NULL
        )
);


-- ============================================================
-- 12. Vendor register
-- ============================================================

CREATE TABLE public.vendor_register (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    vendor_code TEXT NOT NULL,
    vendor_name TEXT NOT NULL,

    service_category TEXT NOT NULL
        CHECK (service_category IN (
            'PAYMENT_GATEWAY',
            'SMS_PROVIDER',
            'WHATSAPP_PROVIDER',
            'EMAIL_PROVIDER',
            'CLOUD_HOSTING',
            'DATA_PROCESSOR',
            'AI_PROVIDER',
            'OTHER'
        )),

    data_processing_role TEXT
        CHECK (
            data_processing_role IS NULL
            OR data_processing_role IN (
                'PROCESSOR',
                'SUB_PROCESSOR',
                'INDEPENDENT_CONTROLLER',
                'NOT_APPLICABLE'
            )
        ),

    data_location TEXT,
    processes_personal_data BOOLEAN NOT NULL DEFAULT FALSE,

    contract_reference TEXT,
    due_diligence_reference TEXT,

    risk_status TEXT NOT NULL DEFAULT 'PENDING'
        CHECK (risk_status IN (
            'PENDING',
            'ASSESSED',
            'APPROVED',
            'RESTRICTED',
            'SUSPENDED'
        )),

    reviewed_by UUID,
    reviewed_at TIMESTAMPTZ,

    contract_start_date DATE,
    contract_end_date DATE,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_vendor_code
        UNIQUE (org_id, vendor_code),

    CONSTRAINT vendor_register_org_fk
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id),

    CONSTRAINT vendor_register_reviewer_fk
        FOREIGN KEY (org_id, reviewed_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT vendor_register_review_check
        CHECK (
            (
                risk_status = 'APPROVED'
                AND reviewed_by IS NOT NULL
                AND reviewed_at IS NOT NULL
            )
            OR
            (
                risk_status <> 'APPROVED'
                AND reviewed_by IS NULL
                AND reviewed_at IS NULL
            )
        ),

    CONSTRAINT vendor_register_contract_period
        CHECK (
            contract_end_date IS NULL
            OR contract_start_date IS NULL
            OR contract_end_date >= contract_start_date
        )
);


-- ============================================================
-- 13. Security incidents
-- ============================================================

CREATE TABLE public.security_incidents (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    incident_reference TEXT NOT NULL,

    incident_type TEXT NOT NULL
        CHECK (incident_type IN (
            'UNAUTHORISED_ACCESS',
            'DATA_BREACH',
            'DATA_LOSS',
            'CREDENTIAL_EXPOSURE',
            'MALWARE',
            'SYSTEM_COMPROMISE',
            'THIRD_PARTY_INCIDENT',
            'OTHER'
        )),

    severity TEXT NOT NULL
        CHECK (severity IN (
            'LOW',
            'MEDIUM',
            'HIGH',
            'CRITICAL'
        )),

    description TEXT NOT NULL,

    status TEXT NOT NULL DEFAULT 'OPEN'
        CHECK (status IN (
            'OPEN',
            'INVESTIGATING',
            'CONTAINED',
            'RESOLVED',
            'CLOSED'
        )),

    detected_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    reported_at TIMESTAMPTZ,

    assigned_to UUID,

    impact_summary TEXT,
    containment_summary TEXT,
    resolution_summary TEXT,

    resolved_by UUID,
    resolved_at TIMESTAMPTZ,

    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_security_incident_reference
        UNIQUE (org_id, incident_reference),

    CONSTRAINT unique_security_incident_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT security_incident_org_fk
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id),

    CONSTRAINT security_incident_assignee_fk
        FOREIGN KEY (org_id, assigned_to)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT security_incident_resolver_fk
        FOREIGN KEY (org_id, resolved_by)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT security_incident_resolution_check
        CHECK (
            (
                status IN ('RESOLVED', 'CLOSED')
                AND resolved_by IS NOT NULL
                AND resolved_at IS NOT NULL
            )
            OR
            (
                status NOT IN ('RESOLVED', 'CLOSED')
                AND resolved_by IS NULL
                AND resolved_at IS NULL
            )
        )
);


-- ============================================================
-- 14. Audit logs
-- ============================================================

CREATE TABLE public.audit_logs (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,

    actor_user_id UUID,
    actor_type TEXT NOT NULL DEFAULT 'USER'
        CHECK (actor_type IN (
            'USER',
            'SYSTEM',
            'PAYMENT_GATEWAY',
            'EXTERNAL_SERVICE'
        )),

    action TEXT NOT NULL,
    entity_type TEXT NOT NULL,
    entity_id UUID,

    case_id UUID,

    before_state JSONB,
    after_state JSONB,

    request_id TEXT,
    source_ip INET,
    user_agent TEXT,

    event_metadata JSONB NOT NULL DEFAULT '{}'::JSONB,
    CONSTRAINT audit_log_actor_type_check
    CHECK (
        (actor_type = 'USER' AND actor_user_id IS NOT NULL)
        OR
        (actor_type <> 'USER' AND actor_user_id IS NULL)
    ),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_audit_log_org_reference
        UNIQUE (org_id, id),

    CONSTRAINT audit_log_org_fk
        FOREIGN KEY (org_id)
        REFERENCES public.organisations (id),

    CONSTRAINT audit_log_actor_fk
        FOREIGN KEY (org_id, actor_user_id)
        REFERENCES public.org_members (org_id, user_id),

    CONSTRAINT audit_log_case_fk
        FOREIGN KEY (org_id, case_id)
        REFERENCES public.recovery_cases (org_id, id)
);


-- ============================================================
-- 15. Protect immutable compliance history
-- ============================================================

CREATE OR REPLACE FUNCTION public.prevent_compliance_history_mutation()
RETURNS TRIGGER
LANGUAGE plpgsql
AS $$
BEGIN
    RAISE EXCEPTION
        'Compliance history is immutable. Insert a new record instead.';
END;
$$;


CREATE TRIGGER regulatory_policy_versions_immutable
    BEFORE UPDATE OR DELETE ON public.regulatory_policy_versions
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_compliance_history_mutation();

CREATE TRIGGER regulatory_policy_versions_no_truncate
    BEFORE TRUNCATE ON public.regulatory_policy_versions
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.prevent_compliance_history_mutation();


CREATE TRIGGER consent_records_immutable
    BEFORE UPDATE OR DELETE ON public.consent_records
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_compliance_history_mutation();

CREATE TRIGGER consent_records_no_truncate
    BEFORE TRUNCATE ON public.consent_records
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.prevent_compliance_history_mutation();


CREATE TRIGGER audit_logs_immutable
    BEFORE UPDATE OR DELETE ON public.audit_logs
    FOR EACH ROW
    EXECUTE FUNCTION public.prevent_compliance_history_mutation();

CREATE TRIGGER audit_logs_no_truncate
    BEFORE TRUNCATE ON public.audit_logs
    FOR EACH STATEMENT
    EXECUTE FUNCTION public.prevent_compliance_history_mutation();


-- ============================================================
-- 16. Operational indexes
-- ============================================================

CREATE INDEX idx_recovery_policies_status
    ON public.recovery_policies (org_id, status, policy_category);

CREATE INDEX idx_regulatory_policy_versions_policy
    ON public.regulatory_policy_versions (org_id, policy_id, version_number DESC);

CREATE INDEX idx_recovery_agencies_status
    ON public.recovery_agencies (org_id, verification_status);

CREATE INDEX idx_agent_credentials_agent
    ON public.recovery_agent_credentials (org_id, agent_user_id, verification_status);

CREATE INDEX idx_agent_credentials_expiry
    ON public.recovery_agent_credentials (org_id, expires_at)
    WHERE expires_at IS NOT NULL;

CREATE INDEX idx_agent_authorisations_agent
    ON public.agent_authorisations (org_id, agent_user_id, status);

CREATE INDEX idx_agent_authorisations_case
    ON public.agent_authorisations (org_id, case_id)
    WHERE case_id IS NOT NULL;

CREATE INDEX idx_borrower_notices_case
    ON public.borrower_notices (org_id, case_id, created_at DESC);

CREATE INDEX idx_borrower_notices_delivery
    ON public.borrower_notices (org_id, delivery_status, created_at DESC);

CREATE INDEX idx_consent_records_borrower
    ON public.consent_records (org_id, borrower_id, captured_at DESC);

CREATE INDEX idx_consent_records_case
    ON public.consent_records (org_id, case_id, captured_at DESC)
    WHERE case_id IS NOT NULL;

CREATE INDEX idx_grievance_tickets_status
    ON public.grievance_tickets (org_id, status, priority, received_at DESC);

CREATE INDEX idx_grievance_tickets_assignee
    ON public.grievance_tickets (org_id, assigned_to, status);

CREATE INDEX idx_privacy_requests_status
    ON public.privacy_requests (org_id, status, received_at DESC);

CREATE INDEX idx_privacy_requests_borrower
    ON public.privacy_requests (org_id, borrower_id, received_at DESC);

CREATE INDEX idx_data_retention_jobs_status
    ON public.data_retention_jobs (org_id, status, created_at DESC);

CREATE INDEX idx_vendor_register_risk
    ON public.vendor_register (org_id, risk_status, service_category);

CREATE INDEX idx_security_incidents_status
    ON public.security_incidents (org_id, status, severity, detected_at DESC);

CREATE INDEX idx_audit_logs_org_created
    ON public.audit_logs (org_id, created_at DESC);

CREATE INDEX idx_audit_logs_actor
    ON public.audit_logs (org_id, actor_user_id, created_at DESC);

CREATE INDEX idx_audit_logs_entity
    ON public.audit_logs (org_id, entity_type, entity_id, created_at DESC);

CREATE INDEX idx_audit_logs_case
    ON public.audit_logs (org_id, case_id, created_at DESC)
    WHERE case_id IS NOT NULL;


-- ============================================================
-- 17. Enable Row Level Security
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
