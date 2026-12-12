-- ============================================================================
-- PADE Migration 005: M1 18-Item Checklist Migration & Idempotent Delete RLS
-- Safe to re-run repeatedly in Supabase SQL Editor.
-- Preserves ALL existing user data (no rows deleted).
-- ============================================================================

BEGIN;

-- 1. Map legacy M1 checklist keys (M1-1..M1-3) onto new M1 steps (1.1..1.18).
--    M1-1 -> 1.7  (Regulatory Pathway Justification)
--    M1-2 -> 1.10 (FDA Interaction and Meeting Strategy)
--    M1-3 -> 1.12 (Application/Submissions Strategy)
UPDATE public.evidence
SET
    checklist_item_key = CASE checklist_item_key
        WHEN 'M1-1' THEN '1.7'
        WHEN 'M1-2' THEN '1.10'
        WHEN 'M1-3' THEN '1.12'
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
WHERE module_code = 'M1'
  AND checklist_item_key IN ('M1-1', 'M1-2', 'M1-3');

-- 2. Any other legacy/unrecognized M1 checklist keys become Supplemental
--    (checklist_item_key = NULL) so uploaded records remain visible without loss.
UPDATE public.evidence
SET
    citation_reference = CASE
        WHEN COALESCE(citation_reference, '') LIKE '%Legacy M1 key (' || checklist_item_key || ') marked Supplemental%'
            THEN citation_reference
        WHEN NULLIF(TRIM(citation_reference), '') IS NULL
            THEN 'Legacy M1 key (' || checklist_item_key || ') marked Supplemental'
        ELSE citation_reference || ' | Legacy M1 key (' || checklist_item_key || ') marked Supplemental'
    END,
    checklist_item_key = NULL,
    updated_at = now()
WHERE module_code = 'M1'
  AND checklist_item_key IS NOT NULL
  AND checklist_item_key <> ''
  AND checklist_item_key NOT IN (
      '1.1', '1.2', '1.3', '1.4', '1.5', '1.6',
      '1.7', '1.8', '1.9', '1.10', '1.11', '1.12',
      '1.13', '1.14', '1.15', '1.16', '1.17', '1.18'
  );

-- 3. Idempotent RLS helpers for shared M0/M1/M2..M6 evidence delete permissions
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
--    (Scientific/QA Reviewers and Read-only Users cannot delete evidence rows)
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
