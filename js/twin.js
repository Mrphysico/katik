/**
 * PADE Digital Regulatory Twin Controller (Stage 4)
 * Manages Data Acquisition, Evidence Harmonization, User-Entered Risk Register,
 * and 3-Scenario Simulator (Baseline, Evidence-Gap, Regulatory-Change) without
 * synthetic day-timeline predictions.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import {
    MODULE_INFO,
    RISK_PROBABILITIES,
    RISK_SEVERITIES,
    RISK_STATUSES
} from './config.js';
import { state } from './state.js';
import { computeAllResults, runTwinScenarios } from './calculations.js';
import { canEditProjectData } from './auth.js';
import { $, escapeHtml, setText, show } from './ui.js';

const ENGINE_IDS = ['engine1', 'engine2', 'engine3', 'engine4', 'engine5', 'engine6'];
const ENGINE_LABELS = [
    'Acquiring product, score & evidence data...',
    'Harmonizing evidence (duplicates, conflicts, gaps)...',
    'Reading AW-PMOA engine outputs...',
    'Evaluating user-entered Risk Register...',
    'Running Baseline, Evidence-Gap & Regulatory-Change scenarios...',
    'Finalizing conceptual regulatory readiness signals...'
];

let activeInterval = null;

export function renderRiskRegister() {
    const body = $('riskRegisterBody');
    const canEdit = canEditProjectData(state.userRole);

    if ($('addRiskBtn')) $('addRiskBtn').disabled = !canEdit;
    if ($('draftGapRisksBtn')) $('draftGapRisksBtn').disabled = !canEdit;

    if (!body) return;
    if (!state.risks.length) {
        body.innerHTML =
            '<tr><td colspan="7">No risks recorded yet. Add documented product or evidence risks above (no hard-coded defaults).</td></tr>';
        return;
    }

    body.innerHTML = state.risks
        .map(
            (r, idx) => `
        <tr>
            <td><strong>${escapeHtml(r.riskCode)}</strong></td>
            <td>
                <strong>${escapeHtml(r.risk)}</strong>
                ${r.description ? `<br><small>${escapeHtml(r.description)}</small>` : ''}
                ${r.linkedModule ? `<br><small>Module: ${escapeHtml(r.linkedModule)}</small>` : ''}
            </td>
            <td><span class="pill ${r.severity === 'Critical' || r.severity === 'High' ? 'warn' : 'info'}">${escapeHtml(r.severity)}</span></td>
            <td>${escapeHtml(r.probability)}</td>
            <td>${escapeHtml(r.mitigation || '—')}</td>
            <td><span class="pill ${r.status === 'Closed' ? 'good' : r.status === 'Mitigated' ? 'info' : 'warn'}">${escapeHtml(r.status)}</span></td>
            <td>
                <button type="button" class="btn small danger" data-del-risk="${idx}" ${canEdit ? '' : 'disabled'}>Remove</button>
            </td>
        </tr>
    `
        )
        .join('');

    body.querySelectorAll('[data-del-risk]').forEach((btn) => {
        btn.addEventListener('click', () => {
            if (!canEditProjectData(state.userRole)) return;
            const i = Number(btn.dataset.delRisk);
            state.risks.splice(i, 1);
            state.dirty = true;
            renderRiskRegister();
        });
    });
}

export function addRiskEntry() {
    if (!canEditProjectData(state.userRole)) return;
    const title = ($('riskTitleInput')?.value || '').trim();
    const description = ($('riskDescInput')?.value || '').trim();
    const severity = $('riskSeveritySelect')?.value || RISK_SEVERITIES[1];
    const probability = $('riskProbSelect')?.value || RISK_PROBABILITIES[1];
    const mitigation = ($('riskMitigationInput')?.value || '').trim();
    const linkedModule = $('riskModuleSelect')?.value || '';
    const status = $('riskStatusSelect')?.value || RISK_STATUSES[0];

    const errEl = $('riskFormError');
    if (!title || !mitigation) {
        if (errEl) {
            errEl.textContent = 'Risk description/title and Mitigation strategy are required.';
            errEl.classList.remove('hidden');
        }
        return;
    }
    errEl?.classList.add('hidden');

    state.riskCounter += 1;
    const riskCode = `R${String(state.riskCounter).padStart(3, '0')}`;
    state.risks.push({
        riskCode,
        risk: title,
        description,
        severity,
        probability,
        mitigation,
        linkedModule,
        status,
        sourceType: 'manual'
    });
    state.dirty = true;

    if ($('riskTitleInput')) $('riskTitleInput').value = '';
    if ($('riskDescInput')) $('riskDescInput').value = '';
    if ($('riskMitigationInput')) $('riskMitigationInput').value = '';
    renderRiskRegister();
}

export function populateDraftRisksFromAssessmentGaps() {
    if (!canEditProjectData(state.userRole)) return;
    const computed = computeAllResults(state);
    const created = [];

    if (computed.moduleSummary.totalMissing > 0) {
        const exists = state.risks.some((r) => r.risk.toLowerCase().includes('missing required pa-itd'));
        if (!exists) {
            state.riskCounter += 1;
            state.risks.push({
                riskCode: `R${String(state.riskCounter).padStart(3, '0')}`,
                risk: 'Missing required PA-ITD documentation',
                description: `${computed.moduleSummary.totalMissing} required checklist item(s) across M0–M6 are currently missing.`,
                severity: 'High',
                probability: 'Medium',
                mitigation: 'Upload and accept supporting PDF documentation for all pending M0–M6 checklist items.',
                linkedModule: 'M0–M6',
                status: 'Open',
                sourceType: 'evidence'
            });
            created.push('missing docs');
        }
    }

    if (computed.totalMissingCriteriaCount > 0) {
        const exists = state.risks.some((r) => r.risk.toLowerCase().includes('incomplete pmoa'));
        if (!exists) {
            state.riskCounter += 1;
            state.risks.push({
                riskCode: `R${String(state.riskCounter).padStart(3, '0')}`,
                risk: 'Incomplete PMOA / Risk rationale',
                description: `${computed.totalMissingCriteriaCount} C1–C5 criterion score(s) remain unassessed (score 0).`,
                severity: 'Medium',
                probability: 'Medium',
                mitigation: 'Complete scientific review and attach supporting references for unassessed criteria.',
                linkedModule: 'M0',
                status: 'Open',
                sourceType: 'assessment'
            });
            created.push('incomplete criteria');
        }
    }

    if (computed.highestRiskConstituent && computed.highestRiskConstituent.riskRawScore >= 4) {
        const exists = state.risks.some((r) => r.risk.includes(computed.highestRiskConstituent.name));
        if (!exists) {
            state.riskCounter += 1;
            state.risks.push({
                riskCode: `R${String(state.riskCounter).padStart(3, '0')}`,
                risk: `Elevated C5 risk profile (${computed.highestRiskConstituent.name})`,
                description: `Constituent scored C5 = ${computed.highestRiskConstituent.riskRawScore}/5 (${computed.highestRiskConstituent.riskClassification}).`,
                severity: computed.highestRiskConstituent.riskRawScore >= 5 ? 'Critical' : 'High',
                probability: 'Medium',
                mitigation: 'Document ISO 14971 / clinical risk controls and Benefit–Risk mitigation in M2.',
                linkedModule: 'M2',
                status: 'Open',
                sourceType: 'assessment'
            });
            created.push('high C5');
        }
    }

    if (created.length) {
        state.dirty = true;
        renderRiskRegister();
    }
}

export function initTwinControls() {
    const modSel = $('riskModuleSelect');
    if (modSel && !modSel.options.length) {
        modSel.innerHTML =
            '<option value="">General / All Modules</option>' +
            Object.keys(MODULE_INFO)
                .map((c) => `<option value="${c}">${c} — ${escapeHtml(MODULE_INFO[c].title)}</option>`)
                .join('');
    }
    const sevSel = $('riskSeveritySelect');
    if (sevSel && !sevSel.options.length) {
        sevSel.innerHTML = RISK_SEVERITIES.map((s) => `<option value="${s}" ${s === 'Medium' ? 'selected' : ''}>${s}</option>`).join('');
    }
    const probSel = $('riskProbSelect');
    if (probSel && !probSel.options.length) {
        probSel.innerHTML = RISK_PROBABILITIES.map((p) => `<option value="${p}" ${p === 'Medium' ? 'selected' : ''}>${p}</option>`).join('');
    }
    const statSel = $('riskStatusSelect');
    if (statSel && !statSel.options.length) {
        statSel.innerHTML = RISK_STATUSES.map((s) => `<option value="${s}">${s}</option>`).join('');
    }
    renderRiskRegister();
}

export function renderTwinResults() {
    if (!state.twin.executed) return;
    show('twinResults');

    const da = state.twin.dataAcquisition;
    const harm = state.twin.harmonization;
    const scenarios = state.twin.scenarios || [];
    const baseline = scenarios[0];

    // Top 4 honest signals (Section 9.5)
    if (baseline) {
        setText('twinImpactScore', baseline.results.scenarioImpactScore);
        setText('twinGapCount', baseline.results.evidenceGapCount);
        setText('twinRiskSignal', baseline.results.riskSignal);
        setText('twinSignal', baseline.results.regulatoryReadinessSignal);
    }

    // 9.1 Data Acquisition
    const daEl = $('twinDataAcquisitionBody');
    if (daEl && da) {
        daEl.innerHTML = `
            <div class="kv-list">
                <div class="kv-item"><small>Extraction Status</small><strong>${escapeHtml(da.extractionStatus)}</strong></div>
                <div class="kv-item"><small>Extraction Timestamp</small><strong>${escapeHtml(new Date(da.extractionDate).toLocaleString())}</strong></div>
                <div class="kv-item"><small>Data Source</small><strong>${escapeHtml(da.dataSource)}</strong></div>
                <div class="kv-item"><small>Document Versions</small><strong>${escapeHtml(da.documentVersions.join(', '))}</strong></div>
            </div>
            <div class="alert" style="margin-top:12px">
                <strong>Source Documents Identified (${da.sourceDocuments.length}):</strong>
                ${
                    da.sourceDocuments.length
                        ? da.sourceDocuments
                              .map((d) => `${escapeHtml(d.evidenceCode)} (${escapeHtml(d.moduleCode)}: ${escapeHtml(d.documentTitle)} v${escapeHtml(d.version)})`)
                              .join('; ')
                        : 'No active PDF evidence records registered yet.'
                }
            </div>
            <div class="alert ${da.missingInformation.length ? 'warn' : 'good'}" style="margin-bottom:0">
                <strong>Missing Information (${da.missingInformation.length}):</strong>
                ${
                    da.missingInformation.length
                        ? `<ul class="clean-list" style="margin-top:6px">${da.missingInformation.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}</ul>`
                        : 'All product, criterion, and M0–M6 checklist inputs are populated.'
                }
            </div>
        `;
    }

    // 9.2 Evidence Harmonization
    const harmEl = $('twinHarmonizationBody');
    if (harmEl && harm) {
        harmEl.innerHTML = `
            <div class="grid grid-2" style="margin-bottom:12px">
                <div class="metric">
                    <div class="label">Evidence Consistency</div>
                    <div class="value">${Math.round(harm.evidenceConsistency)}%</div>
                    <div class="hint">Penalized for duplicates, conflicts &amp; checklist gaps</div>
                </div>
                <div class="metric">
                    <div class="label">Source Reliability</div>
                    <div class="value">${Math.round(harm.sourceReliability)}%</div>
                    <div class="hint">Derived from SHA-256 verification &amp; citation metadata</div>
                </div>
            </div>
            <div class="alert ${harm.duplicates.length ? 'danger' : 'good'}">
                <strong>Duplicate Evidence Detection (${harm.duplicates.length}):</strong>
                ${harm.duplicates.length ? harm.duplicates.map(escapeHtml).join(' | ') : 'No duplicate SHA-256 hashes or duplicate slot titles detected.'}
            </div>
            <div class="alert ${harm.conflicts.length ? 'danger' : 'good'}">
                <strong>Conflicting Evidence Identification (${harm.conflicts.length}):</strong>
                ${harm.conflicts.length ? harm.conflicts.map(escapeHtml).join(' | ') : 'No conflicting score-to-evidence signals detected.'}
            </div>
            <div class="alert ${harm.missingEvidence.length ? 'warn' : 'good'}" style="margin-bottom:0">
                <strong>Missing / Rejected Evidence Gaps (${harm.missingEvidence.length}):</strong>
                ${harm.missingEvidence.length ? escapeHtml(harm.missingEvidence.slice(0, 8).join('; ')) + (harm.missingEvidence.length > 8 ? ` (+${harm.missingEvidence.length - 8} more)` : '') : 'None.'}
            </div>
        `;
    }

    // 9.4–9.5 Three Scenarios
    const scenEl = $('twinScenariosContainer');
    if (scenEl) {
        scenEl.innerHTML = scenarios
            .map(
                (sc) => `
            <article class="card" style="margin-bottom:14px">
                <div class="constituent-toolbar" style="margin-bottom:8px">
                    <h4 style="font-size:16px">${escapeHtml(sc.name)}</h4>
                    <span class="pill warn">${escapeHtml(sc.results.conceptualLabel)}</span>
                </div>
                <div class="grid grid-4" style="margin-bottom:12px">
                    <div class="metric"><div class="label">Scenario Impact Score</div><div class="value">${sc.results.scenarioImpactScore}</div><div class="hint">0–100 conceptual stress</div></div>
                    <div class="metric"><div class="label">Evidence-Gap Count</div><div class="value">${sc.results.evidenceGapCount}</div><div class="hint">missing/unassessed items</div></div>
                    <div class="metric"><div class="label">Risk Signal</div><div class="value" style="font-size:15px">${escapeHtml(sc.results.riskSignal)}</div></div>
                    <div class="metric"><div class="label">Regulatory Readiness</div><div class="value" style="font-size:15px">${escapeHtml(sc.results.regulatoryReadinessSignal)}</div></div>
                </div>
                <div class="grid grid-2">
                    <div class="formula">
                        <strong>Initial Assumptions &amp; Method</strong>
                        <ul class="clean-list" style="margin-top:6px">${sc.initialAssumptions.map((a) => `<li>${escapeHtml(a)}</li>`).join('')}</ul>
                        <small><strong>Modified Parameters:</strong> ${escapeHtml(sc.modifiedParameters)}</small>
                        <small><strong>Method:</strong> ${escapeHtml(sc.simulationMethod)}</small>
                    </div>
                    <div class="formula">
                        <strong>Input Data &amp; Limitations</strong>
                        <small>RCI=${sc.inputData.rci}, PCI=${sc.inputData.pci}, PMOA-CI=${sc.inputData.pmoaConfidence}%, Checklist=${sc.inputData.moduleCoverage}%, Consistency=${sc.inputData.evidenceConsistency}%, Open Risks=${sc.inputData.openRisks}</small>
                        <small style="margin-top:8px;color:#ffd884"><strong>Limitations:</strong> ${escapeHtml(sc.limitations)}</small>
                    </div>
                </div>
            </article>
        `
            )
            .join('');
    }

    // Target Jurisdiction Readiness Context (No synthetic timeline days)
    const body = $('pathwayBody');
    if (body) {
        const jurisdictions = state.product.targetJurisdictions?.length
            ? state.product.targetJurisdictions
            : ['USFDA (United States)', 'EMA (European Union)', 'CDSCO (India)'];
        const m1Pct = Math.round(state.twin.computed?.moduleSummary?.byModule?.M1?.completenessPct || 0);
        const m6Pct = Math.round(state.twin.computed?.moduleSummary?.byModule?.M6?.completenessPct || 0);
        body.innerHTML = jurisdictions
            .map(
                (jur) => `
            <tr>
                <td><strong>${escapeHtml(jur)}</strong></td>
                <td>M1 Strategy: ${m1Pct}% | M6 Lifecycle: ${m6Pct}%</td>
                <td>${baseline ? escapeHtml(baseline.results.regulatoryReadinessSignal) : '—'}</td>
                <td><span class="pill warn">Conceptual / Not Empirically Validated</span></td>
            </tr>
        `
            )
            .join('');
    }
}

export function animateAndRunTwin() {
    if (activeInterval) {
        clearInterval(activeInterval);
        activeInterval = null;
    }

    let index = 0;
    setText('twinProgressText', 'Initializing PADE Digital Regulatory Twin...');

    ENGINE_IDS.forEach((id) => {
        $(id)?.classList.remove('active');
    });

    const gapPenalty = Number($('twinGapPenalty')?.value ?? 15);
    const regFactor = Number($('twinRegFactor')?.value ?? 1.25);

    activeInterval = setInterval(() => {
        if (index >= ENGINE_IDS.length) {
            clearInterval(activeInterval);
            activeInterval = null;

            const twinResult = runTwinScenarios(state, {
                evidenceGapPenalty: gapPenalty,
                regulatoryChangeFactor: regFactor
            });
            state.twin = {
                ...twinResult,
                params: { evidenceGapPenalty: gapPenalty, regulatoryChangeFactor: regFactor }
            };
            state.computed = twinResult.computed;
            state.dirty = true;

            setText(
                'twinProgressText',
                'Digital Regulatory Twin scenarios complete (conceptual / experimental output).'
            );
            renderTwinResults();
            return;
        }

        $(ENGINE_IDS[index])?.classList.add('active');
        setText('twinProgressText', ENGINE_LABELS[index]);
        index += 1;
    }, 300);
}
