-- ============================================================================
-- PADE Row-Level Security (RLS) & Private Storage Bucket Policies
-- Version: 1.0.0 | Author: Atharva Joshi
-- ============================================================================

-- Role & Project Access Helper Functions
CREATE OR REPLACE FUNCTION public.current_user_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT role FROM public.profiles WHERE id = auth.uid();
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE((SELECT role = 'Administrator' FROM public.profiles WHERE id = auth.uid()), false);
$$;

CREATE OR REPLACE FUNCTION public.is_reviewer_or_admin()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE((
        SELECT role IN ('Administrator', 'Scientific Reviewer', 'Quality Assurance Reviewer')
        FROM public.profiles WHERE id = auth.uid()
    ), false);
$$;

CREATE OR REPLACE FUNCTION public.can_write_project(target_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.projects p
        JOIN public.profiles pr ON pr.id = auth.uid()
        WHERE p.id = target_project_id
          AND (
              pr.role = 'Administrator'
              OR (p.owner_id = auth.uid() AND pr.role <> 'Read-only User')
          )
    );
$$;

CREATE OR REPLACE FUNCTION public.can_read_project(target_project_id uuid)
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.projects p
        JOIN public.profiles pr ON pr.id = auth.uid()
        WHERE p.id = target_project_id
          AND (
              p.owner_id = auth.uid()
              OR pr.role IN ('Administrator', 'Scientific Reviewer', 'Quality Assurance Reviewer', 'Read-only User')
          )
    );
$$;

-- Enable RLS across all 12 tables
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

-- Profiles policies
DROP POLICY IF EXISTS profiles_select_self_or_admin ON public.profiles;
CREATE POLICY profiles_select_self_or_admin ON public.profiles
    FOR SELECT USING (id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS profiles_update_self_or_admin ON public.profiles;
CREATE POLICY profiles_update_self_or_admin ON public.profiles
    FOR UPDATE USING (id = auth.uid() OR public.is_admin())
    WITH CHECK (
        public.is_admin()
        OR (
            id = auth.uid()
            AND role = (SELECT p.role FROM public.profiles p WHERE p.id = auth.uid())
        )
    );

-- Projects policies
DROP POLICY IF EXISTS projects_select_policy ON public.projects;
CREATE POLICY projects_select_policy ON public.projects
    FOR SELECT USING (public.can_read_project(id));

DROP POLICY IF EXISTS projects_insert_policy ON public.projects;
CREATE POLICY projects_insert_policy ON public.projects
    FOR INSERT WITH CHECK (
        owner_id = auth.uid()
        AND public.current_user_role() IN ('Administrator', 'Regulatory Affairs Researcher')
    );

DROP POLICY IF EXISTS projects_update_policy ON public.projects;
CREATE POLICY projects_update_policy ON public.projects
    FOR UPDATE USING (public.can_write_project(id) OR public.is_reviewer_or_admin())
    WITH CHECK (public.can_write_project(id) OR public.is_reviewer_or_admin());

DROP POLICY IF EXISTS projects_delete_policy ON public.projects;
CREATE POLICY projects_delete_policy ON public.projects
    FOR DELETE USING (public.can_write_project(id));

-- Project-scoped child tables (constituents, criterion_scores, weight_configs, risks, scenarios, assessments, reports)
DO $$
DECLARE
    tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY[
        'constituents', 'criterion_scores', 'weight_configs',
        'risks', 'scenarios', 'assessments', 'reports'
    ]
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I_select ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY %I_select ON public.%I FOR SELECT USING (public.can_read_project(project_id));', tbl, tbl);

        EXECUTE format('DROP POLICY IF EXISTS %I_insert ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY %I_insert ON public.%I FOR INSERT WITH CHECK (public.can_write_project(project_id));', tbl, tbl);

        EXECUTE format('DROP POLICY IF EXISTS %I_update ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY %I_update ON public.%I FOR UPDATE USING (public.can_write_project(project_id) OR public.is_reviewer_or_admin()) WITH CHECK (public.can_write_project(project_id) OR public.is_reviewer_or_admin());', tbl, tbl);

        EXECUTE format('DROP POLICY IF EXISTS %I_delete ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY %I_delete ON public.%I FOR DELETE USING (public.can_write_project(project_id));', tbl, tbl);
    END LOOP;
END;
$$;

-- Evidence & Module Status (writers can upload/edit, reviewers can update status/comments)
DO $$
DECLARE
    tbl text;
BEGIN
    FOREACH tbl IN ARRAY ARRAY['evidence', 'module_status']
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I_select ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY %I_select ON public.%I FOR SELECT USING (public.can_read_project(project_id));', tbl, tbl);

        EXECUTE format('DROP POLICY IF EXISTS %I_insert ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY %I_insert ON public.%I FOR INSERT WITH CHECK (public.can_write_project(project_id));', tbl, tbl);

        EXECUTE format('DROP POLICY IF EXISTS %I_update ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY %I_update ON public.%I FOR UPDATE USING (public.can_write_project(project_id) OR public.is_reviewer_or_admin()) WITH CHECK (public.can_write_project(project_id) OR public.is_reviewer_or_admin());', tbl, tbl);

        EXECUTE format('DROP POLICY IF EXISTS %I_delete ON public.%I;', tbl, tbl);
        EXECUTE format('CREATE POLICY %I_delete ON public.%I FOR DELETE USING (public.can_write_project(project_id));', tbl, tbl);
    END LOOP;
END;
$$;

-- Audit Log (append-only: read & insert only; no update/delete policies)
DROP POLICY IF EXISTS audit_log_select ON public.audit_log;
CREATE POLICY audit_log_select ON public.audit_log
    FOR SELECT USING (
        project_id IS NULL AND actor_id = auth.uid()
        OR (project_id IS NOT NULL AND public.can_read_project(project_id))
    );

DROP POLICY IF EXISTS audit_log_insert ON public.audit_log;
CREATE POLICY audit_log_insert ON public.audit_log
    FOR INSERT WITH CHECK (actor_id = auth.uid());

-- ============================================================================
-- Private Storage Bucket: pade-evidence
-- Path convention: {project_id}/{module_code}/{evidence_code}_{filename}
-- ============================================================================
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('pade-evidence', 'pade-evidence', false, 26214400, ARRAY['application/pdf'])
ON CONFLICT (id) DO NOTHING;

DROP POLICY IF EXISTS pade_evidence_select ON storage.objects;
CREATE POLICY pade_evidence_select ON storage.objects
    FOR SELECT USING (
        bucket_id = 'pade-evidence'
        AND auth.role() = 'authenticated'
        AND public.can_read_project((storage.foldername(name))[1]::uuid)
    );

DROP POLICY IF EXISTS pade_evidence_insert ON storage.objects;
CREATE POLICY pade_evidence_insert ON storage.objects
    FOR INSERT WITH CHECK (
        bucket_id = 'pade-evidence'
        AND auth.role() = 'authenticated'
        AND public.can_write_project((storage.foldername(name))[1]::uuid)
    );

DROP POLICY IF EXISTS pade_evidence_update ON storage.objects;
CREATE POLICY pade_evidence_update ON storage.objects
    FOR UPDATE USING (
        bucket_id = 'pade-evidence'
        AND auth.role() = 'authenticated'
        AND (
            public.can_write_project((storage.foldername(name))[1]::uuid)
            OR public.is_reviewer_or_admin()
        )
    );

DROP POLICY IF EXISTS pade_evidence_delete ON storage.objects;
CREATE POLICY pade_evidence_delete ON storage.objects
    FOR DELETE USING (
        bucket_id = 'pade-evidence'
        AND auth.role() = 'authenticated'
        AND public.can_write_project((storage.foldername(name))[1]::uuid)
    );
