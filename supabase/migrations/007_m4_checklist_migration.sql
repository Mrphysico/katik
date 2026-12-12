-- ============================================================================
-- PADE Migration 007: M4 20-Item Grouped Nonclinical Checklist Migration
-- Safe to re-run repeatedly in Supabase SQL Editor.
-- Preserves ALL existing user data (no rows deleted).
-- ============================================================================

BEGIN;

-- 1. Map legacy M4 checklist keys (M4-1..M4-3) onto new M4 steps (4.1..4.20).
--    M4-1 -> 4.3  (Pharmacology Studies)
--    M4-2 -> 4.7  (General Toxicology)
--    M4-3 -> 4.13 (Device Biocompatibility)
UPDATE public.evidence
SET
    checklist_item_key = CASE checklist_item_key
        WHEN 'M4-1' THEN '4.3'
        WHEN 'M4-2' THEN '4.7'
        WHEN 'M4-3' THEN '4.13'
        ELSE checklist_item_key
    END,
    citation_reference = CASE
        WHEN COALESCE(citation_reference, '') LIKE '%[Migrated from legacy key ' || checklist_item_key || ']%'
            THEN citation_reference
        WHEN NULLIF(TRIM(citation_reference), '') IS NULL
            THEN '[Migrated from legacy key ' || checklist_item_key || ']'
        ELSE citation_reference || ' | [Migrated from legacy key ' || checklist_item_key || ']'
    END,
    updated_at = now()
WHERE module_code = 'M4'
  AND checklist_item_key IN ('M4-1', 'M4-2', 'M4-3');

-- 2. Move any other unrecognized legacy M4 checklist keys to Supplemental
--    (checklist_item_key = NULL) so existing user rows remain visible without loss.
UPDATE public.evidence
SET
    citation_reference = CASE
        WHEN COALESCE(citation_reference, '') LIKE '%Legacy M4 key (' || checklist_item_key || ') marked Supplemental%'
            THEN citation_reference
        WHEN NULLIF(TRIM(citation_reference), '') IS NULL
            THEN 'Legacy M4 key (' || checklist_item_key || ') marked Supplemental'
        ELSE citation_reference || ' | Legacy M4 key (' || checklist_item_key || ') marked Supplemental'
    END,
    checklist_item_key = NULL,
    updated_at = now()
WHERE module_code = 'M4'
  AND checklist_item_key IS NOT NULL
  AND checklist_item_key <> ''
  AND checklist_item_key NOT IN (
      '4.1', '4.2', '4.3', '4.4', '4.5',
      '4.6', '4.7', '4.8', '4.9', '4.10',
      '4.11', '4.12', '4.13', '4.14', '4.15',
      '4.16', '4.17', '4.18', '4.19', '4.20'
  );

-- 3. Idempotent RLS helpers for shared M0–M6 evidence delete permissions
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

CREATE OR REPLACE FUNCTION public.can_delete_evidence()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT COALESCE(
        (
            SELECT role IN ('Administrator', 'Regulatory Affairs Researcher')
            FROM public.profiles
            WHERE id = auth.uid()
        ),
        false
    );
$$;

-- 4. Ensure public.evidence DELETE policy permits Administrators and Researcher owners only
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
          AND cmd = 'DELETE'
    LOOP
        EXECUTE format('DROP POLICY IF EXISTS %I ON public.evidence;', pol.policyname);
    END LOOP;
END;
$$;

CREATE POLICY evidence_delete_owner_or_admin ON public.evidence
    FOR DELETE TO authenticated
    USING (
        public.is_admin()
        OR (
            (owner_id = auth.uid() OR public.owns_project(project_id))
            AND public.can_delete_evidence()
        )
    );

-- 5. Ensure storage.objects DELETE policy on bucket 'evidence' matches owner/admin rule
DROP POLICY IF EXISTS pade_evidence_delete ON storage.objects;
DROP POLICY IF EXISTS evidence_storage_delete ON storage.objects;

CREATE POLICY evidence_storage_delete ON storage.objects
    FOR DELETE TO authenticated
    USING (
        bucket_id = 'evidence'
        AND (
            public.is_admin()
            OR (
                (storage.foldername(name))[1] = auth.uid()::text
                AND public.can_delete_evidence()
            )
        )
    );

COMMIT;
