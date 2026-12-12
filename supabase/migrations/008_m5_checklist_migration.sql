-- ============================================================================
-- PADE Migration 008: M5 23-Item Grouped Clinical Checklist Migration
-- Safe to re-run repeatedly in Supabase SQL Editor.
-- Preserves ALL existing user data (no rows deleted).
-- ============================================================================

BEGIN;

-- 1. Map legacy M5 checklist keys (M5-1..M5-3) onto new M5 steps (5.1..5.23).
--    M5-1 -> 5.3  (Clinical Protocol)
--    M5-2 -> 5.9  (Efficacy Endpoints)
--    M5-3 -> 5.15 (Clinical Safety Assessment)
UPDATE public.evidence
SET
    checklist_item_key = CASE checklist_item_key
        WHEN 'M5-1' THEN '5.3'
        WHEN 'M5-2' THEN '5.9'
        WHEN 'M5-3' THEN '5.15'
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
WHERE module_code = 'M5'
  AND checklist_item_key IN ('M5-1', 'M5-2', 'M5-3');

-- 2. Move any other unrecognized legacy M5 checklist keys to Supplemental
--    (checklist_item_key = NULL) so existing user rows remain visible without loss.
UPDATE public.evidence
SET
    citation_reference = CASE
        WHEN COALESCE(citation_reference, '') LIKE '%Legacy M5 key (' || checklist_item_key || ') marked Supplemental%'
            THEN citation_reference
        WHEN NULLIF(TRIM(citation_reference), '') IS NULL
            THEN 'Legacy M5 key (' || checklist_item_key || ') marked Supplemental'
        ELSE citation_reference || ' | Legacy M5 key (' || checklist_item_key || ') marked Supplemental'
    END,
    checklist_item_key = NULL,
    updated_at = now()
WHERE module_code = 'M5'
  AND checklist_item_key IS NOT NULL
  AND checklist_item_key <> ''
  AND checklist_item_key NOT IN (
      '5.1', '5.2', '5.3', '5.4', '5.5',
      '5.6', '5.7', '5.8', '5.9', '5.10',
      '5.11', '5.12', '5.13', '5.14', '5.15',
      '5.16', '5.17', '5.18', '5.19', '5.20',
      '5.21', '5.22', '5.23'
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
