/**
 * PADE Digital Regulatory Twin Controller
 * Reads pure simulation output from js/calculations.js.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { state } from './state.js';
import { computeAssessmentMetrics, runTwinSimulation } from './calculations.js';
import { $, escapeHtml, setText, show } from './ui.js';

const ENGINE_IDS = ['engine1', 'engine2', 'engine3', 'engine4', 'engine5', 'engine6'];
const ENGINE_LABELS = [
    'Acquiring data...',
    'Harmonizing evidence...',
    'Running PMOA engine...',
    'Calculating risk...',
    'Running scenario simulation...',
    'Generating regulatory outputs...'
];

let activeInterval = null;

export function renderTwinResults() {
    show('twinResults');
    setText('twinMean', Math.round(state.twin.mean));
    setText('twinMedian', Math.round(state.twin.median));
    setText('twinP90', Math.round(state.twin.p90));
    setText('twinSignal', state.twin.signal);

    const body = $('pathwayBody');
    if (!body) return;
    body.innerHTML = '';

    state.twin.pathways.forEach((p) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${escapeHtml(p.name)}</strong></td>
            <td>${Math.round(p.baseline)} days*</td>
            <td>${Math.round(p.simulated)} days</td>
            <td>${escapeHtml(p.relative)}</td>
        `;
        body.appendChild(tr);
    });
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

    activeInterval = setInterval(() => {
        if (index >= ENGINE_IDS.length) {
            clearInterval(activeInterval);
            activeInterval = null;

            const metrics = computeAssessmentMetrics(state);
            Object.assign(state.metrics, metrics);

            const iterations = Number($('iterations')?.value || 10000);
            state.twin = runTwinSimulation(metrics, iterations);
            setText('twinProgressText', 'Digital Regulatory Twin execution complete (conceptual output).');
            renderTwinResults();
            return;
        }

        $(ENGINE_IDS[index])?.classList.add('active');
        setText('twinProgressText', ENGINE_LABELS[index]);
        index += 1;
    }, 350);
}
