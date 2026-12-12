-- ============================================================================
-- PADE Migration 009: M6 25-Item Grouped Lifecycle & Postmarket Migration
-- Safe to re-run repeatedly in Supabase SQL Editor.
-- Preserves ALL existing user data (no rows deleted).
-- ============================================================================

BEGIN;

-- 1. Map legacy M6 checklist keys (M6-1..M6-3) onto new M6 steps (6.1..6.25).
--    M6-1 -> 6.13 (Postmarketing Safety Surveillance)
--    M6-2 -> 6.2  (Post-Approval Change Management)
--    M6-3 -> 6.21 (Digital Regulatory Surveillance)
UPDATE public.evidence
SET
    checklist_item_key = CASE checklist_item_key
        WHEN 'M6-1' THEN '6.13'
        WHEN 'M6-2' THEN '6.2'
        WHEN 'M6-3' THEN '6.21'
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
WHERE module_code = 'M6'
  AND checklist_item_key IN ('M6-1', 'M6-2', 'M6-3');

-- 2. Move any other unrecognized legacy M6 checklist keys to Supplemental
--    (checklist_item_key = NULL) so existing user rows remain visible without loss.
UPDATE public.evidence
SET
    citation_reference = CASE
        WHEN COALESCE(citation_reference, '') LIKE '%Legacy M6 key (' || checklist_item_key || ') marked Supplemental%'
            THEN citation_reference
        WHEN NULLIF(TRIM(citation_reference), '') IS NULL
            THEN 'Legacy M6 key (' || checklist_item_key || ') marked Supplemental'
        ELSE citation_reference || ' | Legacy M6 key (' || checklist_item_key || ') marked Supplemental'
    END,
    checklist_item_key = NULL,
    updated_at = now()
WHERE module_code = 'M6'
  AND checklist_item_key IS NOT NULL
  AND checklist_item_key <> ''
  AND checklist_item_key NOT IN (
      '6.1', '6.2', '6.3', '6.4', '6.5',
      '6.6', '6.7', '6.8', '6.9', '6.10',
      '6.11', '6.12', '6.13', '6.14', '6.15',
      '6.16', '6.17', '6.18', '6.19', '6.20',
      '6.21', '6.22', '6.23', '6.24', '6.25'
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
