
-- RecoverIQ
-- Migration 001: Organisation, identity and access foundation
-- Access policies will be introduced in a later migration.
-- RLS is enabled now so tables are not accidentally exposed.

-- 1. Organisations
CREATE TABLE public.organisations (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    name TEXT NOT NULL,
    legal_name TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'SUSPENDED', 'CLOSED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 2. User profiles
-- The profile ID is the same as the Supabase Auth user ID.
CREATE TABLE public.profiles (
    id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
    full_name TEXT NOT NULL,
    display_name TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- 3. Organisation memberships and roles
CREATE TABLE public.org_members (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
    user_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    role TEXT NOT NULL
        CHECK (role IN ('AGENT', 'L2_MANAGER', 'L1_MANAGER', 'EXECUTIVE')),
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'INACTIVE', 'SUSPENDED')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_org_member UNIQUE (org_id, user_id),
    CONSTRAINT unique_org_member_reference UNIQUE (org_id, user_id, id)
);

-- 4. Organisation branches
CREATE TABLE public.branches (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL REFERENCES public.organisations(id) ON DELETE RESTRICT,
    branch_code TEXT NOT NULL,
    name TEXT NOT NULL,
    city TEXT,
    state TEXT,
    pin_code TEXT,
    status TEXT NOT NULL DEFAULT 'ACTIVE'
        CHECK (status IN ('ACTIVE', 'INACTIVE')),
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT unique_branch_code_per_org UNIQUE (org_id, branch_code),
    CONSTRAINT unique_branch_org_reference UNIQUE (org_id, id)
);

-- 5. Explicit branch access grants
-- Supports L2 managers who are assigned multiple branches.
CREATE TABLE public.data_access_grants (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    org_id UUID NOT NULL,
    user_id UUID NOT NULL,
    org_member_id UUID NOT NULL,
    branch_id UUID NOT NULL,
    granted_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
    revoked_at TIMESTAMPTZ,
    created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

    CONSTRAINT fk_grant_org_member
        FOREIGN KEY (org_id, user_id, org_member_id)
        REFERENCES public.org_members (org_id, user_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT fk_grant_branch
        FOREIGN KEY (org_id, branch_id)
        REFERENCES public.branches (org_id, id)
        ON DELETE RESTRICT,

    CONSTRAINT valid_grant_period
        CHECK (revoked_at IS NULL OR revoked_at >= granted_at)
);

CREATE UNIQUE INDEX unique_active_branch_grant
    ON public.data_access_grants (org_id, user_id, branch_id)
    WHERE revoked_at IS NULL;

-- 6. Indexes for common organisation and access lookups
CREATE INDEX idx_org_members_user
    ON public.org_members (user_id);

CREATE INDEX idx_org_members_org_role
    ON public.org_members (org_id, role);

CREATE INDEX idx_branches_org
    ON public.branches (org_id);

CREATE INDEX idx_data_access_grants_user
    ON public.data_access_grants (org_id, user_id)
    WHERE revoked_at IS NULL;

CREATE INDEX idx_data_access_grants_branch
    ON public.data_access_grants (org_id, branch_id)
    WHERE revoked_at IS NULL;

-- 7. Enable Row Level Security on every table
ALTER TABLE public.organisations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.org_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.branches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.data_access_grants ENABLE ROW LEVEL SECURITY;

-- No permissive policies are created in this migration.
-- Access remains denied to ordinary API roles until policies are added.
