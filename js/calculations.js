/**
 * PADE Pure Calculation Engine (METHODOLOGY_VERSION = "1.0")
 * Single source of truth for AW-PMOA, Risk (R), RCI, PCI, PMOA-CI, Completeness,
 * Calculation Transparency Breakdowns, and Digital Twin Simulation.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import {
    APP_META,
    CRITERIA,
    DEFAULT_WEIGHTS,
    METHODOLOGY_VERSION,
    MODULE_INFO,
    PATHWAY_BASELINES,
    SCORE_DEFINITIONS
} from './config.js';

export { METHODOLOGY_VERSION };

const PMOA_CRITERIA_IDS = ['C1', 'C2', 'C3', 'C4'];
const ALL_CRITERIA_IDS = ['C1', 'C2', 'C3', 'C4', 'C5'];

export function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

export function seededRandom(seed) {
    const x = Math.sin(seed) * 10000;
    return x - Math.floor(x);
}

export function percentile(values, p) {
    if (!Array.isArray(values) || !values.length) return 0;
    const sorted = values.slice().sort((a, b) => a - b);
    const index = (sorted.length - 1) * p;
    const lower = Math.floor(index);
    const upper = Math.ceil(index);
    if (lower === upper) return sorted[lower];
    return sorted[lower] + (sorted[upper] - sorted[lower]) * (index - lower);
}

export function getScoreLabel(score) {
    const num = Number(score);
    const match = SCORE_DEFINITIONS.find((d) => d.score === num);
    return match ? match.label : 'No evidence / not assessed';
}

/**
 * Normalizes criterion weights (C1–C5) prior to any calculation.
 * Prevents division by zero if all weights or all PMOA weights are zero.
 */
export function normalizeWeights(rawWeights = DEFAULT_WEIGHTS) {
    const sanitized = {};
    ALL_CRITERIA_IDS.forEach((id) => {
        const val = Number(rawWeights?.[id] ?? 0);
        sanitized[id] = Number.isFinite(val) && val > 0 ? val : 0;
    });

    const totalAll = ALL_CRITERIA_IDS.reduce((sum, id) => sum + sanitized[id], 0);
    const zeroAllWeights = totalAll <= 0;

    const schemaNormalized = {};
    ALL_CRITERIA_IDS.forEach((id) => {
        schemaNormalized[id] = zeroAllWeights ? 0 : sanitized[id] / totalAll;
    });

    const pmoaSum = PMOA_CRITERIA_IDS.reduce((sum, id) => sum + schemaNormalized[id], 0);
    const zeroPmoaWeights = pmoaSum <= 0;

    const pmoaNormalized = {};
    PMOA_CRITERIA_IDS.forEach((id) => {
        pmoaNormalized[id] = zeroPmoaWeights ? 0 : schemaNormalized[id] / pmoaSum;
    });

    return {
        raw: sanitized,
        totalRawWeight: totalAll,
        schemaNormalized,
        pmoaSum,
        pmoaNormalized,
        zeroAllWeights,
        zeroPmoaWeights
    };
}

export function classifyPMOA(score) {
    if (score === null || score === undefined || !Number.isFinite(score) || score <= 0) {
        return 'Not Assessed';
    }
    if (score < 1.5) return 'Minimal PMOA Contribution';
    if (score < 2.5) return 'Low PMOA Contribution';
    if (score < 3.5) return 'Moderate PMOA Contribution';
    if (score < 4.5) return 'High PMOA Contribution';
    return 'Dominant PMOA Contribution';
}

export function classifyRisk(c5Score) {
    if (c5Score === null || c5Score === undefined || !Number.isFinite(c5Score) || c5Score <= 0) {
        return 'Not Assessed';
    }
    if (c5Score <= 1) return 'Very Low Risk';
    if (c5Score <= 2) return 'Low Risk';
    if (c5Score <= 3) return 'Moderate Risk';
    if (c5Score <= 4) return 'High Risk';
    return 'Critical Risk';
}

/**
 * Extracts normalized criterion entry from constituent.criteriaData (or fallback scores).
 */
function getCriterionEntry(constituent, criterionId) {
    const entry = constituent?.criteriaData?.[criterionId];
    if (entry && typeof entry === 'object') {
        return entry;
    }
    const legacyScore = constituent?.scores?.[criterionId];
    return {
        score: Number.isFinite(Number(legacyScore)) ? Number(legacyScore) : 0,
        justification: '',
        supportingDoc: '',
        referenceNo: '',
        pageNo: '',
        evidenceDate: '',
        reviewer: '',
        confidence: ''
    };
}

function isSubstantiveText(text, minLen = 3) {
    return typeof text === 'string' && text.trim().length >= minLen;
}

/**
 * Pure separated calculation for one constituent:
 *   PMOA  P = Sum_{i in assessed C1..C4}(w_i * C_i) / Sum_{i in assessed C1..C4}(w_i)
 *   Risk  R = w5 * C5   (never included inside P)
 * Score 0 (or null) = "No evidence / not assessed" -> excluded and flagged as missing.
 */
export function calculateConstituentPMOAAndRisk(constituent, normalizedWeights = normalizeWeights()) {
    const name = constituent?.name?.trim() || constituent?.id || 'Unnamed Constituent';
    const breakdown = {};
    const missingCriteria = [];
    const zeroWeightCriteria = [];

    let pmoaNumerator = 0;
    let assessedPmoaWeightSum = 0;
    let assessedPmoaCount = 0;

    // Evaluate C1–C4 for PMOA P
    PMOA_CRITERIA_IDS.forEach((id) => {
        const entry = getCriterionEntry(constituent, id);
        const rawScore = entry.score === null || entry.score === undefined ? 0 : Number(entry.score);
        const schemaWeight = normalizedWeights.schemaNormalized[id];
        const pmoaTargetWeight = normalizedWeights.pmoaNormalized[id];

        if (!Number.isFinite(rawScore) || rawScore <= 0) {
            missingCriteria.push(id);
            breakdown[id] = {
                id,
                domain: 'PMOA',
                score: 0,
                isMissing: true,
                scoreLabel: 'No evidence / not assessed',
                schemaWeight,
                pmoaTargetWeight,
                effectiveWeight: 0,
                contribution: null,
                evidenceComplete: false
            };
            return;
        }

        const clampedScore = clamp(rawScore, 1, 5);
        assessedPmoaCount += 1;

        if (schemaWeight <= 0) {
            zeroWeightCriteria.push(id);
            breakdown[id] = {
                id,
                domain: 'PMOA',
                score: clampedScore,
                isMissing: false,
                zeroWeight: true,
                scoreLabel: getScoreLabel(clampedScore),
                schemaWeight: 0,
                pmoaTargetWeight: 0,
                effectiveWeight: 0,
                contribution: 0,
                evidenceComplete: checkCriterionEvidenceComplete(entry)
            };
            return;
        }

        pmoaNumerator += schemaWeight * clampedScore;
        assessedPmoaWeightSum += schemaWeight;

        breakdown[id] = {
            id,
            domain: 'PMOA',
            score: clampedScore,
            isMissing: false,
            zeroWeight: false,
            scoreLabel: getScoreLabel(clampedScore),
            schemaWeight,
            pmoaTargetWeight,
            effectiveWeight: 0, // populated below once assessedPmoaWeightSum is finalized
            contribution: 0,
            evidenceComplete: checkCriterionEvidenceComplete(entry)
        };
    });

    // Finalize effective normalized weights and contributions across assessed C1–C4
    PMOA_CRITERIA_IDS.forEach((id) => {
        const b = breakdown[id];
        if (!b.isMissing && !b.zeroWeight && assessedPmoaWeightSum > 0) {
            b.effectiveWeight = b.schemaWeight / assessedPmoaWeightSum;
            b.contribution = b.effectiveWeight * b.score;
        }
    });

    const pmoaScore = assessedPmoaWeightSum > 0 ? pmoaNumerator / assessedPmoaWeightSum : null;

    // Evaluate C5 separately for Risk R = w5 * C5
    const c5Entry = getCriterionEntry(constituent, 'C5');
    const c5Raw = c5Entry.score === null || c5Entry.score === undefined ? 0 : Number(c5Entry.score);
    const w5 = normalizedWeights.schemaNormalized.C5;
    let riskScore = null;
    let riskRawScore = null;

    if (!Number.isFinite(c5Raw) || c5Raw <= 0) {
        missingCriteria.push('C5');
        breakdown.C5 = {
            id: 'C5',
            domain: 'Risk',
            score: 0,
            isMissing: true,
            scoreLabel: 'No evidence / not assessed',
            schemaWeight: w5,
            pmoaTargetWeight: 0,
            effectiveWeight: 0,
            contribution: null,
            evidenceComplete: false
        };
    } else {
        riskRawScore = clamp(c5Raw, 1, 5);
        riskScore = w5 * riskRawScore;
        if (w5 <= 0) {
            zeroWeightCriteria.push('C5');
        }
        breakdown.C5 = {
            id: 'C5',
            domain: 'Risk',
            score: riskRawScore,
            isMissing: false,
            zeroWeight: w5 <= 0,
            scoreLabel: getScoreLabel(riskRawScore),
            schemaWeight: w5,
            pmoaTargetWeight: 0,
            effectiveWeight: w5,
            contribution: riskScore,
            evidenceComplete: checkCriterionEvidenceComplete(c5Entry)
        };
    }

    // Evidence field completeness across all 5 criteria
    const evidenceMetrics = computeConstituentScoreEvidence(constituent);

    return {
        uid: constituent?.uid || name,
        id: constituent?.id || '',
        name,
        type: constituent?.type || '',
        role: constituent?.role || '',
        pmoaScore,
        pmoaClassification: classifyPMOA(pmoaScore),
        riskScore,
        riskRawScore,
        riskClassification: classifyRisk(riskRawScore),
        assessedPmoaCount,
        assessedTotalCount: assessedPmoaCount + (riskRawScore !== null ? 1 : 0),
        missingCriteria,
        zeroWeightCriteria,
        breakdown,
        evidenceMetrics
    };
}

function checkCriterionEvidenceComplete(entry) {
    return (
        isSubstantiveText(entry?.justification, 3) &&
        isSubstantiveText(entry?.supportingDoc, 2) &&
        isSubstantiveText(entry?.referenceNo, 1) &&
        isSubstantiveText(entry?.pageNo, 1) &&
        isSubstantiveText(entry?.evidenceDate, 4) &&
        isSubstantiveText(entry?.reviewer, 2) &&
        isSubstantiveText(entry?.confidence, 2)
    );
}

function computeConstituentScoreEvidence(constituent) {
    let assessedCount = 0;
    let withJustification = 0;
    let withDoc = 0;
    let withCitationFields = 0;
    let totalCitationSlots = 0;
    let fullyDocumentedCriteria = 0;

    ALL_CRITERIA_IDS.forEach((id) => {
        const entry = getCriterionEntry(constituent, id);
        const score = Number(entry?.score ?? 0);
        if (isSubstantiveText(entry?.justification, 3)) {
            withJustification += 1;
        }
        if (score > 0) {
            assessedCount += 1;
            if (isSubstantiveText(entry?.supportingDoc, 2)) withDoc += 1;
            const citChecks = [
                isSubstantiveText(entry?.referenceNo, 1),
                isSubstantiveText(entry?.pageNo, 1),
                isSubstantiveText(entry?.evidenceDate, 4),
                isSubstantiveText(entry?.reviewer, 2),
                isSubstantiveText(entry?.confidence, 2)
            ];
            totalCitationSlots += 5;
            withCitationFields += citChecks.filter(Boolean).length;
            if (checkCriterionEvidenceComplete(entry)) fullyDocumentedCriteria += 1;
        }
    });

    return {
        assessedCount,
        withJustification,
        withDoc,
        withCitationFields,
        totalCitationSlots,
        fullyDocumentedCriteria,
        completenessPct: (fullyDocumentedCriteria / 5) * 100
    };
}

export function computeProductCompleteness(product) {
    const checks = [
        { key: 'name', label: 'Product Name', ok: isSubstantiveText(product?.name, 1) },
        { key: 'internalId', label: 'Internal Product ID', ok: isSubstantiveText(product?.internalId, 1) },
        { key: 'description', label: 'Product Description', ok: isSubstantiveText(product?.description, 1) },
        { key: 'category', label: 'Product Category', ok: isSubstantiveText(product?.category, 1) },
        { key: 'intendedUse', label: 'Intended Use', ok: isSubstantiveText(product?.intendedUse, 1) },
        { key: 'routeOfAdministration', label: 'Route of Administration', ok: isSubstantiveText(product?.routeOfAdministration, 1) },
        { key: 'dosageForm', label: 'Dosage Form', ok: isSubstantiveText(product?.dosageForm, 1) },
        { key: 'siteOfAction', label: 'Site of Action', ok: isSubstantiveText(product?.siteOfAction, 1) },
        { key: 'developmentStage', label: 'Development Stage', ok: isSubstantiveText(product?.developmentStage, 1) },
        {
            key: 'targetJurisdictions',
            label: 'Target Jurisdiction(s)',
            ok: Array.isArray(product?.targetJurisdictions) && product.targetJurisdictions.length > 0
        },
        { key: 'version', label: 'Product Version', ok: isSubstantiveText(product?.version, 1) }
    ];

    const filledCount = checks.filter((c) => c.ok).length;
    const missingFields = checks.filter((c) => !c.ok).map((c) => c.label);

    return {
        score: (filledCount / checks.length) * 100,
        filledCount,
        totalFields: checks.length,
        missingFields
    };
}

export function computeConstituentCompleteness(constituents) {
    if (!Array.isArray(constituents) || constituents.length === 0) {
        return { score: 0, filledCount: 0, totalFields: 0, missingFields: ['At least 2 constituents'] };
    }

    let filledCount = 0;
    let totalFields = 0;
    const missingFields = [];

    constituents.forEach((c, idx) => {
        const labelPrefix = c?.name?.trim() || `Constituent ${String.fromCharCode(65 + idx)}`;
        const checks = [
            { label: `${labelPrefix}: Constituent ID`, ok: isSubstantiveText(c?.id, 1) },
            { label: `${labelPrefix}: Type`, ok: isSubstantiveText(c?.type, 1) },
            { label: `${labelPrefix}: Name`, ok: isSubstantiveText(c?.name, 1) },
            { label: `${labelPrefix}: Intended function`, ok: isSubstantiveText(c?.intendedFunction, 1) },
            { label: `${labelPrefix}: Mechanism of action`, ok: isSubstantiveText(c?.mechanismOfAction, 1) },
            { label: `${labelPrefix}: Therapeutic contribution`, ok: isSubstantiveText(c?.therapeuticContribution, 1) },
            { label: `${labelPrefix}: Role`, ok: isSubstantiveText(c?.role, 1) },
            { label: `${labelPrefix}: Quality attributes`, ok: isSubstantiveText(c?.qualityAttributes, 1) },
            { label: `${labelPrefix}: Supporting evidence`, ok: isSubstantiveText(c?.supportingEvidence, 1) },
            { label: `${labelPrefix}: Regulatory reference`, ok: isSubstantiveText(c?.regulatoryReference, 1) }
        ];
        totalFields += checks.length;
        checks.forEach((ch) => {
            if (ch.ok) filledCount += 1;
            else missingFields.push(ch.label);
        });
    });

    return {
        score: totalFields ? (filledCount / totalFields) * 100 : 0,
        filledCount,
        totalFields,
        missingFields
    };
}

/**
 * Pure checklist-driven completion math for one PA-ITD module (M0–M6).
 * Completion % is computed STRICTLY from required checklist items where linked
 * active evidence status === "Accepted". Completed, Pending, Rejected, and Missing
 * counts are tracked separately.
 */
export function computeModuleChecklistStatus(moduleCode, evidenceItems = []) {
    const def = MODULE_INFO[moduleCode];
    const checklist = def?.checklist || [];
    const activeItems = (evidenceItems || []).filter(
        (e) => e.moduleCode === moduleCode && e.status !== 'Superseded'
    );

    let completedCount = 0;
    let pendingCount = 0;
    let rejectedCount = 0;
    let missingCount = 0;

    const itemStates = checklist.map((req) => {
        const matches = activeItems.filter(
            (e) => e.checklistItemKey === req.key && e.status !== 'Not uploaded'
        );

        let bucket = 'missing';
        let activeEvidence = null;

        if (matches.length > 0) {
            const accepted = matches.find((e) => e.status === 'Accepted');
            const pending = matches.find((e) =>
                ['Uploaded', 'Under review', 'Requires revision'].includes(e.status)
            );
            const rejected = matches.find((e) => e.status === 'Rejected');

            if (accepted) {
                bucket = 'completed';
                activeEvidence = accepted;
                completedCount += 1;
            } else if (pending) {
                bucket = 'pending';
                activeEvidence = pending;
                pendingCount += 1;
            } else if (rejected) {
                bucket = 'rejected';
                activeEvidence = rejected;
                rejectedCount += 1;
            } else {
                missingCount += 1;
            }
        } else {
            missingCount += 1;
        }

        return {
            key: req.key,
            label: req.label,
            required: req.required,
            bucket,
            evidenceCode: activeEvidence?.evidenceCode || null,
            status: activeEvidence?.status || 'Not uploaded'
        };
    });

    const totalRequired = checklist.length;
    const completenessPct = totalRequired ? (completedCount / totalRequired) * 100 : 0;
    const submissionPct = totalRequired ? ((completedCount + pendingCount) / totalRequired) * 100 : 0;
    const supplementalCount = activeItems.filter((e) => !e.checklistItemKey).length;

    let derivedState = 'Not Started';
    if (totalRequired > 0 && completedCount === totalRequired) {
        derivedState = 'Complete';
    } else if (completedCount > 0 || pendingCount > 0 || rejectedCount > 0) {
        derivedState = 'In Progress';
    }

    return {
        moduleCode,
        title: def?.title || moduleCode,
        totalRequired,
        completedCount,
        pendingCount,
        rejectedCount,
        missingCount,
        supplementalCount,
        completenessPct,
        submissionPct,
        derivedState,
        items: itemStates
    };
}

export function computeAllModuleMetrics(evidenceItems = []) {
    const byModule = {};
    let totalRequired = 0;
    let totalCompleted = 0;
    let totalPending = 0;
    let totalRejected = 0;
    let totalMissing = 0;

    Object.keys(MODULE_INFO).forEach((code) => {
        const mod = computeModuleChecklistStatus(code, evidenceItems);
        byModule[code] = mod;
        totalRequired += mod.totalRequired;
        totalCompleted += mod.completedCount;
        totalPending += mod.pendingCount;
        totalRejected += mod.rejectedCount;
        totalMissing += mod.missingCount;
    });

    const overallCompletenessPct = totalRequired ? (totalCompleted / totalRequired) * 100 : 0;
    const overallSubmissionPct = totalRequired
        ? ((totalCompleted + totalPending) / totalRequired) * 100
        : 0;

    return {
        byModule,
        totalRequired,
        totalCompleted,
        totalPending,
        totalRejected,
        totalMissing,
        overallCompletenessPct,
        overallSubmissionPct
    };
}

export function computeDocumentationMetrics(evidenceItems = [], constituentResults = []) {
    const moduleSummary = computeAllModuleMetrics(evidenceItems);
    const moduleCoverage = moduleSummary.overallCompletenessPct;

    const totalSlots = (constituentResults?.length || 0) * 5;
    const totalAssessed = constituentResults.reduce((s, r) => s + r.assessedTotalCount, 0);
    const totalDocs = constituentResults.reduce((s, r) => s + r.evidenceMetrics.withDoc, 0);
    const totalJustifications = constituentResults.reduce((s, r) => s + r.evidenceMetrics.withJustification, 0);
    const totalCitationFields = constituentResults.reduce((s, r) => s + r.evidenceMetrics.withCitationFields, 0);
    const totalCitationSlots = constituentResults.reduce((s, r) => s + r.evidenceMetrics.totalCitationSlots, 0);

    const criterionScoreCoverage = totalSlots ? (totalAssessed / totalSlots) * 100 : 0;
    const criterionDocCoverage = totalSlots ? (totalDocs / totalSlots) * 100 : 0;
    const evidenceCompleteness = (moduleCoverage + criterionDocCoverage) / 2;
    const justificationCompleteness = totalSlots ? (totalJustifications / totalSlots) * 100 : 0;
    const sourceQuality = totalCitationSlots ? (totalCitationFields / totalCitationSlots) * 100 : 0;

    return {
        moduleSummary,
        uploadedModules: moduleSummary.totalCompleted,
        totalModules: 7,
        moduleCoverage,
        criterionScoreCoverage,
        criterionDocCoverage,
        evidenceCompleteness,
        justificationCompleteness,
        sourceQuality
    };
}

/**
 * Master pure entry point: computes every score, index, completeness percentage,
 * constituent difference, and View Calculation breakdown from one consistent pass.
 */
export function computeAllResults(inputState) {
    const rawWeights = inputState?.weightConfig?.weights || DEFAULT_WEIGHTS;
    const normalizedWeights = normalizeWeights(rawWeights);
    const constituents = Array.isArray(inputState?.constituents) ? inputState.constituents : [];
    const constituentResults = constituents.map((c) =>
        calculateConstituentPMOAAndRisk(c, normalizedWeights)
    );

    const assessedPmoaList = constituentResults
        .filter((r) => r.pmoaScore !== null)
        .slice()
        .sort((a, b) => b.pmoaScore - a.pmoaScore);

    let primaryContributor = 'Not Assessed';
    let primaryScore = null;
    let constituentDifference = null;

    if (assessedPmoaList.length === 1) {
        primaryContributor = assessedPmoaList[0].name;
        primaryScore = assessedPmoaList[0].pmoaScore;
    } else if (assessedPmoaList.length >= 2) {
        const top = assessedPmoaList[0];
        const runnerUp = assessedPmoaList[1];
        primaryScore = top.pmoaScore;
        constituentDifference = top.pmoaScore - runnerUp.pmoaScore;
        primaryContributor =
            Math.abs(constituentDifference) < 1e-9
                ? 'Equal PMOA contribution'
                : top.name;
    }

    const assessedRiskList = constituentResults
        .filter((r) => r.riskScore !== null)
        .slice()
        .sort((a, b) => b.riskScore - a.riskScore);
    const highestRiskConstituent = assessedRiskList[0] || null;

    const productCompleteness = computeProductCompleteness(inputState?.product);
    const constituentCompleteness = computeConstituentCompleteness(constituents);
    const docMetrics = computeDocumentationMetrics(inputState?.evidenceItems || [], constituentResults);

    // Scoring Consistency (C): 0 when no criteria assessed; otherwise parity + evidence backing
    const totalAssessedAll = constituentResults.reduce((s, r) => s + r.assessedTotalCount, 0);
    const totalFullyDocumented = constituentResults.reduce(
        (s, r) => s + r.evidenceMetrics.fullyDocumentedCriteria,
        0
    );
    const scoringConsistency =
        totalAssessedAll === 0
            ? 0
            : 0.5 * docMetrics.criterionScoreCoverage +
              0.5 * ((totalFullyDocumented / totalAssessedAll) * 100);

    // PMOA-CI = 0.40(E) + 0.30(C) + 0.30(Assessment Completeness)
    const pmoaConfidence =
        0.40 * docMetrics.evidenceCompleteness +
        0.30 * scoringConsistency +
        0.30 * docMetrics.criterionScoreCoverage;

    // RCI = 0.25E + 0.20J + 0.20C + 0.15S + 0.20M
    const E = docMetrics.evidenceCompleteness;
    const J = docMetrics.justificationCompleteness;
    const C = scoringConsistency;
    const S = docMetrics.sourceQuality;
    const M = docMetrics.moduleCoverage;
    const rci = 0.25 * E + 0.20 * J + 0.20 * C + 0.15 * S + 0.20 * M;

    // PCI = 0.20P + 0.20K + 0.20A + 0.20D + 0.20G
    const P = productCompleteness.score;
    const K = constituentCompleteness.score;
    const totalPmoaSlots = constituents.length * 4;
    const assessedPmoaTotal = constituentResults.reduce((s, r) => s + r.assessedPmoaCount, 0);
    const A = totalPmoaSlots ? (assessedPmoaTotal / totalPmoaSlots) * 100 : 0;
    const D = docMetrics.moduleCoverage;
    const hasJurisdictions =
        Array.isArray(inputState?.product?.targetJurisdictions) &&
        inputState.product.targetJurisdictions.length > 0;
    const m1Complete = (docMetrics.moduleSummary?.byModule?.M1?.completenessPct || 0) >= 100 ? 50 : (docMetrics.moduleSummary?.byModule?.M1?.completenessPct || 0) * 0.5;
    const m6Complete = (docMetrics.moduleSummary?.byModule?.M6?.completenessPct || 0) >= 100 ? 50 : (docMetrics.moduleSummary?.byModule?.M6?.completenessPct || 0) * 0.5;
    const G = 0.5 * (hasJurisdictions ? 100 : 0) + 0.5 * (m1Complete + m6Complete);
    const pci = 0.20 * P + 0.20 * K + 0.20 * A + 0.20 * D + 0.20 * G;

    const totalMissingCriteriaCount = constituentResults.reduce(
        (s, r) => s + r.missingCriteria.length,
        0
    );

    const explanations = buildExplanations({
        constituentResults,
        normalizedWeights,
        primaryContributor,
        primaryScore,
        constituentDifference,
        highestRiskConstituent,
        productCompleteness,
        constituentCompleteness,
        docMetrics,
        pmoaConfidence,
        rci,
        pci,
        variables: { E, J, C, S, M, P, K, A, D, G },
        scoringConsistency,
        totalMissingCriteriaCount,
        reviewStatus: inputState?.reviewStatus || 'Draft'
    });

    return {
        methodologyVersion: METHODOLOGY_VERSION,
        normalizedWeights,
        constituentResults,
        primaryContributor,
        primaryScore,
        classification: classifyPMOA(primaryScore),
        constituentDifference,
        highestRiskConstituent,
        productCompleteness,
        constituentCompleteness,
        ...docMetrics,
        scoringConsistency,
        pmoaConfidence,
        rci,
        pci,
        rciVariables: { E, J, C, S, M },
        pciVariables: { P, K, A, D, G },
        totalMissingCriteriaCount,
        reviewStatus: inputState?.reviewStatus || 'Draft',
        explanations
    };
}

function formatWeightingList(normalizedWeights) {
    return CRITERIA.map((c) => ({
        criterion: c.id,
        defaultWeight: DEFAULT_WEIGHTS[c.id],
        rawWeight: normalizedWeights.raw[c.id],
        schemaNormalizedWeight: normalizedWeights.schemaNormalized[c.id],
        pmoaNormalizedWeight: PMOA_CRITERIA_IDS.includes(c.id)
            ? normalizedWeights.pmoaNormalized[c.id]
            : null
    }));
}

function buildExplanations(ctx) {
    const weightingTable = formatWeightingList(ctx.normalizedWeights);
    const map = {};

    ctx.constituentResults.forEach((cr, idx) => {
        const pmoaInputs = PMOA_CRITERIA_IDS.map((id) => {
            const b = cr.breakdown[id];
            return {
                label: `${id} (${CRITERIA.find((c) => c.id === id)?.name})`,
                value: b.isMissing
                    ? '0 (Excluded — Missing / Not Assessed)'
                    : `${b.score} / 5 (eff. weight ${(b.effectiveWeight * 100).toFixed(1)}%, contrib ${b.contribution.toFixed(3)})`
            };
        });

        const assessedPmoaTerms = PMOA_CRITERIA_IDS.filter(
            (id) => !cr.breakdown[id].isMissing && !cr.breakdown[id].zeroWeight
        ).map(
            (id) =>
                `(${cr.breakdown[id].schemaWeight.toFixed(3)} × ${cr.breakdown[id].score})`
        );
        const assessedWeightDenom = PMOA_CRITERIA_IDS.filter(
            (id) => !cr.breakdown[id].isMissing && !cr.breakdown[id].zeroWeight
        ).reduce((s, id) => s + cr.breakdown[id].schemaWeight, 0);

        map[`pmoa_${idx}`] = {
            key: `pmoa_${idx}`,
            title: `${cr.name} — AW-PMOA Score (P)`,
            formula: 'P = Σ(w_i · C_i) / Σ(w_i) over assessed C1–C4 (score 1–5); C5 Risk is strictly excluded.',
            inputs: pmoaInputs,
            weighting: weightingTable,
            steps:
                cr.pmoaScore === null
                    ? ['No C1–C4 criteria have been assessed with positive weights.']
                    : [
                          `Weighted sum = ${assessedPmoaTerms.join(' + ')}`,
                          `Assessed weight sum = ${assessedWeightDenom.toFixed(4)}`,
                          `P = ${(cr.pmoaScore * assessedWeightDenom).toFixed(4)} / ${assessedWeightDenom.toFixed(4)} = ${cr.pmoaScore.toFixed(2)}`
                      ],
            output: cr.pmoaScore === null ? 'Not Assessed' : `${cr.pmoaScore.toFixed(2)} / 5.00 (${cr.pmoaClassification})`,
            missingData: cr.missingCriteria
                .filter((id) => PMOA_CRITERIA_IDS.includes(id))
                .map((id) => `${id} is not assessed (score 0 — excluded)`),
            methodologyVersion: METHODOLOGY_VERSION,
            disclaimer: APP_META.methodologyDisclaimer
        };

        const c5b = cr.breakdown.C5;
        map[`risk_${idx}`] = {
            key: `risk_${idx}`,
            title: `${cr.name} — Separate Risk Score (R)`,
            formula: 'R = w_5 · C_5 (default w_5 = 0.20, reported separately from PMOA P)',
            inputs: [
                {
                    label: 'C5 Risk Contribution',
                    value: c5b.isMissing ? '0 (Excluded — Missing / Not Assessed)' : `${c5b.score} / 5 (${c5b.scoreLabel})`
                }
            ],
            weighting: weightingTable,
            steps:
                cr.riskScore === null
                    ? ['C5 is unassessed (0); risk score cannot be computed until evidence is scored.']
                    : [`R = ${c5b.schemaWeight.toFixed(3)} × ${c5b.score} = ${cr.riskScore.toFixed(2)} (Raw Risk: ${cr.riskRawScore}/5)`],
            output:
                cr.riskScore === null
                    ? 'Not Assessed'
                    : `${cr.riskScore.toFixed(2)} (${cr.riskClassification})`,
            missingData: c5b.isMissing ? ['C5 Risk Contribution is not assessed (score 0 — excluded)'] : [],
            methodologyVersion: METHODOLOGY_VERSION,
            disclaimer: APP_META.methodologyDisclaimer
        };
    });

    map.pmoaPrimary = {
        key: 'pmoaPrimary',
        title: 'Primary PMOA Outcome & Constituent Ranking',
        formula: 'Primary = argmax_k P_k over assessed constituents (C1–C4 only)',
        inputs: ctx.constituentResults.map((cr) => ({
            label: `${cr.name} (${cr.type || 'Type unset'})`,
            value: cr.pmoaScore === null ? 'Not Assessed' : `${cr.pmoaScore.toFixed(2)} / 5.00`
        })),
        weighting: weightingTable,
        steps: [
            `Evaluated ${ctx.constituentResults.length} configured constituent(s).`,
            ctx.primaryScore === null
                ? 'No constituent has assessed C1–C4 scores.'
                : `Top score = ${ctx.primaryScore.toFixed(2)} (${ctx.primaryContributor}).`
        ],
        output:
            ctx.primaryScore === null
                ? 'Not Assessed'
                : `${ctx.primaryContributor} (${ctx.primaryScore.toFixed(2)} — ${ctx.classification})`,
        missingData: ctx.constituentResults
            .filter((cr) => cr.pmoaScore === null)
            .map((cr) => `${cr.name}: no assessed PMOA criteria`),
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.constituentDifference = {
        key: 'constituentDifference',
        title: 'Difference Between Top Constituent Scores (ΔP)',
        formula: 'ΔP = P_(1) - P_(2) across top two assessed constituents',
        inputs: ctx.constituentResults.map((cr) => ({
            label: cr.name,
            value: cr.pmoaScore === null ? 'Not Assessed' : cr.pmoaScore.toFixed(2)
        })),
        weighting: weightingTable,
        steps:
            ctx.constituentDifference === null
                ? ['Requires at least two assessed constituents to compute ΔP.']
                : [`ΔP = ${ctx.constituentDifference.toFixed(2)} points on the 1–5 PMOA scale.`],
        output: ctx.constituentDifference === null ? 'Unavailable' : `${ctx.constituentDifference.toFixed(2)}`,
        missingData:
            ctx.constituentDifference === null
                ? ['Fewer than two constituents have assessed PMOA scores.']
                : [],
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.riskOverall = {
        key: 'riskOverall',
        title: 'Overall Product Risk Signal (Max Constituent R)',
        formula: 'Risk_max = max_k (w_5 · C5_k) — separated from PMOA P',
        inputs: ctx.constituentResults.map((cr) => ({
            label: `${cr.name} Risk (R)`,
            value: cr.riskScore === null ? 'Not Assessed' : `${cr.riskScore.toFixed(2)} (C5=${cr.riskRawScore}/5)`
        })),
        weighting: weightingTable,
        steps: ctx.highestRiskConstituent
            ? [
                  `Highest constituent risk: ${ctx.highestRiskConstituent.name} with R = ${ctx.highestRiskConstituent.riskScore.toFixed(2)} (${ctx.highestRiskConstituent.riskClassification}).`
              ]
            : ['No constituent has an assessed C5 risk score.'],
        output: ctx.highestRiskConstituent
            ? `${ctx.highestRiskConstituent.riskScore.toFixed(2)} (${ctx.highestRiskConstituent.riskClassification})`
            : 'Not Assessed',
        missingData: ctx.constituentResults
            .filter((cr) => cr.riskScore === null)
            .map((cr) => `${cr.name}: C5 not assessed`),
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.productCompleteness = {
        key: 'productCompleteness',
        title: 'Product Identity Completeness',
        formula: 'Product Completeness (%) = (Completed Identity Fields / 11) × 100',
        inputs: [
            { label: 'Completed Fields', value: `${ctx.productCompleteness.filledCount} / ${ctx.productCompleteness.totalFields}` }
        ],
        weighting: 'Equal weight (11 product identity fields from Section 4.1)',
        steps: [
            `(${ctx.productCompleteness.filledCount} / ${ctx.productCompleteness.totalFields}) × 100 = ${ctx.productCompleteness.score.toFixed(1)}%`
        ],
        output: `${Math.round(ctx.productCompleteness.score)}%`,
        missingData: ctx.productCompleteness.missingFields,
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.constituentCompleteness = {
        key: 'constituentCompleteness',
        title: 'Constituent Completeness',
        formula: 'Constituent Completeness (%) = (Completed Constituent Fields / (N × 10)) × 100',
        inputs: [
            { label: 'Configured Constituents', value: `${ctx.constituentResults.length}` },
            { label: 'Completed Fields', value: `${ctx.constituentCompleteness.filledCount} / ${ctx.constituentCompleteness.totalFields}` }
        ],
        weighting: 'Equal weight across 10 metadata fields per constituent (Section 4.2)',
        steps: [
            `(${ctx.constituentCompleteness.filledCount} / ${ctx.constituentCompleteness.totalFields}) × 100 = ${ctx.constituentCompleteness.score.toFixed(1)}%`
        ],
        output: `${Math.round(ctx.constituentCompleteness.score)}%`,
        missingData: ctx.constituentCompleteness.missingFields,
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.evidenceCompleteness = {
        key: 'evidenceCompleteness',
        title: 'Evidence Completeness',
        formula: 'E = 0.5 · (Checklist-Based Module Completion %) + 0.5 · (Assessed Criteria with Supporting Document %)',
        inputs: [
            {
                label: 'Checklist Accepted Items',
                value: `${ctx.docMetrics.moduleSummary.totalCompleted} / ${ctx.docMetrics.moduleSummary.totalRequired} (${ctx.docMetrics.moduleCoverage.toFixed(1)}%)`
            },
            {
                label: 'Pending / Rejected / Missing Checklist Items',
                value: `Pending: ${ctx.docMetrics.moduleSummary.totalPending}, Rejected: ${ctx.docMetrics.moduleSummary.totalRejected}, Missing: ${ctx.docMetrics.moduleSummary.totalMissing}`
            },
            { label: 'Criteria with Supporting Doc', value: `${ctx.docMetrics.criterionDocCoverage.toFixed(1)}%` }
        ],
        weighting: '50% Checklist Completion + 50% Criterion Document Coverage',
        steps: [
            `E = 0.5 × ${ctx.docMetrics.moduleCoverage.toFixed(1)} + 0.5 × ${ctx.docMetrics.criterionDocCoverage.toFixed(1)} = ${ctx.docMetrics.evidenceCompleteness.toFixed(1)}%`
        ],
        output: `${Math.round(ctx.docMetrics.evidenceCompleteness)}%`,
        missingData: [
            ...(ctx.docMetrics.moduleSummary.totalMissing > 0
                ? [`${ctx.docMetrics.moduleSummary.totalMissing} required checklist document(s) not uploaded`]
                : []),
            ...(ctx.docMetrics.moduleSummary.totalRejected > 0
                ? [`${ctx.docMetrics.moduleSummary.totalRejected} required checklist document(s) rejected`]
                : []),
            ...(ctx.totalMissingCriteriaCount > 0
                ? [`${ctx.totalMissingCriteriaCount} criterion score(s) remain unassessed (0)`]
                : [])
        ],
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.pmoaConfidence = {
        key: 'pmoaConfidence',
        title: 'PMOA Confidence Index (Conceptual)',
        formula: 'PMOA-CI = 0.40(Evidence Completeness) + 0.30(Scoring Consistency) + 0.30(Score Assessment Coverage)',
        inputs: [
            { label: 'Evidence Completeness (E)', value: `${ctx.variables.E.toFixed(1)}%` },
            { label: 'Scoring Consistency (C)', value: `${ctx.scoringConsistency.toFixed(1)}%` },
            { label: 'Assessed Criteria Coverage', value: `${ctx.docMetrics.criterionScoreCoverage.toFixed(1)}%` }
        ],
        weighting: '0.40 Evidence + 0.30 Consistency + 0.30 Assessment Coverage',
        steps: [
            `0.40(${ctx.variables.E.toFixed(1)}) + 0.30(${ctx.scoringConsistency.toFixed(1)}) + 0.30(${ctx.docMetrics.criterionScoreCoverage.toFixed(1)}) = ${ctx.pmoaConfidence.toFixed(1)}%`
        ],
        output: `${Math.round(ctx.pmoaConfidence)}%`,
        missingData:
            ctx.totalMissingCriteriaCount > 0
                ? [`${ctx.totalMissingCriteriaCount} unassessed criterion slot(s) reduce confidence`]
                : [],
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.rci = {
        key: 'rci',
        title: 'Regulatory Complexity Index (RCI — Conceptual)',
        formula: 'RCI = 0.25E + 0.20J + 0.20C + 0.15S + 0.20M',
        inputs: [
            { label: 'E (Evidence Completeness)', value: `${ctx.variables.E.toFixed(1)}` },
            { label: 'J (Justification Completeness)', value: `${ctx.variables.J.toFixed(1)}` },
            { label: 'C (Scoring Consistency)', value: `${ctx.variables.C.toFixed(1)}` },
            { label: 'S (Source Quality)', value: `${ctx.variables.S.toFixed(1)}` },
            { label: 'M (Module Coverage)', value: `${ctx.variables.M.toFixed(1)}` }
        ],
        weighting: '0.25E + 0.20J + 0.20C + 0.15S + 0.20M',
        steps: [
            `0.25(${ctx.variables.E.toFixed(1)}) + 0.20(${ctx.variables.J.toFixed(1)}) + 0.20(${ctx.variables.C.toFixed(1)}) + 0.15(${ctx.variables.S.toFixed(1)}) + 0.20(${ctx.variables.M.toFixed(1)}) = ${ctx.rci.toFixed(2)}`
        ],
        output: `${Math.round(ctx.rci)} / 100`,
        missingData:
            ctx.totalMissingCriteriaCount > 0
                ? [`${ctx.totalMissingCriteriaCount} unassessed criterion score(s)`]
                : [],
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.pci = {
        key: 'pci',
        title: 'Submission Clarity Index (PCI — Conceptual)',
        formula: 'PCI = 0.20P + 0.20K + 0.20A + 0.20D + 0.20G',
        inputs: [
            { label: 'P (Product Identity)', value: `${ctx.variables.P.toFixed(1)}` },
            { label: 'K (Constituent Completeness)', value: `${ctx.variables.K.toFixed(1)}` },
            { label: 'A (PMOA Assessment)', value: `${ctx.variables.A.toFixed(1)}` },
            { label: 'D (Documentation Completeness)', value: `${ctx.variables.D.toFixed(1)}` },
            { label: 'G (Global & Lifecycle Readiness)', value: `${ctx.variables.G.toFixed(1)}` }
        ],
        weighting: '0.20P + 0.20K + 0.20A + 0.20D + 0.20G',
        steps: [
            `0.20(${ctx.variables.P.toFixed(1)}) + 0.20(${ctx.variables.K.toFixed(1)}) + 0.20(${ctx.variables.A.toFixed(1)}) + 0.20(${ctx.variables.D.toFixed(1)}) + 0.20(${ctx.variables.G.toFixed(1)}) = ${ctx.pci.toFixed(2)}`
        ],
        output: `${Math.round(ctx.pci)} / 100`,
        missingData: ctx.productCompleteness.missingFields.slice(0, 5),
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.moduleCompletion = {
        key: 'moduleCompletion',
        title: 'PA-ITD M0–M6 Checklist Completion',
        formula: 'Checklist Completion (%) = (Accepted Required Checklist Items / Total Required Checklist Items) × 100',
        inputs: [
            { label: 'Completed (Accepted)', value: `${ctx.docMetrics.moduleSummary.totalCompleted} / ${ctx.docMetrics.moduleSummary.totalRequired}` },
            { label: 'Pending Review / Revision', value: `${ctx.docMetrics.moduleSummary.totalPending}` },
            { label: 'Rejected', value: `${ctx.docMetrics.moduleSummary.totalRejected}` },
            { label: 'Missing (Not Uploaded)', value: `${ctx.docMetrics.moduleSummary.totalMissing}` }
        ],
        weighting: 'Derived strictly from required PA-ITD M0–M6 checklist items (no arbitrary percentages)',
        steps: [
            `(${ctx.docMetrics.moduleSummary.totalCompleted} / ${ctx.docMetrics.moduleSummary.totalRequired}) × 100 = ${ctx.docMetrics.moduleCoverage.toFixed(1)}%`
        ],
        output: `${Math.round(ctx.docMetrics.moduleCoverage)}%`,
        missingData:
            ctx.docMetrics.moduleSummary.totalMissing > 0
                ? [`${ctx.docMetrics.moduleSummary.totalMissing} required document(s) missing across M0–M6`]
                : [],
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    map.reviewStatus = {
        key: 'reviewStatus',
        title: 'Assessment Review Status',
        formula: 'Tracked workflow status across Draft → Under Review → Reviewed → Approved',
        inputs: [{ label: 'Current Status', value: ctx.reviewStatus }],
        weighting: 'Workflow governance status',
        steps: [`Status reflects the active assessment record (${ctx.reviewStatus}).`],
        output: ctx.reviewStatus,
        missingData: [],
        methodologyVersion: METHODOLOGY_VERSION,
        disclaimer: APP_META.methodologyDisclaimer
    };

    return map;
}

/**
 * Legacy compatibility wrapper kept cleanly for Stage 1 Twin calls until Stage 4 Twin overhaul.
 */
export function runTwinSimulation(metrics, iterations = 10000) {
    const pmoa = metrics?.primaryScore ?? 0;
    const complexity = metrics?.rci || 0;
    const docReadiness = metrics?.evidenceCompleteness ?? 0;
    const evidenceGap = 100 - docReadiness;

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
    if (median > 650) signal = 'High Regulatory Delay Signal';
    else if (median > 550) signal = 'Elevated Complexity Signal';
    else if (median > 475) signal = 'Moderate Complexity Signal';

    const pathways = PATHWAY_BASELINES.map((p, index) => {
        const factor = 1 + complexity / 1000 + (100 - docReadiness) / 1500 - pmoa / 200;
        const deterministicNoise = (seededRandom(index + 12345) - 0.5) * 100;
        const simulated = clamp(p.baseline * factor + deterministicNoise, 100, 1200);

        let relative = 'Favorable';
        if (simulated > p.baseline + 60) relative = 'Elevated';
        else if (simulated > p.baseline + 30) relative = 'Moderate';

        return { name: p.name, baseline: p.baseline, simulated, relative };
    });

    return { executed: true, mean, median, p90, signal, pathways };
}
