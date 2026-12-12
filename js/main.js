/**
 * PADE Application Entry Point
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import {
    APP_META,
    CONFIDENCE_LEVELS,
    CONSTITUENT_TYPES,
    CRITERIA,
    DEFAULT_WEIGHTS,
    DEVELOPMENT_STAGES,
    DOSAGE_FORMS,
    PRODUCT_CATEGORIES,
    ROUTES_OF_ADMINISTRATION,
    SCORE_DEFINITIONS,
    TARGET_JURISDICTIONS
} from './config.js';
import {
    createConstituent,
    resetState,
    state,
    validateProductAndConstituents
} from './state.js';
import { computeAllResults, normalizeWeights, runTwinScenarios } from './calculations.js';
import {
    canApproveWeights,
    canEditProjectData,
    canEditWeights,
    canReviewAssessments,
    initAuthHandlers,
    isReadOnlyRole,
    signOutSession,
    startSessionTimeoutMonitor,
    stopSessionTimeoutMonitor
} from './auth.js';
import {
    applyImportedPayload,
    buildProjectCsv,
    buildProjectExportPayload,
    buildWorkspaceBackupPayload,
    deleteProjectById,
    duplicateCurrentProject,
    listProjects,
    recordAuditEvent,
    restoreProjectById,
    saveProjectToCloudOrLocal,
    scheduleAutosave,
    validateAndParseImportedProject
} from './storage.js';
import {
    closeEvidenceDeleteModal,
    closeEvidenceEditorModal,
    closeModuleExportModal,
    closePdfPreviewModal,
    renderEvidenceRegistryTable,
    renderModules,
    saveEvidenceEditor,
    setOnEvidenceChanged
} from './modules.js';
import {
    addRiskEntry,
    animateAndRunTwin,
    initTwinControls,
    populateDraftRisksFromAssessmentGaps,
    renderTwinResults
} from './twin.js';
import {
    buildReport,
    downloadFullAssessmentPdf,
    downloadTraceabilityPdf
} from './report.js';
import {
    $,
    closeCalculationModal,
    escapeHtml,
    hide,
    openCalculationModal,
    renderAboutPage,
    renderArchitecturePage,
    renderCreditsPage,
    renderDisclaimerPage,
    renderGlobalFooter,
    renderLogoSvg,
    renderPciMethodologyPage,
    renderPrivacyPage,
    renderRciMethodologyPage,
    renderReleaseHistoryPage,
    renderWelcomeFeatures,
    setText,
    setValue,
    show
} from './ui.js';

const PAGE_TITLES = {
    projects: ['Projects, Backups & Data Management', 'Save, autosave, restore, duplicate, delete, export/import, and inspect audit logs.'],
    setup: ['Product & Constituents', 'Complete product identity and configure two or more constituents.'],
    matrix: ['C1–C5 AW-PMOA Matrix & Weights', 'Review scoring definitions, anchors, and configure normalized weights.'],
    assessment: ['AW-PMOA & Risk Assessment', 'Assess C1–C4 PMOA and C5 Risk separately with supporting evidence metadata.'],
    modules: ['M0–M6 Upload', 'Upload PDF evidence against PA-ITD checklists and manage 5-way traceability.'],
    dashboard: ['Assessment Dashboard', 'Review all 10 indicators, calculation breakdowns, and assessment history.'],
    twin: ['Digital Regulatory Twin', 'Execute Data Acquisition, Evidence Harmonization, Risk Register, and 3 Scenarios.'],
    integrated: ['Integrated Dashboard', 'Combined PADE assessment and Digital Regulatory Twin results.'],
    report: ['PADE Assessment & Traceability Reports', '10-page Full Assessment PDF and Evidence Traceability PDF with SHA-256 integrity hash.']
};

const PUBLIC_ROUTES = {
    home: '/',
    architecture: '/architecture',
    about: '/about',
    credits: '/credits',
    releases: '/releases',
    privacy: '/privacy',
    disclaimer: '/disclaimer',
    'rci-methodology': '/methodology/rci',
    'pci-methodology': '/methodology/pci'
};

const ROUTE_TO_VIEW = Object.fromEntries(
    Object.entries(PUBLIC_ROUTES).map(([view, path]) => [path, view])
);

function syncDocumentTitle(contextTitle) {
    document.title = contextTitle ? `${contextTitle} — ${APP_META.fullTitle}` : APP_META.fullTitle;
}

function navigatePublic(view, anchorId = null, pushHistory = true) {
    const targetView = PUBLIC_ROUTES[view] ? view : 'home';
    state.publicView = targetView;

    if (pushHistory && window.location.pathname !== PUBLIC_ROUTES[targetView]) {
        window.history.pushState({ publicView: targetView }, '', PUBLIC_ROUTES[targetView]);
    }

    document.querySelectorAll('.public-view').forEach((sec) => {
        sec.classList.toggle('active', sec.id === `public-${targetView}`);
    });

    document.querySelectorAll('[data-nav-view]').forEach((btn) => {
        const isActive =
            btn.dataset.navView === targetView ||
            (targetView === 'home' && btn.dataset.navView === 'features' && anchorId === 'featuresSection');
        btn.classList.toggle('active', isActive);
        if (isActive) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
    });

    const viewTitles = {
        home: '',
        architecture: 'Architecture',
        about: 'About PADE',
        credits: 'IP & Software Credits',
        releases: 'Release History',
        privacy: 'Privacy Notice',
        disclaimer: 'Disclaimer',
        'rci-methodology': 'RCI Methodology',
        'pci-methodology': 'PCI Methodology'
    };
    syncDocumentTitle(viewTitles[targetView]);

    if (anchorId) {
        requestAnimationFrame(() => $(anchorId)?.scrollIntoView({ behavior: 'smooth', block: 'start' }));
    } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

function navigateWorkspace(page) {
    state.activePage = page;
    document.querySelectorAll('.page').forEach((el) => el.classList.remove('active'));
    $(`page-${page}`)?.classList.add('active');

    if (state.activePage === 'setup' || state.activePage === 'assessment') {
        applyRolePermissionsUI();
    }
    document.querySelectorAll('.side-menu button[data-page]').forEach((btn) => {
        const isCurrent = btn.dataset.page === page;
        btn.classList.toggle('active', isCurrent);
        if (isCurrent) btn.setAttribute('aria-current', 'page');
        else btn.removeAttribute('aria-current');
    });

    if (PAGE_TITLES[page]) {
        setText('pageTitle', PAGE_TITLES[page][0]);
        setText('pageSubtitle', PAGE_TITLES[page][1]);
        syncDocumentTitle(PAGE_TITLES[page][0]);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

/* =========================================================
   SECTION 4 — PRODUCT IDENTITY & 2+ CONSTITUENTS
========================================================= */

function populateSelectOptions(selectId, options, placeholder) {
    const el = $(selectId);
    if (!el) return;
    el.innerHTML = `<option value="">${escapeHtml(placeholder)}</option>` +
        options.map((o) => `<option value="${escapeHtml(o)}">${escapeHtml(o)}</option>`).join('');
}

function renderSetupStaticControls() {
    populateSelectOptions('productCategory', PRODUCT_CATEGORIES, 'Select product category');
    populateSelectOptions('routeOfAdministration', ROUTES_OF_ADMINISTRATION, 'Select route of administration');
    populateSelectOptions('dosageForm', DOSAGE_FORMS, 'Select dosage form');
    populateSelectOptions('developmentStage', DEVELOPMENT_STAGES, 'Select development stage');

    const jGrid = $('targetJurisdictionsGrid');
    if (jGrid) {
        jGrid.innerHTML = TARGET_JURISDICTIONS.map((jur) => {
            const checked = state.product.targetJurisdictions.includes(jur) ? 'checked' : '';
            return `
                <label class="check-pill">
                    <input type="checkbox" value="${escapeHtml(jur)}" ${checked}>
                    <span>${escapeHtml(jur)}</span>
                </label>
            `;
        }).join('');

        jGrid.querySelectorAll('input[type="checkbox"]').forEach((cb) => {
            cb.addEventListener('change', () => {
                state.product.targetJurisdictions = Array.from(
                    jGrid.querySelectorAll('input[type="checkbox"]:checked')
                ).map((el) => el.value);
            });
        });
    }

    setValue('productName', state.product.name);
    setValue('productInternalId', state.product.internalId);
    setValue('productCategory', state.product.category);
    setValue('productVersion', state.product.version);
    setValue('productDescription', state.product.description);
    setValue('intendedUse', state.product.intendedUse);
    setValue('routeOfAdministration', state.product.routeOfAdministration);
    setValue('dosageForm', state.product.dosageForm);
    setValue('siteOfAction', state.product.siteOfAction);
    setValue('developmentStage', state.product.developmentStage);
    setValue('projectCreatedAt', new Date(state.product.createdAt).toLocaleString());
}

function readProductFields() {
    state.product.name = ($('productName')?.value || '').trim();
    state.product.internalId = ($('productInternalId')?.value || '').trim();
    state.product.category = $('productCategory')?.value || '';
    state.product.version = ($('productVersion')?.value || '').trim();
    state.product.description = ($('productDescription')?.value || '').trim();
    state.product.intendedUse = ($('intendedUse')?.value || '').trim();
    state.product.routeOfAdministration = $('routeOfAdministration')?.value || '';
    state.product.dosageForm = $('dosageForm')?.value || '';
    state.product.siteOfAction = ($('siteOfAction')?.value || '').trim();
    state.product.developmentStage = $('developmentStage')?.value || '';
}

function renderConstituentCards() {
    const container = $('constituentsContainer');
    if (!container) return;

    const canRemove = state.constituents.length > 2;
    container.innerHTML = '';

    state.constituents.forEach((c, idx) => {
        const letter = String.fromCharCode(65 + idx);
        const card = document.createElement('div');
        card.className = 'constituent-card';
        card.innerHTML = `
            <div class="constituent-head-between">
                <div class="constituent-head" style="margin-bottom:0">
                    <div class="constituent-badge">${letter}</div>
                    <div>
                        <strong>Constituent ${letter}</strong>
                        <div class="card-sub" style="margin:0">${escapeHtml(c.role || 'Constituent')}</div>
                    </div>
                </div>
                ${
                    canRemove
                        ? `<button type="button" class="btn small danger" data-remove-const="${idx}" aria-label="Remove Constituent ${letter}">Remove</button>`
                        : '<span class="pill">Required Min. (2)</span>'
                }
            </div>

            <div class="grid grid-2">
                <div class="field">
                    <label for="c-id-${idx}">Constituent ID</label>
                    <input id="c-id-${idx}" type="text" value="${escapeHtml(c.id)}" data-c-field="id">
                </div>
                <div class="field">
                    <label for="c-role-${idx}">Primary or Secondary Role</label>
                    <select id="c-role-${idx}" data-c-field="role">
                        <option value="Primary" ${c.role === 'Primary' ? 'selected' : ''}>Primary</option>
                        <option value="Secondary" ${c.role === 'Secondary' ? 'selected' : ''}>Secondary</option>
                    </select>
                </div>
                <div class="field">
                    <label for="constType-${idx}">Constituent Type <span style="color:#ff8e9c">*</span></label>
                    <select id="constType-${idx}" data-c-field="type">
                        <option value="">Select constituent type</option>
                        ${CONSTITUENT_TYPES.map((t) => `<option value="${escapeHtml(t)}" ${c.type === t ? 'selected' : ''}>${escapeHtml(t)}</option>`).join('')}
                    </select>
                    <div id="err-constType-${idx}" class="field-error hidden"></div>
                </div>
                <div class="field">
                    <label for="constName-${idx}">Constituent Name <span style="color:#ff8e9c">*</span></label>
                    <input id="constName-${idx}" type="text" value="${escapeHtml(c.name)}" placeholder="Enter constituent name" data-c-field="name">
                    <div id="err-constName-${idx}" class="field-error hidden"></div>
                </div>
            </div>

            <div class="field">
                <label for="c-func-${idx}">Intended Function <span style="color:#ff8e9c">*</span></label>
                <input id="c-func-${idx}" type="text" value="${escapeHtml(c.intendedFunction)}" placeholder="Intended therapeutic or delivery function" data-c-field="intendedFunction">
            </div>

            <div class="field">
                <label for="c-moa-${idx}">Mechanism of Action <span style="color:#ff8e9c">*</span></label>
                <textarea id="c-moa-${idx}" placeholder="Describe pharmacological, biological, or mechanical/physical mode of action" data-c-field="mechanismOfAction">${escapeHtml(c.mechanismOfAction)}</textarea>
                <div id="err-constRationale-${idx}" class="field-error hidden"></div>
            </div>

            <div class="field">
                <label for="c-contrib-${idx}">Therapeutic Contribution</label>
                <textarea id="c-contrib-${idx}" placeholder="Describe relative contribution to clinical outcome" data-c-field="therapeuticContribution">${escapeHtml(c.therapeuticContribution)}</textarea>
            </div>

            <div class="field">
                <label for="c-cqa-${idx}">Relevant Quality Attributes</label>
                <input id="c-cqa-${idx}" type="text" value="${escapeHtml(c.qualityAttributes)}" placeholder="e.g. potency, purity, actuation force, sterility" data-c-field="qualityAttributes">
            </div>

            <div class="grid grid-2">
                <div class="field">
                    <label for="c-supp-${idx}">Supporting Evidence</label>
                    <input id="c-supp-${idx}" type="text" value="${escapeHtml(c.supportingEvidence)}" placeholder="Study / dossier reference" data-c-field="supportingEvidence">
                </div>
                <div class="field">
                    <label for="c-regref-${idx}">Regulatory Classification Reference</label>
                    <input id="c-regref-${idx}" type="text" value="${escapeHtml(c.regulatoryReference)}" placeholder="e.g. 21 CFR 3.2(e), EU MDR Rule 14" data-c-field="regulatoryReference">
                </div>
            </div>
        `;

        container.appendChild(card);

        card.querySelectorAll('[data-c-field]').forEach((input) => {
            const field = input.dataset.cField;
            const updateVal = () => {
                state.constituents[idx][field] = input.value;
            };
            input.addEventListener('input', updateVal);
            input.addEventListener('change', updateVal);
        });

        card.querySelector(`[data-remove-const="${idx}"]`)?.addEventListener('click', () => {
            if (state.constituents.length > 2) {
                state.constituents.splice(idx, 1);
                renderConstituentCards();
            }
        });
    });
}

function clearFieldErrors() {
    document.querySelectorAll('.field-error').forEach((el) => {
        el.textContent = '';
        el.classList.add('hidden');
    });
    document.querySelectorAll('.is-invalid').forEach((el) => el.classList.remove('is-invalid'));
}

function runSetupValidation() {
    readProductFields();
    clearFieldErrors();

    const validation = validateProductAndConstituents(state.product, state.constituents);
    const summary = $('setupValidationSummary');

    if (!validation.valid) {
        Object.entries(validation.fieldErrors).forEach(([key, msg]) => {
            const errEl = $(`err-${key}`);
            if (errEl) {
                errEl.textContent = msg;
                errEl.classList.remove('hidden');
            }
            const inputEl = $(key);
            inputEl?.classList.add('is-invalid');
        });

        if (summary) {
            summary.classList.remove('good', 'warn');
            summary.classList.add('danger');
            summary.innerHTML =
                `<strong>Please correct the following before proceeding:</strong><ul class="clean-list" style="margin-top:6px">` +
                validation.errors.map((e) => `<li>${escapeHtml(e)}</li>`).join('') +
                `</ul>`;
        }
        return false;
    }

    if (summary) {
        summary.classList.remove('danger', 'warn');
        summary.classList.add('good');
        summary.textContent = `✓ Product identity and ${state.constituents.length} constituents validated successfully.`;
    }
    return true;
}

/* =========================================================
   SECTION 5 — MATRIX & ADJUSTABLE WEIGHT CONFIGURATION
========================================================= */

function renderMatrixAndWeights() {
    const scoreBody = $('scoreDefinitionsBody');
    if (scoreBody) {
        scoreBody.innerHTML = SCORE_DEFINITIONS.map(
            (d) => `
            <tr>
                <td class="criterion">${d.score}</td>
                <td><strong>${escapeHtml(d.label)}</strong></td>
                <td>${escapeHtml(d.note)}</td>
            </tr>
        `
        ).join('');
    }

    const matrixBody = $('matrixTableBody');
    if (matrixBody) {
        matrixBody.innerHTML = CRITERIA.map(
            (c) => `
            <tr>
                <td class="criterion">${escapeHtml(c.id)}<br>${escapeHtml(c.name)}</td>
                <td class="weight">${(c.weight * 100).toFixed(0)}%</td>
                <td>${escapeHtml(c.evaluates)}</td>
                <td>${escapeHtml(c.anchors[1])}</td>
                <td>${escapeHtml(c.anchors[3])}</td>
                <td>${escapeHtml(c.anchors[5])}</td>
                <td class="${c.domain === 'Risk' ? 'risk-note' : ''}">${escapeHtml(c.interpretation)}</td>
            </tr>
        `
        ).join('');
    }

    renderWeightSettingsPanel();
}

function renderWeightSettingsPanel() {
    const canEdit = canEditWeights(state.userRole);
    const canApprove = canApproveWeights(state.userRole);

    const rolePill = $('weightRoleStatus');
    if (rolePill) {
        rolePill.textContent = canEdit
            ? `${state.userRole} — Edit Authorized`
            : `${state.userRole} — Read-Only for Weights`;
        rolePill.className = `pill ${canEdit ? 'good' : 'warn'}`;
    }

    const norm = normalizeWeights(state.weightConfig.weights);
    const grid = $('weightInputsGrid');
    if (grid) {
        grid.innerHTML = CRITERIA.map((c) => {
            const rawVal = state.weightConfig.weights[c.id];
            const pmoaShare =
                c.domain === 'PMOA'
                    ? `PMOA norm: ${(norm.pmoaNormalized[c.id] * 100).toFixed(1)}%`
                    : `Separate Risk: ${(norm.schemaNormalized[c.id] * 100).toFixed(1)}%`;
            return `
                <div class="formula">
                    <label for="weight-${c.id}" style="display:block;font-size:12px;font-weight:800;margin-bottom:6px">
                        ${escapeHtml(c.id)} — ${escapeHtml(c.name)} (Default: ${DEFAULT_WEIGHTS[c.id].toFixed(2)})
                    </label>
                    <input id="weight-${c.id}" type="number" min="0" max="100" step="0.01"
                        value="${rawVal}" ${canEdit ? '' : 'disabled'}
                        style="width:100%;background:#091628;border:1px solid var(--line);color:white;padding:8px 10px;border-radius:9px">
                    <small>${escapeHtml(pmoaShare)}</small>
                </div>
            `;
        }).join('');
    }

    setValue('weightReason', state.weightConfig.reason);
    if ($('weightReason')) $('weightReason').disabled = !canEdit;
    if ($('applyWeightsBtn')) $('applyWeightsBtn').disabled = !canEdit;
    if ($('resetWeightsBtn')) $('resetWeightsBtn').disabled = !canEdit;
    if ($('approveWeightsBtn')) $('approveWeightsBtn').disabled = !canApprove || state.weightConfig.approvalStatus === 'Default';
    if ($('rejectWeightsBtn')) $('rejectWeightsBtn').disabled = !canApprove || state.weightConfig.approvalStatus === 'Default';

    setText('weightModifiedDate', new Date(state.weightConfig.modifiedAt).toLocaleString());
    setText('weightModifiedBy', state.weightConfig.modifiedBy);
    setText('weightApprovalStatus', state.weightConfig.approvalStatus);
    setText(
        'weightPmoaSumDisplay',
        norm.zeroPmoaWeights ? '0% (Invalid)' : `${(norm.pmoaSum * 100).toFixed(1)}% → Normalized to 100%`
    );

    const auditBody = $('weightAuditBody');
    if (auditBody) {
        if (!state.weightConfig.auditTrail.length) {
            auditBody.innerHTML = '<tr><td colspan="5">No custom weight modifications recorded yet (using default weights).</td></tr>';
        } else {
            auditBody.innerHTML = state.weightConfig.auditTrail
                .slice()
                .reverse()
                .map(
                    (entry) => `
                <tr>
                    <td>${escapeHtml(new Date(entry.date).toLocaleString())}</td>
                    <td>${escapeHtml(entry.user)} (${escapeHtml(entry.role)})</td>
                    <td>${escapeHtml(entry.summary)}</td>
                    <td>${escapeHtml(entry.reason)}</td>
                    <td><span class="pill ${entry.approvalStatus === 'Approved' ? 'good' : entry.approvalStatus === 'Rejected' ? 'warn' : 'info'}">${escapeHtml(entry.approvalStatus)}</span></td>
                </tr>
            `
                )
                .join('');
        }
    }
}

function applyCustomWeights() {
    if (!canEditWeights(state.userRole)) return;
    const alertBox = $('weightValidationAlert');
    const candidate = {};
    CRITERIA.forEach((c) => {
        candidate[c.id] = Number($(`weight-${c.id}`)?.value ?? 0);
    });
    const norm = normalizeWeights(candidate);
    const reason = ($('weightReason')?.value || '').trim();

    if (norm.zeroAllWeights || norm.zeroPmoaWeights) {
        if (alertBox) {
            alertBox.textContent = 'At least one PMOA criterion (C1–C4) must have a positive weight greater than zero.';
            alertBox.classList.remove('hidden');
        }
        return;
    }
    if (!reason || reason.length < 5) {
        if (alertBox) {
            alertBox.textContent = 'Please provide a substantive reason for modifying criterion weights.';
            alertBox.classList.remove('hidden');
        }
        $('weightReason')?.focus();
        return;
    }

    alertBox?.classList.add('hidden');
    const nowIso = new Date().toISOString();
    const userLabel = state.email || 'Workspace User';
    state.weightConfig.weights = { ...norm.schemaNormalized };
    state.weightConfig.reason = reason;
    state.weightConfig.modifiedAt = nowIso;
    state.weightConfig.modifiedBy = `${userLabel} (${state.userRole})`;
    state.weightConfig.approvalStatus = 'Pending Approval';

    const summary = CRITERIA.map((c) => `${c.id}=${norm.schemaNormalized[c.id].toFixed(2)}`).join(', ');
    state.weightConfig.auditTrail.push({
        date: nowIso,
        user: userLabel,
        role: state.userRole,
        summary,
        reason,
        approvalStatus: 'Pending Approval'
    });

    renderWeightSettingsPanel();
    updateLiveAssessmentSummary();
}

function resetWeightsToDefault() {
    if (!canEditWeights(state.userRole)) return;
    const nowIso = new Date().toISOString();
    const userLabel = state.email || 'Workspace User';
    state.weightConfig.weights = { ...DEFAULT_WEIGHTS };
    state.weightConfig.reason = 'Restored default PADE AW-PMOA v1.0 criterion weights';
    state.weightConfig.modifiedAt = nowIso;
    state.weightConfig.modifiedBy = `${userLabel} (${state.userRole})`;
    state.weightConfig.approvalStatus = 'Default';
    state.weightConfig.auditTrail.push({
        date: nowIso,
        user: userLabel,
        role: state.userRole,
        summary: 'Default (0.30, 0.25, 0.15, 0.10, 0.20)',
        reason: state.weightConfig.reason,
        approvalStatus: 'Default'
    });
    $('weightValidationAlert')?.classList.add('hidden');
    renderWeightSettingsPanel();
    updateLiveAssessmentSummary();
}

function updateWeightApproval(newStatus) {
    if (!canApproveWeights(state.userRole)) return;
    state.weightConfig.approvalStatus = newStatus;
    const last = state.weightConfig.auditTrail[state.weightConfig.auditTrail.length - 1];
    if (last) last.approvalStatus = newStatus;
    renderWeightSettingsPanel();
}

/* =========================================================
   SECTION 5.3–5.4 — SEPARATE ASSESSMENT WITH ANCHORS & 7 EVIDENCE FIELDS
========================================================= */

function renderAssessment() {
    const container = $('assessmentContainer');
    if (!container) return;
    container.innerHTML = '';

    state.constituents.forEach((c, idx) => {
        const letter = String.fromCharCode(65 + idx);
        const card = document.createElement('div');
        card.className = 'card';

        const criteriaHtml = CRITERIA.map((cr) => {
            const entry = c.criteriaData[cr.id];
            const scoreVal = Number(entry.score || 0);
            const isMissing = scoreVal === 0;
            const anchorText = isMissing
                ? 'Score 0: No evidence / not assessed — excluded from calculation and flagged as missing.'
                : `Score ${scoreVal}: ${cr.anchors[scoreVal]}`;

            return `
                <div class="criterion-block ${cr.domain === 'Risk' ? 'risk-block' : ''}">
                    <div class="criterion-top">
                        <strong>${escapeHtml(cr.id)} — ${escapeHtml(cr.name)}</strong>
                        <span class="pill ${cr.domain === 'Risk' ? 'warn' : 'info'}">${escapeHtml(cr.domain)}</span>
                    </div>

                    <div class="score-row" style="margin-bottom:8px">
                        <label for="range-${idx}-${cr.id}">Score (0–5)</label>
                        <input id="range-${idx}-${cr.id}" class="score-range" type="range" min="0" max="5" step="1" value="${scoreVal}">
                        <div class="score-value" id="score-val-${idx}-${cr.id}">${scoreVal}</div>
                    </div>

                    <div id="anchor-hint-${idx}-${cr.id}" class="anchor-hint ${isMissing ? 'missing' : ''}">
                        ${escapeHtml(anchorText)}
                    </div>

                    <div class="evidence-subgrid">
                        <div class="field full">
                            <label for="ev-just-${idx}-${cr.id}">Scientific Justification</label>
                            <textarea id="ev-just-${idx}-${cr.id}" placeholder="Explain scientific rationale for this criterion score">${escapeHtml(entry.justification)}</textarea>
                        </div>
                        <div class="field">
                            <label for="ev-doc-${idx}-${cr.id}">Supporting Document</label>
                            <input id="ev-doc-${idx}-${cr.id}" type="text" value="${escapeHtml(entry.supportingDoc)}" placeholder="e.g. Nonclinical PK Report">
                        </div>
                        <div class="field">
                            <label for="ev-ref-${idx}-${cr.id}">Reference Number</label>
                            <input id="ev-ref-${idx}-${cr.id}" type="text" value="${escapeHtml(entry.referenceNo)}" placeholder="e.g. DOC-2026-04">
                        </div>
                        <div class="field">
                            <label for="ev-page-${idx}-${cr.id}">Page Number</label>
                            <input id="ev-page-${idx}-${cr.id}" type="text" value="${escapeHtml(entry.pageNo)}" placeholder="e.g. pp. 12–14">
                        </div>
                        <div class="field">
                            <label for="ev-date-${idx}-${cr.id}">Evidence Date</label>
                            <input id="ev-date-${idx}-${cr.id}" type="date" value="${escapeHtml(entry.evidenceDate)}">
                        </div>
                        <div class="field">
                            <label for="ev-rev-${idx}-${cr.id}">Reviewer</label>
                            <input id="ev-rev-${idx}-${cr.id}" type="text" value="${escapeHtml(entry.reviewer)}" placeholder="Reviewer name">
                        </div>
                        <div class="field">
                            <label for="ev-conf-${idx}-${cr.id}">Confidence Level</label>
                            <select id="ev-conf-${idx}-${cr.id}">
                                <option value="">Select confidence</option>
                                ${CONFIDENCE_LEVELS.map((lvl) => `<option value="${lvl}" ${entry.confidence === lvl ? 'selected' : ''}>${lvl}</option>`).join('')}
                            </select>
                        </div>
                    </div>
                </div>
            `;
        }).join('');

        card.innerHTML = `
            <div class="constituent-head">
                <div class="constituent-badge">${letter}</div>
                <div>
                    <strong>${escapeHtml(c.name || `Constituent ${letter}`)}</strong>
                    <div class="card-sub" style="margin:0">${escapeHtml(c.type || 'Type unset')} • ${escapeHtml(c.role)}</div>
                </div>
            </div>
            ${criteriaHtml}
        `;

        container.appendChild(card);

        // Bind score sliders & evidence inputs
        CRITERIA.forEach((cr) => {
            const range = $(`range-${idx}-${cr.id}`);
            range?.addEventListener('input', () => {
                const val = Number(range.value);
                state.constituents[idx].criteriaData[cr.id].score = val;
                setText(`score-val-${idx}-${cr.id}`, val);
                const hintEl = $(`anchor-hint-${idx}-${cr.id}`);
                if (hintEl) {
                    const missing = val === 0;
                    hintEl.classList.toggle('missing', missing);
                    hintEl.textContent = missing
                        ? 'Score 0: No evidence / not assessed — excluded from calculation and flagged as missing.'
                        : `Score ${val}: ${cr.anchors[val]}`;
                }
                updateLiveAssessmentSummary();
            });

            const fieldMap = [
                [`ev-just-${idx}-${cr.id}`, 'justification'],
                [`ev-doc-${idx}-${cr.id}`, 'supportingDoc'],
                [`ev-ref-${idx}-${cr.id}`, 'referenceNo'],
                [`ev-page-${idx}-${cr.id}`, 'pageNo'],
                [`ev-date-${idx}-${cr.id}`, 'evidenceDate'],
                [`ev-rev-${idx}-${cr.id}`, 'reviewer'],
                [`ev-conf-${idx}-${cr.id}`, 'confidence']
            ];
            fieldMap.forEach(([elId, prop]) => {
                const inputEl = $(elId);
                const sync = () => {
                    state.constituents[idx].criteriaData[cr.id][prop] = inputEl.value;
                    updateLiveAssessmentSummary();
                };
                inputEl?.addEventListener('input', sync);
                inputEl?.addEventListener('change', sync);
            });
        });
    });

    updateLiveAssessmentSummary();
}

function attachViewCalcHandlers(rootEl, computed) {
    rootEl?.querySelectorAll('[data-calc-key]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const key = btn.dataset.calcKey;
            const explanation = computed?.explanations?.[key];
            if (explanation) {
                openCalculationModal(explanation, btn);
            }
        });
    });
}

function updateLiveAssessmentSummary() {
    const computed = computeAllResults(state);
    state.computed = computed;

    const grid = $('liveMetricsGrid');
    if (!grid) return;

    const constituentCards = computed.constituentResults
        .map(
            (cr, idx) => `
        <div class="metric">
            <div class="label">${escapeHtml(cr.name)} — AW-PMOA (P)</div>
            <div class="value">${cr.pmoaScore === null ? 'Not Assessed' : cr.pmoaScore.toFixed(2)}</div>
            <div class="hint">
                Separate Risk R: <strong>${cr.riskScore === null ? 'Missing' : cr.riskScore.toFixed(2)}</strong>
                &nbsp;|&nbsp; Missing: ${cr.missingCriteria.length}
            </div>
            <div style="display:flex;gap:6px;flex-wrap:wrap">
                <button type="button" class="view-calc-btn" data-calc-key="pmoa_${idx}">View Calculation (P)</button>
                <button type="button" class="view-calc-btn" data-calc-key="risk_${idx}">View Calculation (R)</button>
            </div>
        </div>
    `
        )
        .join('');

    const primaryCard = `
        <div class="metric">
            <div class="label">Primary PMOA Contributor</div>
            <div class="value" style="font-size:20px">${escapeHtml(computed.primaryContributor)}</div>
            <div class="hint">
                Diff (ΔP): ${computed.constituentDifference === null ? '—' : computed.constituentDifference.toFixed(2)}
                &nbsp;|&nbsp; Method v${escapeHtml(computed.methodologyVersion)}
            </div>
            <button type="button" class="view-calc-btn" data-calc-key="pmoaPrimary">View Calculation</button>
        </div>
    `;

    grid.innerHTML = constituentCards + primaryCard;
    attachViewCalcHandlers(grid, computed);
}

/* =========================================================
   SECTION 8 — DASHBOARD, TRANSPARENCY, ADAPTIVE MATRIX & HISTORY
========================================================= */

function renderAssessmentDashboard() {
    const computed = computeAllResults(state);
    state.computed = computed;

    const indicators = [
        {
            label: 'Product completeness',
            value: `${Math.round(computed.productCompleteness.score)}%`,
            hint: `${computed.productCompleteness.filledCount} / ${computed.productCompleteness.totalFields} fields`,
            calcKey: 'productCompleteness'
        },
        {
            label: 'Constituent completeness',
            value: `${Math.round(computed.constituentCompleteness.score)}%`,
            hint: `${computed.constituentCompleteness.filledCount} / ${computed.constituentCompleteness.totalFields} fields`,
            calcKey: 'constituentCompleteness'
        },
        {
            label: 'PMOA assessment',
            value: computed.primaryScore === null ? 'Not Assessed' : `${computed.primaryScore.toFixed(2)}`,
            hint: computed.primaryContributor,
            calcKey: 'pmoaPrimary'
        },
        {
            label: 'Evidence completeness',
            value: `${Math.round(computed.evidenceCompleteness)}%`,
            hint: `${computed.totalMissingCriteriaCount} unassessed score(s)`,
            calcKey: 'evidenceCompleteness'
        },
        {
            label: 'PMOA confidence',
            value: `${Math.round(computed.pmoaConfidence)}%`,
            hint: 'Conceptual PMOA-CI',
            calcKey: 'pmoaConfidence'
        },
        {
            label: 'RCI',
            value: `${Math.round(computed.rci)}`,
            hint: 'Regulatory Complexity (conceptual)',
            calcKey: 'rci'
        },
        {
            label: 'PCI',
            value: `${Math.round(computed.pci)}`,
            hint: 'Submission Clarity (conceptual)',
            calcKey: 'pci'
        },
        {
            label: 'Risk level',
            value: computed.highestRiskConstituent ? computed.highestRiskConstituent.riskScore.toFixed(2) : 'Not Assessed',
            hint: computed.highestRiskConstituent ? computed.highestRiskConstituent.riskClassification : 'C5 missing',
            calcKey: 'riskOverall'
        },
        {
            label: 'Module completion',
            value: `${Math.round(computed.moduleCoverage)}%`,
            hint: `Done: ${computed.moduleSummary.totalCompleted} | Pending: ${computed.moduleSummary.totalPending} | Rej: ${computed.moduleSummary.totalRejected} | Miss: ${computed.moduleSummary.totalMissing}`,
            calcKey: 'moduleCompletion'
        },
        {
            label: 'Review status',
            value: computed.reviewStatus,
            hint: `Weights: ${state.weightConfig.approvalStatus}`,
            calcKey: 'reviewStatus'
        }
    ];

    const grid = $('dashboardIndicatorsGrid');
    if (grid) {
        grid.innerHTML = indicators
            .map(
                (ind) => `
            <div class="metric">
                <div class="label">${escapeHtml(ind.label)}</div>
                <div class="value" style="font-size:${ind.value.length > 9 ? '18px' : '26px'}">${escapeHtml(ind.value)}</div>
                <div class="hint">${escapeHtml(ind.hint)}</div>
                <button type="button" class="view-calc-btn" data-calc-key="${escapeHtml(ind.calcKey)}">View Calculation</button>
            </div>
        `
            )
            .join('');
        attachViewCalcHandlers(grid, computed);
    }

    renderCalculationTransparency(computed);
    renderAdaptiveMatrix(computed);
    renderAssessmentSummary(computed);
    renderAssessmentHistory();
}

function renderCalculationTransparency(computed) {
    const cardsEl = $('transparencySummaryCards');
    if (cardsEl) {
        const diffVal = computed.constituentDifference === null ? 'Unavailable' : computed.constituentDifference.toFixed(2);
        cardsEl.innerHTML = `
            <div class="metric">
                <div class="label">Difference Between Constituents (ΔP)</div>
                <div class="value">${escapeHtml(diffVal)}</div>
                <div class="hint">Gap between top two assessed constituents</div>
                <button type="button" class="view-calc-btn" data-calc-key="constituentDifference">View Calculation</button>
            </div>
            <div class="metric">
                <div class="label">Separated Risk Score Range (R)</div>
                <div class="value">${computed.highestRiskConstituent ? computed.highestRiskConstituent.riskScore.toFixed(2) : 'Not Assessed'}</div>
                <div class="hint">R = w₅·C5 (excluded from PMOA P)</div>
                <button type="button" class="view-calc-btn" data-calc-key="riskOverall">View Calculation</button>
            </div>
            <div class="metric">
                <div class="label">Methodology &amp; Missing Evidence</div>
                <div class="value" style="font-size:20px">v${escapeHtml(computed.methodologyVersion)}</div>
                <div class="hint">${computed.totalMissingCriteriaCount} unassessed criterion slot(s) excluded</div>
                <button type="button" class="view-calc-btn" data-calc-key="evidenceCompleteness">View Calculation</button>
            </div>
        `;
        attachViewCalcHandlers(cardsEl, computed);
    }

    const head = $('transparencyTableHead');
    const body = $('transparencyTableBody');
    if (!head || !body) return;

    head.innerHTML = `
        <tr>
            <th>Criterion</th>
            <th>Domain</th>
            <th>Normalized Weight</th>
            ${computed.constituentResults.map((cr) => `<th>${escapeHtml(cr.name)}</th>`).join('')}
        </tr>
    `;

    const rows = CRITERIA.map((c) => {
        const weightDisplay =
            c.domain === 'PMOA'
                ? `${(computed.normalizedWeights.pmoaNormalized[c.id] * 100).toFixed(1)}% (PMOA)`
                : `${(computed.normalizedWeights.schemaNormalized[c.id] * 100).toFixed(1)}% (Risk)`;

        const cells = computed.constituentResults
            .map((cr) => {
                const b = cr.breakdown[c.id];
                if (b.isMissing) {
                    return `<td><span class="pill warn">Missing (Score 0)</span><br><small>Excluded</small></td>`;
                }
                return `<td><strong>Score ${b.score}/5</strong><br>Contribution: ${b.contribution.toFixed(3)}</td>`;
            })
            .join('');

        return `
            <tr>
                <td><strong>${escapeHtml(c.id)}</strong> — ${escapeHtml(c.name)}</td>
                <td>${escapeHtml(c.domain)}</td>
                <td class="weight">${escapeHtml(weightDisplay)}</td>
                ${cells}
            </tr>
        `;
    }).join('');

    const totalsRow = `
        <tr>
            <td colspan="3"><strong>Total Separated PMOA (P) / Risk (R)</strong></td>
            ${computed.constituentResults
                .map(
                    (cr, idx) => `
                <td>
                    <strong>P = ${cr.pmoaScore === null ? 'Not Assessed' : cr.pmoaScore.toFixed(2)}</strong><br>
                    <strong>R = ${cr.riskScore === null ? 'Not Assessed' : cr.riskScore.toFixed(2)}</strong><br>
                    <small>Evidence: ${Math.round(cr.evidenceMetrics.completenessPct)}%</small><br>
                    <button type="button" class="view-calc-btn" data-calc-key="pmoa_${idx}">View P</button>
                    <button type="button" class="view-calc-btn" data-calc-key="risk_${idx}">View R</button>
                </td>
            `
                )
                .join('')}
        </tr>
    `;

    body.innerHTML = rows + totalsRow;
    attachViewCalcHandlers(body, computed);
}

function renderAdaptiveMatrix(computed) {
    const head = $('adaptiveMatrixHead');
    const body = $('adaptiveMatrixBody');
    if (!head || !body) return;

    head.innerHTML = `
        <tr>
            <th>Dimension</th>
            ${computed.constituentResults.map((cr) => `<th>${escapeHtml(cr.name)}</th>`).join('')}
            <th>Integrated Signal</th>
        </tr>
    `;

    body.innerHTML = CRITERIA.map((c) => {
        const scores = computed.constituentResults.map((cr) => ({
            name: cr.name,
            b: cr.breakdown[c.id]
        }));
        const assessed = scores.filter((s) => !s.b.isMissing);
        let signal = 'Not Assessed';
        if (assessed.length > 0) {
            const maxScore = Math.max(...assessed.map((s) => s.b.score));
            const leaders = assessed.filter((s) => s.b.score === maxScore).map((s) => s.name);
            signal =
                leaders.length === assessed.length && assessed.length > 1
                    ? 'Balanced'
                    : `${leaders.join(' & ')} strongest (${maxScore}/5)`;
        }

        const cells = scores
            .map((s) =>
                s.b.isMissing
                    ? '<td><span class="pill warn">Missing (0)</span></td>'
                    : `<td>${s.b.score} / 5</td>`
            )
            .join('');

        return `
            <tr>
                <td><strong>${escapeHtml(c.id)} — ${escapeHtml(c.name)}</strong></td>
                ${cells}
                <td>${escapeHtml(signal)}</td>
            </tr>
        `;
    }).join('');
}

function renderAssessmentSummary(computed) {
    const box = $('assessmentSummary');
    if (!box) return;

    const constituentAlerts = computed.constituentResults
        .map(
            (cr) => `
        <div class="alert">
            <strong>${escapeHtml(cr.name)}</strong> (${escapeHtml(cr.type || 'Type unset')}):
            PMOA Score (P) = <strong>${cr.pmoaScore === null ? 'Not Assessed' : cr.pmoaScore.toFixed(2)}</strong>
            | Separate Risk (R) = <strong>${cr.riskScore === null ? 'Not Assessed' : cr.riskScore.toFixed(2)}</strong>
            | Missing criteria: <strong>${cr.missingCriteria.length ? escapeHtml(cr.missingCriteria.join(', ')) : 'None'}</strong>
        </div>
    `
        )
        .join('');

    box.innerHTML = `
        <div class="alert good">
            <strong>Primary PMOA Contributor:</strong> ${escapeHtml(computed.primaryContributor)}
            (${escapeHtml(computed.classification)})
        </div>
        ${constituentAlerts}
        <div class="alert warn"><strong>Disclaimer:</strong> ${escapeHtml(APP_META.methodologyDisclaimer)}</div>
    `;
}

function renderAssessmentHistory() {
    const body = $('assessmentHistoryBody');
    if (!body) return;

    if (!state.assessmentHistory.length) {
        body.innerHTML = '<tr><td colspan="7">No snapshots saved yet. Click "+ Save Assessment Snapshot" to record PADE-001.</td></tr>';
        return;
    }

    const canReview = canReviewAssessments(state.userRole);
    const canEdit = canEditProjectData(state.userRole);
    body.innerHTML = state.assessmentHistory
        .slice()
        .reverse()
        .map(
            (item, revIdx) => {
                const origIdx = state.assessmentHistory.length - 1 - revIdx;
                return `
                    <tr>
                        <td><strong>${escapeHtml(item.id)}</strong></td>
                        <td>${escapeHtml(item.date)}</td>
                        <td>${escapeHtml(item.methodologyVersion)}</td>
                        <td>${escapeHtml(item.primaryContributor)} (${item.primaryScore === null ? '—' : item.primaryScore.toFixed(2)})</td>
                        <td>RCI: ${Math.round(item.rci)} / PCI: ${Math.round(item.pci)}</td>
                        <td><span class="pill ${item.status === 'Approved' ? 'good' : item.status === 'Reviewed' ? 'info' : 'warn'}">${escapeHtml(item.status)}</span></td>
                        <td>
                            <button type="button" class="btn small ghost" data-hist-restore="${origIdx}" ${canEdit && item.snapshotState ? '' : 'disabled'}>Restore</button>
                            <button type="button" class="btn small" data-hist-status="${origIdx}" data-next="Reviewed" ${canReview ? '' : 'disabled'}>Mark Reviewed</button>
                            <button type="button" class="btn small green" data-hist-status="${origIdx}" data-next="Approved" ${canApproveWeights(state.userRole) ? '' : 'disabled'}>Approve</button>
                        </td>
                    </tr>
                `;
            }
        )
        .join('');

    body.querySelectorAll('[data-hist-restore]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.histRestore);
            const snap = state.assessmentHistory[idx];
            if (snap?.snapshotState) {
                applyImportedPayload(snap.snapshotState);
                renderSetupStaticControls();
                renderConstituentCards();
                renderMatrixAndWeights();
                renderAssessment();
                renderModules();
                renderAssessmentDashboard();
                updateWorkspaceMetaBar();
            }
        });
    });

    body.querySelectorAll('[data-hist-status]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const idx = Number(btn.dataset.histStatus);
            const next = btn.dataset.next;
            if (state.assessmentHistory[idx]) {
                state.assessmentHistory[idx].status = next;
                state.reviewStatus = next;
                state.projectStatus = next;
                renderAssessmentDashboard();
                updateWorkspaceMetaBar();
            }
        });
    });
}

function saveAssessmentSnapshot() {
    const computed = computeAllResults(state);
    state.computed = computed;
    const seq = String(state.assessmentHistory.length + 1).padStart(3, '0');
    const snapshot = {
        id: `PADE-${seq}`,
        date: new Date().toLocaleString(),
        methodologyVersion: computed.methodologyVersion,
        primaryContributor: computed.primaryContributor,
        primaryScore: computed.primaryScore,
        rci: computed.rci,
        pci: computed.pci,
        status: state.reviewStatus || 'Draft',
        computedResults: structuredClone({
            primaryContributor: computed.primaryContributor,
            primaryScore: computed.primaryScore,
            rci: computed.rci,
            pci: computed.pci,
            pmoaConfidence: computed.pmoaConfidence
        }),
        snapshotState: buildProjectExportPayload(state)
    };
    state.assessmentHistory.push(snapshot);
    recordAuditEvent('save_assessment_snapshot', 'assessments', null, { id: snapshot.id });
    renderAssessmentHistory();
    triggerAutosave();
}

/* =========================================================
   INTEGRATED DASHBOARD
========================================================= */

function renderIntegratedDashboard() {
    const computed = computeAllResults(state);
    state.computed = computed;
    const baseline = state.twin?.scenarios?.[0];

    setText('intClassification', `${computed.primaryContributor} (${computed.classification})`);
    setText('intConfidence', `${Math.round(computed.pmoaConfidence)}%`);
    setText('intRCI', Math.round(computed.rci));
    setText('intPCI', Math.round(computed.pci));
    setText('intImpactScore', baseline ? baseline.results.scenarioImpactScore : '—');
    setText('intGapCount', baseline ? baseline.results.evidenceGapCount : '—');
    setText('intRiskSignal', baseline ? baseline.results.riskSignal : '—');
    setText('intTwinSignal', baseline ? baseline.results.regulatoryReadinessSignal : state.twin.signal);

    const head = $('integratedScoreHead');
    const body = $('integratedScoreBody');
    if (head && body) {
        head.innerHTML = `
            <tr>
                <th>Criterion</th>
                <th>Schema Weight</th>
                ${computed.constituentResults.map((cr) => `<th>${escapeHtml(cr.name)}</th>`).join('')}
            </tr>
        `;
        const rows = CRITERIA.map((c) => {
            const w = computed.normalizedWeights.schemaNormalized[c.id];
            const cells = computed.constituentResults
                .map((cr) => {
                    const b = cr.breakdown[c.id];
                    return b.isMissing
                        ? '<td><span class="pill warn">Missing (0)</span></td>'
                        : `<td>Score: ${b.score}<br>Contrib: ${b.contribution.toFixed(3)}</td>`;
                })
                .join('');
            return `<tr><td><strong>${escapeHtml(c.id)}</strong> (${escapeHtml(c.domain)})<br>${escapeHtml(c.name)}</td><td>${(w * 100).toFixed(1)}%</td>${cells}</tr>`;
        }).join('');

        const summaryRow = `
            <tr>
                <td colspan="2"><strong>Separated Totals</strong></td>
                ${computed.constituentResults
                    .map(
                        (cr) => `
                    <td>
                        <strong>PMOA (P): ${cr.pmoaScore === null ? 'Not Assessed' : cr.pmoaScore.toFixed(2)}</strong><br>
                        <strong>Risk (R): ${cr.riskScore === null ? 'Not Assessed' : cr.riskScore.toFixed(2)}</strong>
                    </td>
                `
                    )
                    .join('')}
            </tr>
        `;
        body.innerHTML = rows + summaryRow;
    }

    const recBox = $('finalRecommendations');
    if (recBox) {
        const recs = [];
        if (computed.totalMissingCriteriaCount > 0) {
            recs.push({ cls: 'warn', text: `${computed.totalMissingCriteriaCount} criterion score(s) are unassessed (0) and excluded; provide supporting evidence to complete evaluation.` });
        }
        if (computed.moduleSummary.totalMissing > 0 || computed.moduleSummary.totalRejected > 0) {
            recs.push({ cls: 'warn', text: `Resolve ${computed.moduleSummary.totalMissing} missing and ${computed.moduleSummary.totalRejected} rejected PA-ITD checklist documents.` });
        }
        if (computed.pmoaConfidence < 70) {
            recs.push({ cls: 'warn', text: 'Strengthen evidence metadata and justifications to increase PMOA confidence.' });
        }
        if (baseline?.results?.riskSignal?.includes('Elevated') || baseline?.results?.riskSignal?.includes('Critical')) {
            recs.push({ cls: 'danger', text: `Twin Risk Engine flagged ${baseline.results.riskSignal}; review open items in the Risk Register.` });
        } else {
            recs.push({ cls: 'good', text: `Twin Risk Signal: ${baseline?.results?.riskSignal || 'Assessed'}.` });
        }
        recs.push(
            computed.rci >= 70
                ? { cls: 'danger', text: 'High regulatory complexity signal detected by the conceptual RCI index.' }
                : { cls: 'good', text: 'Regulatory complexity is not classified as high by the conceptual RCI index.' }
        );
        recBox.innerHTML = recs.map((r) => `<div class="alert ${r.cls}">${escapeHtml(r.text)}</div>`).join('');
    }
}

/* =========================================================
   WORKSPACE HEADER, DATA MANAGEMENT, PERMISSIONS & AUTOSAVE
========================================================= */

let pendingDeleteProjectId = null;

function showWorkspaceError(msg) {
    setText('workspaceErrorBanner', msg);
    $('workspaceErrorBanner')?.classList.remove('hidden');
}

function clearWorkspaceError() {
    $('workspaceErrorBanner')?.classList.add('hidden');
}

function updateWorkspaceMetaBar() {
    const shortUid = state.userId ? String(state.userId).slice(0, 12) : 'LOCAL';
    setText('metaUserId', `${shortUid} (${state.email || 'Offline'})`);
    setText('metaCurrentProject', state.product.name || 'Unsaved Draft');
    setText('metaCreatedDate', new Date(state.product.createdAt).toLocaleDateString());
    setText('metaModifiedDate', new Date(state.projectUpdatedAt || Date.now()).toLocaleString());
    setText('metaSoftwareVersion', APP_META.version);
    setText('metaProjectStatus', state.projectStatus || 'Draft');
    setText('metaSavedAssessments', String(state.assessmentHistory.length));

    const autosaveEl = $('autosaveBadge');
    if (autosaveEl) {
        autosaveEl.textContent = state.dirty
            ? 'Unsaved changes'
            : state.lastSavedAt
                ? `Saved ${new Date(state.lastSavedAt).toLocaleTimeString()}`
                : 'Draft';
    }

    const computed = state.computed || computeAllResults(state);
    const notif = $('workspaceNotificationsBar');
    if (notif) {
        const msgs = [];
        if (computed.moduleSummary.totalMissing > 0) {
            msgs.push(`${computed.moduleSummary.totalMissing} missing required checklist document(s)`);
        }
        if (computed.moduleSummary.totalPending > 0) {
            msgs.push(`${computed.moduleSummary.totalPending} pending evidence review(s)`);
        }
        if (msgs.length) {
            notif.textContent = `Workspace Notifications: ${msgs.join(' • ')}.`;
            notif.classList.remove('hidden');
        } else {
            notif.classList.add('hidden');
        }
    }
}

function applyRolePermissionsUI() {
    const readOnly = isReadOnlyRole(state.userRole);
    const canEdit = canEditProjectData(state.userRole);

    const roleSelect = $('activeRoleSwitcher');
    if (roleSelect) {
        roleSelect.value = state.userRole;
        roleSelect.disabled = state.authMode === 'supabase'; // Locked to Postgres profile role when live auth active
        roleSelect.title =
            state.authMode === 'supabase'
                ? 'Role enforced by Supabase Postgres profile & RLS'
                : 'Offline preview role switcher';
    }

    if ($('saveProjectTopBtn')) $('saveProjectTopBtn').disabled = readOnly || !canEdit;
    if ($('saveProjectBtn')) $('saveProjectBtn').disabled = readOnly || !canEdit;
    if ($('duplicateProjectBtn')) $('duplicateProjectBtn').disabled = readOnly || !canEdit;
    if ($('addConstituentBtn')) $('addConstituentBtn').disabled = !canEdit;
    if ($('saveAssessmentSnapshotBtn')) $('saveAssessmentSnapshotBtn').disabled = readOnly;

    ['#page-setup input', '#page-setup select', '#page-setup textarea', '#page-assessment input', '#page-assessment select', '#page-assessment textarea'].forEach((sel) => {
        document.querySelectorAll(sel).forEach((el) => {
            if (el.id !== 'projectCreatedAt') {
                el.disabled = !canEdit;
            }
        });
    });
    if ($('importProjectInput')) $('importProjectInput').disabled = readOnly || !canEdit;
    if ($('runTwinBtn')) $('runTwinBtn').disabled = readOnly;
    if ($('twinGapPenalty')) $('twinGapPenalty').disabled = readOnly;
    if ($('twinRegFactor')) $('twinRegFactor').disabled = readOnly;
    if ($('saveEvEditorBtn')) $('saveEvEditorBtn').disabled = readOnly;
    document.querySelectorAll('#page-modules input[type="file"]').forEach((el) => {
        el.disabled = readOnly || !canEdit;
    });
}

function triggerAutosave() {
    updateWorkspaceMetaBar();
    if (!canEditProjectData(state.userRole)) return;
    scheduleAutosave((res) => {
        if (res?.ok) {
            clearWorkspaceError();
            updateWorkspaceMetaBar();
            if (state.activePage === 'projects') renderProjectsPage();
        }
    });
}

function downloadFile(filename, content, mimeType) {
    const blob = new Blob([content], { type: mimeType });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 500);
}

async function renderProjectsPage() {
    const listRes = await listProjects();
    if (!listRes.ok) {
        showWorkspaceError(`Unable to load saved projects: ${listRes.error}`);
    }
    const q = (state.projectSearchQuery || '').trim().toLowerCase();
    const filtered = (state.savedProjects || []).filter((p) => {
        if (!q) return true;
        return [p.product_name, p.product_category, p.product_version, p.status]
            .filter(Boolean)
            .join(' ')
            .toLowerCase()
            .includes(q);
    });

    const canEdit = canEditProjectData(state.userRole);
    const body = $('savedProjectsBody');
    if (body) {
        body.innerHTML = filtered.length
            ? filtered
                  .map(
                      (p) => `
                <tr>
                    <td><strong>${escapeHtml(p.product_name)}</strong></td>
                    <td>${escapeHtml(p.product_category || '—')}</td>
                    <td>${escapeHtml(p.product_version || '1.0')}</td>
                    <td><span class="pill info">${escapeHtml(p.status || 'Draft')}</span></td>
                    <td>${escapeHtml(new Date(p.created_at).toLocaleDateString())}</td>
                    <td>${escapeHtml(new Date(p.updated_at).toLocaleString())}</td>
                    <td>
                        <div style="display:flex;gap:6px;flex-wrap:wrap">
                            <button type="button" class="btn small ghost" data-proj-restore="${escapeHtml(p.id)}">Restore</button>
                            <button type="button" class="btn small danger" data-proj-delete="${escapeHtml(p.id)}" data-proj-name="${escapeHtml(p.product_name)}" ${canEdit ? '' : 'disabled'}>Delete</button>
                        </div>
                    </td>
                </tr>
            `
                  )
                  .join('')
            : '<tr><td colspan="7">No saved projects found. Click "Save Project" to store the active project.</td></tr>';

        body.querySelectorAll('[data-proj-restore]').forEach((btn) => {
            btn.addEventListener('click', async () => {
                const res = await restoreProjectById(btn.dataset.projRestore);
                if (!res.ok) {
                    showWorkspaceError(res.error);
                    return;
                }
                clearWorkspaceError();
                renderSetupStaticControls();
                renderConstituentCards();
                renderMatrixAndWeights();
                renderAssessment();
                renderModules();
                initTwinControls();
                renderAssessmentDashboard();
                updateWorkspaceMetaBar();
                navigateWorkspace('setup');
            });
        });

        body.querySelectorAll('[data-proj-delete]').forEach((btn) => {
            btn.addEventListener('click', () => {
                pendingDeleteProjectId = btn.dataset.projDelete;
                setText(
                    'deleteModalMessage',
                    `Are you sure you want to permanently delete "${btn.dataset.projName}"? This action cannot be undone.`
                );
                show('confirmDeleteModal');
                $('cancelDeleteBtn')?.focus();
            });
        });
    }

    const auditBody = $('auditLogBody');
    if (auditBody) {
        auditBody.innerHTML = state.auditLog.length
            ? state.auditLog
                  .slice()
                  .reverse()
                  .map(
                      (a) => `
                <tr>
                    <td>${escapeHtml(new Date(a.timestamp).toLocaleString())}</td>
                    <td>${escapeHtml(a.actorEmail)}</td>
                    <td>${escapeHtml(a.actorRole)}</td>
                    <td>${escapeHtml(a.action)}</td>
                    <td>${escapeHtml(a.entityTable)}</td>
                </tr>
            `
                  )
                  .join('')
            : '<tr><td colspan="5">No audit log events recorded in this session yet.</td></tr>';
    }
}

/* =========================================================
   APP LIFECYCLE & ROUTING
========================================================= */

function enterWorkspace() {
    state.inWorkspace = true;
    state.inThankYou = false;
    $('publicShell')?.classList.add('hidden');
    $('thankYouPage')?.classList.remove('active');
    $('app')?.classList.add('active');
    applyRolePermissionsUI();
    renderSetupStaticControls();
    renderConstituentCards();
    initTwinControls();
    updateWorkspaceMetaBar();
    startSessionTimeoutMonitor({
        onWarn: () => show('sessionWarningModal'),
        onTimeout: () => {
            hide('sessionWarningModal');
            signOutSession({ onSignedOut: () => exitToPublic('home') });
        }
    });
    navigateWorkspace('setup');
}

function exitToPublic(view = 'home') {
    stopSessionTimeoutMonitor();
    state.inWorkspace = false;
    state.inThankYou = false;
    $('app')?.classList.remove('active');
    $('thankYouPage')?.classList.remove('active');
    $('publicShell')?.classList.remove('hidden');
    navigatePublic(view);
}

function triggerPrintReport() {
    buildReport();
    navigateWorkspace('report');
    setTimeout(() => window.print(), 300);
}

function bootstrap() {
    syncDocumentTitle();

    if ($('navLogoMark')) $('navLogoMark').innerHTML = renderLogoSvg(42, 'nav');
    if ($('sideLogoMark')) $('sideLogoMark').innerHTML = renderLogoSvg(36, 'side');

    const openLoginModal = () => {
        show('loginModal');
        $('loginEmail')?.focus();
    };

    const returnFromMethodology = () => {
        if (state.inWorkspace) {
            $('publicShell')?.classList.add('hidden');
            $('app')?.classList.add('active');
            navigateWorkspace('dashboard');
        } else {
            navigatePublic('architecture');
        }
    };

    renderWelcomeFeatures($('featureStrip'), (view, anchor) => navigatePublic(view, anchor));
    renderArchitecturePage($('public-architecture'), openLoginModal, (v) => navigatePublic(v));
    renderAboutPage($('public-about'), (v) => navigatePublic(v));
    renderCreditsPage($('public-credits'));
    renderReleaseHistoryPage($('public-releases'));
    renderPrivacyPage($('public-privacy'));
    renderDisclaimerPage($('public-disclaimer'));
    renderRciMethodologyPage($('public-rci-methodology'), returnFromMethodology);
    renderPciMethodologyPage($('public-pci-methodology'), returnFromMethodology);

    renderGlobalFooter($('publicFooter'), (v) => navigatePublic(v));
    renderGlobalFooter($('appFooter'), (v) => exitToPublic(v));
    renderGlobalFooter($('thankFooter'), (v) => exitToPublic(v));

    $('brandHomeBtn')?.addEventListener('click', () => navigatePublic('home'));
    document.querySelectorAll('[data-nav-view]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.navView;
            if (target === 'features') navigatePublic('home', 'featuresSection');
            else navigatePublic(target);
        });
    });

    $('exploreBtn')?.addEventListener('click', () => navigatePublic('architecture'));
    $('navLoginBtn')?.addEventListener('click', openLoginModal);
    $('loginBtn')?.addEventListener('click', openLoginModal);

    $('closeCalcModal')?.addEventListener('click', closeCalculationModal);
    $('closePdfPreview')?.addEventListener('click', closePdfPreviewModal);
    $('closeEvEditor')?.addEventListener('click', closeEvidenceEditorModal);
    $('cancelEvEditorBtn')?.addEventListener('click', closeEvidenceEditorModal);
    $('saveEvEditorBtn')?.addEventListener('click', saveEvidenceEditor);
    $('closeModuleExport')?.addEventListener('click', closeModuleExportModal);

    $('staySignedInBtn')?.addEventListener('click', () => {
        hide('sessionWarningModal');
    });

    $('cancelDeleteBtn')?.addEventListener('click', () => {
        pendingDeleteProjectId = null;
        hide('confirmDeleteModal');
    });
    $('confirmDeleteBtn')?.addEventListener('click', async () => {
        if (!pendingDeleteProjectId) return;
        const res = await deleteProjectById(pendingDeleteProjectId);
        pendingDeleteProjectId = null;
        hide('confirmDeleteModal');
        if (!res.ok) showWorkspaceError(res.error);
        else renderProjectsPage();
    });

    $('evidenceSearchInput')?.addEventListener('input', (e) => {
        state.evidenceSearchQuery = e.target.value;
        renderEvidenceRegistryTable();
    });

    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            hide('loginModal');
            hide('verificationSuccessModal');
            hide('confirmDeleteModal');
            closeEvidenceDeleteModal();
            hide('sessionWarningModal');
            closeCalculationModal();
            closePdfPreviewModal();
            closeEvidenceEditorModal();
            closeModuleExportModal();
        }
    });

    setOnEvidenceChanged(() => {
        state.computed = computeAllResults(state);
        if (state.twin?.executed) {
            state.twin = {
                ...state.twin,
                ...runTwinScenarios(state, {
                    evidenceGapPenalty: Number($('twinGapPenalty')?.value || 15),
                    regulatoryChangeFactor: Number($('twinRegFactor')?.value || 1.25)
                })
            };
            renderTwinResults();
        }
        renderAssessmentDashboard();
        updateWorkspaceMetaBar();
        if (state.activePage === 'projects') renderProjectsPage();
        triggerAutosave();
    });

    initAuthHandlers({
        onAuthenticated: enterWorkspace,
        onSessionRestored: enterWorkspace,
        onSignedOut: () => exitToPublic('home')
    });

    // Role switcher in offline mode
    $('activeRoleSwitcher')?.addEventListener('change', (e) => {
        if (state.authMode === 'supabase') return;
        state.userRole = e.target.value;
        applyRolePermissionsUI();
        updateWorkspaceMetaBar();
        renderWeightSettingsPanel();
        renderRiskRegister();
        if (state.activePage === 'modules') renderModules();
        if (state.activePage === 'dashboard') renderAssessmentDashboard();
        if (state.activePage === 'projects') renderProjectsPage();
    });

    // Data Management buttons
    const handleSaveClick = async () => {
        clearWorkspaceError();
        const res = await saveProjectToCloudOrLocal();
        if (!res.ok) {
            showWorkspaceError(`Save failed: ${res.error}`);
            return;
        }
        updateWorkspaceMetaBar();
        if (state.activePage === 'projects') renderProjectsPage();
    };
    $('saveProjectTopBtn')?.addEventListener('click', handleSaveClick);
    $('saveProjectBtn')?.addEventListener('click', handleSaveClick);

    $('duplicateProjectBtn')?.addEventListener('click', async () => {
        const res = await duplicateCurrentProject();
        if (!res.ok) showWorkspaceError(res.error);
        else {
            renderSetupStaticControls();
            updateWorkspaceMetaBar();
            renderProjectsPage();
        }
    });

    $('exportJsonBtn')?.addEventListener('click', () => {
        const payload = buildProjectExportPayload(state);
        downloadFile(
            `PADE_${(state.product.name || 'Project').replace(/\s+/g, '_')}.json`,
            JSON.stringify(payload, null, 2),
            'application/json'
        );
    });

    $('exportCsvBtn')?.addEventListener('click', () => {
        const csv = buildProjectCsv(state);
        downloadFile(
            `PADE_${(state.product.name || 'Assessment').replace(/\s+/g, '_')}.csv`,
            csv,
            'text/csv'
        );
    });

    $('downloadBackupBtn')?.addEventListener('click', () => {
        const backup = buildWorkspaceBackupPayload(state);
        downloadFile(
            `PADE_Backup_${new Date().toISOString().slice(0, 10)}.json`,
            JSON.stringify(backup, null, 2),
            'application/json'
        );
    });

    $('importProjectInput')?.addEventListener('change', async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;
        try {
            const text = await file.text();
            const parsed = validateAndParseImportedProject(text);
            if (!parsed.valid) {
                showWorkspaceError(parsed.error);
                e.target.value = '';
                return;
            }
            applyImportedPayload(parsed.payload);
            clearWorkspaceError();
            renderSetupStaticControls();
            renderConstituentCards();
            renderMatrixAndWeights();
            renderAssessment();
            renderModules();
            initTwinControls();
            renderAssessmentDashboard();
            updateWorkspaceMetaBar();
            await recordAuditEvent('import_project_json', 'projects', null, { file: file.name });
            navigateWorkspace('setup');
        } catch (err) {
            showWorkspaceError(err?.message || 'Unable to read imported file.');
        } finally {
            e.target.value = '';
        }
    });

    $('projectSearchInput')?.addEventListener('input', (e) => {
        state.projectSearchQuery = e.target.value;
        renderProjectsPage();
    });
    $('refreshProjectsBtn')?.addEventListener('click', renderProjectsPage);

    // Setup controls
    $('addConstituentBtn')?.addEventListener('click', () => {
        if (!canEditProjectData(state.userRole)) return;
        state.constituents.push(createConstituent(state.constituents.length));
        renderConstituentCards();
        triggerAutosave();
    });

    $('continueToMatrix')?.addEventListener('click', () => {
        if (!runSetupValidation()) return;
        renderMatrixAndWeights();
        navigateWorkspace('matrix');
    });

    // Weight panel controls
    $('applyWeightsBtn')?.addEventListener('click', () => {
        applyCustomWeights();
        triggerAutosave();
    });
    $('resetWeightsBtn')?.addEventListener('click', () => {
        resetWeightsToDefault();
        triggerAutosave();
    });
    $('approveWeightsBtn')?.addEventListener('click', () => updateWeightApproval('Approved'));
    $('rejectWeightsBtn')?.addEventListener('click', () => updateWeightApproval('Rejected'));

    $('matrixProceed')?.addEventListener('click', () => {
        if (!runSetupValidation()) {
            navigateWorkspace('setup');
            return;
        }
        renderAssessment();
        navigateWorkspace('assessment');
    });

    $('assessmentProceed')?.addEventListener('click', () => {
        renderModules();
        navigateWorkspace('modules');
    });

    $('modulesProceed')?.addEventListener('click', () => {
        renderAssessmentDashboard();
        navigateWorkspace('dashboard');
    });

    $('openRciMethodBtn')?.addEventListener('click', () => {
        $('app')?.classList.remove('active');
        $('publicShell')?.classList.remove('hidden');
        navigatePublic('rci-methodology');
    });
    $('openPciMethodBtn')?.addEventListener('click', () => {
        $('app')?.classList.remove('active');
        $('publicShell')?.classList.remove('hidden');
        navigatePublic('pci-methodology');
    });

    $('saveAssessmentSnapshotBtn')?.addEventListener('click', saveAssessmentSnapshot);

    $('dashboardProceed')?.addEventListener('click', () => {
        state.computed = computeAllResults(state);
        initTwinControls();
        navigateWorkspace('twin');
    });

    // Twin controls
    $('addRiskBtn')?.addEventListener('click', () => {
        addRiskEntry();
        triggerAutosave();
    });
    $('draftGapRisksBtn')?.addEventListener('click', () => {
        populateDraftRisksFromAssessmentGaps();
        triggerAutosave();
    });
    $('runTwinBtn')?.addEventListener('click', animateAndRunTwin);

    $('twinProceed')?.addEventListener('click', () => {
        if (!state.twin.executed) {
            $('twinAlert')?.classList.remove('hidden');
            return;
        }
        $('twinAlert')?.classList.add('hidden');
        renderIntegratedDashboard();
        navigateWorkspace('integrated');
    });

    // Report downloads (2 distinct PDFs + Print fallback)
    const runFullPdf = async () => {
        try {
            clearWorkspaceError();
            await downloadFullAssessmentPdf();
        } catch (err) {
            showWorkspaceError(`Failed to generate Full Assessment PDF: ${err?.message || err}`);
        }
    };
    const runTracePdf = async () => {
        try {
            clearWorkspaceError();
            await downloadTraceabilityPdf();
        } catch (err) {
            showWorkspaceError(`Failed to generate Traceability PDF: ${err?.message || err}`);
        }
    };

    $('downloadPdfBtn')?.addEventListener('click', runFullPdf);
    $('reportDownloadFullBtn')?.addEventListener('click', runFullPdf);
    $('reportDownloadTraceBtn')?.addEventListener('click', runTracePdf);
    $('reportPrintBtn')?.addEventListener('click', triggerPrintReport);

    $('doneBtn')?.addEventListener('click', () => {
        buildReport();
        $('app')?.classList.remove('active');
        $('thankYouPage')?.classList.add('active');
    });

    $('backWelcomeBtn')?.addEventListener('click', () => {
        resetState();
        renderSetupStaticControls();
        renderConstituentCards();
        renderMatrixAndWeights();
        renderAssessment();
        renderModules();
        initTwinControls();
        exitToPublic('home');
    });

    // Sidebar navigation with validation guards
    document.querySelectorAll('.side-menu button[data-page]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const page = btn.dataset.page;
            if (page === 'projects') {
                renderProjectsPage();
            } else if (page === 'matrix' || page === 'assessment') {
                if (!runSetupValidation()) {
                    navigateWorkspace('setup');
                    return;
                }
                if (page === 'matrix') renderMatrixAndWeights();
                if (page === 'assessment') renderAssessment();
            } else if (page === 'modules') {
                renderModules();
            } else if (page === 'dashboard') {
                renderAssessmentDashboard();
            } else if (page === 'twin') {
                initTwinControls();
            } else if (page === 'integrated') {
                if (!state.twin.executed) {
                    setText('twinAlert', 'Complete the Digital Regulatory Twin before opening the Integrated Dashboard.');
                    $('twinAlert')?.classList.remove('hidden');
                    navigateWorkspace('twin');
                    return;
                }
                renderIntegratedDashboard();
            } else if (page === 'report') {
                buildReport();
            }
            navigateWorkspace(page);
        });
    });

    document.querySelectorAll('.side-menu button[data-exit-public]').forEach((btn) => {
        btn.addEventListener('click', () => {
            $('app')?.classList.remove('active');
            $('publicShell')?.classList.remove('hidden');
            navigatePublic(btn.dataset.exitPublic);
        });
    });

    // Live setup field sync + autosave
    [
        'productName',
        'productInternalId',
        'productCategory',
        'productVersion',
        'productDescription',
        'intendedUse',
        'routeOfAdministration',
        'dosageForm',
        'siteOfAction',
        'developmentStage'
    ].forEach((id) => {
        $(id)?.addEventListener('input', () => {
            readProductFields();
            triggerAutosave();
        });
        $(id)?.addEventListener('change', () => {
            readProductFields();
            triggerAutosave();
        });
    });

    const initialView = ROUTE_TO_VIEW[window.location.pathname] || 'home';
    navigatePublic(initialView, null, false);
    window.addEventListener('popstate', () => {
        const view = ROUTE_TO_VIEW[window.location.pathname] || 'home';
        if (!state.inWorkspace && !state.inThankYou) {
            navigatePublic(view, null, false);
        }
    });

    renderSetupStaticControls();
    renderConstituentCards();
    renderMatrixAndWeights();
    renderAssessment();
    renderModules();
    initTwinControls();
    renderAssessmentDashboard();
}

document.addEventListener('DOMContentLoaded', bootstrap);
