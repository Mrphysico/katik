/**
 * PADE Supabase Storage & Postgres Persistence Layer
 * Handles private evidence bucket uploads, signed URLs, and Postgres metadata sync
 * with honest local preview fallback when Supabase is unconfigured or unauthenticated.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { createClient } from '@supabase/supabase-js';

export const EVIDENCE_BUCKET = 'pade-evidence';

let cachedClient = null;

export function hasSupabaseConfig() {
    const url = import.meta.env?.VITE_SUPABASE_URL;
    const key = import.meta.env?.VITE_SUPABASE_ANON_KEY;
    return Boolean(
        url &&
            key &&
            !url.includes('your-project-id') &&
            !key.includes('your-supabase-anon')
    );
}

export function getSupabaseClient() {
    if (!hasSupabaseConfig()) return null;
    if (!cachedClient) {
        cachedClient = createClient(
            import.meta.env.VITE_SUPABASE_URL,
            import.meta.env.VITE_SUPABASE_ANON_KEY
        );
    }
    return cachedClient;
}

export function getStorageStatus() {
    if (hasSupabaseConfig()) {
        return 'Supabase configured (bucket: pade-evidence; full Auth connects in Stage 4).';
    }
    return 'Local browser mode (configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env to persist PDFs & metadata to Supabase).';
}

function sanitizeFilename(name) {
    return String(name || 'document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
}

/**
 * Uploads a PDF to Supabase Storage bucket `pade-evidence` and upserts metadata in `public.evidence`.
 * Falls back transparently to local browser storage when unconfigured or not signed in.
 */
export async function persistEvidenceToSupabase({ projectId, evidenceRecord, file }) {
    const client = getSupabaseClient();
    if (!client || !projectId) {
        return { synced: false, mode: 'local', reason: 'Supabase not configured or project not saved to cloud.' };
    }

    const { data: sessionData } = await client.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) {
        return { synced: false, mode: 'local', reason: 'Authenticated Supabase session required (Stage 4).' };
    }

    let storagePath = evidenceRecord.filePath || null;
    if (file) {
        const cleanName = sanitizeFilename(file.name);
        storagePath = `${projectId}/${evidenceRecord.moduleCode}/${evidenceRecord.evidenceCode}_${cleanName}`;
        const { error: uploadErr } = await client.storage
            .from(EVIDENCE_BUCKET)
            .upload(storagePath, file, { upsert: true, contentType: 'application/pdf' });
        if (uploadErr) {
            return { synced: false, mode: 'error', reason: uploadErr.message };
        }
    }

    const row = {
        project_id: projectId,
        evidence_code: evidenceRecord.evidenceCode,
        module_code: evidenceRecord.moduleCode,
        checklist_item_key: evidenceRecord.checklistItemKey || null,
        document_title: evidenceRecord.documentTitle,
        document_type: evidenceRecord.documentType,
        evidence_classification: evidenceRecord.classification,
        version: evidenceRecord.version,
        document_date: evidenceRecord.documentDate || null,
        source: evidenceRecord.source,
        author: evidenceRecord.author,
        reviewer: evidenceRecord.reviewer,
        status: evidenceRecord.status,
        storage_bucket: EVIDENCE_BUCKET,
        file_path: storagePath,
        file_name: evidenceRecord.fileName,
        file_size: evidenceRecord.fileSize,
        file_hash_sha256: evidenceRecord.fileHashSha256,
        citation_reference: evidenceRecord.reference,
        linked_criterion: evidenceRecord.traceability?.criterion || null,
        linked_quality_attribute: evidenceRecord.traceability?.qualityAttribute || null,
        linked_risk_ref: evidenceRecord.traceability?.risk || null,
        linked_conclusion: evidenceRecord.traceability?.conclusion || null,
        uploaded_by: user.id
    };

    const { error: dbErr } = await client
        .from('evidence')
        .upsert(row, { onConflict: 'project_id,evidence_code' });

    if (dbErr) {
        return { synced: false, mode: 'error', reason: dbErr.message };
    }

    return { synced: true, mode: 'supabase', storagePath };
}

export async function getEvidenceSignedPreviewUrl(filePath) {
    const client = getSupabaseClient();
    if (!client || !filePath) return null;
    const { data, error } = await client.storage
        .from(EVIDENCE_BUCKET)
        .createSignedUrl(filePath, 300);
    if (error) return null;
    return data?.signedUrl || null;
}

export async function persistModuleStatusToSupabase({ projectId, moduleState, moduleMetrics }) {
    const client = getSupabaseClient();
    if (!client || !projectId) {
        return { synced: false, mode: 'local' };
    }

    const { data: sessionData } = await client.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) {
        return { synced: false, mode: 'local' };
    }

    const row = {
        project_id: projectId,
        module_code: moduleState.code,
        checklist_state: moduleMetrics.items,
        completed_count: moduleMetrics.completedCount,
        pending_count: moduleMetrics.pendingCount,
        rejected_count: moduleMetrics.rejectedCount,
        missing_count: moduleMetrics.missingCount,
        completeness_pct: moduleMetrics.completenessPct,
        scientific_justification: moduleState.scientificJustification,
        reviewer_comments: moduleState.reviewerComments,
        approval_status: moduleState.approvalStatus,
        last_modified_at: moduleState.lastModifiedAt
    };

    const { error } = await client
        .from('module_status')
        .upsert(row, { onConflict: 'project_id,module_code' });

    return error ? { synced: false, mode: 'error', reason: error.message } : { synced: true, mode: 'supabase' };
}
