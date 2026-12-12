/**
 * PADE Report Generator
 * Reads the single computed result object from js/calculations.js
 * and enforces global copyright and disclaimer footers on every page.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { APP_META, CRITERIA, MODULE_INFO } from './config.js';
import { state } from './state.js';
import { computeAssessmentMetrics } from './calculations.js';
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
    const metrics = computeAssessmentMetrics(state);
    Object.assign(state.metrics, metrics);

    const report = $('reportPrintArea');
    if (!report) return;

    const totalPages = 5;
    const date = new Date().toLocaleString();
    const a = metrics.pmoaA;
    const b = metrics.pmoaB;
    const primaryName =
        a > b
            ? state.constituents[0].name || 'Constituent A'
            : b > a
                ? state.constituents[1].name || 'Constituent B'
                : 'Equal contribution';

    const moduleRows = Object.keys(MODULE_INFO)
        .map((code) => {
            const file = state.modules[code];
            return `
                <tr>
                    <td>${escapeHtml(code)}</td>
                    <td>${escapeHtml(MODULE_INFO[code].title)}</td>
                    <td>${file ? 'Uploaded' : 'Not uploaded'}</td>
                    <td>${file ? escapeHtml(file.name) : '—'}</td>
                </tr>
            `;
        })
        .join('');

    const criterionRows = CRITERIA.map((c) => {
        const av = state.constituents[0].scores[c.id];
        const bv = state.constituents[1].scores[c.id];
        return `
            <tr>
                <td>${escapeHtml(c.id)}</td>
                <td>${escapeHtml(c.name)}</td>
                <td>${(c.weight * 100).toFixed(0)}%</td>
                <td>${av}</td>
                <td>${(av * c.weight).toFixed(2)}</td>
                <td>${bv}</td>
                <td>${(bv * c.weight).toFixed(2)}</td>
            </tr>
        `;
    }).join('');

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
                    framework for the defined combination product, combining constituent PMOA evaluation, documentation
                    readiness, experimental regulatory indices, and conceptual Digital Regulatory Twin outputs.
                </p>
                <div class="report-kpis" style="margin-top:16px">
                    <div class="report-kpi"><small>PMOA Classification</small><strong>${escapeHtml(metrics.classification)}</strong></div>
                    <div class="report-kpi"><small>PMOA Confidence</small><strong>${Math.round(metrics.pmoaConfidence)}%</strong></div>
                    <div class="report-kpi"><small>RCI (Conceptual)</small><strong>${Math.round(metrics.rci)}</strong></div>
                    <div class="report-kpi"><small>PCI (Conceptual)</small><strong>${Math.round(metrics.pci)}</strong></div>
                </div>
                <h2>Product Identity</h2>
                <table>
                    <tr><th>Parameter</th><th>Value</th></tr>
                    <tr><td>Product Name</td><td>${escapeHtml(state.product.name || '—')}</td></tr>
                    <tr><td>Category</td><td>${escapeHtml(state.product.category || '—')}</td></tr>
                    <tr><td>Intended Use</td><td>${escapeHtml(state.product.intendedUse || '—')}</td></tr>
                    <tr><td>Site of Action</td><td>${escapeHtml(state.product.targetSite || '—')}</td></tr>
                </table>
                <h2>Constituents</h2>
                <table>
                    <tr><th>Role</th><th>Type</th><th>Name</th><th>Weighted Score</th></tr>
                    <tr><td>A</td><td>${escapeHtml(state.constituents[0].type || '—')}</td><td>${escapeHtml(state.constituents[0].name || '—')}</td><td>${a.toFixed(2)}</td></tr>
                    <tr><td>B</td><td>${escapeHtml(state.constituents[1].type || '—')}</td><td>${escapeHtml(state.constituents[1].name || '—')}</td><td>${b.toFixed(2)}</td></tr>
                </table>
                <h2>Primary Contributor</h2>
                <p>${escapeHtml(primaryName)}</p>
            </div>
            ${renderReportPageFooter(1, totalPages)}
        </div>

        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('C1–C5 AW-PMOA Matrix & Assessment', APP_META.subtitle, date, 2, totalPages)}
                <table>
                    <tr>
                        <th>Criterion</th><th>Weight</th>
                        <th>Constituent A Score</th><th>A Weighted</th>
                        <th>Constituent B Score</th><th>B Weighted</th>
                    </tr>
                    ${criterionRows}
                </table>
                <h2>Formula (Methodology v${escapeHtml(metrics.methodologyVersion)})</h2>
                <div class="report-formula">
                    Weighted Score = (C1 × 0.30) + (C2 × 0.25) + (C3 × 0.15) + (C4 × 0.10) + (C5 × 0.20)
                </div>
                <p>
                    Proposed PADE methodology — conceptual / experimental and not an FDA-prescribed formula.
                    C5 is an integrated regulatory-risk dimension rather than a direct therapeutic MOA criterion.
                </p>
                <h2>C1–C5 Definitions</h2>
                <table>
                    <tr><th>Criterion</th><th>Definition</th><th>Score 1</th><th>Score 3</th><th>Score 5</th></tr>
                    <tr><td>C1</td><td>Mechanism-of-Action Strength</td><td>Minimal / indirect</td><td>Meaningful</td><td>Direct / dominant</td></tr>
                    <tr><td>C2</td><td>Therapeutic Contribution</td><td>Negligible</td><td>Material / shared</td><td>Dominant</td></tr>
                    <tr><td>C3</td><td>Duration of Therapeutic Action</td><td>Transient</td><td>Intermediate</td><td>Prolonged / decisive</td></tr>
                    <tr><td>C4</td><td>Site of Action</td><td>No meaningful specificity</td><td>Relevant site</td><td>Dominant / site-specific</td></tr>
                    <tr><td>C5</td><td>Risk Contribution</td><td>Minimal</td><td>Moderate / material</td><td>Critical / high</td></tr>
                </table>
            </div>
            ${renderReportPageFooter(2, totalPages)}
        </div>

        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('PA-ITD M0–M6 Documentation & Indices', APP_META.subtitle, date, 3, totalPages)}
                <table>
                    <tr><th>Module</th><th>Description</th><th>Status</th><th>File</th></tr>
                    ${moduleRows}
                </table>
                <h2>Documentation Metrics</h2>
                <div class="report-kpis">
                    <div class="report-kpi"><small>Module Coverage</small><strong>${Math.round(metrics.moduleCoverage)}%</strong></div>
                    <div class="report-kpi"><small>Evidence Coverage</small><strong>${Math.round(metrics.evidenceCoverage)}%</strong></div>
                    <div class="report-kpi"><small>Doc Readiness</small><strong>${Math.round(metrics.documentationReadiness)}%</strong></div>
                    <div class="report-kpi"><small>PMOA Evidence</small><strong>${Math.round(metrics.pmoaEvidence)}%</strong></div>
                </div>
                <h2>Regulatory Complexity Index (RCI)</h2>
                <div class="report-formula">RCI = 0.25E + 0.20J + 0.20C + 0.15S + 0.20M</div>
                <p>E = evidence completeness; J = justification completeness; C = C1–C5 consistency; S = source quality; M = module coverage.</p>
                <h2>Submission Clarity Index (PCI)</h2>
                <div class="report-formula">PCI = 0.20P + 0.20K + 0.20A + 0.20D + 0.20G</div>
                <p>P = product identity; K = constituents; A = PMOA assessment; D = documentation; G = global/lifecycle readiness.</p>
                <h2>PMOA Confidence Index</h2>
                <div class="report-formula">PMOA-CI = 0.40(Evidence) + 0.30(Consistency) + 0.30(Assessment Completeness)</div>
                <p>${escapeHtml(APP_META.methodologyDisclaimer)}</p>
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
                <h2>Simulation Method & Limitations</h2>
                <p>
                    Conceptual demonstration simulation combining seeded Monte Carlo jitter with complexity and
                    documentation readiness adjustments. Outputs are exploratory only and do not constitute validated
                    regulatory approval-time predictions.
                </p>
            </div>
            ${renderReportPageFooter(4, totalPages)}
        </div>

        <div class="report-page">
            <div class="report-body">
                ${renderReportPageHeader('Integrated Assessment & Governance', APP_META.subtitle, date, 5, totalPages)}
                <h2>Consolidated Indicators</h2>
                <table>
                    <tr><th>Indicator</th><th>Result</th></tr>
                    <tr><td>PMOA Classification</td><td>${escapeHtml(metrics.classification)}</td></tr>
                    <tr><td>PMOA Confidence Index</td><td>${Math.round(metrics.pmoaConfidence)}%</td></tr>
                    <tr><td>Regulatory Complexity Index (RCI)</td><td>${Math.round(metrics.rci)}</td></tr>
                    <tr><td>Submission Clarity Index (PCI)</td><td>${Math.round(metrics.pci)}</td></tr>
                    <tr><td>Module Coverage</td><td>${Math.round(metrics.moduleCoverage)}%</td></tr>
                    <tr><td>Digital Twin Median (Conceptual)</td><td>${Math.round(state.twin.median)} days</td></tr>
                    <tr><td>Digital Twin P90 (Conceptual)</td><td>${Math.round(state.twin.p90)} days</td></tr>
                </table>
                <h2>Methodology & Regulatory Disclaimer</h2>
                <p>${escapeHtml(APP_META.methodologyDisclaimer)}</p>
                <p style="margin-top:8px">${escapeHtml(APP_META.disclaimer)}</p>
                <h2>Audit & Ownership Record</h2>
                <p>
                    Software: ${escapeHtml(APP_META.productBanner)}<br>
                    Author / Copyright Owner: ${escapeHtml(APP_META.author)} (${escapeHtml(APP_META.copyrightNotice)})<br>
                    Methodology Version: ${escapeHtml(metrics.methodologyVersion)}<br>
                    Generated: ${escapeHtml(date)}<br>
                    User: ${escapeHtml(state.email || '—')}
                </p>
            </div>
            ${renderReportPageFooter(5, totalPages)}
        </div>
    `;
}
