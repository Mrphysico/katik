-- ============================================================================
-- PADE Migration 006: M2 17-Item Grouped Checklist Migration & Delete RLS
-- Safe to re-run repeatedly in Supabase SQL Editor.
-- Preserves ALL existing user data (no rows deleted).
-- ============================================================================

BEGIN;

-- 1. Map legacy M2 checklist keys (M2-1..M2-2) onto new M2 steps (2.1..2.17).
--    M2-1 -> 2.14 (Integrated Benefit–Risk Summary)
--    M2-2 -> 2.15 (Integrated Risk Summary)
UPDATE public.evidence
SET
    checklist_item_key = CASE checklist_item_key
        WHEN 'M2-1' THEN '2.14'
        WHEN 'M2-2' THEN '2.15'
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
WHERE module_code = 'M2'
  AND checklist_item_key IN ('M2-1', 'M2-2');

-- 2. Mark M2-3 and any other legacy/unrecognized M2 checklist keys as Supplemental
--    (checklist_item_key = NULL) so existing evidence rows remain intact without loss.
UPDATE public.evidence
SET
    citation_reference = CASE
        WHEN COALESCE(citation_reference, '') LIKE '%Legacy M2 key (' || checklist_item_key || ') marked Supplemental%'
            THEN citation_reference
        WHEN NULLIF(TRIM(citation_reference), '') IS NULL
            THEN 'Legacy M2 key (' || checklist_item_key || ') marked Supplemental'
        ELSE citation_reference || ' | Legacy M2 key (' || checklist_item_key || ') marked Supplemental'
    END,
    checklist_item_key = NULL,
    updated_at = now()
WHERE module_code = 'M2'
  AND checklist_item_key IS NOT NULL
  AND checklist_item_key <> ''
  AND checklist_item_key NOT IN (
      '2.1', '2.2', '2.3', '2.4', '2.5', '2.6',
      '2.7', '2.8', '2.9', '2.10',
      '2.11', '2.12', '2.13', '2.14', '2.15',
      '2.16', '2.17'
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
