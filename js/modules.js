/**
 * PADE M0–M6 Documentation Modules & Evidence Management Controller
 * Checklist-driven completeness, 12-field metadata, SHA-256 hashing,
 * 5-way traceability, PDF preview, metadata editing, and module export.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import {
    APP_META,
    CRITERIA,
    EVIDENCE_CLASSIFICATIONS,
    EVIDENCE_TYPES,
    MODULE_APPROVAL_STATUSES,
    MODULE_INFO
} from './config.js';
import { state } from './state.js';
import { computeAllResults, runTwinScenarios } from './calculations.js';
import {
    canDeleteEvidence,
    canReviewAssessments,
    canUploadOrReplaceEvidence
} from './auth.js';
import {
    computeFileSha256,
    createEvidenceRecord,
    filterEvidenceItems,
    findEvidenceReferences,
    formatBytes,
    generateEvidenceCode,
    getAllowedEvidenceStatusesForRole,
    nextEvidenceVersion,
    validateEvidenceMetadata,
    validatePdfUploadFile
} from './evidence.js';
import {
    deleteEvidenceFromCloudOrLocal,
    getEvidenceSignedPreviewUrl,
    getStorageStatus,
    persistEvidenceToSupabase,
    persistModuleStatusToSupabase
} from './storage.js';
import { $, escapeHtml, hide, setMetricBar, setText, show, showToast } from './ui.js';

let activePreviewObjectUrl = null;
let editingEvidenceCode = null;
let editorModalTrigger = null;
let previewModalTrigger = null;
let pendingDeleteEvidenceCode = null;
let deleteModalTrigger = null;
let deleteModalHandlersBound = false;
let afterEvidenceChangeCallback = null;

export function setOnEvidenceChanged(fn) {
    afterEvidenceChangeCallback = typeof fn === 'function' ? fn : null;
}

function notifyEvidenceChanged() {
    state.computed = computeAllResults(state);
    if (state.twin?.executed) {
        state.twin = {
            ...state.twin,
            ...runTwinScenarios(state)
        };
    }
    afterEvidenceChangeCallback?.();
}

function trashIconSvg() {
    return `<svg width="13" height="13" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><polyline points="3 6 5 6 21 6"/><path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6"/><path d="M10 11v6"/><path d="M14 11v6"/><path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2"/></svg>`;
}

function revokePreviewUrl() {
    if (activePreviewObjectUrl) {
        URL.revokeObjectURL(activePreviewObjectUrl);
        activePreviewObjectUrl = null;
    }
}

export function closePdfPreviewModal() {
    const frame = $('pdfPreviewFrame');
    if (frame) frame.src = 'about:blank';
    revokePreviewUrl();
    hide('pdfPreviewModal');
    previewModalTrigger?.focus?.();
    previewModalTrigger = null;
}

export function closeEvidenceEditorModal() {
    editingEvidenceCode = null;
    hide('evidenceEditorModal');
    editorModalTrigger?.focus?.();
    editorModalTrigger = null;
}

export function closeModuleExportModal() {
    hide('moduleExportModal');
}

export function closeEvidenceDeleteModal() {
    pendingDeleteEvidenceCode = null;
    hide('evDeleteError');
    hide('evDeleteRefWarning');
    hide('confirmEvidenceDeleteModal');
    deleteModalTrigger?.focus?.();
    deleteModalTrigger = null;
}

function bindEvidenceDeleteModalHandlers() {
    if (deleteModalHandlersBound || typeof document === 'undefined') return;
    const cancelBtn = $('cancelEvDeleteBtn');
    const closeBtn = $('closeEvDeleteModal');
    const confirmBtn = $('confirmEvDeleteBtn');
    if (!cancelBtn && !confirmBtn) return;

    cancelBtn?.addEventListener('click', closeEvidenceDeleteModal);
    closeBtn?.addEventListener('click', closeEvidenceDeleteModal);
    confirmBtn?.addEventListener('click', confirmEvidenceDeletion);
    deleteModalHandlersBound = true;
}

export function openEvidenceDeleteModal(evidenceCode, triggerEl = null) {
    bindEvidenceDeleteModalHandlers();
    if (!canDeleteEvidence(state.userRole)) {
        showToast('Permission denied: your role cannot delete evidence files.', 'danger');
        return;
    }
    const item = state.evidenceItems.find((e) => e.evidenceCode === evidenceCode);
    if (!item) return;

    pendingDeleteEvidenceCode = evidenceCode;
    deleteModalTrigger = triggerEl;

    setText(
        'evDeleteModalMessage',
        `Delete ${item.documentTitle} (${item.evidenceCode}, v${item.version})? This removes the file and its metadata and cannot be undone.`
    );

    const refs = findEvidenceReferences(item, state);
    const refBox = $('evDeleteRefWarning');
    if (refBox) {
        if (refs.length > 0) {
            refBox.textContent = `Warning: This evidence is referenced by ${refs.join('; ')}.`;
            refBox.classList.remove('hidden');
        } else {
            refBox.textContent = '';
            refBox.classList.add('hidden');
        }
    }

    hide('evDeleteError');
    const confirmBtn = $('confirmEvDeleteBtn');
    if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = 'Delete';
    }

    show('confirmEvidenceDeleteModal');
    confirmBtn?.focus?.();
}

export async function confirmEvidenceDeletion() {
    if (!pendingDeleteEvidenceCode) return;
    const item = state.evidenceItems.find((e) => e.evidenceCode === pendingDeleteEvidenceCode);
    if (!item) {
        closeEvidenceDeleteModal();
        return;
    }

    const confirmBtn = $('confirmEvDeleteBtn');
    if (confirmBtn) {
        confirmBtn.disabled = true;
        confirmBtn.textContent = 'Deleting…';
    }
    hide('evDeleteError');

    const res = await deleteEvidenceFromCloudOrLocal(item);
    if (!res.ok) {
        if (confirmBtn) {
            confirmBtn.disabled = false;
            confirmBtn.textContent = 'Delete';
        }
        setText('evDeleteError', res.error || 'Failed to delete evidence.');
        $('evDeleteError')?.classList.remove('hidden');
        showToast(res.error || 'Failed to delete evidence.', 'danger');
        return;
    }

    const moduleCode = item.moduleCode;
    if (state.modules[moduleCode]) {
        state.modules[moduleCode].lastModifiedAt = new Date().toISOString();
    }

    // Recompute metrics + sync module_status counts cleanly
    const recomputed = computeAllResults(state);
    state.computed = recomputed;
    if (state.modules[moduleCode] && recomputed.moduleSummary?.byModule?.[moduleCode]) {
        await persistModuleStatusToSupabase({
            projectId: state.projectId,
            moduleState: state.modules[moduleCode],
            moduleMetrics: recomputed.moduleSummary.byModule[moduleCode]
        });
    }

    closeEvidenceDeleteModal();
    renderModules();
    notifyEvidenceChanged();
    showToast(
        `Deleted "${item.documentTitle}" (${item.evidenceCode}, v${item.version}). Checklist slot reset to Missing.`,
        'good'
    );
}

export function refreshDocumentationMetrics() {
    const computed = computeAllResults(state);
    state.computed = computed;
    const summary = computed.moduleSummary;

    setMetricBar('moduleCoverage', summary.overallCompletenessPct);
    setMetricBar('evidenceCoverage', computed.evidenceCompleteness);
    setMetricBar('docReadiness', summary.overallSubmissionPct);
    setMetricBar('pmoaEvidence', computed.justificationCompleteness);

    setText(
        'moduleSummaryCounts',
        `Completed (Accepted): ${summary.totalCompleted} | Pending: ${summary.totalPending} | Rejected: ${summary.totalRejected} | Missing: ${summary.totalMissing} (of ${summary.totalRequired} required items)`
    );
    setText('storageModeBanner', getStorageStatus());

    renderEvidenceNotifications(summary);
}

function renderEvidenceNotifications(summary) {
    const el = $('evidenceNotifications');
    if (!el) return;
    const alerts = [];
    if (summary.totalMissing > 0) {
        alerts.push(`${summary.totalMissing} required checklist document(s) remain missing across M0–M6.`);
    }
    if (summary.totalPending > 0) {
        alerts.push(`${summary.totalPending} checklist item(s) are pending review / acceptance.`);
    }
    if (summary.totalRejected > 0) {
        alerts.push(`${summary.totalRejected} checklist item(s) were rejected and require replacement.`);
    }
    if (!alerts.length) {
        el.className = 'alert good';
        el.textContent = '✓ All required PA-ITD M0–M6 checklist documents are Accepted.';
    } else {
        el.className = 'alert warn';
        el.innerHTML = `<strong>Documentation Notifications:</strong> ${escapeHtml(alerts.join(' '))}`;
    }
}

async function handleChecklistOrModuleUpload({
    file,
    moduleCode,
    checklistItemKey = '',
    replaceEvidenceCode = '',
    triggerLabel = null
}) {
    if (!file) return;
    if (!canUploadOrReplaceEvidence(state.userRole)) {
        const msg = 'Your role does not permit uploading or replacing PDF evidence.';
        setText('modulesAlert', msg);
        $('modulesAlert')?.classList.remove('hidden');
        showToast(msg, 'danger');
        return;
    }

    const check = validatePdfUploadFile(file);
    if (!check.valid) {
        setText('modulesAlert', `${moduleCode}: ${check.error}`);
        $('modulesAlert')?.classList.remove('hidden');
        showToast(check.error, 'danger');
        return;
    }
    $('modulesAlert')?.classList.add('hidden');

    const originalLabelHtml = triggerLabel?.innerHTML;
    if (triggerLabel) {
        triggerLabel.classList.add('is-loading');
        const labelSpan = triggerLabel.querySelector('.upload-btn-text');
        if (labelSpan) labelSpan.textContent = 'Uploading…';
    }

    try {
        let previousRecord = null;
        if (replaceEvidenceCode) {
            previousRecord = state.evidenceItems.find((e) => e.evidenceCode === replaceEvidenceCode) || null;
        } else if (checklistItemKey) {
            previousRecord =
                state.evidenceItems.find(
                    (ev) =>
                        ev.moduleCode === moduleCode &&
                        ev.checklistItemKey === checklistItemKey &&
                        ev.status !== 'Superseded'
                ) || null;
        }

        // Supersede any previous active non-superseded item in the same slot (or explicit Replace target)
        const supersededTargets = [];
        if (previousRecord && previousRecord.status !== 'Superseded') {
            previousRecord.status = 'Superseded';
            previousRecord.updatedAt = new Date().toISOString();
            supersededTargets.push(previousRecord);
        }
        if (checklistItemKey) {
            state.evidenceItems.forEach((ev) => {
                if (
                    ev !== previousRecord &&
                    ev.moduleCode === moduleCode &&
                    ev.checklistItemKey === checklistItemKey &&
                    ev.status !== 'Superseded'
                ) {
                    ev.status = 'Superseded';
                    ev.updatedAt = new Date().toISOString();
                    supersededTargets.push(ev);
                }
            });
        }

        for (const oldRec of supersededTargets) {
            await persistEvidenceToSupabase({
                projectId: state.projectId,
                evidenceRecord: oldRec,
                file: null
            });
        }

        state.evidenceCounter += 1;
        const evidenceCode = generateEvidenceCode(moduleCode, state.evidenceCounter);
        let sha256 = '';
        try {
            sha256 = await computeFileSha256(file);
        } catch {
            sha256 = 'Unavailable (Web Crypto missing)';
        }

        const reqDef = (MODULE_INFO[moduleCode]?.checklist || []).find((r) => r.key === checklistItemKey);
        const nextVer = previousRecord ? nextEvidenceVersion(previousRecord.version) : '1.0';
        const record = createEvidenceRecord({
            file,
            moduleCode,
            checklistItemKey,
            evidenceCode,
            documentTitle: reqDef
                ? reqDef.label
                : previousRecord?.documentTitle || file.name.replace(/\.pdf$/i, ''),
            documentType: previousRecord?.documentType || EVIDENCE_TYPES[0],
            classification: previousRecord?.classification || guessClassificationForModule(moduleCode),
            version: nextVer,
            source: previousRecord?.source || '',
            author: state.email || previousRecord?.author || 'Regulatory Affairs Researcher',
            reviewer: previousRecord?.reviewer || '',
            reference: previousRecord?.reference || '',
            traceability: previousRecord?.traceability || {},
            fileHashSha256: sha256,
            status: 'Uploaded'
        });

        const syncRes = await persistEvidenceToSupabase({
            projectId: state.projectId,
            evidenceRecord: record,
            file
        });
        if (syncRes.mode === 'error') {
            setText('modulesAlert', `Evidence upload saved locally but cloud sync failed: ${syncRes.reason}`);
            $('modulesAlert')?.classList.remove('hidden');
            showToast(`Cloud upload warning: ${syncRes.reason}`, 'danger');
        } else {
            if (syncRes.synced) {
                if (syncRes.storagePath) record.filePath = syncRes.storagePath;
                if (syncRes.storageBucket) record.storageBucket = syncRes.storageBucket;
            }
            showToast(
                previousRecord
                    ? `Replaced with ${record.evidenceCode} (v${record.version}). Previous version marked Superseded.`
                    : `Uploaded ${record.evidenceCode} (v${record.version}) to ${moduleCode}${checklistItemKey ? ` / ${checklistItemKey}` : ''}.`,
                'good'
            );
        }

        state.evidenceItems.push(record);
        if (state.modules[moduleCode]) {
            state.modules[moduleCode].lastModifiedAt = new Date().toISOString();
        }

        const recomputed = computeAllResults(state);
        state.computed = recomputed;
        if (state.modules[moduleCode] && recomputed.moduleSummary?.byModule?.[moduleCode]) {
            await persistModuleStatusToSupabase({
                projectId: state.projectId,
                moduleState: state.modules[moduleCode],
                moduleMetrics: recomputed.moduleSummary.byModule[moduleCode]
            });
        }

        renderModules();
        notifyEvidenceChanged();
    } finally {
        if (triggerLabel) {
            triggerLabel.classList.remove('is-loading');
            if (originalLabelHtml !== undefined) {
                const span = triggerLabel.querySelector('.upload-btn-text');
                if (span && span.textContent === 'Uploading…') {
                    span.textContent = replaceEvidenceCode ? 'Replace' : 'Upload PDF';
                }
            }
        }
    }
}

function guessClassificationForModule(moduleCode) {
    const defaults = {
        M0: 'Regulatory correspondence',
        M1: 'Regulatory correspondence',
        M2: 'Risk assessment',
        M3: 'CMC evidence',
        M4: 'Nonclinical evidence',
        M5: 'Clinical evidence',
        M6: 'Regulatory correspondence'
    };
    return defaults[moduleCode] || EVIDENCE_CLASSIFICATIONS[0];
}

export async function openPdfPreview(evidenceCode, triggerEl = null) {
    const item = state.evidenceItems.find((e) => e.evidenceCode === evidenceCode);
    if (!item) return;

    previewModalTrigger = triggerEl;
    revokePreviewUrl();

    setText('pdfPreviewTitle', `${item.evidenceCode} — ${item.documentTitle}`);
    setText(
        'pdfPreviewMeta',
        `Module: ${item.moduleCode} | Version: ${item.version} | Status: ${item.status} | SHA-256: ${item.fileHashSha256}`
    );

    const frame = $('pdfPreviewFrame');
    const fallback = $('pdfPreviewFallback');

    let previewUrl = null;
    if (item.localFile && typeof URL.createObjectURL === 'function') {
        activePreviewObjectUrl = URL.createObjectURL(item.localFile);
        previewUrl = activePreviewObjectUrl;
    } else if (item.filePath) {
        previewUrl = await getEvidenceSignedPreviewUrl(item.filePath, item.storageBucket);
    }

    if (previewUrl && frame) {
        frame.src = previewUrl;
        frame.classList.remove('hidden');
        fallback?.classList.add('hidden');
    } else {
        if (frame) {
            frame.src = 'about:blank';
            frame.classList.add('hidden');
        }
        if (fallback) {
            fallback.textContent = item.fileName
                ? `File "${item.fileName}" (${formatBytes(item.fileSize)}) is registered in metadata, but no browser file stream or Supabase signed URL is active in this session.`
                : 'No PDF file uploaded for this evidence entry yet.';
            fallback.classList.remove('hidden');
        }
    }

    show('pdfPreviewModal');
    $('closePdfPreview')?.focus();
}

export function openEvidenceEditor(evidenceCode, triggerEl = null) {
    const item = state.evidenceItems.find((e) => e.evidenceCode === evidenceCode);
    if (!item) return;

    editingEvidenceCode = evidenceCode;
    editorModalTrigger = triggerEl;

    const allowedStatuses = getAllowedEvidenceStatusesForRole(state.userRole);
    const statusSel = $('editEvStatus');
    if (statusSel) {
        const options = allowedStatuses.includes(item.status)
            ? allowedStatuses
            : [item.status, ...allowedStatuses];
        statusSel.innerHTML = options
            .map((st) => `<option value="${escapeHtml(st)}" ${st === item.status ? 'selected' : ''}>${escapeHtml(st)}</option>`)
            .join('');
        statusSel.disabled = allowedStatuses.length === 0;
    }

    const classSel = $('editEvClassification');
    if (classSel) {
        classSel.innerHTML = EVIDENCE_CLASSIFICATIONS.map(
            (cl) => `<option value="${escapeHtml(cl)}" ${cl === item.classification ? 'selected' : ''}>${escapeHtml(cl)}</option>`
        ).join('');
    }

    const typeSel = $('editEvDocType');
    if (typeSel) {
        typeSel.innerHTML = EVIDENCE_TYPES.map(
            (tp) => `<option value="${escapeHtml(tp)}" ${tp === item.documentType ? 'selected' : ''}>${escapeHtml(tp)}</option>`
        ).join('');
    }

    const modSel = $('editEvModule');
    if (modSel) {
        modSel.innerHTML = Object.keys(MODULE_INFO)
            .map((code) => `<option value="${code}" ${code === item.moduleCode ? 'selected' : ''}>${code} — ${escapeHtml(MODULE_INFO[code].title)}</option>`)
            .join('');
    }

    const critSel = $('editEvCriterion');
    if (critSel) {
        critSel.innerHTML =
            '<option value="">None / General</option>' +
            CRITERIA.map((c) => `<option value="${c.id}" ${item.traceability?.criterion === c.id ? 'selected' : ''}>${c.id} — ${escapeHtml(c.name)}</option>`).join('');
    }

    $('editEvId').value = item.evidenceCode;
    $('editEvTitle').value = item.documentTitle;
    $('editEvVersion').value = item.version;
    $('editEvDate').value = item.documentDate;
    $('editEvSource').value = item.source;
    $('editEvAuthor').value = item.author;
    $('editEvReviewer').value = item.reviewer;
    $('editEvReference').value = item.reference;
    $('editEvHash').value = item.fileHashSha256;
    $('editEvQualityAttr').value = item.traceability?.qualityAttribute || '';
    $('editEvRisk').value = item.traceability?.risk || '';
    $('editEvConclusion').value = item.traceability?.conclusion || '';
    $('editEvFileInput').value = '';
    $('editEvError')?.classList.add('hidden');

    show('evidenceEditorModal');
    $('editEvTitle')?.focus();
}

export async function saveEvidenceEditor() {
    if (!editingEvidenceCode) return;
    const item = state.evidenceItems.find((e) => e.evidenceCode === editingEvidenceCode);
    if (!item) return;

    const replacementFile = $('editEvFileInput')?.files?.[0] || null;
    if (replacementFile) {
        const fileCheck = validatePdfUploadFile(replacementFile);
        if (!fileCheck.valid) {
            setText('editEvError', fileCheck.error);
            $('editEvError')?.classList.remove('hidden');
            return;
        }
    }

    const updated = {
        ...item,
        documentTitle: ($('editEvTitle')?.value || '').trim(),
        documentType: $('editEvDocType')?.value || item.documentType,
        moduleCode: $('editEvModule')?.value || item.moduleCode,
        classification: $('editEvClassification')?.value || item.classification,
        version: ($('editEvVersion')?.value || '').trim(),
        documentDate: $('editEvDate')?.value || item.documentDate,
        source: ($('editEvSource')?.value || '').trim(),
        author: ($('editEvAuthor')?.value || '').trim(),
        reviewer: ($('editEvReviewer')?.value || '').trim(),
        status: $('editEvStatus')?.value || item.status,
        reference: ($('editEvReference')?.value || '').trim(),
        traceability: {
            module: $('editEvModule')?.value || item.moduleCode,
            criterion: $('editEvCriterion')?.value || '',
            qualityAttribute: ($('editEvQualityAttr')?.value || '').trim(),
            risk: ($('editEvRisk')?.value || '').trim(),
            conclusion: ($('editEvConclusion')?.value || '').trim()
        },
        updatedAt: new Date().toISOString()
    };

    if (replacementFile) {
        updated.localFile = replacementFile;
        updated.fileName = replacementFile.name;
        updated.fileSize = replacementFile.size;
        try {
            updated.fileHashSha256 = await computeFileSha256(replacementFile);
        } catch {
            updated.fileHashSha256 = 'Unavailable (Web Crypto missing)';
        }
    }

    const validation = validateEvidenceMetadata(updated);
    if (!validation.valid) {
        setText('editEvError', validation.errors.join(' '));
        $('editEvError')?.classList.remove('hidden');
        return;
    }

    Object.assign(item, updated);
    if (state.modules[item.moduleCode]) {
        state.modules[item.moduleCode].lastModifiedAt = updated.updatedAt;
    }

    const syncRes = await persistEvidenceToSupabase({
        projectId: state.projectId,
        evidenceRecord: item,
        file: replacementFile
    });
    if (syncRes.mode === 'error') {
        setText('editEvError', `Saved locally, but cloud sync failed: ${syncRes.reason}`);
        $('editEvError')?.classList.remove('hidden');
        return;
    }
    if (syncRes.synced) {
        if (syncRes.storagePath) item.filePath = syncRes.storagePath;
        if (syncRes.storageBucket) item.storageBucket = syncRes.storageBucket;
    }

    closeEvidenceEditorModal();
    renderModules();
    notifyEvidenceChanged();
}

export function exportModuleReport(moduleCode) {
    const computed = computeAllResults(state);
    state.computed = computed;
    const modDef = MODULE_INFO[moduleCode];
    const modState = state.modules[moduleCode];
    const modMetrics = computed.moduleSummary.byModule[moduleCode];
    const linkedEvidence = state.evidenceItems.filter((e) => e.moduleCode === moduleCode);

    const body = $('moduleExportBody');
    if (!body || !modDef || !modMetrics) return;

    setText('moduleExportTitle', `${moduleCode} — ${modDef.title} Report`);

    const groupLines = modMetrics.groupSummary?.length
        ? `<br><strong>Group Completion:</strong> ${modMetrics.groupSummary
              .map(
                  (g) =>
                      `${escapeHtml(g.group)}: ${Math.round(g.completenessPct)}% (${g.completedCount}/${g.totalRequired})`
              )
              .join(' | ')}`
        : '';

    const checklistRows = modMetrics.groupSummary?.length
        ? modMetrics.groupSummary
              .map(
                  (grp) => `
            <tr>
                <td colspan="4" style="background:rgba(91,140,255,0.12);font-weight:700;color:#dce9ff">
                    ${escapeHtml(grp.group)} — ${Math.round(grp.completenessPct)}% (${grp.completedCount}/${grp.totalRequired})
                </td>
            </tr>
            ${grp.items
                .map(
                    (it) => `
            <tr>
                <td><strong>${escapeHtml(it.key)}</strong></td>
                <td>${escapeHtml(it.label)}</td>
                <td>${escapeHtml(it.bucket.toUpperCase())} (${escapeHtml(it.status)})</td>
                <td>${escapeHtml(it.evidenceCode || '—')}</td>
            </tr>`
                )
                .join('')}`
              )
              .join('')
        : modMetrics.items
              .map(
                  (it) => `
        <tr>
            <td><strong>${escapeHtml(it.key)}</strong></td>
            <td>${escapeHtml(it.label)}</td>
            <td>${escapeHtml(it.bucket.toUpperCase())} (${escapeHtml(it.status)})</td>
            <td>${escapeHtml(it.evidenceCode || '—')}</td>
        </tr>
    `
              )
              .join('');

    const evidenceRows = linkedEvidence.length
        ? linkedEvidence
              .map(
                  (ev) => `
            <tr>
                <td>${escapeHtml(ev.evidenceCode)}</td>
                <td>${escapeHtml(ev.documentTitle)} (v${escapeHtml(ev.version)})</td>
                <td>${escapeHtml(ev.classification)}</td>
                <td>${escapeHtml(ev.status)}</td>
                <td><span class="hash-code">${escapeHtml(ev.fileHashSha256)}</span></td>
                <td>Crit: ${escapeHtml(ev.traceability?.criterion || '—')} | Risk: ${escapeHtml(ev.traceability?.risk || '—')}</td>
            </tr>
        `
              )
              .join('')
        : '<tr><td colspan="6">No evidence files registered in this module.</td></tr>';

    body.innerHTML = `
        <div class="alert">
            <strong>Module Overview:</strong> ${escapeHtml(modDef.summary)}<br>
            <strong>Approval Status:</strong> ${escapeHtml(modState?.approvalStatus || 'Draft')} |
            <strong>Last Modified:</strong> ${escapeHtml(new Date(modState?.lastModifiedAt || Date.now()).toLocaleString())}<br>
            <strong>Checklist Completeness:</strong> ${Math.round(modMetrics.completenessPct)}%
            (Completed: ${modMetrics.completedCount}, Pending: ${modMetrics.pendingCount}, Rejected: ${modMetrics.rejectedCount}, Missing: ${modMetrics.missingCount})${groupLines}
        </div>
        <h4 style="margin:12px 0 6px;color:#9fc0ff">Required Checklist</h4>
        <div class="table-wrap">
            <table style="min-width:0">
                <thead><tr><th>Item ID</th><th>Required Document</th><th>Status</th><th>Evidence ID</th></tr></thead>
                <tbody>${checklistRows}</tbody>
            </table>
        </div>
        <h4 style="margin:14px 0 6px;color:#9fc0ff">Linked Evidence Metadata &amp; Hashes</h4>
        <div class="table-wrap">
            <table style="min-width:0">
                <thead><tr><th>Evidence ID</th><th>Title &amp; Version</th><th>Classification</th><th>Status</th><th>SHA-256</th><th>Traceability</th></tr></thead>
                <tbody>${evidenceRows}</tbody>
            </table>
        </div>
        <div class="grid grid-2" style="margin-top:12px">
            <div class="formula"><strong>Scientific Justification</strong><br><small>${escapeHtml(modState?.scientificJustification || 'None recorded.')}</small></div>
            <div class="formula"><strong>Reviewer Comments</strong><br><small>${escapeHtml(modState?.reviewerComments || 'No reviewer comments recorded.')}</small></div>
        </div>
        <div class="alert" style="margin-top:12px;font-size:11.5px">
            <strong>${escapeHtml(APP_META.copyrightNotice)}</strong> ${escapeHtml(APP_META.productBanner)} — ${escapeHtml(APP_META.disclaimer)}
        </div>
    `;

    $('downloadModuleJsonBtn').onclick = () => {
        const payload = {
            exportedAt: new Date().toISOString(),
            software: APP_META.productBanner,
            copyright: APP_META.copyrightNotice,
            module: modDef,
            moduleState: modState,
            checklistMetrics: modMetrics,
            evidence: linkedEvidence.map(({ localFile, ...rest }) => rest)
        };
        const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `PADE_${moduleCode}_Module_Report.json`;
        a.click();
        setTimeout(() => URL.revokeObjectURL(url), 500);
    };

    show('moduleExportModal');
}

export function renderEvidenceRegistryTable() {
    const body = $('evidenceRegistryBody');
    if (!body) return;

    const filtered = filterEvidenceItems(state.evidenceItems, state.evidenceSearchQuery);
    if (!filtered.length) {
        body.innerHTML =
            '<tr><td colspan="7">No evidence items match the current filter. Upload PDFs in M0–M6 below to register evidence.</td></tr>';
        return;
    }

    const canDelete = canDeleteEvidence(state.userRole);

    body.innerHTML = filtered
        .slice()
        .reverse()
        .map(
            (ev) => `
        <tr>
            <td>
                <strong>${escapeHtml(ev.evidenceCode)}</strong><br>
                <small>${escapeHtml(ev.moduleCode)}${ev.checklistItemKey ? ` / ${escapeHtml(ev.checklistItemKey)}` : ' (Supplemental)'}</small>
                ${ev.legacyMigrationNote ? `<br><small style="color:#ffd884">${escapeHtml(ev.legacyMigrationNote)}</small>` : ''}
            </td>
            <td>
                <strong>${escapeHtml(ev.documentTitle)}</strong><br>
                <small>${escapeHtml(ev.documentType)} • v${escapeHtml(ev.version)} • ${escapeHtml(ev.documentDate)}</small>
            </td>
            <td>${escapeHtml(ev.classification)}</td>
            <td><span class="pill ${ev.status === 'Accepted' ? 'good' : ev.status === 'Rejected' ? 'warn' : 'info'}">${escapeHtml(ev.status)}</span></td>
            <td><span class="hash-code" title="${escapeHtml(ev.fileHashSha256)}">${escapeHtml(ev.fileHashSha256.slice(0, 16))}…</span></td>
            <td>
                <small>
                    Crit: ${escapeHtml(ev.traceability?.criterion || '—')}<br>
                    CQA: ${escapeHtml(ev.traceability?.qualityAttribute || '—')}<br>
                    Risk: ${escapeHtml(ev.traceability?.risk || '—')}<br>
                    Concl: ${escapeHtml(ev.traceability?.conclusion || '—')}
                </small>
            </td>
            <td>
                <div style="display:flex;gap:6px;flex-wrap:wrap">
                    <button type="button" class="btn small ghost" data-preview-ev="${escapeHtml(ev.evidenceCode)}">Preview</button>
                    <button type="button" class="btn small" data-edit-ev="${escapeHtml(ev.evidenceCode)}">Edit Metadata</button>
                    ${
                        canDelete
                            ? `<button type="button" class="btn small btn-delete-ev" data-delete-ev="${escapeHtml(ev.evidenceCode)}">${trashIconSvg()}<span>Delete</span></button>`
                            : ''
                    }
                </div>
            </td>
        </tr>
    `
        )
        .join('');

    body.querySelectorAll('[data-preview-ev]').forEach((btn) => {
        btn.addEventListener('click', () => openPdfPreview(btn.dataset.previewEv, btn));
    });
    body.querySelectorAll('[data-edit-ev]').forEach((btn) => {
        btn.addEventListener('click', () => openEvidenceEditor(btn.dataset.editEv, btn));
    });
    body.querySelectorAll('[data-delete-ev]').forEach((btn) => {
        btn.addEventListener('click', () => openEvidenceDeleteModal(btn.dataset.deleteEv, btn));
    });
}

const WORKFLOW_STEP_ARROW_SVG = `<svg width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><line x1="5" y1="12" x2="19" y2="12"/><polyline points="12 5 19 12 12 19"/></svg>`;

function renderStepButtonHtml(code, item, stepClass, showArrow) {
    return `
        <button type="button" class="module-step-btn ${stepClass} status-${escapeHtml(item.bucket)}" data-jump-req="${code}-${escapeHtml(item.key)}" title="${escapeHtml(item.label)} — ${escapeHtml(item.status)}">
            <span class="m0-step-head">
                <span class="m0-step-id">${escapeHtml(item.key)}</span>
                ${showArrow ? WORKFLOW_STEP_ARROW_SVG : '<span class="step-terminal-dot" aria-hidden="true"></span>'}
            </span>
            <span class="m0-step-title">${escapeHtml(item.label)}</span>
        </button>
    `;
}

function renderModuleWorkflowStepper(code, modMetrics) {
    const stepperMeta = {
        M0: {
            colsClass: '',
            ariaLabel: 'M0 15-step regulatory workflow',
            heading: 'Module M0 Workflow — 15 Required Steps (Click any step to jump to its checklist row)'
        },
        M1: {
            colsClass: 'cols-4',
            ariaLabel: 'M1 18-step regulatory strategy workflow',
            heading: 'Module M1 Workflow — 18 Regulatory Strategy Steps (Click any step to jump to its checklist row)'
        },
        M2: {
            grouped: true,
            ariaLabel: 'M2 17-step grouped integrated summaries workflow',
            heading: 'Module M2 Workflow — 17 Integrated Summary Steps Across 4 Groups (Click any step to jump to its checklist row)'
        },
        M4: {
            grouped: true,
            ariaLabel: 'M4 20-step grouped nonclinical documentation workflow',
            heading: 'Module M4 Workflow — 20 Nonclinical Steps Across 4 Groups (Click any step to jump to its checklist row)'
        },
        M5: {
            grouped: true,
            ariaLabel: 'M5 23-step grouped clinical documentation workflow',
            heading: 'Module M5 Workflow — 23 Integrated Clinical Steps Across 5 Groups (Click any step to jump to its checklist row)'
        },
        M6: {
            grouped: true,
            ariaLabel: 'M6 25-step grouped lifecycle and postmarket workflow',
            heading: 'Module M6 Workflow — 25 Lifecycle & Postmarket Steps Across 5 Groups (Click any step to jump to its checklist row)'
        }
    }[code];
    if (!stepperMeta) return '';

    const stepClass = `${code.toLowerCase()}-step-btn`;
    const totalSteps = modMetrics.items.length;

    let bodyHtml = '';
    if (stepperMeta.grouped && modMetrics.groupSummary?.length) {
        let runningIdx = 0;
        const rowsHtml = modMetrics.groupSummary
            .map((grp) => {
                const buttons = grp.items
                    .map((item) => {
                        const showArrow = runningIdx < totalSteps - 1;
                        runningIdx += 1;
                        return renderStepButtonHtml(code, item, stepClass, showArrow);
                    })
                    .join('');
                const pct = Math.round(grp.completenessPct);
                return `
                    <div class="grouped-stepper-row" data-stepper-group="${escapeHtml(grp.group)}">
                        <div class="grouped-stepper-label">
                            <strong>${escapeHtml(grp.group)}</strong>
                            <span class="pill ${pct >= 100 ? 'good' : 'info'}">${pct}% (${grp.completedCount}/${grp.totalRequired})</span>
                        </div>
                        <div class="grouped-stepper-track" style="--group-cols:${grp.items.length}">${buttons}</div>
                    </div>
                `;
            })
            .join('');
        bodyHtml = `<div class="grouped-stepper-rows">${rowsHtml}</div>`;
    } else {
        const stepsHtml = modMetrics.items
            .map((item, idx) => renderStepButtonHtml(code, item, stepClass, idx < totalSteps - 1))
            .join('');
        bodyHtml = `<div class="m0-stepper-grid ${stepperMeta.colsClass}">${stepsHtml}</div>`;
    }

    return `
        <div class="m0-stepper-wrap" role="region" aria-label="${escapeHtml(stepperMeta.ariaLabel)}">
            <div class="m0-stepper-title">
                <strong>${escapeHtml(stepperMeta.heading)}</strong>
                <div class="m0-stepper-legend">
                    <span class="pill good">Accepted</span>
                    <span class="pill info">Uploaded / Under review</span>
                    <span class="pill warn">Rejected</span>
                    <span class="pill">Missing</span>
                </div>
            </div>
            ${bodyHtml}
        </div>
    `;
}

function formatPmoaAssessmentNote(computed, fallbackPrompt) {
    if (computed?.primaryScore !== null && computed?.primaryScore !== undefined) {
        return `Linked to PMOA assessment: ${computed.primaryContributor} (${computed.primaryScore.toFixed(2)}/5.00 — ${computed.classification})`;
    }
    return `Linked to PMOA assessment: ${fallbackPrompt}`;
}

function formatRiskRegisterNote(computed, { moduleCode, tagName, pattern, includeBenefitRisk = false }) {
    const riskCount = state.risks?.length || 0;
    const taggedCount = (state.risks || []).filter(
        (r) => r.linkedModule === moduleCode || pattern.test(r.risk || '')
    ).length;
    const c5Part = computed?.highestRiskConstituent
        ? `; C5 Risk ${computed.highestRiskConstituent.name}: ${computed.highestRiskConstituent.riskScore.toFixed(2)}`
        : '';
    const prefix = includeBenefitRisk ? 'Linked to Benefit–Risk & risk register' : 'Linked to risk register';
    return riskCount > 0
        ? `${prefix} (${riskCount} risk item(s), ${taggedCount} ${tagName}-tagged${c5Part}).`
        : `${prefix} (no user-entered risks recorded yet${c5Part}).`;
}

function getChecklistItemContextNote(code, itemKey, computed) {
    if (
        (code === 'M2' && itemKey === '2.13') ||
        (code === 'M5' && (itemKey === '5.14' || itemKey === '5.21')) ||
        (code === 'M6' && itemKey === '6.10')
    ) {
        return formatPmoaAssessmentNote(
            computed,
            'complete C1–C4 assessment to display primary contributor score.'
        );
    }
    if (code === 'M2' && itemKey === '2.14') {
        const riskCount = state.risks?.length || 0;
        const c5Part = computed?.highestRiskConstituent
            ? `C5 Risk ${computed.highestRiskConstituent.name}: ${computed.highestRiskConstituent.riskScore.toFixed(2)}`
            : 'C5 risk score pending';
        return `Linked to PMOA assessment & Benefit–Risk / Risk Register (${riskCount} register item(s); ${c5Part}).`;
    }
    if (code === 'M4' && itemKey === '4.19') {
        return formatRiskRegisterNote(computed, {
            moduleCode: 'M4',
            tagName: 'nonclinical',
            pattern: /nonclinical|tox|biocompat/i
        });
    }
    if (code === 'M5' && itemKey === '5.20') {
        return formatRiskRegisterNote(computed, {
            moduleCode: 'M5',
            tagName: 'clinical',
            pattern: /clinical|safety|efficacy|failure|benefit/i,
            includeBenefitRisk: true
        });
    }
    if (code === 'M6' && itemKey === '6.19') {
        return formatRiskRegisterNote(computed, {
            moduleCode: 'M6',
            tagName: 'postmarket',
            pattern: /postmarket|surveillance|signal|complaint|benefit|change/i,
            includeBenefitRisk: true
        });
    }
    if (code === 'M6' && (itemKey === '6.20' || itemKey === '6.22')) {
        return 'Conceptual / experimental capability — proposed PADE lifecycle decision-support concept, not a validated regulatory method.';
    }
    return '';
}

function renderChecklistRowHtml({ code, item, computed, canUpload, canDelete }) {
    const activeEv = item.evidenceCode
        ? state.evidenceItems.find((e) => e.evidenceCode === item.evidenceCode)
        : null;
    const badgeCls =
        item.bucket === 'completed'
            ? 'good'
            : item.bucket === 'rejected'
                ? 'warn'
                : item.bucket === 'pending'
                    ? 'info'
                    : '';

    const uploadLabel = canUpload
        ? `<label class="btn small ghost" style="margin:0;cursor:pointer">
                <span class="upload-btn-text">${activeEv ? 'Replace' : 'Upload PDF'}</span>
                <input type="file" accept="application/pdf,.pdf" data-mod="${code}" data-req="${escapeHtml(item.key)}" data-replace-ev="${activeEv ? escapeHtml(activeEv.evidenceCode) : ''}" style="display:none">
           </label>`
        : !activeEv
          ? '<span class="pill">Upload restricted</span>'
          : '';

    const linkedNote = getChecklistItemContextNote(code, item.key, computed);

    return `
        <tr data-req-row="${code}-${escapeHtml(item.key)}">
            <td><strong>${escapeHtml(item.key)}</strong></td>
            <td>
                ${escapeHtml(item.label)}
                ${item.description ? `<br><small style="color:var(--muted)">${escapeHtml(item.description)}</small>` : ''}
                ${linkedNote ? `<br><small class="checklist-link-note">${escapeHtml(linkedNote)}</small>` : ''}
                ${activeEv?.legacyMigrationNote ? `<br><small style="color:#ffd884">${escapeHtml(activeEv.legacyMigrationNote)}</small>` : ''}
            </td>
            <td><span class="pill ${badgeCls}">${escapeHtml(item.bucket.toUpperCase())} (${escapeHtml(item.status)})</span></td>
            <td>${activeEv ? `<strong>${escapeHtml(activeEv.evidenceCode)}</strong> (v${escapeHtml(activeEv.version)})` : '—'}</td>
            <td>
                <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                    ${uploadLabel}
                    ${
                        activeEv
                            ? `<button type="button" class="btn small" data-preview-ev="${escapeHtml(activeEv.evidenceCode)}">Preview</button>
                               <button type="button" class="btn small" data-edit-ev="${escapeHtml(activeEv.evidenceCode)}">Metadata</button>`
                            : ''
                    }
                    ${
                        activeEv && canDelete
                            ? `<button type="button" class="btn small btn-delete-ev" data-delete-ev="${escapeHtml(activeEv.evidenceCode)}">${trashIconSvg()}<span>Delete</span></button>`
                            : ''
                    }
                </div>
            </td>
        </tr>
    `;
}

export function renderModules() {
    bindEvidenceDeleteModalHandlers();
    const container = $('moduleUploads');
    if (!container) return;

    const computed = computeAllResults(state);
    state.computed = computed;
    const canReview = canReviewAssessments(state.userRole);
    const canUpload = canUploadOrReplaceEvidence(state.userRole);
    const canDelete = canDeleteEvidence(state.userRole);

    container.innerHTML = '';

    Object.keys(MODULE_INFO).forEach((code) => {
        const def = MODULE_INFO[code];
        const modState = state.modules[code];
        const modMetrics = computed.moduleSummary.byModule[code];

        const card = document.createElement('article');
        card.className = 'module-card-full';
        card.dataset.moduleCard = code;

        const checklistRows = modMetrics.groupSummary?.length
            ? modMetrics.groupSummary
                  .map((grp) => {
                      const pct = Math.round(grp.completenessPct);
                      const groupHeader = `
                        <tr class="checklist-group-row" data-group-heading="${escapeHtml(grp.group)}">
                            <td colspan="5">
                                <div class="checklist-group-head">
                                    <strong>${escapeHtml(grp.group)}</strong>
                                    <span class="pill ${pct >= 100 ? 'good' : 'info'}">
                                        Group Complete: ${pct}% (${grp.completedCount}/${grp.totalRequired})
                                    </span>
                                </div>
                            </td>
                        </tr>
                      `;
                      const rows = grp.items
                          .map((item) =>
                              renderChecklistRowHtml({ code, item, computed, canUpload, canDelete })
                          )
                          .join('');
                      return groupHeader + rows;
                  })
                  .join('')
            : modMetrics.items
                  .map((item) => renderChecklistRowHtml({ code, item, computed, canUpload, canDelete }))
                  .join('');

        const supplementalItems = state.evidenceItems.filter(
            (e) => e.moduleCode === code && !e.checklistItemKey && e.status !== 'Superseded'
        );
        const supplementalSection = supplementalItems.length
            ? `
                <div class="supplemental-list-box">
                    <h4>Supplemental ${escapeHtml(code)} Uploads (${supplementalItems.length})</h4>
                    <div class="table-wrap">
                        <table class="checklist-table" style="min-width:0">
                            <thead>
                                <tr>
                                    <th>Evidence ID</th>
                                    <th>Document Title</th>
                                    <th>Status</th>
                                    <th>Actions</th>
                                </tr>
                            </thead>
                            <tbody>
                                ${supplementalItems
                                    .map(
                                        (sup) => `
                                    <tr>
                                        <td><strong>${escapeHtml(sup.evidenceCode)}</strong> (v${escapeHtml(sup.version)})</td>
                                        <td>
                                            ${escapeHtml(sup.documentTitle)}
                                            ${sup.legacyMigrationNote ? `<br><small style="color:#ffd884">${escapeHtml(sup.legacyMigrationNote)}</small>` : ''}
                                        </td>
                                        <td><span class="pill ${sup.status === 'Accepted' ? 'good' : sup.status === 'Rejected' ? 'warn' : 'info'}">${escapeHtml(sup.status)}</span></td>
                                        <td>
                                            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                                                ${
                                                    canUpload
                                                        ? `<label class="btn small ghost" style="margin:0;cursor:pointer">
                                                                <span class="upload-btn-text">Replace</span>
                                                                <input type="file" accept="application/pdf,.pdf" data-mod="${code}" data-req="" data-replace-ev="${escapeHtml(sup.evidenceCode)}" style="display:none">
                                                           </label>`
                                                        : ''
                                                }
                                                <button type="button" class="btn small" data-preview-ev="${escapeHtml(sup.evidenceCode)}">Preview</button>
                                                <button type="button" class="btn small" data-edit-ev="${escapeHtml(sup.evidenceCode)}">Metadata</button>
                                                ${
                                                    canDelete
                                                        ? `<button type="button" class="btn small btn-delete-ev" data-delete-ev="${escapeHtml(sup.evidenceCode)}">${trashIconSvg()}<span>Delete</span></button>`
                                                        : ''
                                                }
                                            </div>
                                        </td>
                                    </tr>
                                `
                                    )
                                    .join('')}
                            </tbody>
                        </table>
                    </div>
                </div>
            `
            : '';

        const missingItemsText = modMetrics.items
            .filter((i) => i.bucket === 'missing')
            .map((i) => i.key)
            .join(', ');

        const groupCountersHtml = modMetrics.groupSummary?.length
            ? `
                <div class="module-group-counters">
                    ${modMetrics.groupSummary
                        .map((grp) => {
                            const pct = Math.round(grp.completenessPct);
                            return `<span class="pill ${pct >= 100 ? 'good' : 'info'}" data-group-pill="${escapeHtml(grp.group)}">${escapeHtml(grp.group)}: ${pct}% (${grp.completedCount}/${grp.totalRequired})</span>`;
                        })
                        .join('')}
                </div>
            `
            : '';

        card.innerHTML = `
            <div class="module-header-bar">
                <div>
                    <div class="module-code">${escapeHtml(code)} — ${escapeHtml(def.title)}</div>
                    <p class="card-sub" style="margin-bottom:4px">${escapeHtml(def.summary)}</p>
                    <small style="color:var(--muted)">
                        Last Modified: ${escapeHtml(new Date(modState.lastModifiedAt).toLocaleString())}
                    </small>
                </div>
                <div style="display:flex;gap:8px;align-items:center;flex-wrap:wrap">
                    <span class="pill ${modState.approvalStatus === 'Approved' ? 'good' : 'info'}">
                        ${escapeHtml(modState.approvalStatus)}
                    </span>
                    <button type="button" class="btn small ghost" data-export-mod="${code}">
                        Export Module Report
                    </button>
                </div>
            </div>

            ${renderModuleWorkflowStepper(code, modMetrics)}

            <div class="progress" aria-label="${escapeHtml(code)} checklist completion">
                <span style="width:${Math.round(modMetrics.completenessPct)}%"></span>
            </div>

            <div class="module-counters">
                <span class="pill good">Checklist Complete: ${Math.round(modMetrics.completenessPct)}% (${modMetrics.completedCount}/${modMetrics.totalRequired})</span>
                <span class="pill info">Pending Review: ${modMetrics.pendingCount}</span>
                <span class="pill warn">Rejected: ${modMetrics.rejectedCount}</span>
                <span class="pill">Missing: ${modMetrics.missingCount}${missingItemsText ? ` (${escapeHtml(missingItemsText)})` : ''}</span>
            </div>
            ${groupCountersHtml}

            <div class="table-wrap">
                <table class="checklist-table">
                    <thead>
                        <tr>
                            <th>Req ID</th>
                            <th>Required Document</th>
                            <th>Checklist Status</th>
                            <th>Evidence ID &amp; Version</th>
                            <th>Actions</th>
                        </tr>
                    </thead>
                    <tbody>${checklistRows}</tbody>
                </table>
            </div>

            ${supplementalSection}

            <div style="margin-top:10px;display:flex;justify-content:flex-end">
                ${
                    canUpload
                        ? `<label class="btn small" style="cursor:pointer">
                                <span class="upload-btn-text">+ Upload Supplemental ${escapeHtml(code)} PDF</span>
                                <input type="file" accept="application/pdf,.pdf" data-mod="${code}" data-req="" style="display:none">
                           </label>`
                        : ''
                }
            </div>

            <div class="grid grid-3" style="margin-top:14px">
                <div class="field" style="margin-bottom:0">
                    <label for="mod-just-${code}">Scientific Justification</label>
                    <textarea id="mod-just-${code}" placeholder="Document module-level scientific justification">${escapeHtml(modState.scientificJustification)}</textarea>
                </div>
                <div class="field" style="margin-bottom:0">
                    <label for="mod-rev-${code}">Reviewer Comments</label>
                    <textarea id="mod-rev-${code}" ${canReview ? '' : 'readonly'} placeholder="${canReview ? 'Enter scientific/QA review comments' : 'Reviewer/Admin role required to edit comments'}">${escapeHtml(modState.reviewerComments)}</textarea>
                </div>
                <div class="field" style="margin-bottom:0">
                    <label for="mod-app-${code}">Module Approval Status</label>
                    <select id="mod-app-${code}" ${canReview ? '' : 'disabled'}>
                        ${MODULE_APPROVAL_STATUSES.map((st) => `<option value="${st}" ${modState.approvalStatus === st ? 'selected' : ''}>${st}</option>`).join('')}
                    </select>
                    <button type="button" class="btn small primary" style="margin-top:10px" data-save-mod="${code}">
                        Save ${escapeHtml(code)} Notes
                    </button>
                </div>
            </div>
        `;

        container.appendChild(card);

        card.querySelectorAll('[data-jump-req]').forEach((stepBtn) => {
            stepBtn.addEventListener('click', () => {
                const targetRow = card.querySelector(`[data-req-row="${stepBtn.dataset.jumpReq}"]`);
                if (targetRow) {
                    targetRow.scrollIntoView?.({ behavior: 'smooth', block: 'center' });
                    targetRow.classList.remove('m0-row-highlight');
                    void targetRow.offsetWidth;
                    targetRow.classList.add('m0-row-highlight');
                }
            });
        });

        card.querySelectorAll('input[type="file"][data-mod]').forEach((input) => {
            input.addEventListener('change', async () => {
                const file = input.files?.[0];
                const triggerLabel = input.closest('label');
                input.value = '';
                if (file) {
                    await handleChecklistOrModuleUpload({
                        file,
                        moduleCode: input.dataset.mod,
                        checklistItemKey: input.dataset.req || '',
                        replaceEvidenceCode: input.dataset.replaceEv || '',
                        triggerLabel
                    });
                }
            });
        });

        card.querySelectorAll('[data-preview-ev]').forEach((btn) => {
            btn.addEventListener('click', () => openPdfPreview(btn.dataset.previewEv, btn));
        });
        card.querySelectorAll('[data-edit-ev]').forEach((btn) => {
            btn.addEventListener('click', () => openEvidenceEditor(btn.dataset.editEv, btn));
        });
        card.querySelectorAll('[data-delete-ev]').forEach((btn) => {
            btn.addEventListener('click', () => openEvidenceDeleteModal(btn.dataset.deleteEv, btn));
        });
        card.querySelector(`[data-export-mod="${code}"]`)?.addEventListener('click', () =>
            exportModuleReport(code)
        );
        card.querySelector(`[data-save-mod="${code}"]`)?.addEventListener('click', async () => {
            modState.scientificJustification = ($(`mod-just-${code}`)?.value || '').trim();
            if (canReview) {
                modState.reviewerComments = ($(`mod-rev-${code}`)?.value || '').trim();
                modState.approvalStatus = $(`mod-app-${code}`)?.value || modState.approvalStatus;
            }
            modState.lastModifiedAt = new Date().toISOString();
            await persistModuleStatusToSupabase({
                projectId: state.projectId,
                moduleState: modState,
                moduleMetrics: modMetrics
            });
            renderModules();
            showToast(`Saved ${code} notes and review status.`, 'info');
        });
    });

    renderEvidenceRegistryTable();
    refreshDocumentationMetrics();
}
