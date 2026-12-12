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
import { computeAllResults } from './calculations.js';
import { canReviewAssessments } from './auth.js';
import {
    computeFileSha256,
    createEvidenceRecord,
    filterEvidenceItems,
    formatBytes,
    generateEvidenceCode,
    getAllowedEvidenceStatusesForRole,
    isValidPdfFile,
    validateEvidenceMetadata
} from './evidence.js';
import {
    getEvidenceSignedPreviewUrl,
    getStorageStatus,
    persistEvidenceToSupabase,
    persistModuleStatusToSupabase
} from './storage.js';
import { $, escapeHtml, hide, setMetricBar, setText, show } from './ui.js';

let activePreviewObjectUrl = null;
let editingEvidenceCode = null;
let editorModalTrigger = null;
let previewModalTrigger = null;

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

async function handleChecklistOrModuleUpload({ file, moduleCode, checklistItemKey = '' }) {
    if (!file) return;
    if (!isValidPdfFile(file)) {
        setText('modulesAlert', `${moduleCode} requires a valid PDF file.`);
        $('modulesAlert')?.classList.remove('hidden');
        return;
    }
    $('modulesAlert')?.classList.add('hidden');

    // Supersede any previous active non-superseded item in the same checklist slot
    if (checklistItemKey) {
        state.evidenceItems.forEach((ev) => {
            if (
                ev.moduleCode === moduleCode &&
                ev.checklistItemKey === checklistItemKey &&
                ev.status !== 'Superseded'
            ) {
                ev.status = 'Superseded';
                ev.updatedAt = new Date().toISOString();
            }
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
    const record = createEvidenceRecord({
        file,
        moduleCode,
        checklistItemKey,
        evidenceCode,
        documentTitle: reqDef ? reqDef.label : file.name.replace(/\.pdf$/i, ''),
        documentType: EVIDENCE_TYPES[0],
        classification: guessClassificationForModule(moduleCode),
        author: state.email || 'Regulatory Affairs Researcher',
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
    } else if (syncRes.synced) {
        if (syncRes.storagePath) record.filePath = syncRes.storagePath;
        if (syncRes.storageBucket) record.storageBucket = syncRes.storageBucket;
    }

    state.evidenceItems.push(record);
    if (state.modules[moduleCode]) {
        state.modules[moduleCode].lastModifiedAt = new Date().toISOString();
    }

    renderModules();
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
    if (replacementFile && !isValidPdfFile(replacementFile)) {
        setText('editEvError', 'Replacement file must be a valid PDF.');
        $('editEvError')?.classList.remove('hidden');
        return;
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

    const checklistRows = modMetrics.items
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
            (Completed: ${modMetrics.completedCount}, Pending: ${modMetrics.pendingCount}, Rejected: ${modMetrics.rejectedCount}, Missing: ${modMetrics.missingCount})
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

    body.innerHTML = filtered
        .slice()
        .reverse()
        .map(
            (ev) => `
        <tr>
            <td>
                <strong>${escapeHtml(ev.evidenceCode)}</strong><br>
                <small>${escapeHtml(ev.moduleCode)}${ev.checklistItemKey ? ` / ${escapeHtml(ev.checklistItemKey)}` : ' (Supplemental)'}</small>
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
}

export function renderModules() {
    const container = $('moduleUploads');
    if (!container) return;

    const computed = computeAllResults(state);
    state.computed = computed;
    const canReview = canReviewAssessments(state.userRole);

    container.innerHTML = '';

    Object.keys(MODULE_INFO).forEach((code) => {
        const def = MODULE_INFO[code];
        const modState = state.modules[code];
        const modMetrics = computed.moduleSummary.byModule[code];

        const card = document.createElement('article');
        card.className = 'module-card-full';

        const checklistRows = modMetrics.items
            .map((item) => {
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

                return `
                    <tr>
                        <td><strong>${escapeHtml(item.key)}</strong></td>
                        <td>${escapeHtml(item.label)}</td>
                        <td><span class="pill ${badgeCls}">${escapeHtml(item.bucket.toUpperCase())} (${escapeHtml(item.status)})</span></td>
                        <td>${activeEv ? `<strong>${escapeHtml(activeEv.evidenceCode)}</strong> (v${escapeHtml(activeEv.version)})` : '—'}</td>
                        <td>
                            <div style="display:flex;gap:6px;flex-wrap:wrap;align-items:center">
                                <label class="btn small ghost" style="margin:0;cursor:pointer">
                                    Upload PDF
                                    <input type="file" accept="application/pdf,.pdf" data-mod="${code}" data-req="${escapeHtml(item.key)}" style="display:none">
                                </label>
                                ${
                                    activeEv
                                        ? `<button type="button" class="btn small" data-preview-ev="${escapeHtml(activeEv.evidenceCode)}">Preview</button>
                                           <button type="button" class="btn small" data-edit-ev="${escapeHtml(activeEv.evidenceCode)}">Metadata</button>`
                                        : ''
                                }
                            </div>
                        </td>
                    </tr>
                `;
            })
            .join('');

        const missingItemsText = modMetrics.items
            .filter((i) => i.bucket === 'missing')
            .map((i) => i.key)
            .join(', ');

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

            <div class="progress" aria-label="${escapeHtml(code)} checklist completion">
                <span style="width:${Math.round(modMetrics.completenessPct)}%"></span>
            </div>

            <div class="module-counters">
                <span class="pill good">Checklist Complete: ${Math.round(modMetrics.completenessPct)}% (${modMetrics.completedCount}/${modMetrics.totalRequired})</span>
                <span class="pill info">Pending Review: ${modMetrics.pendingCount}</span>
                <span class="pill warn">Rejected: ${modMetrics.rejectedCount}</span>
                <span class="pill">Missing: ${modMetrics.missingCount}${missingItemsText ? ` (${escapeHtml(missingItemsText)})` : ''}</span>
            </div>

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

            <div style="margin-top:10px;display:flex;justify-content:flex-end">
                <label class="btn small" style="cursor:pointer">
                    + Upload Supplemental ${escapeHtml(code)} PDF
                    <input type="file" accept="application/pdf,.pdf" data-mod="${code}" data-req="" style="display:none">
                </label>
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

        card.querySelectorAll('input[type="file"][data-mod]').forEach((input) => {
            input.addEventListener('change', () => {
                const file = input.files?.[0];
                if (file) {
                    handleChecklistOrModuleUpload({
                        file,
                        moduleCode: input.dataset.mod,
                        checklistItemKey: input.dataset.req || ''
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
        });
    });

    renderEvidenceRegistryTable();
    refreshDocumentationMetrics();
}
