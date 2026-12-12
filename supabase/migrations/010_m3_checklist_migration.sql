-- ============================================================================
-- PADE Migration 010: M3 8 Sub-Modules (3A–3H, 142 Items) & sub_module Column
-- Safe to re-run repeatedly in Supabase SQL Editor.
-- Preserves ALL existing user data (no rows deleted).
-- ============================================================================

BEGIN;

-- 1. Add separate sub_module column on public.evidence idempotently
ALTER TABLE public.evidence
    ADD COLUMN IF NOT EXISTS sub_module text;

CREATE INDEX IF NOT EXISTS idx_evidence_module_submodule
    ON public.evidence(module_code, sub_module);

-- 2. Map legacy M3 checklist keys (M3-1..M3-4) onto new M3 sub-module steps
--    and populate sub_module correspondingly:
--      M3-1 -> 3F.3  (sub_module = '3F', Integrated Product CQAs)
--      M3-2 -> 3D.1  (sub_module = '3D', Interaction Characterization)
--      M3-3 -> 3E.2  (sub_module = '3E', Overall Manufacturing Strategy)
--      M3-4 -> 3G.16 (sub_module = '3G', Shelf-Life Determination)
UPDATE public.evidence
SET
    checklist_item_key = CASE checklist_item_key
        WHEN 'M3-1' THEN '3F.3'
        WHEN 'M3-2' THEN '3D.1'
        WHEN 'M3-3' THEN '3E.2'
        WHEN 'M3-4' THEN '3G.16'
        ELSE checklist_item_key
    END,
    sub_module = CASE checklist_item_key
        WHEN 'M3-1' THEN '3F'
        WHEN 'M3-2' THEN '3D'
        WHEN 'M3-3' THEN '3E'
        WHEN 'M3-4' THEN '3G'
        ELSE sub_module
    END,
    citation_reference = CASE
        WHEN COALESCE(citation_reference, '') LIKE '%[Migrated from legacy key ' || checklist_item_key || ']%'
            THEN citation_reference
        WHEN NULLIF(TRIM(citation_reference), '') IS NULL
            THEN '[Migrated from legacy key ' || checklist_item_key || ']'
        ELSE citation_reference || ' | [Migrated from legacy key ' || checklist_item_key || ']'
    END,
    updated_at = now()
WHERE module_code = 'M3'
  AND checklist_item_key IN ('M3-1', 'M3-2', 'M3-3', 'M3-4');

-- 3. Backfill sub_module for any valid 3A.x..3H.x rows missing sub_module
UPDATE public.evidence
SET
    sub_module = split_part(checklist_item_key, '.', 1),
    updated_at = now()
WHERE module_code = 'M3'
  AND checklist_item_key ~ '^3[A-H]\.[0-9]+$'
  AND (sub_module IS NULL OR sub_module <> split_part(checklist_item_key, '.', 1));

-- 4. Move any other unrecognized legacy M3 keys to Supplemental (preserve row)
UPDATE public.evidence
SET
    citation_reference = CASE
        WHEN COALESCE(citation_reference, '') LIKE '%Legacy M3 key (' || checklist_item_key || ') marked Supplemental%'
            THEN citation_reference
        WHEN NULLIF(TRIM(citation_reference), '') IS NULL
            THEN 'Legacy M3 key (' || checklist_item_key || ') marked Supplemental'
        ELSE citation_reference || ' | Legacy M3 key (' || checklist_item_key || ') marked Supplemental'
    END,
    checklist_item_key = NULL,
    sub_module = NULL,
    updated_at = now()
WHERE module_code = 'M3'
  AND checklist_item_key IS NOT NULL
  AND checklist_item_key <> ''
  AND checklist_item_key !~ '^3[A-H]\.[0-9]+$';

-- 5. Idempotent RLS helpers for shared M0–M6 evidence delete permissions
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

-- 6. Ensure public.evidence DELETE policy permits Administrators and Researcher owners only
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

-- 7. Ensure storage.objects DELETE policy on bucket 'evidence' matches owner/admin rule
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
