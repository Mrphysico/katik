/**
 * PADE 10-Page Assessment Report & Evidence Traceability Report Generator (Stage 4)
 * Generates identical A4 preview and downloadable jsPDF binaries from the single
 * computed result object, with SHA-256 integrity verification hash (NOT a digital signature).
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { jsPDF } from 'jspdf';
import { APP_META, CRITERIA, MODULE_INFO } from './config.js';
import { state } from './state.js';
import { computeAllResults, runTwinScenarios } from './calculations.js';
import { getSupabaseClient } from './storage.js';
import { $, escapeHtml, renderLogoSvg, setText } from './ui.js';

export function generateReportCode() {
    const d = new Date().toISOString().slice(0, 10).replace(/-/g, '');
    const rand = Math.random().toString(36).slice(2, 8).toUpperCase();
    return `RPT-${d}-${rand}`;
}

export async function computeBytesSha256(arrayBuffer) {
    const cryptoApi = globalThis.crypto;
    if (!cryptoApi?.subtle) {
        return 'Unavailable (Web Crypto missing)';
    }
    const digest = await cryptoApi.subtle.digest('SHA-256', arrayBuffer);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

function getEffectiveTwinData() {
    if (state.twin?.executed && state.twin?.scenarios?.length) {
        return state.twin;
    }
    return runTwinScenarios(state, state.twin?.params);
}

function renderReportPageHeader(title, subtitle, meta, pageNum, totalPages) {
    return `
        <header class="report-header">
            <div class="report-brand">
                ${renderLogoSvg(32, `rep-${pageNum}`)}
                <div>
                    <h1>${escapeHtml(title)}</h1>
                    <p>${escapeHtml(subtitle)}</p>
                </div>
            </div>
            <div class="report-meta">
                <div><strong>${escapeHtml(APP_META.productName)}</strong> • SW v${escapeHtml(APP_META.version)} • Method v${escapeHtml(meta.methodologyVersion)}</div>
                <div>Report ID: <strong>${escapeHtml(meta.reportCode)}</strong> • Rev: ${escapeHtml(meta.revision)}</div>
                <div>Product: ${escapeHtml(state.product.name || '—')} | User: ${escapeHtml(meta.userLabel)}</div>
                <div>Generated: ${escapeHtml(meta.generatedAt)} | Page ${pageNum} of ${totalPages}</div>
            </div>
        </header>
    `;
}

function renderReportPageFooter(pageNum, totalPages) {
    return `
        <footer class="report-footer">
            <div>
                <strong>${escapeHtml(APP_META.copyrightNotice)}</strong>
                ${escapeHtml(APP_META.productBanner)}<br>
                ${escapeHtml(APP_META.disclaimer)}
            </div>
            <div>Page ${pageNum} / ${totalPages}</div>
        </footer>
    `;
}

/**
 * Builds the 10-page A4 visual report preview (exact Section 10.1 structure)
 * directly from computeAllResults(state) and twin scenarios.
 */
export function buildReport() {
    const results = computeAllResults(state);
    state.computed = results;
    const twinData = getEffectiveTwinData();
    const baseline = twinData.scenarios?.[0];

    const reportArea = $('reportPrintArea');
    if (!reportArea) return null;

    const totalPages = 10;
    const reportCode = state.lastReportMeta?.reportCode || generateReportCode();
    const generatedAt = new Date().toLocaleString();
    const meta = {
        reportCode,
        generatedAt,
        revision: state.product.version || '1.0',
        methodologyVersion: results.methodologyVersion,
        userLabel: `${state.email || 'Offline User'} (${state.userId || 'LOCAL'})`
    };

    const diffText = results.constituentDifference === null ? '—' : results.constituentDifference.toFixed(2);
    const riskSummaryText = results.highestRiskConstituent
        ? `${results.highestRiskConstituent.riskScore.toFixed(2)} (${results.highestRiskConstituent.riskClassification})`
        : 'Not Assessed';

    const constituentRows = results.constituentResults
        .map((cr, idx) => {
            const c = state.constituents[idx] || {};
            return `
                <tr>
                    <td>${escapeHtml(cr.id)}</td>
                    <td>${escapeHtml(c.role || '—')}</td>
                    <td>${escapeHtml(cr.type || '—')}</td>
                    <td>${escapeHtml(cr.name)}</td>
                    <td>${escapeHtml(c.intendedFunction || '—')}</td>
                    <td>${escapeHtml(c.mechanismOfAction || '—')}</td>
                    <td>${cr.pmoaScore === null ? 'Not Assessed (Missing)' : cr.pmoaScore.toFixed(2)}</td>
                    <td>${cr.riskScore === null ? 'Not Assessed (Missing)' : cr.riskScore.toFixed(2)}</td>
                </tr>
            `;
        })
        .join('');

    const criterionHeaderCells = results.constituentResults
        .map((cr) => `<th>${escapeHtml(cr.name)}</th>`)
        .join('');

    const criterionRows = CRITERIA.map((c) => {
        const w = results.normalizedWeights.schemaNormalized[c.id];
        const perConst = results.constituentResults
            .map((cr) => {
                const b = cr.breakdown[c.id];
                return b.isMissing
                    ? '<td>Not Assessed (Missing)</td>'
                    : `<td>Score: ${b.score}/5<br>Contrib: ${b.contribution.toFixed(3)}</td>`;
            })
            .join('');
        return `<tr><td>${escapeHtml(c.id)} (${escapeHtml(c.domain)})</td><td>${escapeHtml(c.name)}</td><td>${(w * 100).toFixed(1)}%</td>${perConst}</tr>`;
    }).join('');

    const evidenceRows = state.evidenceItems.length
        ? state.evidenceItems
              .map(
                  (ev) => `
            <tr>
                <td>${escapeHtml(ev.evidenceCode)}</td>
                <td>${escapeHtml(ev.documentTitle)} (v${escapeHtml(ev.version)})</td>
                <td>${escapeHtml(ev.moduleCode)}${ev.subModule ? ` / ${escapeHtml(ev.subModule)}` : ''}${ev.checklistItemKey ? ` / ${escapeHtml(ev.checklistItemKey)}` : ''}</td>
                <td>${escapeHtml(ev.classification)}</td>
                <td>${escapeHtml(ev.status)}</td>
                <td>${escapeHtml((ev.fileHashSha256 || '').slice(0, 16))}…</td>
                <td>Crit: ${escapeHtml(ev.traceability?.criterion || '—')} | CQA: ${escapeHtml(ev.traceability?.qualityAttribute || '—')} | Risk: ${escapeHtml(ev.traceability?.risk || '—')}</td>
            </tr>
        `
              )
              .join('')
        : '<tr><td colspan="7">No evidence items registered.</td></tr>';

    const moduleRows = Object.keys(MODULE_INFO)
        .map((code) => {
            const m = results.moduleSummary.byModule[code];
            const ms = state.modules[code];
            const naBadge = m.notApplicableCount ? ` | N/A:${m.notApplicableCount}` : '';
            const missingNote = m.subModuleSummary?.length
                ? `<br><small>8 sub-modules (3A–3H) — ${m.missingCount} applicable missing (${m.notApplicableCount} N/A excluded)</small>`
                : m.missingKeys?.length
                  ? `<br><small>Missing IDs: ${escapeHtml(m.missingKeys.join(', '))}</small>`
                  : '';
            const parentRow = `
                <tr>
                    <td>${escapeHtml(code)}</td>
                    <td>${escapeHtml(MODULE_INFO[code].title)}${missingNote}</td>
                    <td>${m.totalRequired ? `${Math.round(m.completenessPct)}% (${m.completedCount}/${m.totalRequired})` : 'N/A (0 applicable)'}</td>
                    <td>P:${m.pendingCount} / R:${m.rejectedCount} / M:${m.missingCount}${naBadge}</td>
                    <td>${escapeHtml(ms?.approvalStatus || 'Draft')}</td>
                    <td>${escapeHtml(ms?.reviewerComments || '—')}</td>
                </tr>
            `;
            const subRows = (m.subModuleSummary || [])
                .map((sub) => {
                    const subState = ms?.subModules?.[sub.code];
                    const subMissing = sub.missingKeys?.length
                        ? `<br><small>Missing IDs: ${escapeHtml(sub.missingKeys.join(', '))}</small>`
                        : '';
                    const subNaNote = sub.notApplicable
                        ? `<br><small>Not applicable${sub.naJustification ? `: ${escapeHtml(sub.naJustification)}` : ''}</small>`
                        : '';
                    return `
                        <tr style="background:rgba(255,255,255,0.02)">
                            <td>↳ ${escapeHtml(sub.code)}</td>
                            <td>${escapeHtml(sub.title)}${subNaNote}${subMissing}</td>
                            <td>${sub.notApplicable || sub.totalRequired === 0 ? `N/A (${sub.notApplicableCount} excl.)` : `${Math.round(sub.completenessPct)}% (${sub.completedCount}/${sub.totalRequired})`}</td>
                            <td>P:${sub.pendingCount} / R:${sub.rejectedCount} / M:${sub.missingCount} / N/A:${sub.notApplicableCount}</td>
                            <td>${escapeHtml(subState?.approvalStatus || 'Draft')}</td>
                            <td>${escapeHtml(subState?.reviewerComments || '—')}</td>
                        </tr>
                    `;
                })
                .join('');
            return parentRow + subRows;
        })
        .join('');

    const adaptiveRows = CRITERIA.map((c) => {
        const scores = results.constituentResults.map((cr) => cr.breakdown[c.id]);
        const cells = scores
            .map((b) => (b.isMissing ? '<td>Missing (0)</td>' : `<td>${b.score}/5</td>`))
            .join('');
        return `<tr><td>${escapeHtml(c.id)} — ${escapeHtml(c.name)}</td>${cells}</tr>`;
    }).join('');

    const riskRows = state.risks.length
        ? state.risks
              .map(
                  (r) => `
            <tr>
                <td>${escapeHtml(r.riskCode)}</td>
                <td>${escapeHtml(r.risk)}</td>
                <td>${escapeHtml(r.severity)}</td>
                <td>${escapeHtml(r.probability)}</td>
                <td>${escapeHtml(r.mitigation)}</td>
                <td>${escapeHtml(r.status)}</td>
            </tr>
        `
              )
              .join('')
        : '<tr><td colspan="6">No user-entered risks recorded in Risk Register.</td></tr>';

    const scenarioRows = (twinData.scenarios || [])
        .map(
            (sc) => `
        <tr>
            <td><strong>${escapeHtml(sc.name)}</strong><br><small>${escapeHtml(sc.modifiedParameters)}</small></td>
            <td>${sc.results.scenarioImpactScore}</td>
            <td>${sc.results.evidenceGapCount}</td>
            <td>${escapeHtml(sc.results.riskSignal)}</td>
            <td>${escapeHtml(sc.results.regulatoryReadinessSignal)}</td>
        </tr>
    `
        )
        .join('');

    const hashBanner = state.lastReportMeta?.sha256Hash
        ? `${state.lastReportMeta.sha256Hash} (SHA-256 PDF integrity hash — NOT a digital signature)`
        : 'Computed upon PDF download (SHA-256 report integrity hash — NOT a digital signature)';

    reportArea.innerHTML = `
        <!-- PAGE 1 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('PADE Regulatory Assessment Report', APP_META.subtitle, meta, 1, totalPages)}
                <h2>Cover Summary &amp; Report Verification</h2>
                <p>Report ID: <strong>${escapeHtml(reportCode)}</strong> | Integrity Hash: <span class="hash-code">${escapeHtml(hashBanner)}</span></p>
                <div class="report-kpis" style="margin-top:12px">
                    <div class="report-kpi"><small>Primary PMOA</small><strong>${escapeHtml(results.primaryContributor)}</strong></div>
                    <div class="report-kpi"><small>PMOA Confidence</small><strong>${Math.round(results.pmoaConfidence)}%</strong></div>
                    <div class="report-kpi"><small>RCI (Conceptual)</small><strong>${Math.round(results.rci)}</strong></div>
                    <div class="report-kpi"><small>PCI (Conceptual)</small><strong>${Math.round(results.pci)}</strong></div>
                </div>
                <h2>Product Identity</h2>
                <table>
                    <tr><th>Field</th><th>Value</th><th>Field</th><th>Value</th></tr>
                    <tr><td>Product Name</td><td>${escapeHtml(state.product.name || '—')}</td><td>Internal Product ID</td><td>${escapeHtml(state.product.internalId || '—')}</td></tr>
                    <tr><td>Category</td><td>${escapeHtml(state.product.category || '—')}</td><td>Version / Revision</td><td>${escapeHtml(state.product.version || '1.0')}</td></tr>
                    <tr><td>Route</td><td>${escapeHtml(state.product.routeOfAdministration || '—')}</td><td>Dosage Form</td><td>${escapeHtml(state.product.dosageForm || '—')}</td></tr>
                    <tr><td>Site of Action</td><td>${escapeHtml(state.product.siteOfAction || '—')}</td><td>Development Stage</td><td>${escapeHtml(state.product.developmentStage || '—')}</td></tr>
                    <tr><td>Target Jurisdictions</td><td colspan="3">${escapeHtml((state.product.targetJurisdictions || []).join(', ') || '—')}</td></tr>
                    <tr><td>Product Description</td><td colspan="3">${escapeHtml(state.product.description || '—')}</td></tr>
                </table>
            </div>
            ${renderReportPageFooter(1, totalPages)}
        </div>

        <!-- PAGE 2 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('Constituent Identification & Intended Use', APP_META.subtitle, meta, 2, totalPages)}
                <h2>Intended Use</h2>
                <p>${escapeHtml(state.product.intendedUse || '—')}</p>
                <h2>Configured Constituents (${results.constituentResults.length})</h2>
                <table>
                    <tr><th>ID</th><th>Role</th><th>Type</th><th>Name</th><th>Function</th><th>Mechanism</th><th>PMOA (P)</th><th>Risk (R)</th></tr>
                    ${constituentRows}
                </table>
                <p style="margin-top:10px"><strong>Constituent Difference (ΔP):</strong> ${escapeHtml(diffText)} | <strong>Max Risk Signal:</strong> ${escapeHtml(riskSummaryText)}</p>
            </div>
            ${renderReportPageFooter(2, totalPages)}
        </div>

        <!-- PAGE 3 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('AW-PMOA Methodology & Calculations', APP_META.subtitle, meta, 3, totalPages)}
                <table>
                    <tr><th>Criterion</th><th>Name</th><th>Schema Weight</th>${criterionHeaderCells}</tr>
                    ${criterionRows}
                </table>
                <h2>Calculation Formulas &amp; Weight Configuration</h2>
                <div class="report-formula">
                    PMOA Score P = Σ(w_i · C_i) / Σ(w_i) over assessed C1–C4 (default: (0.30·C1 + 0.25·C2 + 0.15·C3 + 0.10·C4) / 0.80)<br>
                    Risk Score R = w_5 · C5 (default: 0.20 · C5 — reported separately, never inside P)
                </div>
                <p><strong>Active Weight Status:</strong> ${escapeHtml(state.weightConfig.approvalStatus)} — ${escapeHtml(state.weightConfig.reason)}</p>
                <p><strong>Calculation Explanation (Primary PMOA):</strong> ${escapeHtml((results.explanations.pmoaPrimary?.steps || []).join(' | '))}</p>
                <p><strong>Missing Evidence Note:</strong> Unassessed scores (0) are excluded and flagged separately (${results.totalMissingCriteriaCount} unassessed).</p>
            </div>
            ${renderReportPageFooter(3, totalPages)}
        </div>

        <!-- PAGE 4 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('Evidence Traceability Registry', APP_META.subtitle, meta, 4, totalPages)}
                <table>
                    <tr><th>ID</th><th>Title &amp; Version</th><th>Module / Req</th><th>Classification</th><th>Status</th><th>SHA-256</th><th>Traceability</th></tr>
                    ${evidenceRows}
                </table>
            </div>
            ${renderReportPageFooter(4, totalPages)}
        </div>

        <!-- PAGE 5 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('PA-ITD M0–M6 Documentation Completeness', APP_META.subtitle, meta, 5, totalPages)}
                <table>
                    <tr><th>Module</th><th>Title</th><th>Checklist %</th><th>Pending / Rej / Miss</th><th>Approval</th><th>Reviewer Comments</th></tr>
                    ${moduleRows}
                </table>
                <div class="report-kpis" style="margin-top:12px">
                    <div class="report-kpi"><small>Accepted Complete</small><strong>${results.moduleSummary.totalCompleted} / ${results.moduleSummary.totalRequired}</strong></div>
                    <div class="report-kpi"><small>Pending Review</small><strong>${results.moduleSummary.totalPending}</strong></div>
                    <div class="report-kpi"><small>Rejected</small><strong>${results.moduleSummary.totalRejected}</strong></div>
                    <div class="report-kpi"><small>Missing</small><strong>${results.moduleSummary.totalMissing}</strong></div>
                </div>
            </div>
            ${renderReportPageFooter(5, totalPages)}
        </div>

        <!-- PAGE 6 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('RCI & PCI Regulatory Indices Assessment', APP_META.subtitle, meta, 6, totalPages)}
                <div class="alert warn">Proposed PADE methodology — conceptual / experimental, not a validated regulatory standard.</div>
                <h2>Regulatory Complexity Index (RCI)</h2>
                <div class="report-formula">RCI = 0.25E + 0.20J + 0.20C + 0.15S + 0.20M = ${results.rci.toFixed(2)}</div>
                <p>E=${results.rciVariables.E.toFixed(1)}, J=${results.rciVariables.J.toFixed(1)}, C=${results.rciVariables.C.toFixed(1)}, S=${results.rciVariables.S.toFixed(1)}, M=${results.rciVariables.M.toFixed(1)}</p>
                <h2>Submission Clarity Index (PCI)</h2>
                <div class="report-formula">PCI = 0.20P + 0.20K + 0.20A + 0.20D + 0.20G = ${results.pci.toFixed(2)}</div>
                <p>P=${results.pciVariables.P.toFixed(1)}, K=${results.pciVariables.K.toFixed(1)}, A=${results.pciVariables.A.toFixed(1)}, D=${results.pciVariables.D.toFixed(1)}, G=${results.pciVariables.G.toFixed(1)}</p>
                <h2>PMOA Confidence Index (PMOA-CI)</h2>
                <div class="report-formula">PMOA-CI = ${results.pmoaConfidence.toFixed(1)}%</div>
            </div>
            ${renderReportPageFooter(6, totalPages)}
        </div>

        <!-- PAGE 7 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('Adaptive Assessment Matrix', APP_META.subtitle, meta, 7, totalPages)}
                <table>
                    <tr><th>Criterion</th>${criterionHeaderCells}</tr>
                    ${adaptiveRows}
                </table>
            </div>
            ${renderReportPageFooter(7, totalPages)}
        </div>

        <!-- PAGE 8 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('Risk Register & C5 Risk Summary', APP_META.subtitle, meta, 8, totalPages)}
                <p><strong>Separated C5 Risk Signal:</strong> ${escapeHtml(riskSummaryText)} | <strong>Twin Risk Signal:</strong> ${escapeHtml(twinData.riskSummary?.signal || '—')}</p>
                <table>
                    <tr><th>Risk ID</th><th>Risk</th><th>Severity</th><th>Probability</th><th>Mitigation</th><th>Status</th></tr>
                    ${riskRows}
                </table>
            </div>
            ${renderReportPageFooter(8, totalPages)}
        </div>

        <!-- PAGE 9 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('Digital Regulatory Twin Scenario Analysis', APP_META.categoryLabel, meta, 9, totalPages)}
                <p><strong>Data Acquisition:</strong> ${escapeHtml(twinData.dataAcquisition?.extractionStatus || '—')} | <strong>Evidence Consistency:</strong> ${Math.round(twinData.harmonization?.evidenceConsistency || 0)}% | <strong>Source Reliability:</strong> ${Math.round(twinData.harmonization?.sourceReliability || 0)}%</p>
                <table>
                    <tr><th>Scenario &amp; Modified Parameters</th><th>Impact Score</th><th>Gap Count</th><th>Risk Signal</th><th>Readiness Signal</th></tr>
                    ${scenarioRows}
                </table>
                <p style="margin-top:10px"><em>All Twin scenario outputs are conceptual / experimental decision-support indicators; no unvalidated approval timeline predictions are generated.</em></p>
            </div>
            ${renderReportPageFooter(9, totalPages)}
        </div>

        <!-- PAGE 10 -->
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('Final Assessment & Reviewer Comments', APP_META.subtitle, meta, 10, totalPages)}
                <h2>Consolidated Indicators</h2>
                <table>
                    <tr><th>Indicator</th><th>Computed Value</th></tr>
                    <tr><td>Primary PMOA Contributor</td><td>${escapeHtml(results.primaryContributor)} (${escapeHtml(results.classification)})</td></tr>
                    <tr><td>Separated Risk Signal</td><td>${escapeHtml(riskSummaryText)}</td></tr>
                    <tr><td>RCI / PCI / PMOA-CI</td><td>${Math.round(results.rci)} / ${Math.round(results.pci)} / ${Math.round(results.pmoaConfidence)}%</td></tr>
                    <tr><td>Baseline Twin Readiness</td><td>${escapeHtml(baseline?.results?.regulatoryReadinessSignal || '—')}</td></tr>
                    <tr><td>Project / Review Status</td><td>${escapeHtml(state.projectStatus)} / ${escapeHtml(results.reviewStatus)}</td></tr>
                </table>
                <h2>Disclaimers &amp; Audit Metadata</h2>
                <p>${escapeHtml(APP_META.methodologyDisclaimer)}</p>
                <p style="margin-top:6px">${escapeHtml(APP_META.disclaimer)}</p>
                <p style="margin-top:8px">
                    <strong>Software:</strong> ${escapeHtml(APP_META.productBanner)} | <strong>Methodology:</strong> v${escapeHtml(results.methodologyVersion)}<br>
                    <strong>Copyright Owner:</strong> ${escapeHtml(APP_META.author)} (${escapeHtml(APP_META.copyrightNotice)})<br>
                    <strong>Report ID:</strong> ${escapeHtml(reportCode)} | <strong>Generated:</strong> ${escapeHtml(generatedAt)}
                </p>
            </div>
            ${renderReportPageFooter(10, totalPages)}
        </div>
    `;

    return { reportCode, generatedAt, results, twinData };
}

function addPdfHeaderFooter(doc, title, meta, pageNum, totalPages) {
    doc.setFontSize(8);
    doc.setTextColor(75, 88, 112);
    doc.text(`${APP_META.productName} | v${APP_META.version} (Method v${meta.methodologyVersion})`, 14, 12);
    doc.text(`Report ID: ${meta.reportCode} | Rev: ${meta.revision}`, 196, 12, { align: 'right' });
    doc.setDrawColor(80, 109, 255);
    doc.line(14, 15, 196, 15);

    doc.setFontSize(14);
    doc.setTextColor(23, 32, 51);
    doc.text(title, 14, 23);

    doc.setDrawColor(216, 222, 232);
    doc.line(14, 276, 196, 276);
    doc.setFontSize(7.5);
    doc.setTextColor(75, 88, 112);
    doc.text(`${APP_META.copyrightNotice} ${APP_META.productBanner}`, 14, 281);
    doc.text(APP_META.disclaimer, 14, 285);
    doc.text(`Page ${pageNum} of ${totalPages}`, 196, 285, { align: 'right' });
}

function writeWrappedLines(doc, lines, startY, { maxWidth = 180, title = '', meta = null, pageCounter = null } = {}) {
    let y = startY;
    doc.setFontSize(9.5);
    doc.setTextColor(23, 32, 51);
    lines.forEach((line) => {
        const split = doc.splitTextToSize(String(line), maxWidth);
        if (y + split.length * 4.8 > 270 && meta && pageCounter) {
            doc.addPage();
            pageCounter.current += 1;
            addPdfHeaderFooter(doc, title, meta, pageCounter.current, pageCounter.total);
            y = 34;
            doc.setFontSize(9.5);
            doc.setTextColor(23, 32, 51);
        }
        doc.text(split, 14, y);
        y += split.length * 4.8 + 2;
    });
    return y;
}

export async function generateFullAssessmentPdfDoc() {
    const results = computeAllResults(state);
    state.computed = results;
    const twinData = getEffectiveTwinData();
    const reportCode = generateReportCode();
    const generatedAt = new Date().toLocaleString();
    const meta = {
        reportCode,
        generatedAt,
        revision: state.product.version || '1.0',
        methodologyVersion: results.methodologyVersion,
        userLabel: `${state.email || 'Offline User'} (${state.userId || 'LOCAL'})`
    };

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const totalPages = 10;

    // Page 1: Cover, Product Identity, Report ID
    addPdfHeaderFooter(doc, '1. Cover & Product Identity', meta, 1, totalPages);
    writeWrappedLines(doc, [
        `Product Name: ${state.product.name || '—'} | Internal ID: ${state.product.internalId || '—'}`,
        `Category: ${state.product.category || '—'} | Version: ${meta.revision}`,
        `User ID: ${meta.userLabel}`,
        `Generated: ${generatedAt}`,
        `Primary PMOA: ${results.primaryContributor} (${results.classification})`,
        `PMOA Confidence: ${Math.round(results.pmoaConfidence)}% | RCI: ${Math.round(results.rci)} | PCI: ${Math.round(results.pci)}`,
        `Jurisdictions: ${(state.product.targetJurisdictions || []).join(', ') || '—'}`,
        `Description: ${state.product.description || '—'}`
    ], 34);

    // Page 2: Constituents & Intended Use
    doc.addPage();
    addPdfHeaderFooter(doc, '2. Constituent Identification & Intended Use', meta, 2, totalPages);
    const constLines = [`Intended Use: ${state.product.intendedUse || '—'}`];
    results.constituentResults.forEach((cr, idx) => {
        const c = state.constituents[idx] || {};
        constLines.push(
            `${cr.id}: ${cr.name} (${cr.type || 'Unset'}, ${c.role}) — PMOA P: ${cr.pmoaScore === null ? 'Not Assessed' : cr.pmoaScore.toFixed(2)}, Risk R: ${cr.riskScore === null ? 'Not Assessed' : cr.riskScore.toFixed(2)} | Function: ${c.intendedFunction || '—'}`
        );
    });
    writeWrappedLines(doc, constLines, 34);

    // Page 3: AW-PMOA Methodology & Calculations
    doc.addPage();
    addPdfHeaderFooter(doc, '3. AW-PMOA Methodology & Calculations', meta, 3, totalPages);
    const pmoaLines = [
        'Formula: PMOA P = Sum(w_i * C_i) / Sum(w_i) over assessed C1–C4; Risk R = w_5 * C5 (separate).',
        `Weight Status: ${state.weightConfig.approvalStatus} — ${state.weightConfig.reason}`,
        `Unassessed (0) Criteria Count: ${results.totalMissingCriteriaCount} (excluded, not treated as zero)`,
        ...(results.explanations.pmoaPrimary?.steps || [])
    ];
    writeWrappedLines(doc, pmoaLines, 34);

    // Page 4: Evidence Traceability
    doc.addPage();
    addPdfHeaderFooter(doc, '4. Evidence Traceability', meta, 4, totalPages);
    const evLines = state.evidenceItems.length
        ? state.evidenceItems.map(
              (ev) =>
                  `${ev.evidenceCode} | ${ev.documentTitle} v${ev.version} | ${ev.moduleCode}${ev.subModule ? `/${ev.subModule}` : ''} | ${ev.status} | SHA-256: ${ev.fileHashSha256.slice(0, 20)}... | Crit: ${ev.traceability?.criterion || '—'}, Risk: ${ev.traceability?.risk || '—'}`
          )
        : ['No evidence files registered.'];
    writeWrappedLines(doc, evLines, 34);

    // Page 5: M0-M6 Completeness
    doc.addPage();
    addPdfHeaderFooter(doc, '5. PA-ITD M0–M6 Documentation Completeness', meta, 5, totalPages);
    const modLines = [];
    Object.keys(MODULE_INFO).forEach((code) => {
        const m = results.moduleSummary.byModule[code];
        const naPart = m.notApplicableCount ? `, N/A: ${m.notApplicableCount}` : '';
        if (m.subModuleSummary?.length) {
            modLines.push(
                `${code} (${MODULE_INFO[code].title}): ${m.totalRequired ? `${Math.round(m.completenessPct)}% (${m.completedCount}/${m.totalRequired} applicable Accepted)` : 'N/A'} | Pending: ${m.pendingCount}, Rejected: ${m.rejectedCount}, Missing: ${m.missingCount}${naPart}`
            );
            m.subModuleSummary.forEach((s) => {
                const subNa = s.notApplicableCount ? `, N/A: ${s.notApplicableCount}` : '';
                modLines.push(
                    `  ${s.code} ${s.title}: ${s.notApplicable || s.totalRequired === 0 ? `Not Applicable (${s.notApplicableCount} excl.)` : `${Math.round(s.completenessPct)}% (${s.completedCount}/${s.totalRequired})`} | P:${s.pendingCount} R:${s.rejectedCount} M:${s.missingCount}${subNa}`
                );
            });
        } else {
            const missingList = m.missingKeys?.length ? ` [${m.missingKeys.join(', ')}]` : '';
            modLines.push(
                `${code} (${MODULE_INFO[code].title}): ${Math.round(m.completenessPct)}% (${m.completedCount}/${m.totalRequired} Accepted) | Pending: ${m.pendingCount}, Rejected: ${m.rejectedCount}, Missing: ${m.missingCount}${naPart}${missingList}`
            );
        }
    });
    writeWrappedLines(doc, modLines, 34);

    // Page 6: RCI and PCI Assessment
    doc.addPage();
    addPdfHeaderFooter(doc, '6. RCI & PCI Assessment (Conceptual / Not Validated)', meta, 6, totalPages);
    writeWrappedLines(doc, [
        `RCI = 0.25E + 0.20J + 0.20C + 0.15S + 0.20M = ${results.rci.toFixed(2)}`,
        `Variables: E=${results.rciVariables.E.toFixed(1)}, J=${results.rciVariables.J.toFixed(1)}, C=${results.rciVariables.C.toFixed(1)}, S=${results.rciVariables.S.toFixed(1)}, M=${results.rciVariables.M.toFixed(1)}`,
        `PCI = 0.20P + 0.20K + 0.20A + 0.20D + 0.20G = ${results.pci.toFixed(2)}`,
        `Variables: P=${results.pciVariables.P.toFixed(1)}, K=${results.pciVariables.K.toFixed(1)}, A=${results.pciVariables.A.toFixed(1)}, D=${results.pciVariables.D.toFixed(1)}, G=${results.pciVariables.G.toFixed(1)}`,
        APP_META.methodologyDisclaimer
    ], 34);

    // Page 7: Adaptive Assessment Matrix
    doc.addPage();
    addPdfHeaderFooter(doc, '7. Adaptive Assessment Matrix', meta, 7, totalPages);
    const adaptiveLines = CRITERIA.map((c) => {
        const vals = results.constituentResults
            .map((cr) => `${cr.name}: ${cr.breakdown[c.id].isMissing ? 'Missing' : `${cr.breakdown[c.id].score}/5`}`)
            .join(' | ');
        return `${c.id} (${c.name}): ${vals}`;
    });
    writeWrappedLines(doc, adaptiveLines, 34);

    // Page 8: Risk Assessment
    doc.addPage();
    addPdfHeaderFooter(doc, '8. Risk Assessment', meta, 8, totalPages);
    const riskLines = [
        `Twin Risk Signal: ${twinData.riskSummary?.signal || '—'}`,
        ...(state.risks.length
            ? state.risks.map((r) => `${r.riskCode}: ${r.risk} | Sev: ${r.severity}, Prob: ${r.probability}, Status: ${r.status} | Mitigation: ${r.mitigation}`)
            : ['No user-entered risks recorded.'])
    ];
    writeWrappedLines(doc, riskLines, 34);

    // Page 9: Digital Twin Scenario Analysis
    doc.addPage();
    addPdfHeaderFooter(doc, '9. Digital Twin Scenario Analysis (Conceptual)', meta, 9, totalPages);
    const twinLines = (twinData.scenarios || []).map(
        (sc) =>
            `${sc.name}: Impact=${sc.results.scenarioImpactScore}, Gaps=${sc.results.evidenceGapCount}, Risk=${sc.results.riskSignal}, Readiness=${sc.results.regulatoryReadinessSignal} (${sc.results.conceptualLabel})`
    );
    writeWrappedLines(doc, twinLines, 34);

    // Page 10: Final Assessment & Reviewer Comments
    doc.addPage();
    addPdfHeaderFooter(doc, '10. Final Assessment & Reviewer Comments', meta, 10, totalPages);
    writeWrappedLines(doc, [
        `Project Status: ${state.projectStatus} | Review Status: ${results.reviewStatus}`,
        `Saved Assessments in History: ${state.assessmentHistory.length}`,
        `Disclaimer: ${APP_META.disclaimer}`,
        `Methodology Notice: ${APP_META.methodologyDisclaimer}`,
        `Copyright: ${APP_META.copyrightNotice}`
    ], 34);

    const bytes = doc.output('arraybuffer');
    const sha256Hash = await computeBytesSha256(bytes);

    return {
        doc,
        reportCode,
        reportType: 'full_assessment',
        sha256Hash,
        generatedAt,
        methodologyVersion: results.methodologyVersion,
        revision: meta.revision
    };
}

export async function generateTraceabilityPdfDoc() {
    const results = computeAllResults(state);
    const reportCode = generateReportCode();
    const generatedAt = new Date().toLocaleString();
    const meta = {
        reportCode,
        generatedAt,
        revision: state.product.version || '1.0',
        methodologyVersion: results.methodologyVersion,
        userLabel: `${state.email || 'Offline User'} (${state.userId || 'LOCAL'})`
    };

    const doc = new jsPDF({ unit: 'mm', format: 'a4' });
    const lines = [
        `Product: ${state.product.name || '—'} | Total Evidence Records: ${state.evidenceItems.length}`,
        `Checklist Completed (Accepted): ${results.moduleSummary.totalCompleted} / ${results.moduleSummary.totalRequired}`,
        '--- Traceability Records ---',
        ...(state.evidenceItems.length
            ? state.evidenceItems.map(
                  (ev) =>
                      `${ev.evidenceCode} [${ev.moduleCode}${ev.subModule ? `/${ev.subModule}` : ''}${ev.checklistItemKey ? `/${ev.checklistItemKey}` : ''}] "${ev.documentTitle}" v${ev.version} (${ev.status}) | Class: ${ev.classification} | SHA-256: ${ev.fileHashSha256} | Links -> Criterion: ${ev.traceability?.criterion || '—'}, CQA: ${ev.traceability?.qualityAttribute || '—'}, Risk: ${ev.traceability?.risk || '—'}, Conclusion: ${ev.traceability?.conclusion || '—'}`
              )
            : ['No evidence records registered.'])
    ];
    const pageCounter = { current: 1, total: Math.max(1, Math.ceil(lines.length / 24)) };
    addPdfHeaderFooter(doc, 'PADE Evidence Traceability Report', meta, 1, pageCounter.total);
    writeWrappedLines(doc, lines, 34, {
        title: 'PADE Evidence Traceability Report',
        meta,
        pageCounter
    });

    const bytes = doc.output('arraybuffer');
    const sha256Hash = await computeBytesSha256(bytes);

    return {
        doc,
        reportCode,
        reportType: 'evidence_traceability',
        sha256Hash,
        generatedAt,
        methodologyVersion: results.methodologyVersion,
        revision: meta.revision
    };
}

async function recordReportGeneration(reportResult) {
    state.lastReportMeta = {
        reportCode: reportResult.reportCode,
        reportType: reportResult.reportType,
        sha256Hash: reportResult.sha256Hash,
        generatedAt: reportResult.generatedAt
    };

    setText(
        'reportVerificationBanner',
        `Report ID: ${reportResult.reportCode} | Type: ${reportResult.reportType} | SHA-256 Integrity Hash (NOT a digital signature): ${reportResult.sha256Hash}`
    );
    $('reportVerificationBanner')?.classList.remove('hidden');

    const client = getSupabaseClient();
    const isCloudProject = state.projectId && !String(state.projectId).startsWith('local-');
    if (client && state.authMode === 'supabase' && isCloudProject && state.userId) {
        const { error } = await client.from('reports').insert({
            project_id: state.projectId,
            report_code: reportResult.reportCode,
            report_type: reportResult.reportType,
            methodology_version: reportResult.methodologyVersion,
            software_version: APP_META.version,
            document_revision: reportResult.revision,
            sha256_hash: reportResult.sha256Hash,
            generated_by: state.userId
        });
        if (error) {
            console.warn('Unable to record report metadata in Supabase:', error.message);
        }
    }
}

export async function downloadFullAssessmentPdf() {
    const out = await generateFullAssessmentPdfDoc();
    await recordReportGeneration(out);
    out.doc.save(`PADE_Full_Assessment_${out.reportCode}.pdf`);
    buildReport();
    return out;
}

export async function downloadTraceabilityPdf() {
    const out = await generateTraceabilityPdfDoc();
    await recordReportGeneration(out);
    out.doc.save(`PADE_Evidence_Traceability_${out.reportCode}.pdf`);
    buildReport();
    return out;
}
