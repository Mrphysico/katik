/**
 * PADE M0–M6 Documentation Modules Controller
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { MODULE_INFO } from './config.js';
import { state } from './state.js';
import { computeAssessmentMetrics } from './calculations.js';
import { formatBytes, isValidPdfFile } from './evidence.js';
import { $, escapeHtml, setMetricBar, setText } from './ui.js';

export function refreshDocumentationMetrics() {
    const computed = computeAssessmentMetrics(state);
    Object.assign(state.metrics, {
        moduleCoverage: computed.moduleCoverage,
        evidenceCoverage: computed.evidenceCoverage,
        documentationReadiness: computed.documentationReadiness,
        pmoaEvidence: computed.pmoaEvidence
    });

    setMetricBar('moduleCoverage', computed.moduleCoverage);
    setMetricBar('evidenceCoverage', computed.evidenceCoverage);
    setMetricBar('docReadiness', computed.documentationReadiness);
    setMetricBar('pmoaEvidence', computed.pmoaEvidence);
}

export function renderModules() {
    const container = $('moduleUploads');
    if (!container) return;

    container.innerHTML = '';

    Object.keys(MODULE_INFO).forEach((code) => {
        const info = MODULE_INFO[code];
        const existingFile = state.modules[code];
        const statusText = existingFile
            ? `${existingFile.name} • ${formatBytes(existingFile.size)} • PDF ready`
            : 'No PDF selected';

        const row = document.createElement('div');
        row.className = 'module-upload';
        row.innerHTML = `
            <div class="module-code">${escapeHtml(code)}</div>
            <div>
                <strong>${escapeHtml(info.title)}</strong>
                <div id="${code}-status" class="file-status ${existingFile ? 'ready' : ''}">
                    ${escapeHtml(statusText)}
                </div>
            </div>
            <div>
                <label class="sr-only" for="${code}-file">Upload PDF for ${escapeHtml(code)}</label>
                <input id="${code}-file" type="file" accept="application/pdf,.pdf">
            </div>
        `;

        container.appendChild(row);

        const input = row.querySelector('input');
        const statusEl = row.querySelector(`#${code}-status`);

        input?.addEventListener('change', () => {
            const file = input.files && input.files[0];
            if (!file) {
                state.modules[code] = null;
                if (statusEl) {
                    statusEl.textContent = 'No PDF selected';
                    statusEl.classList.remove('ready');
                }
                refreshDocumentationMetrics();
                return;
            }

            if (!isValidPdfFile(file)) {
                setText('modulesAlert', `${code} requires a valid PDF file.`);
                $('modulesAlert')?.classList.remove('hidden');
                input.value = '';
                return;
            }

            $('modulesAlert')?.classList.add('hidden');
            state.modules[code] = file;
            if (statusEl) {
                statusEl.textContent = `${file.name} • ${formatBytes(file.size)} • PDF ready`;
                statusEl.classList.add('ready');
            }
            refreshDocumentationMetrics();
        });
    });

    refreshDocumentationMetrics();
}
