-- ============================================================================
-- PADE Idempotent Schema Sync, RLS Policies & Private 'evidence' Storage Bucket
-- Safe to re-run repeatedly in Supabase SQL Editor.
-- Does NOT drop or rename existing columns, and does NOT recreate existing tables.
-- Version: 1.0.0 | Author: Atharva Joshi
-- ============================================================================

-- 0. Backfill any auth.users missing from public.profiles (prevents FK failures)
INSERT INTO public.profiles (id, email, full_name, role)
SELECT
    u.id,
    u.email,
    COALESCE(NULLIF(trim(u.raw_user_meta_data->>'full_name'), ''), split_part(u.email, '@', 1)),
    'Regulatory Affairs Researcher'
FROM auth.users u
ON CONFLICT (id) DO NOTHING;

-- 1. Add missing columns idempotently (no drops, no renames, no table recreation)
ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS organization text;

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS created_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.profiles
    ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT now();

ALTER TABLE public.projects
    ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.projects
    ALTER COLUMN owner_id SET DEFAULT auth.uid();

ALTER TABLE public.evidence
    ADD COLUMN IF NOT EXISTS owner_id uuid REFERENCES auth.users(id) ON DELETE CASCADE;

ALTER TABLE public.evidence
    ALTER COLUMN owner_id SET DEFAULT auth.uid();

ALTER TABLE public.evidence
    ALTER COLUMN storage_bucket SET DEFAULT 'evidence';

-- Backfill evidence.owner_id for any legacy rows from parent project owner or uploader
UPDATE public.evidence e
SET owner_id = COALESCE(p.owner_id, e.uploaded_by)
FROM public.projects p
WHERE e.project_id = p.id
  AND e.owner_id IS NULL;

-- Helpful index for evidence RLS & owner filtering
CREATE INDEX IF NOT EXISTS idx_evidence_owner ON public.evidence(owner_id);

-- 2. Security-definer helper functions (avoid RLS recursion on profiles)
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT role = 'Administrator' FROM public.profiles WHERE id = auth.uid()),
        false
    );
$$;

CREATE OR REPLACE FUNCTION public.is_readonly_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT role = 'Read-only User' FROM public.profiles WHERE id = auth.uid()),
        false
    );
$$;

CREATE OR REPLACE FUNCTION public.owns_project(target_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.projects p
        WHERE p.id = target_project_id
          AND p.owner_id = auth.uid()
    );
$$;

-- 3. Enable Row Level Security on every existing table
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.projects ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.constituents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.criterion_scores ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.weight_configs ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.evidence ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.module_status ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.risks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.scenarios ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reports ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.audit_log ENABLE ROW LEVEL SECURITY;

-- If an optional public.project_versions table exists in an external DB, enable RLS on it too
DO $$
BEGIN
    IF to_regclass('public.project_versions') IS NOT NULL THEN
        EXECUTE 'ALTER TABLE public.project_versions ENABLE ROW LEVEL SECURITY';
    END IF;
END;
$$;

-- 4. Drop ALL existing RLS policies on all PADE public tables so no stale policies remain
DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT tablename, policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename IN (
              'profiles',
              'projects',
              'constituents',
              'criterion_scores',
              'weight_configs',
              'evidence',
              'module_status',
              'risks',
              'scenarios',
              'assessments',
              'reports',
              'audit_log',
              'project_versions'
          )
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I;', pol.policyname, pol.tablename);
    END LOOP;
END;
$$;

-- 5. Recreate strict owner + Administrator policies

-- 5a. profiles: read own or Admin; update own (cannot self-escalate role) or Admin
CREATE POLICY profiles_select_own_or_admin ON public.profiles
    FOR SELECT TO authenticated
    USING (id = auth.uid() OR public.is_admin());

CREATE POLICY profiles_update_own_or_admin ON public.profiles
    FOR UPDATE TO authenticated
    USING (id = auth.uid() OR public.is_admin())
    WITH CHECK (
        public.is_admin()
        OR (
            id = auth.uid()
            AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
        )
    );

-- 5b. projects: owner_id = auth.uid() (writable unless Read-only User) or Administrator
CREATE POLICY projects_select_owner_or_admin ON public.projects
    FOR SELECT TO authenticated
    USING (owner_id = auth.uid() OR public.is_admin());

CREATE POLICY projects_insert_owner_or_admin ON public.projects
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (owner_id = auth.uid() AND NOT public.is_readonly_user())
    );

CREATE POLICY projects_update_owner_or_admin ON public.projects
    FOR UPDATE TO authenticated
    USING (
        public.is_admin()
        OR (owner_id = auth.uid() AND NOT public.is_readonly_user())
    )
    WITH CHECK (
        public.is_admin()
        OR (owner_id = auth.uid() AND NOT public.is_readonly_user())
    );

CREATE POLICY projects_delete_owner_or_admin ON public.projects
    FOR DELETE TO authenticated
    USING (
        public.is_admin()
        OR (owner_id = auth.uid() AND NOT public.is_readonly_user())
    );

-- 5c. evidence: owner_id = auth.uid() AND parent project owned by auth.uid(), or Administrator
CREATE POLICY evidence_select_owner_or_admin ON public.evidence
    FOR SELECT TO authenticated
    USING (
        owner_id = auth.uid()
        OR public.owns_project(project_id)
        OR public.is_admin()
    );

CREATE POLICY evidence_insert_owner_or_admin ON public.evidence
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            owner_id = auth.uid()
            AND public.owns_project(project_id)
            AND NOT public.is_readonly_user()
        )
    );

CREATE POLICY evidence_update_owner_or_admin ON public.evidence
    FOR UPDATE TO authenticated
    USING (
        public.is_admin()
        OR (
            (owner_id = auth.uid() OR public.owns_project(project_id))
            AND NOT public.is_readonly_user()
        )
    )
    WITH CHECK (
        public.is_admin()
        OR (
            owner_id = auth.uid()
            AND public.owns_project(project_id)
            AND NOT public.is_readonly_user()
        )
    );

CREATE POLICY evidence_delete_owner_or_admin ON public.evidence
    FOR DELETE TO authenticated
    USING (
        public.is_admin()
        OR (
            (owner_id = auth.uid() OR public.owns_project(project_id))
            AND NOT public.is_readonly_user()
        )
    );

-- 5d. Child tables scoped through parent projects.owner_id = auth.uid() (or Administrator)
DO $$
DECLARE
    tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'constituents',
        'criterion_scores',
        'weight_configs',
        'module_status',
        'risks',
        'scenarios',
        'assessments',
        'reports'
    ]
    LOOP
        EXECUTE format(
            'CREATE POLICY %I_select_owner_or_admin ON public.%I FOR SELECT TO authenticated USING (public.owns_project(project_id) OR public.is_admin());',
            tbl, tbl
        );
        EXECUTE format(
            'CREATE POLICY %I_insert_owner_or_admin ON public.%I FOR INSERT TO authenticated WITH CHECK (public.is_admin() OR (public.owns_project(project_id) AND NOT public.is_readonly_user()));',
            tbl, tbl
        );
        EXECUTE format(
            'CREATE POLICY %I_update_owner_or_admin ON public.%I FOR UPDATE TO authenticated USING (public.is_admin() OR (public.owns_project(project_id) AND NOT public.is_readonly_user())) WITH CHECK (public.is_admin() OR (public.owns_project(project_id) AND NOT public.is_readonly_user()));',
            tbl, tbl
        );
        EXECUTE format(
            'CREATE POLICY %I_delete_owner_or_admin ON public.%I FOR DELETE TO authenticated USING (public.is_admin() OR (public.owns_project(project_id) AND NOT public.is_readonly_user()));',
            tbl, tbl
        );
    END LOOP;
END;
$$;

-- 5e. audit_log: append-only; users read/insert own entries (or via owned project), Administrators read all
CREATE POLICY audit_log_select_owner_or_admin ON public.audit_log
    FOR SELECT TO authenticated
    USING (
        actor_id = auth.uid()
        OR (project_id IS NOT NULL AND public.owns_project(project_id))
        OR public.is_admin()
    );

CREATE POLICY audit_log_insert_owner_or_admin ON public.audit_log
    FOR INSERT TO authenticated
    WITH CHECK (
        public.is_admin()
        OR (
            actor_id = auth.uid()
            AND (project_id IS NULL OR public.owns_project(project_id))
            AND NOT public.is_readonly_user()
        )
    );

-- 6. Private Storage Bucket: 'evidence'
-- Path convention: {auth.uid()}/{project_id}/{module_code}/{evidence_code}_{filename}
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('evidence', 'evidence', false, 26214400, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- Drop old PADE/evidence storage policies idempotently
DROP POLICY IF EXISTS pade_evidence_select ON storage.objects;
DROP POLICY IF EXISTS pade_evidence_insert ON storage.objects;
DROP POLICY IF EXISTS pade_evidence_update ON storage.objects;
DROP POLICY IF EXISTS pade_evidence_delete ON storage.objects;
DROP POLICY IF EXISTS evidence_storage_select ON storage.objects;
DROP POLICY IF EXISTS evidence_storage_insert ON storage.objects;
DROP POLICY IF EXISTS evidence_storage_update ON storage.objects;
DROP POLICY IF EXISTS evidence_storage_delete ON storage.objects;

CREATE POLICY evidence_storage_select ON storage.objects
    FOR SELECT TO authenticated
    USING (
        bucket_id = 'evidence'
        AND (
            (storage.foldername(name))[1] = auth.uid()::text
            OR public.is_admin()
        )
    );

CREATE POLICY evidence_storage_insert ON storage.objects
    FOR INSERT TO authenticated
    WITH CHECK (
        bucket_id = 'evidence'
        AND (
            ((storage.foldername(name))[1] = auth.uid()::text AND NOT public.is_readonly_user())
            OR public.is_admin()
        )
    );

CREATE POLICY evidence_storage_update ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        bucket_id = 'evidence'
        AND (
            ((storage.foldername(name))[1] = auth.uid()::text AND NOT public.is_readonly_user())
            OR public.is_admin()
        )
    )
    WITH CHECK (
        bucket_id = 'evidence'
        AND (
            ((storage.foldername(name))[1] = auth.uid()::text AND NOT public.is_readonly_user())
            OR public.is_admin()
        )
    );

CREATE POLICY evidence_storage_delete ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'evidence'
        AND (
            ((storage.foldername(name))[1] = auth.uid()::text AND NOT public.is_readonly_user())
            OR public.is_admin()
        )
    );
