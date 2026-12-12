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
    M3_SUBMODULES,
    METHODOLOGY_VERSION,
    MODULE_INFO,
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

export function resolveSubModuleFromKey(checklistItemKey, moduleCode = 'M3') {
    const raw = String(checklistItemKey || '').trim();
    if (!raw || moduleCode !== 'M3') return '';
    const found = (MODULE_INFO.M3?.checklist || []).find((it) => it.key === raw);
    if (found?.subModule) return found.subModule;
    const match = raw.match(/^(3[A-H])\./i);
    return match ? match[1].toUpperCase() : '';
}

/**
 * Advisory suggestion helper: inspects constituent types (Drug / Biological product /
 * Medical device) and flags M3 sub-modules that may be candidates for "Not applicable".
 * Never hides anything automatically or bypasses Reviewer/Admin justification.
 */
export function getM3ApplicabilitySuggestions(constituents = []) {
    const list = Array.isArray(constituents) ? constituents : [];
    const typed = list.filter((c) => Boolean(String(c?.type || '').trim()));
    const hasTypedConstituents = typed.length > 0;
    const bySubModule = {};

    M3_SUBMODULES.forEach((sub) => {
        if (!sub.constituentTypeMatch) return;
        const target = sub.constituentTypeMatch.toLowerCase();
        const present = typed.some((c) => {
            const ct = String(c.type || '').trim().toLowerCase();
            if (target.includes('biologic')) return ct.includes('biologic');
            if (target.includes('device')) return ct.includes('device');
            return ct.includes(target);
        });
        bySubModule[sub.code] = {
            subModule: sub.code,
            constituentTypeMatch: sub.constituentTypeMatch,
            suggestedNotApplicable: hasTypedConstituents && !present,
            reason:
                hasTypedConstituents && !present
                    ? `No "${sub.constituentTypeMatch}" constituent configured in Product Setup.`
                    : ''
        };
    });

    return { hasTypedConstituents, bySubModule };
}

/**
 * Pure checklist-driven completion math for one PA-ITD module (M0–M6).
 * Completion % = Accepted required checklist items / Applicable required items.
 * Not-applicable items/sub-modules are excluded from the denominator and tracked separately.
 * Superseded files are ignored in active slot evaluation.
 */
export function computeModuleChecklistStatus(moduleCode, evidenceItems = [], options = {}) {
    const requireReviewApproval = options.requireReviewApproval !== false;
    const def = MODULE_INFO[moduleCode];
    const checklist = def?.checklist || [];
    const modState = options.moduleState || {};
    const subModStates = modState.subModules || {};
    const itemApp = modState.itemApplicability || {};

    const activeItems = (evidenceItems || []).filter(
        (e) => e.moduleCode === moduleCode && e.status !== 'Superseded'
    );

    let completedCount = 0;
    let pendingCount = 0;
    let rejectedCount = 0;
    let missingCount = 0;
    let notApplicableCount = 0;

    const itemStates = checklist.map((req) => {
        const subCode = req.subModule || '';
        const isSubNa = Boolean(subCode && subModStates[subCode]?.notApplicable);
        const isItemNa = Boolean(itemApp[req.key]?.notApplicable);
        const isNotApplicable = isSubNa || isItemNa;
        const naJustification = isItemNa
            ? String(itemApp[req.key]?.justification || '').trim()
            : isSubNa
              ? String(subModStates[subCode]?.naJustification || '').trim()
              : '';

        const matches = activeItems.filter(
            (e) => e.checklistItemKey === req.key && e.status !== 'Not uploaded'
        );

        let bucket = 'missing';
        let activeEvidence = null;

        if (matches.length > 0) {
            const accepted = requireReviewApproval
                ? matches.find((e) => e.status === 'Accepted')
                : matches.find((e) => e.status === 'Accepted' || e.status === 'Uploaded');
            const pending = matches.find((e) =>
                (requireReviewApproval
                    ? ['Uploaded', 'Under review', 'Requires revision']
                    : ['Under review', 'Requires revision']
                ).includes(e.status)
            );
            const rejected = matches.find((e) => e.status === 'Rejected');
            activeEvidence = accepted || pending || rejected || null;

            if (!isNotApplicable) {
                if (accepted) {
                    bucket = 'completed';
                    completedCount += 1;
                } else if (pending) {
                    bucket = 'pending';
                    pendingCount += 1;
                } else if (rejected) {
                    bucket = 'rejected';
                    rejectedCount += 1;
                } else {
                    missingCount += 1;
                }
            }
        } else if (!isNotApplicable) {
            missingCount += 1;
        }

        if (isNotApplicable) {
            bucket = 'not_applicable';
            notApplicableCount += 1;
        }

        return {
            key: req.key,
            label: req.label,
            description: req.description || '',
            group: req.group || '',
            subModule: subCode,
            required: req.required,
            notApplicable: isNotApplicable,
            isSubModuleNa: isSubNa,
            isItemNa,
            naJustification,
            bucket,
            evidenceCode: activeEvidence?.evidenceCode || null,
            status: isNotApplicable
                ? 'Not applicable'
                : activeEvidence?.status || 'Not uploaded'
        };
    });

    const summarizeSubset = (subsetItems) => {
        const totalCat = subsetItems.length;
        const sNa = subsetItems.filter((i) => i.bucket === 'not_applicable').length;
        const sApplicable = Math.max(0, totalCat - sNa);
        const sCompleted = subsetItems.filter((i) => i.bucket === 'completed').length;
        const sPending = subsetItems.filter((i) => i.bucket === 'pending').length;
        const sRejected = subsetItems.filter((i) => i.bucket === 'rejected').length;
        const sMissing = subsetItems.filter((i) => i.bucket === 'missing').length;
        return {
            totalCatalogCount: totalCat,
            totalRequired: sApplicable,
            applicableCount: sApplicable,
            notApplicableCount: sNa,
            completedCount: sCompleted,
            pendingCount: sPending,
            rejectedCount: sRejected,
            missingCount: sMissing,
            missingKeys: subsetItems.filter((i) => i.bucket === 'missing').map((i) => i.key),
            notApplicableKeys: subsetItems.filter((i) => i.bucket === 'not_applicable').map((i) => i.key),
            completenessPct: sApplicable ? (sCompleted / sApplicable) * 100 : 0,
            submissionPct: sApplicable ? ((sCompleted + sPending) / sApplicable) * 100 : 0
        };
    };

    const groupOrder = [];
    const groupBuckets = new Map();
    itemStates.forEach((it) => {
        if (!it.group) return;
        if (!groupBuckets.has(it.group)) {
            groupBuckets.set(it.group, []);
            groupOrder.push(it.group);
        }
        groupBuckets.get(it.group).push(it);
    });
    const groupSummary = groupOrder.map((groupName) => {
        const grpItems = groupBuckets.get(groupName);
        return {
            group: groupName,
            ...summarizeSubset(grpItems),
            items: grpItems
        };
    });

    const subModuleDefs = def?.subModules || [];
    const subModuleSummary = subModuleDefs.map((subDef) => {
        const subItems = itemStates.filter((i) => i.subModule === subDef.code);
        const subStats = summarizeSubset(subItems);
        const sState = subModStates[subDef.code] || {};
        const subMarkedNa = Boolean(sState.notApplicable || (subItems.length > 0 && subStats.applicableCount === 0));
        let subDerived = 'Not Started';
        if (subMarkedNa) {
            subDerived = 'Not Applicable';
        } else if (subStats.applicableCount > 0 && subStats.completedCount === subStats.applicableCount) {
            subDerived = 'Complete';
        } else if (subStats.completedCount > 0 || subStats.pendingCount > 0 || subStats.rejectedCount > 0) {
            subDerived = 'In Progress';
        }
        return {
            code: subDef.code,
            subModule: subDef.code,
            title: subDef.title,
            shortTitle: subDef.shortTitle || subDef.title,
            summary: subDef.summary || '',
            constituentTypeMatch: subDef.constituentTypeMatch || '',
            ...subStats,
            notApplicable: subMarkedNa,
            naJustification: String(sState.naJustification || '').trim(),
            derivedState: subDerived,
            items: subItems
        };
    });

    const missingKeys = itemStates.filter((i) => i.bucket === 'missing').map((i) => i.key);
    const notApplicableKeys = itemStates.filter((i) => i.bucket === 'not_applicable').map((i) => i.key);
    const totalCatalogCount = checklist.length;
    const totalRequired = Math.max(0, totalCatalogCount - notApplicableCount);
    const completenessPct = totalRequired ? (completedCount / totalRequired) * 100 : 0;
    const submissionPct = totalRequired ? ((completedCount + pendingCount) / totalRequired) * 100 : 0;
    const supplementalCount = activeItems.filter((e) => !e.checklistItemKey).length;

    let derivedState = 'Not Started';
    if (totalRequired > 0 && completedCount === totalRequired) {
        derivedState = 'Complete';
    } else if (totalCatalogCount > 0 && totalRequired === 0) {
        derivedState = 'Not Applicable';
    } else if (completedCount > 0 || pendingCount > 0 || rejectedCount > 0) {
        derivedState = 'In Progress';
    }

    return {
        moduleCode,
        title: def?.title || moduleCode,
        totalCatalogCount,
        totalRequired,
        applicableCount: totalRequired,
        notApplicableCount,
        notApplicableKeys,
        completedCount,
        pendingCount,
        rejectedCount,
        missingCount,
        missingKeys,
        supplementalCount,
        completenessPct,
        submissionPct,
        derivedState,
        groupSummary,
        subModuleSummary,
        items: itemStates
    };
}

export function computeAllModuleMetrics(evidenceItems = [], modulesState = {}) {
    const byModule = {};
    let totalCatalogCount = 0;
    let totalRequired = 0;
    let totalCompleted = 0;
    let totalPending = 0;
    let totalRejected = 0;
    let totalMissing = 0;
    let totalNotApplicable = 0;

    Object.keys(MODULE_INFO).forEach((code) => {
        const mod = computeModuleChecklistStatus(code, evidenceItems, {
            moduleState: modulesState?.[code]
        });
        byModule[code] = mod;
        totalCatalogCount += mod.totalCatalogCount;
        totalRequired += mod.totalRequired;
        totalCompleted += mod.completedCount;
        totalPending += mod.pendingCount;
        totalRejected += mod.rejectedCount;
        totalMissing += mod.missingCount;
        totalNotApplicable += mod.notApplicableCount;
    });

    const overallCompletenessPct = totalRequired ? (totalCompleted / totalRequired) * 100 : 0;
    const overallSubmissionPct = totalRequired
        ? ((totalCompleted + totalPending) / totalRequired) * 100
        : 0;

    return {
        byModule,
        totalCatalogCount,
        totalRequired,
        totalCompleted,
        totalPending,
        totalRejected,
        totalMissing,
        totalNotApplicable,
        overallCompletenessPct,
        overallSubmissionPct
    };
}

export function computeDocumentationMetrics(evidenceItems = [], constituentResults = [], modulesState = {}) {
    const moduleSummary = computeAllModuleMetrics(evidenceItems, modulesState);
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
    const docMetrics = computeDocumentationMetrics(
        inputState?.evidenceItems || [],
        constituentResults,
        inputState?.modules || {}
    );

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
            { label: 'M0 Regulatory Intelligence', value: `${ctx.docMetrics.moduleSummary.byModule.M0?.completedCount || 0} / ${ctx.docMetrics.moduleSummary.byModule.M0?.totalRequired || 15}` },
            { label: 'M1 Administrative & Regulatory Strategy', value: `${ctx.docMetrics.moduleSummary.byModule.M1?.completedCount || 0} / ${ctx.docMetrics.moduleSummary.byModule.M1?.totalRequired || 18}` },
            { label: 'M2 Integrated Product & Benefit–Risk Summaries', value: `${ctx.docMetrics.moduleSummary.byModule.M2?.completedCount || 0} / ${ctx.docMetrics.moduleSummary.byModule.M2?.totalRequired || 17}` },
            { label: 'M3 Integrated Quality, Manufacturing & Interaction', value: `${ctx.docMetrics.moduleSummary.byModule.M3?.completedCount || 0} / ${ctx.docMetrics.moduleSummary.byModule.M3?.totalRequired || 142}${ctx.docMetrics.moduleSummary.byModule.M3?.notApplicableCount ? ` (${ctx.docMetrics.moduleSummary.byModule.M3.notApplicableCount} N/A excluded)` : ''}` },
            { label: 'M4 Integrated Nonclinical Documentation', value: `${ctx.docMetrics.moduleSummary.byModule.M4?.completedCount || 0} / ${ctx.docMetrics.moduleSummary.byModule.M4?.totalRequired || 20}` },
            { label: 'M5 Integrated Clinical Documentation', value: `${ctx.docMetrics.moduleSummary.byModule.M5?.completedCount || 0} / ${ctx.docMetrics.moduleSummary.byModule.M5?.totalRequired || 23}` },
            { label: 'M6 Lifecycle Regulatory Intelligence & Postmarket Management', value: `${ctx.docMetrics.moduleSummary.byModule.M6?.completedCount || 0} / ${ctx.docMetrics.moduleSummary.byModule.M6?.totalRequired || 25}` },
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
                ? [
                      `${ctx.docMetrics.moduleSummary.totalMissing} required document(s) missing across M0–M6`,
                      ...(ctx.docMetrics.moduleSummary.byModule.M0?.missingKeys?.length
                          ? [`M0 missing IDs: ${ctx.docMetrics.moduleSummary.byModule.M0.missingKeys.join(', ')}`]
                          : []),
                      ...(ctx.docMetrics.moduleSummary.byModule.M1?.missingKeys?.length
                          ? [`M1 missing IDs: ${ctx.docMetrics.moduleSummary.byModule.M1.missingKeys.join(', ')}`]
                          : []),
                      ...(ctx.docMetrics.moduleSummary.byModule.M2?.missingKeys?.length
                          ? [`M2 missing IDs: ${ctx.docMetrics.moduleSummary.byModule.M2.missingKeys.join(', ')}`]
                          : []),
                      ...((ctx.docMetrics.moduleSummary.byModule.M3?.subModuleSummary || [])
                          .filter((s) => s.missingKeys?.length)
                          .map((s) => `M3 ${s.code} missing (${s.missingCount}): ${s.missingKeys.join(', ')}`)),
                      ...(ctx.docMetrics.moduleSummary.byModule.M4?.missingKeys?.length
                          ? [`M4 missing IDs: ${ctx.docMetrics.moduleSummary.byModule.M4.missingKeys.join(', ')}`]
                          : []),
                      ...(ctx.docMetrics.moduleSummary.byModule.M5?.missingKeys?.length
                          ? [`M5 missing IDs: ${ctx.docMetrics.moduleSummary.byModule.M5.missingKeys.join(', ')}`]
                          : []),
                      ...(ctx.docMetrics.moduleSummary.byModule.M6?.missingKeys?.length
                          ? [`M6 missing IDs: ${ctx.docMetrics.moduleSummary.byModule.M6.missingKeys.join(', ')}`]
                          : [])
                  ]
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

/* ============================================================================
   STAGE 4 — DIGITAL REGULATORY TWIN PURE ENGINE (CONCEPTUAL / EXPERIMENTAL)
   ============================================================================ */

export function computeDataAcquisition(inputState, computedResults) {
    const activeEvidence = (inputState?.evidenceItems || []).filter((e) => e.status !== 'Superseded');
    const sourceDocuments = activeEvidence.map((e) => ({
        evidenceCode: e.evidenceCode,
        documentTitle: e.documentTitle,
        version: e.version,
        moduleCode: e.moduleCode,
        status: e.status
    }));

    const versions = Array.from(
        new Set([
            inputState?.product?.version || '1.0',
            ...activeEvidence.map((e) => e.version).filter(Boolean)
        ])
    );

    const missingInformation = [
        ...(computedResults?.productCompleteness?.missingFields || []).map((f) => `Product: ${f}`),
        ...(computedResults?.totalMissingCriteriaCount > 0
            ? [`${computedResults.totalMissingCriteriaCount} unassessed C1–C5 criterion score(s)`]
            : []),
        ...(computedResults?.moduleSummary?.totalMissing > 0
            ? [`${computedResults.moduleSummary.totalMissing} missing required M0–M6 checklist document(s)`]
            : [])
    ];

    let extractionStatus = 'Incomplete';
    if (missingInformation.length === 0) {
        extractionStatus = 'Complete';
    } else if (activeEvidence.length > 0 || (computedResults?.primaryScore ?? null) !== null) {
        extractionStatus = 'Partial — Missing Inputs';
    }

    return {
        sourceDocuments,
        extractionDate: new Date().toISOString(),
        dataSource: 'PADE Product Setup, C1–C5 Criterion Scores, M0–M6 Evidence Registry & Risk Register',
        documentVersions: versions,
        extractionStatus,
        missingInformation
    };
}

export function analyzeEvidenceHarmonization(inputState, computedResults) {
    const activeEvidence = (inputState?.evidenceItems || []).filter((e) => e.status !== 'Superseded');
    const duplicates = [];
    const conflicts = [];

    // 1. Duplicate detection by SHA-256 hash & by module+checklist+title
    const byHash = new Map();
    const bySlotTitle = new Map();
    activeEvidence.forEach((ev) => {
        if (ev.fileHashSha256 && /^[a-f0-9]{64}$/i.test(ev.fileHashSha256)) {
            if (!byHash.has(ev.fileHashSha256)) byHash.set(ev.fileHashSha256, []);
            byHash.get(ev.fileHashSha256).push(ev.evidenceCode);
        }
        const slotKey = `${ev.moduleCode}::${ev.checklistItemKey || 'supp'}::${(ev.documentTitle || '').trim().toLowerCase()}`;
        if (!bySlotTitle.has(slotKey)) bySlotTitle.set(slotKey, []);
        bySlotTitle.get(slotKey).push(ev.evidenceCode);
    });

    byHash.forEach((codes, hash) => {
        if (codes.length > 1) {
            duplicates.push(`Identical SHA-256 file hash (${hash.slice(0, 12)}…) shared by ${codes.join(', ')}`);
        }
    });
    bySlotTitle.forEach((codes, key) => {
        if (codes.length > 1) {
            duplicates.push(`Duplicate active document title in slot ${key.split('::')[0]} (${codes.join(', ')})`);
        }
    });

    // 2. Conflicting evidence detection
    const byChecklist = new Map();
    activeEvidence.forEach((ev) => {
        if (!ev.checklistItemKey) return;
        if (!byChecklist.has(ev.checklistItemKey)) byChecklist.set(ev.checklistItemKey, []);
        byChecklist.get(ev.checklistItemKey).push(ev);
    });
    byChecklist.forEach((items, key) => {
        const hasAccepted = items.some((i) => i.status === 'Accepted');
        const hasRejected = items.some((i) => i.status === 'Rejected' || i.status === 'Requires revision');
        if (hasAccepted && hasRejected) {
            conflicts.push(`Checklist ${key} has both Accepted and Rejected/Revision evidence records.`);
        }
    });

    (inputState?.constituents || []).forEach((c, idx) => {
        const label = c?.name?.trim() || `Constituent ${String.fromCharCode(65 + idx)}`;
        ALL_CRITERIA_IDS.forEach((id) => {
            const entry = getCriterionEntry(c, id);
            if (Number(entry.score) >= 4 && (!isSubstantiveText(entry.supportingDoc, 2) || entry.confidence === 'Low')) {
                conflicts.push(`${label} ${id}: High score (${entry.score}/5) paired with missing supporting document or Low confidence.`);
            }
        });
    });

    // 3. Missing evidence gaps
    const missingEvidence = [];
    const modByCode = computedResults?.moduleSummary?.byModule || {};
    Object.values(modByCode).forEach((m) => {
        m.items.forEach((it) => {
            if (it.bucket === 'missing' || it.bucket === 'rejected') {
                missingEvidence.push(`${it.key}: ${it.label} (${it.bucket})`);
            }
        });
    });

    // 4. Consistency & Source Reliability (0–100)
    const totalReq = computedResults?.moduleSummary?.totalRequired || 260;
    const missingRatio = clamp((computedResults?.moduleSummary?.totalMissing || 0) / totalReq, 0, 1);
    const hasAnyInput = activeEvidence.length > 0 || (computedResults?.primaryScore ?? null) !== null;

    const evidenceConsistency = !hasAnyInput
        ? 0
        : clamp(100 - duplicates.length * 10 - conflicts.length * 15 - missingRatio * 40, 0, 100);

    const validEvidenceCount = activeEvidence.filter(
        (e) =>
            /^[a-f0-9]{64}$/i.test(e.fileHashSha256 || '') &&
            (e.status === 'Accepted' || e.status === 'Under review' || e.status === 'Uploaded')
    ).length;
    const registryReliability = activeEvidence.length ? (validEvidenceCount / activeEvidence.length) * 100 : 0;
    const sourceReliability = (0.5 * (computedResults?.sourceQuality || 0)) + (0.5 * registryReliability);

    return {
        duplicates,
        conflicts,
        missingEvidence,
        evidenceConsistency,
        sourceReliability
    };
}

export function computeRiskSignalSummary(risks = [], computedResults = null) {
    const sevWeight = { Low: 1, Medium: 2, High: 3, Critical: 4 };
    const probWeight = { Low: 1, Medium: 2, High: 3 };

    const activeRisks = (risks || []).filter((r) => r.status !== 'Closed');
    const openRisks = activeRisks.filter((r) => r.status === 'Open');

    let maxMatrixScore = 0;
    let weightedSum = 0;
    let highCriticalCount = 0;

    activeRisks.forEach((r) => {
        const s = sevWeight[r.severity] || 1;
        const p = probWeight[r.probability] || 1;
        const mult = r.status === 'Mitigated' ? 0.5 : 1;
        const score = s * p * mult;
        if (score > maxMatrixScore) maxMatrixScore = score;
        weightedSum += score;
        if ((r.severity === 'High' || r.severity === 'Critical') && r.status === 'Open') {
            highCriticalCount += 1;
        }
    });

    const maxC5 = computedResults?.highestRiskConstituent?.riskRawScore || 0;
    let signal = 'Low Risk Signal';
    if (activeRisks.length === 0 && maxC5 === 0) {
        signal = 'Unassessed — No Risk Entries';
    } else if (maxMatrixScore >= 9 || maxC5 >= 5 || activeRisks.some((r) => r.severity === 'Critical' && r.status === 'Open')) {
        signal = 'Critical Risk Signal';
    } else if (maxMatrixScore >= 6 || highCriticalCount > 0 || maxC5 >= 4) {
        signal = 'Elevated Risk Signal';
    } else if (openRisks.length > 0 || maxC5 >= 2) {
        signal = 'Moderate Risk Signal';
    }

    return {
        totalEntered: (risks || []).length,
        openRiskCount: openRisks.length,
        highCriticalCount,
        maxMatrixScore,
        weightedRiskTotal: weightedSum,
        maxC5,
        signal
    };
}

function classifyReadinessSignal(score) {
    if (score >= 80) return 'Strong Regulatory Readiness';
    if (score >= 55) return 'Moderate Regulatory Readiness';
    if (score >= 25) return 'Developing / Early Readiness';
    return 'Insufficient Evidence / Not Ready';
}

/**
 * Executes the 3 deterministic Digital Twin scenarios (Baseline, Evidence-gap, Regulatory-change)
 * outputting Scenario Impact Score, Evidence-gap Count, Risk Signal, and Readiness Signal
 * (conceptual / experimental — replaces fabricated mean/median/P90 day timelines).
 */
export function runTwinScenarios(inputState, scenarioParams = {}) {
    const computed = computeAllResults(inputState);
    const dataAcquisition = computeDataAcquisition(inputState, computed);
    const harmonization = analyzeEvidenceHarmonization(inputState, computed);
    const riskSummary = computeRiskSignalSummary(inputState?.risks || [], computed);

    const gapPenalty = clamp(Number(scenarioParams.evidenceGapPenalty ?? 15), 0, 50);
    const regFactor = clamp(Number(scenarioParams.regulatoryChangeFactor ?? 1.25), 0.5, 2.5);

    const modSummary = computed.moduleSummary;
    const baseGapCount = modSummary.totalMissing + modSummary.totalRejected + computed.totalMissingCriteriaCount;
    const baseReadinessScore = clamp(
        0.40 * computed.pci + 0.30 * computed.moduleCoverage + 0.30 * harmonization.evidenceConsistency,
        0,
        100
    );
    const baseImpactScore = clamp(
        0.45 * computed.rci + 0.30 * (baseGapCount * 2) + 0.25 * Math.min(riskSummary.weightedRiskTotal * 4, 100),
        0,
        100
    );

    const commonInputs = {
        rci: Number(computed.rci.toFixed(2)),
        pci: Number(computed.pci.toFixed(2)),
        pmoaConfidence: Number(computed.pmoaConfidence.toFixed(2)),
        moduleCoverage: Number(computed.moduleCoverage.toFixed(2)),
        evidenceConsistency: Number(harmonization.evidenceConsistency.toFixed(2)),
        openRisks: riskSummary.openRiskCount,
        missingChecklistDocs: modSummary.totalMissing,
        rejectedChecklistDocs: modSummary.totalRejected,
        pendingChecklistDocs: modSummary.totalPending,
        unassessedCriteria: computed.totalMissingCriteriaCount
    };

    const baselineScenario = {
        type: 'baseline',
        name: 'Baseline Scenario',
        initialAssumptions: [
            'Evaluates currently documented product identity, constituent scores, M0–M6 checklist status, and open user-entered risks.',
            'Pending checklist documents are tracked separately without inflating Accepted completion.'
        ],
        modifiedParameters: 'None (current baseline state)',
        simulationMethod: `Deterministic multi-factor evaluation (Methodology v${METHODOLOGY_VERSION})`,
        inputData: commonInputs,
        results: {
            scenarioImpactScore: Number(baseImpactScore.toFixed(1)),
            evidenceGapCount: baseGapCount,
            riskSignal: riskSummary.signal,
            regulatoryReadinessSignal: classifyReadinessSignal(baseReadinessScore),
            readinessScore: Number(baseReadinessScore.toFixed(1)),
            conceptualLabel: 'Conceptual / Experimental'
        },
        limitations:
            'Conceptual / experimental output derived from user-entered completeness, complexity, and risk indicators; not calibrated against empirical agency review outcomes.'
    };

    const gapScenarioCount = baseGapCount + modSummary.totalPending;
    const gapReadinessScore = clamp(baseReadinessScore - (modSummary.totalPending * 3 + gapPenalty * 0.6), 0, 100);
    const gapImpactScore = clamp(baseImpactScore + gapPenalty + modSummary.totalPending * 2, 0, 100);
    const gapRiskSignal =
        gapScenarioCount > 15 && riskSummary.signal === 'Low Risk Signal'
            ? 'Moderate Risk Signal (Gap-Driven)'
            : riskSummary.signal;

    const evidenceGapScenario = {
        type: 'evidence_gap',
        name: 'Evidence-Gap Scenario',
        initialAssumptions: [
            'Assumes unaccepted/pending M0–M6 checklist documents remain unresolved at submission.',
            'Applies user-configured evidence-gap sensitivity penalty to readiness and complexity impact.'
        ],
        modifiedParameters: `Evidence-gap stress penalty = +${gapPenalty} pts; pending docs (${modSummary.totalPending}) counted as open gaps.`,
        simulationMethod: `Deterministic sensitivity stress test (Methodology v${METHODOLOGY_VERSION})`,
        inputData: { ...commonInputs, stressedGapCount: gapScenarioCount, gapPenalty },
        results: {
            scenarioImpactScore: Number(gapImpactScore.toFixed(1)),
            evidenceGapCount: gapScenarioCount,
            riskSignal: gapRiskSignal,
            regulatoryReadinessSignal: classifyReadinessSignal(gapReadinessScore),
            readinessScore: Number(gapReadinessScore.toFixed(1)),
            conceptualLabel: 'Conceptual / Experimental'
        },
        limitations:
            'Conceptual sensitivity test only; assumes linear degradation from unresolved documentation gaps and does not predict formal regulatory refusals.'
    };

    const regImpactScore = clamp(baseImpactScore * regFactor + (inputState?.product?.targetJurisdictions?.length || 1) * 2, 0, 100);
    const regReadinessScore = clamp(baseReadinessScore / Math.max(regFactor * 0.9, 1), 0, 100);
    const regRiskSignal =
        regFactor >= 1.4 && riskSummary.signal === 'Moderate Risk Signal'
            ? 'Elevated Risk Signal (Regulatory Shift)'
            : riskSummary.signal;

    const regulatoryChangeScenario = {
        type: 'regulatory_change',
        name: 'Regulatory-Change Scenario',
        initialAssumptions: [
            'Models expanded multi-jurisdictional scrutiny, pathway reclassification sensitivity, or new post-market guidance requirements.',
            'Uses configured target jurisdictions and lifecycle module (M1/M6) readiness.'
        ],
        modifiedParameters: `Regulatory complexity multiplier = ${regFactor.toFixed(2)}× across ${Math.max(1, inputState?.product?.targetJurisdictions?.length || 0)} jurisdiction(s).`,
        simulationMethod: `Deterministic multi-jurisdiction complexity stress model (Methodology v${METHODOLOGY_VERSION})`,
        inputData: { ...commonInputs, regulatoryChangeFactor: regFactor },
        results: {
            scenarioImpactScore: Number(regImpactScore.toFixed(1)),
            evidenceGapCount: baseGapCount,
            riskSignal: regRiskSignal,
            regulatoryReadinessSignal: classifyReadinessSignal(regReadinessScore),
            readinessScore: Number(regReadinessScore.toFixed(1)),
            conceptualLabel: 'Conceptual / Experimental'
        },
        limitations:
            'Conceptual / experimental scenario exploration; multiplier reflects relative complexity sensitivity, not statutory timelines or agency commitments.'
    };

    return {
        executed: true,
        executedAt: new Date().toISOString(),
        methodologyVersion: METHODOLOGY_VERSION,
        computed,
        dataAcquisition,
        harmonization,
        riskSummary,
        scenarios: [baselineScenario, evidenceGapScenario, regulatoryChangeScenario],
        signal: baselineScenario.results.regulatoryReadinessSignal
    };
}
