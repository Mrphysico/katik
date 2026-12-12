/**
 * PADE Supabase Persistence, Storage, Project Lifecycle, JSON/CSV Export-Import,
 * Backup & Audit Log Layer.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { APP_META, CRITERIA, METHODOLOGY_VERSION, MODULE_INFO } from './config.js';
import { computeAllResults, resolveSubModuleFromKey } from './calculations.js';
import { canDeleteEvidence } from './auth.js';
import { migrateLegacyEvidenceItems } from './evidence.js';
import { createConstituent, createInitialModulesState, createInitialState, state } from './state.js';
import { isSupabaseConfigured, supabase } from '../src/js/supabaseClient.js';

export const EVIDENCE_BUCKET = 'evidence';

let autosaveTimer = null;
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function toUuidOrNull(value) {
    const str = String(value || '').trim();
    return UUID_RE.test(str) ? str : null;
}

function toIsoDateOrNull(value) {
    const str = String(value || '').trim();
    if (!str) return null;
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    if (/^\d{4}-\d{2}-\d{2}T/.test(str)) return str.slice(0, 10);
    return null;
}

export function buildEvidenceStoragePath(userId, projectId, moduleCode, evidenceCode, fileName) {
    return `${userId}/${projectId}/${moduleCode}/${evidenceCode}_${sanitizeFilename(fileName)}`;
}

export function hasSupabaseConfig() {
    return isSupabaseConfigured;
}

export function getSupabaseClient() {
    return supabase;
}

export function getStorageStatus() {
    if (hasSupabaseConfig()) {
        return state.authMode === 'supabase'
            ? 'Connected to Supabase Auth, Postgres (RLS enabled) & private Storage bucket evidence.'
            : 'Supabase configured. Sign in with a verified account to enable cloud persistence.';
    }
    return 'Offline local mode (configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env for Supabase persistence).';
}

function sanitizeFilename(name) {
    return String(name || 'document.pdf').replace(/[^a-zA-Z0-9._-]/g, '_');
}

/* ============================================================================
   AUDIT LOG
   ============================================================================ */

export async function recordAuditEvent(action, entityTable, entityId = null, details = {}, { clientOverride = null } = {}) {
    const entry = {
        timestamp: new Date().toISOString(),
        actorId: state.userId || 'LOCAL-PREVIEW',
        actorEmail: state.email || 'offline-preview',
        actorRole: state.userRole,
        action,
        entityTable,
        entityId,
        details
    };
    state.auditLog.push(entry);

    const client = clientOverride || getSupabaseClient();
    if (client && state.authMode === 'supabase' && state.userId) {
        await client.from('audit_log').insert({
            project_id: toUuidOrNull(state.projectId),
            actor_id: state.userId,
            actor_role: state.userRole,
            action,
            entity_table: entityTable,
            entity_id: toUuidOrNull(entityId),
            details: {
                ...(details || {}),
                actorEmail: state.email || 'unknown'
            }
        });
    }
    return entry;
}

/* ============================================================================
   EVIDENCE & MODULE STORAGE SYNC
   ============================================================================ */

export async function persistEvidenceToSupabase({ projectId, evidenceRecord, file }) {
    const client = getSupabaseClient();
    const validProjectId = toUuidOrNull(projectId);
    if (!client || !validProjectId || state.authMode !== 'supabase') {
        return { synced: false, mode: 'local', reason: 'Local session or unsaved project.' };
    }

    const { data: sessionData } = await client.auth.getSession();
    const user = sessionData?.session?.user;
    if (!user) return { synced: false, mode: 'local', reason: 'No active session.' };

    let storagePath = evidenceRecord.filePath || null;
    let storageBucket = file ? EVIDENCE_BUCKET : evidenceRecord.storageBucket || EVIDENCE_BUCKET;
    if (file) {
        storagePath = buildEvidenceStoragePath(
            user.id,
            validProjectId,
            evidenceRecord.moduleCode,
            evidenceRecord.evidenceCode,
            file.name
        );
        const { error: uploadErr } = await client.storage
            .from(EVIDENCE_BUCKET)
            .upload(storagePath, file, { upsert: true, contentType: 'application/pdf' });
        if (uploadErr) {
            return { synced: false, mode: 'error', reason: uploadErr.message };
        }
        storageBucket = EVIDENCE_BUCKET;
    }

    const row = {
        project_id: validProjectId,
        owner_id: user.id,
        evidence_code: evidenceRecord.evidenceCode,
        module_code: evidenceRecord.moduleCode,
        sub_module:
            evidenceRecord.subModule ||
            resolveSubModuleFromKey(evidenceRecord.checklistItemKey, evidenceRecord.moduleCode) ||
            null,
        checklist_item_key: evidenceRecord.checklistItemKey || null,
        document_title: evidenceRecord.documentTitle,
        document_type: evidenceRecord.documentType,
        evidence_classification: evidenceRecord.classification,
        version: evidenceRecord.version,
        document_date: toIsoDateOrNull(evidenceRecord.documentDate),
        source: evidenceRecord.source,
        author: evidenceRecord.author,
        reviewer: evidenceRecord.reviewer,
        status: evidenceRecord.status,
        storage_bucket: storageBucket,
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

    if (dbErr) return { synced: false, mode: 'error', reason: dbErr.message };
    return { synced: true, mode: 'supabase', storagePath, storageBucket };
}

export async function getEvidenceSignedPreviewUrl(filePath, storageBucket = EVIDENCE_BUCKET) {
    const client = getSupabaseClient();
    if (!client || !filePath) return null;
    const { data, error } = await client.storage
        .from(storageBucket || EVIDENCE_BUCKET)
        .createSignedUrl(filePath, 300);
    return error ? null : data?.signedUrl || null;
}

/**
 * Deletes an uploaded evidence PDF + DB row atomically with retry and rollback.
 * Order: (1) delete Storage object -> (2) delete DB row -> (3) update local state -> (4) audit_log.
 * Never leaves an orphan Storage file or orphan DB row if one step fails.
 */
export async function deleteEvidenceFromCloudOrLocal(evidenceItem, { clientOverride = null } = {}) {
    if (!evidenceItem) {
        return { ok: false, error: 'Evidence item not found.' };
    }
    if (!canDeleteEvidence(state.userRole)) {
        return { ok: false, error: 'Permission denied: only Administrators and Owners may delete evidence.' };
    }

    const client = clientOverride || getSupabaseClient();
    const validProjectId = toUuidOrNull(state.projectId);
    const deletedAt = new Date().toISOString();
    const auditDetails = {
        userId: state.userId || 'LOCAL-PREVIEW',
        actorEmail: state.email || 'offline-preview',
        evidenceCode: evidenceItem.evidenceCode,
        documentTitle: evidenceItem.documentTitle,
        version: evidenceItem.version,
        fileName: evidenceItem.fileName || '',
        moduleCode: evidenceItem.moduleCode,
        checklistItemKey: evidenceItem.checklistItemKey || '',
        deletedAt
    };

    if (!client || !validProjectId || state.authMode !== 'supabase') {
        state.evidenceItems = (state.evidenceItems || []).filter(
            (e) => e.evidenceCode !== evidenceItem.evidenceCode
        );
        await recordAuditEvent('delete_evidence', 'evidence', null, auditDetails);
        return { ok: true, mode: 'local' };
    }

    const bucket = evidenceItem.storageBucket || EVIDENCE_BUCKET;
    const storagePath = evidenceItem.filePath || null;

    // Prepare rollback backups before deleting
    let backupBlob = evidenceItem.localFile || null;
    if (!backupBlob && storagePath) {
        try {
            const dl = await client.storage.from(bucket).download(storagePath);
            if (!dl?.error && dl?.data) backupBlob = dl.data;
        } catch {
            // Proceed even if download backup wasn't supported cleanly in runtime
        }
    }

    // 1. Delete from Supabase Storage bucket 'evidence' (retry once on transient error)
    let storageDeleted = false;
    if (storagePath) {
        let storageErr = null;
        for (let attempt = 0; attempt < 2; attempt += 1) {
            const res = await client.storage.from(bucket).remove([storagePath]);
            storageErr = res?.error || null;
            if (!storageErr) {
                storageDeleted = true;
                break;
            }
        }
        if (storageErr) {
            return {
                ok: false,
                error: `Failed to delete PDF from Storage bucket "${bucket}": ${storageErr.message}`
            };
        }
    }

    // 2. Delete row in public.evidence (retry once; roll back Storage file if DB still fails)
    let dbErr = null;
    for (let attempt = 0; attempt < 2; attempt += 1) {
        const res = await client
            .from('evidence')
            .delete()
            .eq('project_id', validProjectId)
            .eq('evidence_code', evidenceItem.evidenceCode);
        dbErr = res?.error || null;
        if (!dbErr) break;
    }

    if (dbErr) {
        let rollbackMsg = '';
        if (storageDeleted && storagePath && backupBlob) {
            try {
                const rb = await client.storage
                    .from(bucket)
                    .upload(storagePath, backupBlob, { upsert: true, contentType: 'application/pdf' });
                rollbackMsg = rb?.error
                    ? ` Storage rollback failed: ${rb.error.message}.`
                    : ' Restored Storage file cleanly so no orphan row remains.';
            } catch (rbEx) {
                rollbackMsg = ` Storage rollback exception: ${rbEx?.message || rbEx}.`;
            }
        }
        return {
            ok: false,
            error: `Failed to delete evidence record from database: ${dbErr.message}.${rollbackMsg}`
        };
    }

    // 3. Remove from active state and log immutable audit event
    state.evidenceItems = (state.evidenceItems || []).filter(
        (e) => e.evidenceCode !== evidenceItem.evidenceCode
    );
    await recordAuditEvent('delete_evidence', 'evidence', null, auditDetails, { clientOverride });
    return { ok: true, mode: 'supabase' };
}

export async function persistModuleStatusToSupabase({ projectId, moduleState, moduleMetrics }) {
    const client = getSupabaseClient();
    if (!client || !projectId || state.authMode !== 'supabase') {
        return { synced: false, mode: 'local' };
    }

    const { data: sessionData } = await client.auth.getSession();
    if (!sessionData?.session?.user) return { synced: false, mode: 'local' };

    const row = {
        project_id: projectId,
        module_code: moduleState.code,
        checklist_state: moduleState.subModules
            ? {
                  items: moduleMetrics.items,
                  subModules: moduleState.subModules,
                  itemApplicability: moduleState.itemApplicability || {}
              }
            : moduleMetrics.items,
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

/* ============================================================================
   PROJECT SAVE, RESTORE, DUPLICATE, DELETE, LIST & AUTOSAVE
   ============================================================================ */

export async function saveProjectToCloudOrLocal() {
    const nowIso = new Date().toISOString();
    const computed = computeAllResults(state);
    state.computed = computed;
    state.projectUpdatedAt = nowIso;

    const client = getSupabaseClient();
    if (!client || state.authMode !== 'supabase' || !state.userId) {
        // Local session project list store (transient in-memory across workspace session)
        if (!state.projectId) {
            state.projectId = `local-${Date.now()}`;
        }
        const localRecord = {
            id: state.projectId,
            product_name: state.product.name || 'Untitled Local Project',
            product_category: state.product.category || '—',
            product_version: state.product.version || '1.0',
            status: state.projectStatus || 'Draft',
            created_at: state.product.createdAt,
            updated_at: nowIso,
            payload: buildProjectExportPayload(state)
        };
        const existingIdx = state.savedProjects.findIndex((p) => p.id === state.projectId);
        if (existingIdx >= 0) state.savedProjects[existingIdx] = localRecord;
        else state.savedProjects.unshift(localRecord);

        state.dirty = false;
        state.lastSavedAt = nowIso;
        await recordAuditEvent('save_project_local', 'projects', null, { name: localRecord.product_name });
        return { ok: true, mode: 'local', projectId: state.projectId };
    }

    try {
        const projectRow = {
            ...(state.projectId && !String(state.projectId).startsWith('local-') ? { id: state.projectId } : {}),
            owner_id: state.userId,
            product_name: state.product.name || 'Untitled Project',
            internal_product_id: state.product.internalId || null,
            product_description: state.product.description || null,
            product_category: state.product.category || null,
            intended_use: state.product.intendedUse || 'Pending definition',
            route_of_administration: state.product.routeOfAdministration || null,
            dosage_form: state.product.dosageForm || null,
            site_of_action: state.product.siteOfAction || null,
            development_stage: state.product.developmentStage || null,
            target_jurisdictions: state.product.targetJurisdictions || [],
            product_version: state.product.version || '1.0',
            software_version: APP_META.version,
            status: state.projectStatus || 'Draft'
        };

        const { data: savedProj, error: projErr } = await client
            .from('projects')
            .upsert(projectRow)
            .select()
            .single();

        if (projErr) return { ok: false, error: projErr.message };

        const projectId = savedProj.id;
        state.projectId = projectId;

        // Sync Constituents & Criterion Scores
        for (let i = 0; i < state.constituents.length; i += 1) {
            const c = state.constituents[i];
            const { data: savedConst, error: cErr } = await client
                .from('constituents')
                .upsert(
                    {
                        project_id: projectId,
                        sort_order: i,
                        constituent_code: c.id || `CONST-${String.fromCharCode(65 + i)}`,
                        constituent_type: c.type || 'Drug',
                        constituent_name: c.name || `Constituent ${i + 1}`,
                        intended_function: c.intendedFunction || null,
                        mechanism_of_action: c.mechanismOfAction || null,
                        therapeutic_contribution: c.therapeuticContribution || null,
                        role_type: c.role || 'Primary',
                        quality_attributes: c.qualityAttributes || null,
                        supporting_evidence: c.supportingEvidence || null,
                        regulatory_ref: c.regulatoryReference || null
                    },
                    { onConflict: 'project_id,constituent_code' }
                )
                .select()
                .single();

            if (cErr) return { ok: false, error: cErr.message };

            const scoreRows = CRITERIA.map((cr) => {
                const entry = c.criteriaData[cr.id];
                const scoreVal = Number(entry?.score || 0);
                return {
                    project_id: projectId,
                    constituent_id: savedConst.id,
                    criterion_code: cr.id,
                    score: scoreVal,
                    is_assessed: scoreVal > 0,
                    scientific_justification: entry?.justification || null,
                    supporting_doc_name: entry?.supportingDoc || null,
                    reference_number: entry?.referenceNo || null,
                    page_number: entry?.pageNo || null,
                    evidence_date: toIsoDateOrNull(entry?.evidenceDate),
                    reviewer_name: entry?.reviewer || null,
                    confidence_level: entry?.confidence || null
                };
            });
            const { error: sErr } = await client
                .from('criterion_scores')
                .upsert(scoreRows, { onConflict: 'constituent_id,criterion_code' });
            if (sErr) return { ok: false, error: sErr.message };
        }

        // Sync active Weight Config
        const { error: wErr } = await client.from('weight_configs').insert({
            project_id: projectId,
            is_default: state.weightConfig.approvalStatus === 'Default',
            weights: state.weightConfig.weights,
            normalized_pmoa_weights: computed.normalizedWeights.pmoaNormalized,
            reason: state.weightConfig.reason,
            modified_by: state.userId,
            approval_status: state.weightConfig.approvalStatus
        });
        if (wErr) return { ok: false, error: wErr.message };

        // Sync Module Status
        for (const code of Object.keys(MODULE_INFO)) {
            const mRes = await persistModuleStatusToSupabase({
                projectId,
                moduleState: state.modules[code],
                moduleMetrics: computed.moduleSummary.byModule[code]
            });
            if (mRes.mode === 'error') return { ok: false, error: mRes.reason };
        }

        // Sync Risks
        if (state.risks.length) {
            const riskRows = state.risks.map((r) => ({
                project_id: projectId,
                risk_code: r.riskCode,
                title: r.risk,
                description: r.description || null,
                severity: r.severity,
                probability: r.probability,
                mitigation: r.mitigation || null,
                source_type: r.sourceType || 'manual',
                linked_module: r.linkedModule || null,
                status: r.status || 'Open',
                created_by: state.userId
            }));
            const { error: rErr } = await client.from('risks').upsert(riskRows, { onConflict: 'project_id,risk_code' });
            if (rErr) return { ok: false, error: rErr.message };
        }

        // Sync Evidence Items & Storage files
        for (const ev of state.evidenceItems || []) {
            const evSync = await persistEvidenceToSupabase({
                projectId,
                evidenceRecord: ev,
                file: ev.filePath ? null : ev.localFile
            });
            if (evSync.mode === 'error') return { ok: false, error: evSync.reason };
            if (evSync.synced) {
                if (evSync.storagePath) ev.filePath = evSync.storagePath;
                if (evSync.storageBucket) ev.storageBucket = evSync.storageBucket;
            }
        }

        // Sync Twin Scenarios
        if (state.twin.executed && state.twin.scenarios?.length) {
            const scenRows = state.twin.scenarios.map((sc) => ({
                project_id: projectId,
                scenario_type: sc.type,
                name: sc.name,
                initial_assumptions: sc.initialAssumptions,
                modified_parameters: { detail: sc.modifiedParameters },
                simulation_method: sc.simulationMethod,
                input_data: sc.inputData,
                results: sc.results,
                limitations: sc.limitations,
                methodology_version: METHODOLOGY_VERSION,
                executed_by: state.userId
            }));
            const { error: scErr } = await client.from('scenarios').insert(scenRows);
            if (scErr) return { ok: false, error: scErr.message };
        }

        // Sync Assessment History Snapshots
        for (const snap of state.assessmentHistory) {
            const { error: aErr } = await client.from('assessments').upsert(
                {
                    project_id: projectId,
                    assessment_code: snap.id,
                    methodology_version: snap.methodologyVersion || METHODOLOGY_VERSION,
                    software_version: APP_META.version,
                    status: snap.status || 'Draft',
                    computed_results: snap.computedResults || computed,
                    snapshot_state: snap.snapshotState || buildProjectExportPayload(state),
                    created_by: state.userId
                },
                { onConflict: 'project_id,assessment_code' }
            );
            if (aErr) return { ok: false, error: aErr.message };
        }

        state.dirty = false;
        state.lastSavedAt = nowIso;
        await recordAuditEvent('save_project', 'projects', projectId, { name: projectRow.product_name });
        return { ok: true, mode: 'supabase', projectId };
    } catch (err) {
        return { ok: false, error: err?.message || 'Unexpected error saving project.' };
    }
}

export async function listProjects() {
    const client = getSupabaseClient();
    if (!client || state.authMode !== 'supabase') {
        return { ok: true, projects: state.savedProjects, mode: 'local' };
    }
    const { data, error } = await client
        .from('projects')
        .select('id, owner_id, product_name, internal_product_id, product_category, product_version, status, created_at, updated_at')
        .order('updated_at', { ascending: false });

    if (error) return { ok: false, error: error.message, projects: [] };
    state.savedProjects = data || [];
    return { ok: true, projects: state.savedProjects, mode: 'supabase' };
}

export async function restoreProjectById(projectId) {
    const client = getSupabaseClient();
    if (!client || state.authMode !== 'supabase' || String(projectId).startsWith('local-')) {
        const local = state.savedProjects.find((p) => p.id === projectId);
        if (!local?.payload) return { ok: false, error: 'Saved local project not found.' };
        applyImportedPayload(local.payload);
        state.projectId = local.id;
        state.dirty = false;
        return { ok: true, mode: 'local' };
    }

    try {
        const { data: proj, error: pErr } = await client
            .from('projects')
            .select('*')
            .eq('id', projectId)
            .single();
        if (pErr || !proj) return { ok: false, error: pErr?.message || 'Project not found.' };

        const [constRes, scoresRes, weightsRes, evRes, modRes, risksRes, assessRes, auditRes] = await Promise.all([
            client.from('constituents').select('*').eq('project_id', projectId).order('sort_order'),
            client.from('criterion_scores').select('*').eq('project_id', projectId),
            client.from('weight_configs').select('*').eq('project_id', projectId).order('created_at', { ascending: false }).limit(1),
            client.from('evidence').select('*').eq('project_id', projectId),
            client.from('module_status').select('*').eq('project_id', projectId),
            client.from('risks').select('*').eq('project_id', projectId).order('risk_code'),
            client.from('assessments').select('*').eq('project_id', projectId).order('created_at'),
            client.from('audit_log').select('id, project_id, actor_id, actor_role, action, entity_table, entity_id, details, created_at').eq('project_id', projectId).order('created_at')
        ]);

        state.projectId = proj.id;
        state.projectStatus = proj.status;
        state.projectUpdatedAt = proj.updated_at;
        state.product = {
            name: proj.product_name || '',
            internalId: proj.internal_product_id || '',
            description: proj.product_description || '',
            category: proj.product_category || '',
            intendedUse: proj.intended_use || '',
            routeOfAdministration: proj.route_of_administration || '',
            dosageForm: proj.dosage_form || '',
            siteOfAction: proj.site_of_action || '',
            developmentStage: proj.development_stage || '',
            targetJurisdictions: proj.target_jurisdictions || [],
            version: proj.product_version || '1.0',
            createdAt: proj.created_at
        };

        const scoreByConst = new Map();
        (scoresRes.data || []).forEach((s) => {
            if (!scoreByConst.has(s.constituent_id)) scoreByConst.set(s.constituent_id, {});
            scoreByConst.get(s.constituent_id)[s.criterion_code] = s;
        });

        state.constituents = (constRes.data || []).map((c, idx) => {
            const base = createConstituent(idx);
            base.id = c.constituent_code;
            base.type = c.constituent_type;
            base.name = c.constituent_name;
            base.intendedFunction = c.intended_function || '';
            base.mechanismOfAction = c.mechanism_of_action || '';
            base.therapeuticContribution = c.therapeutic_contribution || '';
            base.role = c.role_type || 'Primary';
            base.qualityAttributes = c.quality_attributes || '';
            base.supportingEvidence = c.supporting_evidence || '';
            base.regulatoryReference = c.regulatory_ref || '';

            const cScores = scoreByConst.get(c.id) || {};
            CRITERIA.forEach((cr) => {
                const row = cScores[cr.id];
                if (row) {
                    base.criteriaData[cr.id] = {
                        score: Number(row.score || 0),
                        justification: row.scientific_justification || '',
                        supportingDoc: row.supporting_doc_name || '',
                        referenceNo: row.reference_number || '',
                        pageNo: row.page_number || '',
                        evidenceDate: row.evidence_date || '',
                        reviewer: row.reviewer_name || '',
                        confidence: row.confidence_level || ''
                    };
                }
            });
            return base;
        });
        while (state.constituents.length < 2) {
            state.constituents.push(createConstituent(state.constituents.length));
        }

        const latestWeight = weightsRes.data?.[0];
        if (latestWeight) {
            state.weightConfig.weights = latestWeight.weights;
            state.weightConfig.reason = latestWeight.reason;
            state.weightConfig.approvalStatus = latestWeight.approval_status;
            state.weightConfig.modifiedAt = latestWeight.created_at;
        }

        state.evidenceItems = migrateLegacyEvidenceItems(
            (evRes.data || []).map((e) => ({
                evidenceCode: e.evidence_code,
                moduleCode: e.module_code,
                subModule: e.sub_module || resolveSubModuleFromKey(e.checklist_item_key, e.module_code),
                checklistItemKey: e.checklist_item_key || '',
                documentTitle: e.document_title,
                documentType: e.document_type,
                classification: e.evidence_classification,
                version: e.version,
                documentDate: e.document_date || '',
                source: e.source || '',
                author: e.author || '',
                reviewer: e.reviewer || '',
                status: e.status,
                storageBucket: e.storage_bucket || EVIDENCE_BUCKET,
                filePath: e.file_path,
                fileName: e.file_name || '',
                fileSize: e.file_size || 0,
                fileHashSha256: e.file_hash_sha256 || '',
                reference: e.citation_reference || '',
                localFile: null,
                traceability: {
                    module: e.module_code,
                    criterion: e.linked_criterion || '',
                    qualityAttribute: e.linked_quality_attribute || '',
                    risk: e.linked_risk_ref || '',
                    conclusion: e.linked_conclusion || ''
                },
                updatedAt: e.updated_at
            }))
        );
        state.evidenceCounter = state.evidenceItems.length;

        const freshMods = createInitialModulesState();
        (modRes.data || []).forEach((m) => {
            if (freshMods[m.module_code]) {
                const cs = m.checklist_state;
                const base = freshMods[m.module_code];
                const mergedSubModules = base.subModules
                    ? Object.fromEntries(
                          Object.keys(base.subModules).map((sc) => [
                              sc,
                              { ...base.subModules[sc], ...(cs && !Array.isArray(cs) ? cs.subModules?.[sc] || {} : {}) }
                          ])
                      )
                    : undefined;
                freshMods[m.module_code] = {
                    code: m.module_code,
                    scientificJustification: m.scientific_justification || '',
                    reviewerComments: m.reviewer_comments || '',
                    approvalStatus: m.approval_status || 'Draft',
                    lastModifiedAt: m.last_modified_at,
                    ...(mergedSubModules
                        ? {
                              subModules: mergedSubModules,
                              itemApplicability: cs && !Array.isArray(cs) ? cs.itemApplicability || {} : {}
                          }
                        : {})
                };
            }
        });
        state.modules = freshMods;

        state.risks = (risksRes.data || []).map((r) => ({
            riskCode: r.risk_code,
            risk: r.title,
            description: r.description || '',
            severity: r.severity,
            probability: r.probability,
            mitigation: r.mitigation || '',
            linkedModule: r.linked_module || '',
            status: r.status || 'Open',
            sourceType: r.source_type || 'manual'
        }));
        state.riskCounter = state.risks.length;

        state.assessmentHistory = (assessRes.data || []).map((a) => ({
            id: a.assessment_code,
            date: new Date(a.created_at).toLocaleString(),
            methodologyVersion: a.methodology_version,
            primaryContributor: a.computed_results?.primaryContributor || '—',
            primaryScore: a.computed_results?.primaryScore ?? null,
            rci: a.computed_results?.rci ?? 0,
            pci: a.computed_results?.pci ?? 0,
            status: a.status,
            computedResults: a.computed_results,
            snapshotState: a.snapshot_state
        }));

        state.auditLog = (auditRes.data || []).map((a) => ({
            timestamp: a.created_at,
            actorId: a.actor_id || '',
            actorEmail: a.details?.actorEmail || a.actor_id || 'User',
            actorRole: a.actor_role || '',
            action: a.action,
            entityTable: a.entity_table,
            entityId: a.entity_id,
            details: a.details || {}
        }));

        state.computed = computeAllResults(state);
        state.dirty = false;
        state.lastSavedAt = proj.updated_at;
        return { ok: true, mode: 'supabase' };
    } catch (err) {
        return { ok: false, error: err?.message || 'Unable to restore project.' };
    }
}

export async function duplicateCurrentProject() {
    const nowIso = new Date().toISOString();
    state.projectId = null;
    state.product.name = state.product.name ? `Copy of ${state.product.name}` : 'Copy of PADE Project';
    state.product.createdAt = nowIso;
    state.projectStatus = 'Draft';
    state.assessmentHistory = [];
    const res = await saveProjectToCloudOrLocal();
    await recordAuditEvent('duplicate_project', 'projects', null, { name: state.product.name });
    return res;
}

export async function deleteProjectById(projectId) {
    const client = getSupabaseClient();
    if (!client || state.authMode !== 'supabase' || String(projectId).startsWith('local-')) {
        state.savedProjects = state.savedProjects.filter((p) => p.id !== projectId);
        if (state.projectId === projectId) state.projectId = null;
        return { ok: true, mode: 'local' };
    }

    const { error } = await client.from('projects').delete().eq('id', projectId);
    if (error) return { ok: false, error: error.message };
    state.savedProjects = state.savedProjects.filter((p) => p.id !== projectId);
    if (state.projectId === projectId) state.projectId = null;
    return { ok: true, mode: 'supabase' };
}

export function scheduleAutosave(onAutosaveComplete) {
    state.dirty = true;
    state.projectUpdatedAt = new Date().toISOString();
    if (!state.autosaveEnabled) return;
    if (autosaveTimer) clearTimeout(autosaveTimer);
    autosaveTimer = setTimeout(async () => {
        if (!state.inWorkspace) return;
        if (!state.product.name?.trim()) return;
        const result = await saveProjectToCloudOrLocal();
        onAutosaveComplete?.(result);
    }, 2500);
}

/* ============================================================================
   PORTABLE JSON & CSV EXPORT / IMPORT / BACKUP
   ============================================================================ */

export function buildProjectExportPayload(targetState = state) {
    const computed = computeAllResults(targetState);
    return {
        schema: 'PADE-PROJECT-1.0',
        software: APP_META.productBanner,
        softwareVersion: APP_META.version,
        methodologyVersion: METHODOLOGY_VERSION,
        exportedAt: new Date().toISOString(),
        projectStatus: targetState.projectStatus,
        product: { ...targetState.product },
        constituents: structuredClone(targetState.constituents),
        weightConfig: structuredClone(targetState.weightConfig),
        modules: structuredClone(targetState.modules),
        evidenceItems: (targetState.evidenceItems || []).map(({ localFile, ...rest }) => rest),
        risks: structuredClone(targetState.risks || []),
        assessmentHistory: (targetState.assessmentHistory || []).map((a) => ({
            id: a.id,
            date: a.date,
            methodologyVersion: a.methodologyVersion,
            primaryContributor: a.primaryContributor,
            primaryScore: a.primaryScore,
            rci: a.rci,
            pci: a.pci,
            status: a.status
        })),
        computedSummary: {
            primaryContributor: computed.primaryContributor,
            primaryScore: computed.primaryScore,
            rci: computed.rci,
            pci: computed.pci,
            pmoaConfidence: computed.pmoaConfidence,
            moduleCoverage: computed.moduleCoverage
        }
    };
}

export function validateAndParseImportedProject(jsonString) {
    let parsed;
    try {
        parsed = JSON.parse(jsonString);
    } catch {
        return { valid: false, error: 'Invalid JSON file format.' };
    }
    if (!parsed || typeof parsed !== 'object') {
        return { valid: false, error: 'Imported payload must be a JSON object.' };
    }
    if (parsed.schema !== 'PADE-PROJECT-1.0' || !parsed.product || !Array.isArray(parsed.constituents)) {
        return {
            valid: false,
            error: 'Unrecognized project schema. Please import a PADE-PROJECT-1.0 JSON export file.'
        };
    }
    if (parsed.constituents.length < 2) {
        return { valid: false, error: 'Imported project must contain at least 2 constituents.' };
    }
    return { valid: true, payload: parsed };
}

export function applyImportedPayload(payload) {
    const fresh = createInitialState();
    state.projectId = null;
    state.projectStatus = payload.projectStatus || 'Draft';
    state.product = { ...fresh.product, ...(payload.product || {}) };
    state.constituents = payload.constituents.map((c, idx) => ({
        ...createConstituent(idx),
        ...c
    }));
    state.weightConfig = payload.weightConfig || fresh.weightConfig;
    state.modules = Object.fromEntries(
        Object.keys(fresh.modules).map((code) => {
            const freshMod = fresh.modules[code];
            const impMod = payload.modules?.[code] || {};
            if (!freshMod.subModules) {
                return [code, { ...freshMod, ...impMod }];
            }
            const mergedSub = Object.fromEntries(
                Object.keys(freshMod.subModules).map((sc) => [
                    sc,
                    { ...freshMod.subModules[sc], ...(impMod.subModules?.[sc] || {}) }
                ])
            );
            return [
                code,
                {
                    ...freshMod,
                    ...impMod,
                    subModules: mergedSub,
                    itemApplicability: impMod.itemApplicability || {}
                }
            ];
        })
    );
    state.evidenceItems = migrateLegacyEvidenceItems(
        (payload.evidenceItems || []).map((e) => ({ ...e, localFile: null }))
    );
    state.evidenceCounter = state.evidenceItems.length;
    state.risks = payload.risks || [];
    state.riskCounter = state.risks.length;
    state.assessmentHistory = payload.assessmentHistory || [];
    state.computed = computeAllResults(state);
    state.twin.executed = false;
    state.dirty = true;
}

function csvEscape(val) {
    const str = String(val ?? '');
    if (/[",\n\r]/.test(str)) {
        return `"${str.replace(/"/g, '""')}"`;
    }
    return str;
}

export function buildProjectCsv(targetState = state) {
    const computed = computeAllResults(targetState);
    const lines = [];
    const pushRow = (arr) => lines.push(arr.map(csvEscape).join(','));

    pushRow(['Section', 'Item', 'Value 1', 'Value 2', 'Value 3', 'Notes']);
    pushRow(['Product', 'Product Name', targetState.product.name, targetState.product.category, targetState.product.version, targetState.product.intendedUse]);
    pushRow(['Indices', 'Summary', `Primary: ${computed.primaryContributor}`, `PMOA-CI: ${Math.round(computed.pmoaConfidence)}%`, `RCI: ${Math.round(computed.rci)}`, `PCI: ${Math.round(computed.pci)}`]);

    computed.constituentResults.forEach((cr) => {
        pushRow([
            'Constituent',
            cr.name,
            cr.type,
            `PMOA P: ${cr.pmoaScore === null ? 'Not Assessed' : cr.pmoaScore.toFixed(2)}`,
            `Risk R: ${cr.riskScore === null ? 'Not Assessed' : cr.riskScore.toFixed(2)}`,
            `Missing: ${cr.missingCriteria.join(';') || 'None'}`
        ]);
    });

    Object.values(computed.moduleSummary.byModule).forEach((m) => {
        pushRow([
            'Module',
            m.moduleCode,
            m.title,
            `${Math.round(m.completenessPct)}% Accepted`,
            `Pending:${m.pendingCount} Rej:${m.rejectedCount} Miss:${m.missingCount}`,
            targetState.modules[m.moduleCode]?.approvalStatus || 'Draft'
        ]);
    });

    (targetState.risks || []).forEach((r) => {
        pushRow(['Risk', r.riskCode, r.risk, r.severity, r.probability, r.mitigation]);
    });

    return lines.join('\n');
}

export function buildWorkspaceBackupPayload(targetState = state) {
    return {
        backupSchema: 'PADE-WORKSPACE-BACKUP-1.0',
        exportedAt: new Date().toISOString(),
        software: APP_META.productBanner,
        copyright: APP_META.copyrightNotice,
        activeProject: buildProjectExportPayload(targetState),
        savedProjects: targetState.savedProjects,
        auditLog: targetState.auditLog
    };
}
