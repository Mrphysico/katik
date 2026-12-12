/**
 * PADE Pure Calculation Engine
 * Single source of truth for all scoring, indices, and simulation math.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { CRITERIA, METHODOLOGY_VERSION, PATHWAY_BASELINES } from './config.js';

export { METHODOLOGY_VERSION };

export function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

export function seededRandom(seed) {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
}

export function percentile(values, p) {
    if (!Array.isArray(values) || !values.length) {
        return 0;
    }
    const sorted = values.slice().sort((a, b) => a - b);
    const index = (sorted.length - 1) * p;
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    if (lower === upper) {
        return sorted[lower];
    }
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

export function calculateConstituentPMOA(scores, criteriaList = CRITERIA) {
    if (!scores) return 0;
    return criteriaList.reduce((sum, criterion) => {
        return sum + Number(scores[criterion.id] || 0) * criterion.weight;
    }, 0);
}

export function calculateDocumentationMetrics(modules, constituents) {
    const keys = Object.keys(modules || {});
    const uploaded = keys.filter((key) => modules[key] !== null).length;
    const moduleCoverage = keys.length ? (uploaded / keys.length) * 100 : 0;
    const evidenceCoverage = moduleCoverage;

    const evidenceA = (constituents?.[0]?.evidence || '').length > 10;
    const evidenceB = (constituents?.[1]?.evidence || '').length > 10;
    const pmoaEvidence = (evidenceA && evidenceB) ? 100 : (evidenceA || evidenceB) ? 50 : 0;
    const documentationReadiness = moduleCoverage * 0.70 + pmoaEvidence * 0.30;

    return {
        moduleCoverage,
        evidenceCoverage,
        documentationReadiness,
        pmoaEvidence
    };
}

export function calculateScoreCompleteness(constituents, criteriaList = CRITERIA) {
    let total = 0;
    let complete = 0;
    (constituents || []).forEach((constituent) => {
        criteriaList.forEach((cr) => {
            total += 1;
            if (Number(constituent?.scores?.[cr.id]) >= 0) {
                complete += 1;
            }
        });
    });
    return total ? (complete / total) * 100 : 0;
}

export function calculateScoreConsistency(pmoaA, pmoaB) {
    if (pmoaA === 0 && pmoaB === 0) {
        return 0;
    }
    const difference = Math.abs(pmoaA - pmoaB);
    return clamp(100 - (difference / 5) * 100, 0, 100);
}

export function classifyPMOA(score) {
    if (score <= 0) return 'Not Assessed';
    if (score < 1) return 'Minimal';
    if (score < 2) return 'Low';
    if (score < 3) return 'Moderate';
    if (score < 4) return 'High';
    return 'Dominant / Critical';
}

export function computeAssessmentMetrics(inputState) {
    const doc = calculateDocumentationMetrics(inputState.modules, inputState.constituents);
    const pmoaA = calculateConstituentPMOA(inputState.constituents?.[0]?.scores);
    const pmoaB = calculateConstituentPMOA(inputState.constituents?.[1]?.scores);

    const evidence = doc.evidenceCoverage;
    const consistency = calculateScoreConsistency(pmoaA, pmoaB);
    const assessment = calculateScoreCompleteness(inputState.constituents);

    const pmoaConfidence = 0.40 * evidence + 0.30 * consistency + 0.30 * assessment;

    const justification =
        (inputState.constituents?.[0]?.evidence || '').length > 10 &&
        (inputState.constituents?.[1]?.evidence || '').length > 10
            ? 100
            : 0;

    const sourceQuality = doc.moduleCoverage;
    const rci =
        0.25 * evidence +
        0.20 * justification +
        0.20 * consistency +
        0.15 * sourceQuality +
        0.20 * doc.moduleCoverage;

    const productIdentity =
        inputState.product?.name && inputState.product?.category && inputState.product?.intendedUse
            ? 100
            : 0;

    const constituentCompleteness =
        inputState.constituents?.[0]?.type &&
        inputState.constituents?.[0]?.name &&
        inputState.constituents?.[1]?.type &&
        inputState.constituents?.[1]?.name
            ? 100
            : 0;

    const pm = pmoaA > 0 || pmoaB > 0 ? 100 : 0;
    const globalLifecycle = doc.moduleCoverage >= 85 ? 100 : doc.moduleCoverage;
    const pci =
        0.20 * productIdentity +
        0.20 * constituentCompleteness +
        0.20 * pm +
        0.20 * doc.moduleCoverage +
        0.20 * globalLifecycle;

    const dominantScore = Math.max(pmoaA, pmoaB);

    return {
        methodologyVersion: METHODOLOGY_VERSION,
        ...doc,
        pmoaA,
        pmoaB,
        dominantScore,
        classification: classifyPMOA(dominantScore),
        pmoaConfidence,
        rci,
        pci
    };
}

export function runTwinSimulation(metrics, iterations = 10000) {
    const pmoa = Math.max(metrics.pmoaA, metrics.pmoaB);
    const complexity = metrics.rci || 0;
    const evidenceGap = 100 - metrics.documentationReadiness;

    const adjustment = 1 + complexity / 500 + evidenceGap / 1000 - pmoa / 100;
    const values = [];

    for (let i = 0; i < iterations; i++) {
        const r = seededRandom(i + Math.round(complexity * 10));
        const noise = (r - 0.5) * 120;
        const value = clamp(485 * adjustment + noise, 120, 1200);
        values.push(value);
    }

    const mean = values.reduce((sum, v) => sum + v, 0) / values.length;
    const median = percentile(values, 0.50);
    const p90 = percentile(values, 0.90);

    let signal = 'Favorable';
    if (median > 650) {
        signal = 'High Regulatory Delay Signal';
    } else if (median > 550) {
        signal = 'Elevated Complexity Signal';
    } else if (median > 475) {
        signal = 'Moderate Complexity Signal';
    }

    const pathways = PATHWAY_BASELINES.map((p, index) => {
        const factor =
            1 + complexity / 1000 + (100 - metrics.documentationReadiness) / 1500 - pmoa / 200;
        const deterministicNoise = (seededRandom(index + 12345) - 0.5) * 100;
        const simulated = clamp(p.baseline * factor + deterministicNoise, 100, 1200);

        let relative = 'Favorable';
        if (simulated > p.baseline + 60) {
            relative = 'Elevated';
        } else if (simulated > p.baseline + 30) {
            relative = 'Moderate';
        }

        return {
            name: p.name,
            baseline: p.baseline,
            simulated,
            relative
        };
    });

    return {
        executed: true,
        mean,
        median,
        p90,
        signal,
        pathways
    };
}
