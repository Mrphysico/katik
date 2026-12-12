-- ============================================================================
-- PADE Initial Supabase Postgres Schema (12 Core Tables)
-- Version: 1.0.0 | Framework: PA-ITD | Author: Atharva Joshi
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- Custom Enum Types
DO $$ BEGIN
    CREATE TYPE public.user_role AS ENUM (
        'administrator',
        'regulatory_affairs_researcher',
        'scientific_reviewer',
        'quality_assurance_reviewer',
        'read_only_user'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.project_status AS ENUM (
        'Draft',
        'In Progress',
        'Under Review',
        'Reviewed',
        'Approved',
        'Archived'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.approval_status AS ENUM (
        'Default',
        'Draft',
        'Pending Approval',
        'Pending Review',
        'Approved',
        'Requires Revision',
        'Rejected'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

DO $$ BEGIN
    CREATE TYPE public.evidence_status AS ENUM (
        'Not uploaded',
        'Uploaded',
        'Under review',
        'Accepted',
        'Rejected',
        'Requires revision',
        'Superseded'
    );
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- 1. PROFILES
CREATE TABLE IF NOT EXISTS public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    email text UNIQUE NOT NULL,
    full_name text,
    role public.user_role NOT NULL DEFAULT 'regulatory_affairs_researcher',
    organization text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 2. PROJECTS
CREATE TABLE IF NOT EXISTS public.projects (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
    product_name text NOT NULL,
    internal_product_id text,
    product_description text,
    product_category text,
    intended_use text NOT NULL,
    route_of_administration text,
    dosage_form text,
    site_of_action text,
    development_stage text,
    target_jurisdictions text[] NOT NULL DEFAULT '{}',
    product_version text DEFAULT '1.0',
    software_version text NOT NULL DEFAULT '1.0.0',
    status public.project_status NOT NULL DEFAULT 'Draft',
    active_weight_config_id uuid,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now()
);

-- 3. CONSTITUENTS
CREATE TABLE IF NOT EXISTS public.constituents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    sort_order int NOT NULL DEFAULT 0,
    constituent_code text NOT NULL,
    constituent_type text NOT NULL,
    constituent_name text NOT NULL,
    intended_function text,
    mechanism_of_action text,
    therapeutic_contribution text,
    role_type text CHECK (role_type IN ('Primary', 'Secondary')),
    quality_attributes text,
    supporting_evidence text,
    regulatory_ref text,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (project_id, constituent_code)
);

-- 4. WEIGHT_CONFIGS
CREATE TABLE IF NOT EXISTS public.weight_configs (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    is_default boolean NOT NULL DEFAULT false,
    weights jsonb NOT NULL,
    normalized_pmoa_weights jsonb NOT NULL,
    reason text NOT NULL,
    modified_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    approved_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    approval_status public.approval_status NOT NULL DEFAULT 'Default',
    created_at timestamptz NOT NULL DEFAULT now(),
    approved_at timestamptz
);

-- 5. RISKS (declared before evidence so evidence can FK to risks)
CREATE TABLE IF NOT EXISTS public.risks (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    risk_code text NOT NULL,
    title text NOT NULL,
    description text,
    severity text NOT NULL CHECK (severity IN ('Low', 'Medium', 'High', 'Critical')),
    probability text NOT NULL CHECK (probability IN ('Low', 'Medium', 'High')),
    mitigation text,
    source_type text NOT NULL DEFAULT 'manual' CHECK (source_type IN ('assessment', 'evidence', 'manual')),
    linked_module text,
    status text NOT NULL DEFAULT 'Open' CHECK (status IN ('Open', 'Mitigated', 'Closed')),
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (project_id, risk_code)
);

-- 6. EVIDENCE
CREATE TABLE IF NOT EXISTS public.evidence (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    evidence_code text NOT NULL,
    module_code text NOT NULL CHECK (module_code IN ('M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6')),
    checklist_item_key text,
    document_title text NOT NULL,
    document_type text NOT NULL,
    evidence_classification text NOT NULL,
    version text NOT NULL DEFAULT '1.0',
    document_date date,
    source text,
    author text,
    reviewer text,
    status public.evidence_status NOT NULL DEFAULT 'Not uploaded',
    storage_bucket text DEFAULT 'pade-evidence',
    file_path text,
    file_name text,
    file_size bigint,
    file_hash_sha256 text,
    citation_reference text,
    linked_criterion text,
    linked_quality_attribute text,
    linked_risk_id uuid REFERENCES public.risks(id) ON DELETE SET NULL,
    linked_risk_ref text,
    linked_conclusion text,
    uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (project_id, evidence_code)
);

-- 7. CRITERION_SCORES
CREATE TABLE IF NOT EXISTS public.criterion_scores (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    constituent_id uuid NOT NULL REFERENCES public.constituents(id) ON DELETE CASCADE,
    criterion_code text NOT NULL CHECK (criterion_code IN ('C1', 'C2', 'C3', 'C4', 'C5')),
    score smallint CHECK (score IS NULL OR (score BETWEEN 0 AND 5)),
    is_assessed boolean NOT NULL DEFAULT false,
    scientific_justification text,
    supporting_evidence_id uuid REFERENCES public.evidence(id) ON DELETE SET NULL,
    supporting_doc_name text,
    reference_number text,
    page_number text,
    evidence_date date,
    reviewer_name text,
    reviewer_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    confidence_level text CHECK (confidence_level IS NULL OR confidence_level IN ('Low', 'Medium', 'High')),
    updated_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (constituent_id, criterion_code)
);

-- 8. MODULE_STATUS
CREATE TABLE IF NOT EXISTS public.module_status (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    module_code text NOT NULL CHECK (module_code IN ('M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6')),
    checklist_state jsonb NOT NULL DEFAULT '{}'::jsonb,
    completed_count int NOT NULL DEFAULT 0,
    pending_count int NOT NULL DEFAULT 0,
    rejected_count int NOT NULL DEFAULT 0,
    missing_count int NOT NULL DEFAULT 0,
    completeness_pct numeric(5,2) NOT NULL DEFAULT 0,
    scientific_justification text,
    reviewer_comments text,
    approval_status public.approval_status NOT NULL DEFAULT 'Draft',
    reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    last_modified_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (project_id, module_code)
);

-- 9. SCENARIOS
CREATE TABLE IF NOT EXISTS public.scenarios (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    scenario_type text NOT NULL CHECK (scenario_type IN ('baseline', 'evidence_gap', 'regulatory_change')),
    name text NOT NULL,
    initial_assumptions jsonb NOT NULL,
    modified_parameters jsonb NOT NULL,
    simulation_method text NOT NULL,
    input_data jsonb NOT NULL,
    results jsonb NOT NULL,
    limitations text NOT NULL,
    methodology_version text NOT NULL DEFAULT '1.0',
    executed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- 10. ASSESSMENTS
CREATE TABLE IF NOT EXISTS public.assessments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    assessment_code text NOT NULL,
    methodology_version text NOT NULL DEFAULT '1.0',
    software_version text NOT NULL DEFAULT '1.0.0',
    status text NOT NULL DEFAULT 'Draft' CHECK (status IN ('Draft', 'Reviewed', 'Approved')),
    computed_results jsonb NOT NULL,
    snapshot_state jsonb NOT NULL,
    reviewer_comments text,
    created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    reviewed_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    created_at timestamptz NOT NULL DEFAULT now(),
    UNIQUE (project_id, assessment_code)
);

-- 11. REPORTS
CREATE TABLE IF NOT EXISTS public.reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid NOT NULL REFERENCES public.projects(id) ON DELETE CASCADE,
    assessment_id uuid REFERENCES public.assessments(id) ON DELETE SET NULL,
    report_code text UNIQUE NOT NULL,
    report_type text NOT NULL CHECK (report_type IN ('full_assessment', 'evidence_traceability')),
    methodology_version text NOT NULL DEFAULT '1.0',
    software_version text NOT NULL DEFAULT '1.0.0',
    document_revision text NOT NULL DEFAULT '1.0',
    sha256_hash text NOT NULL,
    file_path text,
    generated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    generated_at timestamptz NOT NULL DEFAULT now()
);

-- 12. AUDIT_LOG (Append-Only)
CREATE TABLE IF NOT EXISTS public.audit_log (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    project_id uuid REFERENCES public.projects(id) ON DELETE CASCADE,
    actor_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
    actor_role text,
    action text NOT NULL,
    entity_table text NOT NULL,
    entity_id uuid,
    details jsonb,
    created_at timestamptz NOT NULL DEFAULT now()
);

-- Indexes
CREATE INDEX IF NOT EXISTS idx_projects_owner ON public.projects(owner_id);
CREATE INDEX IF NOT EXISTS idx_evidence_project_module ON public.evidence(project_id, module_code);
CREATE INDEX IF NOT EXISTS idx_module_status_project ON public.module_status(project_id);
CREATE INDEX IF NOT EXISTS idx_assessments_project ON public.assessments(project_id);
CREATE INDEX IF NOT EXISTS idx_audit_log_project ON public.audit_log(project_id, created_at DESC);

-- Triggers for updated_at & automatic profile provisioning
CREATE OR REPLACE FUNCTION public.touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

DO $$
DECLARE
    tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['profiles', 'projects', 'constituents', 'criterion_scores', 'evidence', 'risks']
    LOOP
        EXECUTE format('DROP TRIGGER IF EXISTS trg_touch_%I ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE TRIGGER trg_touch_%I BEFORE UPDATE ON public.%I FOR EACH ROW EXECUTE FUNCTION public.touch_updated_at();', tbl, tbl);
    END LOOP;
END;
$$;

CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
    INSERT INTO public.profiles (id, email, full_name, role)
    VALUES (
        NEW.id,
        NEW.email,
        COALESCE(NEW.raw_user_meta_data->>'full_name', split_part(NEW.email, '@', 1)),
        'regulatory_affairs_researcher'
    )
    ON CONFLICT (id) DO NOTHING;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created ON auth.users;
CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();

CREATE OR REPLACE FUNCTION public.prevent_role_self_escalation()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
    caller_role public.user_role;
BEGIN
    IF NEW.role IS DISTINCT FROM OLD.role THEN
        SELECT role INTO caller_role FROM public.profiles WHERE id = auth.uid();
        IF caller_role IS DISTINCT FROM 'administrator' THEN
            RAISE EXCEPTION 'Only administrators may alter user roles.';
        END IF;
    END IF;
    RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_prevent_role_escalation ON public.profiles;
CREATE TRIGGER trg_prevent_role_escalation
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW EXECUTE FUNCTION public.prevent_role_self_escalation();
