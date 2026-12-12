/**
 * PADE Application State Store
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { DEFAULT_WEIGHTS, METHODOLOGY_VERSION, MODULE_INFO } from './config.js';

export function createEmptyCriterionEvidence() {
    return {
        score: 0, // 0 = No evidence / not assessed (excluded & flagged as missing)
        justification: '',
        supportingDoc: '',
        referenceNo: '',
        pageNo: '',
        evidenceDate: '',
        reviewer: '',
        confidence: ''
    };
}

export function createConstituent(index = 0) {
    const letter = String.fromCharCode(65 + index);
    return {
        uid: `const-${index + 1}`,
        id: `CONST-${letter}`,
        type: '',
        name: '',
        intendedFunction: '',
        mechanismOfAction: '',
        therapeuticContribution: '',
        role: index === 0 ? 'Primary' : 'Secondary',
        qualityAttributes: '',
        supportingEvidence: '',
        regulatoryReference: '',
        criteriaData: {
            C1: createEmptyCriterionEvidence(),
            C2: createEmptyCriterionEvidence(),
            C3: createEmptyCriterionEvidence(),
            C4: createEmptyCriterionEvidence(),
            C5: createEmptyCriterionEvidence()
        }
    };
}

export function createInitialModulesState() {
    const nowIso = new Date().toISOString();
    const map = {};
    Object.keys(MODULE_INFO).forEach((code) => {
        const subDefs = MODULE_INFO[code]?.subModules || [];
        const subModules = {};
        subDefs.forEach((sub) => {
            subModules[sub.code] = {
                code: sub.code,
                scientificJustification: '',
                reviewerComments: '',
                approvalStatus: 'Draft',
                lastModifiedAt: nowIso,
                notApplicable: false,
                naJustification: '',
                naUpdatedBy: '',
                naUpdatedAt: ''
            };
        });
        map[code] = {
            code,
            scientificJustification: '',
            reviewerComments: '',
            approvalStatus: 'Draft',
            lastModifiedAt: nowIso,
            ...(subDefs.length ? { subModules, itemApplicability: {} } : {})
        };
    });
    return map;
}

export function createInitialState() {
    const nowIso = new Date().toISOString();
    return {
        projectId: null,
        projectStatus: 'Draft',
        projectUpdatedAt: nowIso,
        userId: null,
        email: '',
        userRole: 'Regulatory Affairs Researcher',
        authMode: 'unauthenticated', // 'supabase' | 'offline' | 'unauthenticated'
        dirty: false,
        lastSavedAt: null,
        autosaveEnabled: true,

        publicView: 'home',
        inWorkspace: false,
        inThankYou: false,
        activePage: 'setup',

        product: {
            name: '',
            internalId: '',
            description: '',
            category: '',
            intendedUse: '',
            routeOfAdministration: '',
            dosageForm: '',
            siteOfAction: '',
            developmentStage: '',
            targetJurisdictions: [],
            version: '1.0',
            createdAt: nowIso
        },

        constituents: [createConstituent(0), createConstituent(1)],

        weightConfig: {
            weights: { ...DEFAULT_WEIGHTS },
            reason: 'Default PADE AW-PMOA v1.0 criterion weighting',
            modifiedAt: nowIso,
            modifiedBy: 'System Default',
            approvalStatus: 'Default',
            auditTrail: []
        },

        modules: createInitialModulesState(),

        /**
         * Evidence Registry items (each item connects to module, checklistItemKey,
         * PMOA criterion, quality attribute, risk, and assessment conclusion).
         */
        evidenceItems: [],
        evidenceCounter: 0,
        evidenceSearchQuery: '',

        /**
         * User-entered structured Risk Register (no hard-coded default risks).
         */
        risks: [],
        riskCounter: 0,

        reviewStatus: 'Draft',
        assessmentHistory: [],
        savedProjects: [],
        projectSearchQuery: '',
        auditLog: [],
        computed: null,

        twin: {
            executed: false,
            executedAt: null,
            dataAcquisition: null,
            harmonization: null,
            scenarios: [],
            params: {
                evidenceGapPenalty: 15,
                regulatoryChangeFactor: 1.25
            },
            signal: '—'
        },

        lastReportMeta: null,
        methodologyVersion: METHODOLOGY_VERSION
    };
}

export const state = createInitialState();

export function resetState() {
    const fresh = createInitialState();
    Object.keys(fresh).forEach((key) => {
        state[key] = fresh[key];
    });
}

/**
 * Validates Product Identity (Section 4.1) and 2+ Constituents (Sections 4.2–4.4).
 * Returns human-readable validation errors keyed by field/summary.
 */
export function validateProductAndConstituents(product, constituents) {
    const errors = [];
    const fieldErrors = {};

    if (!product?.name?.trim()) {
        errors.push('Product name is mandatory.');
        fieldErrors.productName = 'Product name is mandatory.';
    }
    if (!product?.intendedUse?.trim()) {
        errors.push('Intended use is mandatory.');
        fieldErrors.intendedUse = 'Intended use is mandatory.';
    }
    if (!product?.description?.trim()) {
        errors.push('Product description is missing.');
        fieldErrors.productDescription = 'Product description is missing.';
    }
    if (!product?.category) {
        errors.push('Product category must be selected.');
        fieldErrors.productCategory = 'Product category must be selected.';
    }
    if (!Array.isArray(product?.targetJurisdictions) || product.targetJurisdictions.length === 0) {
        errors.push('Select at least one target jurisdiction.');
        fieldErrors.targetJurisdictions = 'Select at least one target jurisdiction.';
    }

    if (!Array.isArray(constituents) || constituents.length < 2) {
        errors.push('At least two constituents are required.');
        return { valid: false, errors, fieldErrors };
    }

    const seenKeys = new Map();
    constituents.forEach((c, idx) => {
        const label = `Constituent ${String.fromCharCode(65 + idx)}`;
        if (!c?.type) {
            errors.push(`${label}: Constituent type is not selected.`);
            fieldErrors[`constType-${idx}`] = 'Constituent type is not selected.';
        }
        if (!c?.name?.trim()) {
            errors.push(`${label}: Constituent description/name is missing.`);
            fieldErrors[`constName-${idx}`] = 'Constituent description is missing.';
        }
        if (!c?.intendedFunction?.trim() || !c?.mechanismOfAction?.trim()) {
            errors.push(`${label}: Supporting rationale (intended function and mechanism of action) is incomplete.`);
            fieldErrors[`constRationale-${idx}`] = 'Supporting rationale is incomplete.';
        }
        if (c?.type && c?.name?.trim()) {
            const key = `${c.type}::${c.name.trim().toLowerCase()}`;
            if (seenKeys.has(key)) {
                errors.push(`${label} cannot duplicate ${seenKeys.get(key)} (same type and name).`);
                fieldErrors[`constName-${idx}`] = 'Duplicate constituent type and name.';
            } else {
                seenKeys.set(key, label);
            }
        }
    });

    return {
        valid: errors.length === 0,
        errors,
        fieldErrors
    };
}
