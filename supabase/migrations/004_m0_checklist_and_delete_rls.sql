-- ============================================================================
-- PADE Migration 004: Module M0 15-Item Checklist Migration & Evidence Delete RLS
-- Safe to run repeatedly (idempotent). Preserves all existing evidence rows.
-- Version: 1.0.0 | Author: Atharva Joshi
-- ============================================================================

-- 1. Map legacy M0-1 / M0-2 / M0-3 checklist keys to new M0 keys (0.1, 0.4, 0.8)
--    Any unrecognized legacy M0-* key becomes NULL (Supplemental M0 upload).
UPDATE public.evidence
SET checklist_item_key = CASE checklist_item_key
    WHEN 'M0-1' THEN '0.1'
    WHEN 'M0-2' THEN '0.4'
    WHEN 'M0-3' THEN '0.8'
    ELSE NULL
END,
updated_at = now()
WHERE module_code = 'M0'
  AND checklist_item_key IS NOT NULL
  AND checklist_item_key NOT IN (
      '0.1', '0.2', '0.3', '0.4', '0.5',
      '0.6', '0.7', '0.8', '0.9', '0.10',
      '0.11', '0.12', '0.13', '0.14', '0.15'
  );

-- 2. Security-definer helper functions for ownership, delete, and review permissions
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

CREATE OR REPLACE FUNCTION public.can_delete_own_evidence()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT role IN ('Administrator', 'Regulatory Affairs Researcher')
         FROM public.profiles WHERE id = auth.uid()),
        false
    );
$$;

CREATE OR REPLACE FUNCTION public.can_review_evidence()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (SELECT role IN ('Administrator', 'Scientific Reviewer', 'Quality Assurance Reviewer')
         FROM public.profiles WHERE id = auth.uid()),
        false
    );
$$;

-- 3. Enable RLS & replace public.evidence policies so owners/admins can delete,
--    reviewers can update status but NOT delete, and Read-only Users can only read.
ALTER TABLE public.evidence ENABLE ROW LEVEL SECURITY;

DO $$
DECLARE
    pol record;
BEGIN
    FOR pol IN
        SELECT policyname
        FROM pg_policies
        WHERE schemaname = 'public'
          AND tablename = 'evidence'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.evidence;', pol.policyname);
    END LOOP;
END;
$$;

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
            AND public.can_delete_own_evidence()
        )
    );

CREATE POLICY evidence_update_owner_reviewer_or_admin ON public.evidence
    FOR UPDATE TO authenticated
    USING (
        public.is_admin()
        OR (
            (owner_id = auth.uid() OR public.owns_project(project_id))
            AND (public.can_delete_own_evidence() OR public.can_review_evidence())
        )
    )
    WITH CHECK (
        public.is_admin()
        OR (
            (owner_id = auth.uid() OR public.owns_project(project_id))
            AND (public.can_delete_own_evidence() OR public.can_review_evidence())
        )
    );

CREATE POLICY evidence_delete_owner_or_admin ON public.evidence
    FOR DELETE TO authenticated
    USING (
        public.is_admin()
        OR (
            (owner_id = auth.uid() OR public.owns_project(project_id))
            AND public.can_delete_own_evidence()
        )
    );

-- 4. Private Storage Bucket 'evidence' (10 MB PDF limit) & owner/admin DELETE policies
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('evidence', 'evidence', false, 10485760, ARRAY['application/pdf'])
ON CONFLICT (id) DO UPDATE SET
    public = false,
    file_size_limit = 10485760,
    allowed_mime_types = ARRAY['application/pdf'];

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
            ((storage.foldername(name))[1] = auth.uid()::text AND public.can_delete_own_evidence())
            OR public.is_admin()
        )
    );

CREATE POLICY evidence_storage_update ON storage.objects
    FOR UPDATE TO authenticated
    USING (
        bucket_id = 'evidence'
        AND (
            ((storage.foldername(name))[1] = auth.uid()::text AND public.can_delete_own_evidence())
            OR public.is_admin()
        )
    )
    WITH CHECK (
        bucket_id = 'evidence'
        AND (
            ((storage.foldername(name))[1] = auth.uid()::text AND public.can_delete_own_evidence())
            OR public.is_admin()
        )
    );

CREATE POLICY evidence_storage_delete ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'evidence'
        AND (
            ((storage.foldername(name))[1] = auth.uid()::text AND public.can_delete_own_evidence())
            OR public.is_admin()
        )
    );
