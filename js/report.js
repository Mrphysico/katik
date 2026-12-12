/**
 * PADE Report Generator
 * Reads the single computed result object from js/calculations.js
 * and enforces global copyright and disclaimer footers on every page.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { APP_META, CRITERIA, MODULE_INFO } from './config.js';
import { state } from './state.js';
import { computeAllResults } from './calculations.js';
import { $, escapeHtml, renderLogoSvg } from './ui.js';

function renderReportPageHeader(title, subtitle, generatedAt, pageNum, totalPages) {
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
                <div><strong>${escapeHtml(APP_META.productName)}</strong> • Version ${escapeHtml(APP_META.version)}</div>
                <div>Framework: ${escapeHtml(APP_META.frameworkName)} | Method v${escapeHtml(APP_META.methodologyVersion)}</div>
                <div>Generated: ${escapeHtml(generatedAt)}</div>
                <div>Page ${pageNum} of ${totalPages}</div>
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

export function buildReport() {
    const results = computeAllResults(state);
    state.computed = results;

    const report = $('reportPrintArea');
    if (!report) return;

    const totalPages = 5;
    const date = new Date().toLocaleString();
    const diffText = results.constituentDifference === null ? '—' : results.constituentDifference.toFixed(2);
    const riskSummaryText = results.highestRiskConstituent
        ? `${results.highestRiskConstituent.riskScore.toFixed(2)} (${results.highestRiskConstituent.riskClassification})`
        : 'Not Assessed';

    const moduleRows = Object.keys(MODULE_INFO)
        .map((code) => {
            const modMetric = results.moduleSummary.byModule[code];
            const modState = state.modules[code];
            const linkedFiles = state.evidenceItems
                .filter((e) => e.moduleCode === code && e.status !== 'Superseded')
                .map((e) => `${e.evidenceCode} (${e.status})`)
                .join(', ');

            return `
                <tr>
                    <td>${escapeHtml(code)}</td>
                    <td>${escapeHtml(MODULE_INFO[code].title)}</td>
                    <td>
                        ${Math.round(modMetric.completenessPct)}% (${modMetric.completedCount}/${modMetric.totalRequired} Accepted)<br>
                        Pending: ${modMetric.pendingCount} | Rejected: ${modMetric.rejectedCount} | Missing: ${modMetric.missingCount}<br>
                        Approval: ${escapeHtml(modState?.approvalStatus || 'Draft')}
                    </td>
                    <td>${escapeHtml(linkedFiles || '—')}</td>
                </tr>
            `;
        })
        .join('');

    const constituentRows = results.constituentResults
        .map((cr, idx) => {
            const c = state.constituents[idx] || {};
            return `
                <tr>
                    <td>${escapeHtml(cr.id || String.fromCharCode(65 + idx))}</td>
                    <td>${escapeHtml(c.role || '—')}</td>
                    <td>${escapeHtml(cr.type || '—')}</td>
                    <td>${escapeHtml(cr.name)}</td>
                    <td>${cr.pmoaScore === null ? 'Not Assessed (Missing)' : cr.pmoaScore.toFixed(2)}</td>
                    <td>${cr.riskScore === null ? 'Not Assessed (Missing)' : `${cr.riskScore.toFixed(2)} (C5=${cr.riskRawScore})`}</td>
                </tr>
            `;
        })
        .join('');

    const criterionRows = CRITERIA.map((c) => {
        const w = results.normalizedWeights.schemaNormalized[c.id];
        const perConstCells = results.constituentResults
            .map((cr) => {
                const b = cr.breakdown[c.id];
                if (b.isMissing) return '<td>Not Assessed (Missing)</td>';
                return `<td>Score: ${b.score}/5<br>Contrib: ${b.contribution.toFixed(3)}</td>`;
            })
            .join('');
        return `
            <tr>
                <td>${escapeHtml(c.id)} (${escapeHtml(c.domain)})</td>
                <td>${escapeHtml(c.name)}</td>
                <td>${(w * 100).toFixed(1)}%</td>
                ${perConstCells}
            </tr>
        `;
    }).join('');

    const constituentHeaderCells = results.constituentResults
        .map((cr) => `<th>${escapeHtml(cr.name)}</th>`)
        .join('');

    const pathwayRows = state.twin.pathways
        .map(
            (p) => `
            <tr>
                <td>${escapeHtml(p.name)}</td>
                <td>${Math.round(p.baseline)}</td>
                <td>${Math.round(p.simulated)}</td>
                <td>${escapeHtml(p.relative)}</td>
            </tr>
        `
        )
        .join('');

    report.innerHTML = `
        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader(
                    'PADE Regulatory Assessment Report',
                    `${APP_META.subtitle} — ${APP_META.frameworkName} Framework`,
                    date,
                    1,
                    totalPages
                )}
                <h2>Executive Summary</h2>
                <p>
                    This report presents the integrated PADE assessment under the ${escapeHtml(APP_META.frameworkName)}
                    framework (Methodology v${escapeHtml(results.methodologyVersion)}) using separated AW-PMOA scoring (C1–C4)
                    and Regulatory Risk scoring (C5).
                </p>
                <div class="report-kpis" style="margin-top:16px">
                    <div class="report-kpi"><small>Primary PMOA</small><strong>${escapeHtml(results.primaryContributor)}</strong></div>
                    <div class="report-kpi"><small>PMOA Confidence</small><strong>${Math.round(results.pmoaConfidence)}%</strong></div>
                    <div class="report-kpi"><small>RCI (Conceptual)</small><strong>${Math.round(results.rci)}</strong></div>
                    <div class="report-kpi"><small>PCI (Conceptual)</small><strong>${Math.round(results.pci)}</strong></div>
                </div>
                <h2>Product Identity (12 Parameters)</h2>
                <table>
                    <tr><th>Parameter</th><th>Value</th><th>Parameter</th><th>Value</th></tr>
                    <tr><td>Product Name</td><td>${escapeHtml(state.product.name || '—')}</td><td>Internal ID</td><td>${escapeHtml(state.product.internalId || '—')}</td></tr>
                    <tr><td>Category</td><td>${escapeHtml(state.product.category || '—')}</td><td>Product Version</td><td>${escapeHtml(state.product.version || '—')}</td></tr>
                    <tr><td>Route</td><td>${escapeHtml(state.product.routeOfAdministration || '—')}</td><td>Dosage Form</td><td>${escapeHtml(state.product.dosageForm || '—')}</td></tr>
                    <tr><td>Site of Action</td><td>${escapeHtml(state.product.siteOfAction || '—')}</td><td>Development Stage</td><td>${escapeHtml(state.product.developmentStage || '—')}</td></tr>
                    <tr><td>Intended Use</td><td colspan="3">${escapeHtml(state.product.intendedUse || '—')}</td></tr>
                    <tr><td>Jurisdictions</td><td colspan="3">${escapeHtml((state.product.targetJurisdictions || []).join(', ') || '—')}</td></tr>
                </table>
                <h2>Configured Constituents (${results.constituentResults.length})</h2>
                <table>
                    <tr><th>ID</th><th>Role</th><th>Type</th><th>Name</th><th>PMOA Score (P)</th><th>Separate Risk (R)</th></tr>
                    ${constituentRows}
                </table>
                <p style="margin-top:8px"><strong>Constituent Score Difference (ΔP):</strong> ${escapeHtml(diffText)} | <strong>Max Risk Signal:</strong> ${escapeHtml(riskSummaryText)}</p>
            </div>
            ${renderReportPageFooter(1, totalPages)}
        </div>

        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('C1–C5 AW-PMOA & Risk Separation Matrix', APP_META.subtitle, date, 2, totalPages)}
                <table>
                    <tr><th>Criterion</th><th>Name</th><th>Schema Weight</th>${constituentHeaderCells}</tr>
                    ${criterionRows}
                </table>
                <h2>Separated Methodology Formulas (v${escapeHtml(results.methodologyVersion)})</h2>
                <div class="report-formula">
                    PMOA Score  P = Σ(w_i · C_i) / Σ(w_i) over assessed C1–C4 (default: (0.30·C1 + 0.25·C2 + 0.15·C3 + 0.10·C4) / 0.80)<br>
                    Risk Score  R = w_5 · C5  (default: 0.20 · C5 — reported separately, never inside P)
                </div>
                <p>
                    Score 0 ("No evidence / not assessed") is excluded from calculation and flagged as missing rather than treated as zero contribution.
                    Weight Configuration Status: ${escapeHtml(state.weightConfig.approvalStatus)} (${escapeHtml(state.weightConfig.reason)}).
                </p>
            </div>
            ${renderReportPageFooter(2, totalPages)}
        </div>

        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('PA-ITD M0–M6 Documentation & Indices', APP_META.subtitle, date, 3, totalPages)}
                <table>
                    <tr><th>Module</th><th>Description</th><th>Checklist Breakdown</th><th>Linked Evidence IDs</th></tr>
                    ${moduleRows}
                </table>
                <h2>Completeness &amp; Checklist Readiness Metrics</h2>
                <div class="report-kpis">
                    <div class="report-kpi"><small>Product Completeness</small><strong>${Math.round(results.productCompleteness.score)}%</strong></div>
                    <div class="report-kpi"><small>Constituent Completeness</small><strong>${Math.round(results.constituentCompleteness.score)}%</strong></div>
                    <div class="report-kpi"><small>Evidence Completeness</small><strong>${Math.round(results.evidenceCompleteness)}%</strong></div>
                    <div class="report-kpi"><small>Checklist Completion</small><strong>${Math.round(results.moduleCoverage)}% (${results.moduleSummary.totalCompleted}/${results.moduleSummary.totalRequired})</strong></div>
                </div>
                <h2>Regulatory Complexity Index (RCI)</h2>
                <div class="report-formula">RCI = 0.25E + 0.20J + 0.20C + 0.15S + 0.20M = ${results.rci.toFixed(2)}</div>
                <p>E=${results.rciVariables.E.toFixed(1)}, J=${results.rciVariables.J.toFixed(1)}, C=${results.rciVariables.C.toFixed(1)}, S=${results.rciVariables.S.toFixed(1)}, M=${results.rciVariables.M.toFixed(1)}</p>
                <h2>Submission Clarity Index (PCI)</h2>
                <div class="report-formula">PCI = 0.20P + 0.20K + 0.20A + 0.20D + 0.20G = ${results.pci.toFixed(2)}</div>
                <p>P=${results.pciVariables.P.toFixed(1)}, K=${results.pciVariables.K.toFixed(1)}, A=${results.pciVariables.A.toFixed(1)}, D=${results.pciVariables.D.toFixed(1)}, G=${results.pciVariables.G.toFixed(1)}</p>
                <p style="margin-top:8px">${escapeHtml(APP_META.methodologyDisclaimer)}</p>
            </div>
            ${renderReportPageFooter(3, totalPages)}
        </div>

        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('Digital Regulatory Twin Results', APP_META.categoryLabel, date, 4, totalPages)}
                <div class="report-kpis">
                    <div class="report-kpi"><small>Mean (Conceptual)</small><strong>${Math.round(state.twin.mean)} days</strong></div>
                    <div class="report-kpi"><small>Median (Conceptual)</small><strong>${Math.round(state.twin.median)} days</strong></div>
                    <div class="report-kpi"><small>P90 (Conceptual)</small><strong>${Math.round(state.twin.p90)} days</strong></div>
                    <div class="report-kpi"><small>Twin Signal</small><strong>${escapeHtml(state.twin.signal)}</strong></div>
                </div>
                <h2>Global Pathway Scenario Analysis</h2>
                <table>
                    <tr><th>Jurisdiction</th><th>Conceptual Baseline</th><th>Simulated Median</th><th>Signal</th></tr>
                    ${pathwayRows || '<tr><td colspan="4">Digital Twin not yet executed.</td></tr>'}
                </table>
            </div>
            ${renderReportPageFooter(4, totalPages)}
        </div>

        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('Integrated Assessment & Governance', APP_META.subtitle, date, 5, totalPages)}
                <h2>Consolidated Indicators</h2>
                <table>
                    <tr><th>Indicator</th><th>Result</th></tr>
                    <tr><td>PMOA Classification</td><td>${escapeHtml(results.classification)} (${escapeHtml(results.primaryContributor)})</td></tr>
                    <tr><td>Separated Risk Signal</td><td>${escapeHtml(riskSummaryText)}</td></tr>
                    <tr><td>Missing Criterion Scores</td><td>${results.totalMissingCriteriaCount} unassessed (excluded)</td></tr>
                    <tr><td>PMOA Confidence Index</td><td>${Math.round(results.pmoaConfidence)}%</td></tr>
                    <tr><td>Regulatory Complexity Index (RCI)</td><td>${Math.round(results.rci)}</td></tr>
                    <tr><td>Submission Clarity Index (PCI)</td><td>${Math.round(results.pci)}</td></tr>
                    <tr><td>Review Status</td><td>${escapeHtml(results.reviewStatus)}</td></tr>
                </table>
                <h2>Methodology &amp; Regulatory Disclaimer</h2>
                <p>${escapeHtml(APP_META.methodologyDisclaimer)}</p>
                <p style="margin-top:8px">${escapeHtml(APP_META.disclaimer)}</p>
                <h2>Audit &amp; Ownership Record</h2>
                <p>
                    Software: ${escapeHtml(APP_META.productBanner)}<br>
                    Author / Copyright Owner: ${escapeHtml(APP_META.author)} (${escapeHtml(APP_META.copyrightNotice)})<br>
                    Methodology Version: ${escapeHtml(results.methodologyVersion)}<br>
                    Generated: ${escapeHtml(date)}<br>
                    User: ${escapeHtml(state.email || '—')} (${escapeHtml(state.userRole)})
                </p>
            </div>
            ${renderReportPageFooter(5, totalPages)}
        </div>
    `;
}
