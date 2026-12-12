import { describe, expect, it } from 'vitest';
import {
    METHODOLOGY_VERSION,
    calculateConstituentPMOAAndRisk,
    classifyPMOA,
    classifyRisk,
    computeAllResults,
    computeConstituentCompleteness,
    computeProductCompleteness,
    normalizeWeights,
    percentile,
    runTwinScenarios
} from '../js/calculations.js';
import { createConstituent, createInitialState } from '../js/state.js';

function makeScoredConstituent(name, scores, withEvidence = false) {
    const c = createConstituent(0);
    c.name = name;
    c.type = 'Drug';
    c.intendedFunction = 'Primary pharmacologic action';
    c.mechanismOfAction = 'Receptor agonist';
    ['C1', 'C2', 'C3', 'C4', 'C5'].forEach((id) => {
        c.criteriaData[id].score = scores[id] ?? 0;
        if (withEvidence && (scores[id] ?? 0) > 0) {
            c.criteriaData[id].justification = `Substantive scientific rationale for ${id}`;
            c.criteriaData[id].supportingDoc = `${id}_Study_Report.pdf`;
            c.criteriaData[id].referenceNo = `REF-${id}-01`;
            c.criteriaData[id].pageNo = '14';
            c.criteriaData[id].evidenceDate = '2026-10-15';
            c.criteriaData[id].reviewer = 'Dr. S. Kulkarni';
            c.criteriaData[id].confidence = 'High';
        }
    });
    return c;
}

describe('Stage 2 — Pure AW-PMOA, Risk, Normalization & Index Formulas', () => {
    it('exports METHODOLOGY_VERSION "1.0"', () => {
        expect(METHODOLOGY_VERSION).toBe('1.0');
    });

    it('separates PMOA P = (0.30*C1 + 0.25*C2 + 0.15*C3 + 0.10*C4) / 0.80 from Risk R = 0.20*C5', () => {
        const cLowRisk = makeScoredConstituent('DrugA', { C1: 5, C2: 4, C3: 3, C4: 2, C5: 1 });
        const cHighRisk = makeScoredConstituent('DrugA', { C1: 5, C2: 4, C3: 3, C4: 2, C5: 5 });

        const resLow = calculateConstituentPMOAAndRisk(cLowRisk);
        const resHigh = calculateConstituentPMOAAndRisk(cHighRisk);

        const expectedP = (0.30 * 5 + 0.25 * 4 + 0.15 * 3 + 0.10 * 2) / 0.80; // 3.15 / 0.80 = 3.9375
        expect(resLow.pmoaScore).toBeCloseTo(expectedP, 6);
        expect(resHigh.pmoaScore).toBeCloseTo(expectedP, 6); // C5 must NEVER alter P
        expect(resLow.riskScore).toBeCloseTo(0.20 * 1, 6);
        expect(resHigh.riskScore).toBeCloseTo(0.20 * 5, 6);
        expect(resHigh.riskClassification).toBe('Critical Risk');
    });

    it('excludes score 0 (not assessed / no evidence) instead of treating it as zero contribution', () => {
        const partial = makeScoredConstituent('DeviceB', { C1: 4, C2: 0, C3: 4, C4: 0, C5: 0 });
        const res = calculateConstituentPMOAAndRisk(partial);

        // Excluded C2 and C4 -> (0.30*4 + 0.15*4) / (0.30 + 0.15) = 1.80 / 0.45 = 4.00
        expect(res.pmoaScore).toBeCloseTo(4.0, 6);
        expect(res.riskScore).toBeNull();
        expect(res.riskClassification).toBe('Not Assessed');
        expect(res.missingCriteria).toEqual(['C2', 'C4', 'C5']);
        expect(res.breakdown.C2.isMissing).toBe(true);
        expect(res.breakdown.C2.contribution).toBeNull();
    });

    it('returns null PMOA and Not Assessed when all criteria are unassessed (0 or null)', () => {
        const empty = makeScoredConstituent('Unassessed', { C1: 0, C2: null, C3: undefined, C4: 0, C5: 0 });
        const res = calculateConstituentPMOAAndRisk(empty);

        expect(res.pmoaScore).toBeNull();
        expect(res.pmoaClassification).toBe('Not Assessed');
        expect(res.riskScore).toBeNull();
        expect(res.missingCriteria).toEqual(['C1', 'C2', 'C3', 'C4', 'C5']);
    });

    it('normalizes arbitrary custom weights prior to calculation', () => {
        const scaled = normalizeWeights({ C1: 60, C2: 50, C3: 30, C4: 20, C5: 40 });
        expect(scaled.schemaNormalized.C1).toBeCloseTo(0.30, 6);
        expect(scaled.schemaNormalized.C5).toBeCloseTo(0.20, 6);
        expect(scaled.pmoaNormalized.C1).toBeCloseTo(0.375, 6);

        const c = makeScoredConstituent('BiologicX', { C1: 5, C2: 3, C3: 4, C4: 2, C5: 3 });
        const defaultRes = calculateConstituentPMOAAndRisk(c, normalizeWeights());
        const scaledRes = calculateConstituentPMOAAndRisk(c, scaled);

        expect(scaledRes.pmoaScore).toBeCloseTo(defaultRes.pmoaScore, 6);
        expect(scaledRes.riskScore).toBeCloseTo(defaultRes.riskScore, 6);
    });

    it('handles zero weights, partial zero weights, and negative/NaN weights without NaN or Infinity', () => {
        const zeroPmoa = normalizeWeights({ C1: 0, C2: 0, C3: 0, C4: 0, C5: 0.5 });
        expect(zeroPmoa.zeroPmoaWeights).toBe(true);
        expect(zeroPmoa.schemaNormalized.C5).toBe(1);

        const c = makeScoredConstituent('EdgeConst', { C1: 5, C2: 4, C3: 3, C4: 2, C5: 3 });
        const resZeroPmoa = calculateConstituentPMOAAndRisk(c, zeroPmoa);
        expect(resZeroPmoa.pmoaScore).toBeNull();
        expect(resZeroPmoa.zeroWeightCriteria).toEqual(['C1', 'C2', 'C3', 'C4']);
        expect(resZeroPmoa.riskScore).toBeCloseTo(3.0, 6);

        const allZero = normalizeWeights({ C1: -5, C2: 'bad', C3: 0, C4: 0, C5: 0 });
        expect(allZero.zeroAllWeights).toBe(true);
        const resAllZero = calculateConstituentPMOAAndRisk(c, allZero);
        expect(resAllZero.pmoaScore).toBeNull();
        expect(resAllZero.riskScore).toBe(0);
        expect(Number.isNaN(resAllZero.riskScore)).toBe(false);
    });

    it('supports 3+ constituents, ranks primary contributor, computes constituentDifference, and handles ties', () => {
        const state = createInitialState();
        state.constituents = [
            makeScoredConstituent('Device', { C1: 2, C2: 2, C3: 3, C4: 4, C5: 2 }, true),
            makeScoredConstituent('Drug', { C1: 5, C2: 5, C3: 4, C4: 3, C5: 3 }, true),
            makeScoredConstituent('Biologic', { C1: 3, C2: 3, C3: 3, C4: 3, C5: 4 }, true)
        ];

        const results = computeAllResults(state);
        expect(results.constituentResults).toHaveLength(3);
        expect(results.primaryContributor).toBe('Drug');
        const expectedDrugP = (0.30 * 5 + 0.25 * 5 + 0.15 * 4 + 0.10 * 3) / 0.80; // 3.65 / 0.80 = 4.5625
        const expectedBioP = 3.0;
        expect(results.primaryScore).toBeCloseTo(expectedDrugP, 6);
        expect(results.constituentDifference).toBeCloseTo(expectedDrugP - expectedBioP, 6);
        expect(results.highestRiskConstituent.name).toBe('Biologic');

        // Tie case
        state.constituents[2] = makeScoredConstituent('BiologicTie', { C1: 5, C2: 5, C3: 4, C4: 3, C5: 2 }, true);
        const tiedResults = computeAllResults(state);
        expect(tiedResults.primaryContributor).toBe('Equal PMOA contribution');
        expect(tiedResults.constituentDifference).toBe(0);
    });

    it('computes RCI, PCI, PMOA-CI, completeness percentages, and View Calculation explanations identically', () => {
        const state = createInitialState();
        state.product = {
            name: 'AutoPen-X',
            internalId: 'PRD-001',
            description: 'Prefilled autoinjector combination product',
            category: 'Drug–Device Combination',
            intendedUse: 'Subcutaneous therapy delivery',
            routeOfAdministration: 'Subcutaneous (SC)',
            dosageForm: 'Auto-Injector / Pen Injector',
            siteOfAction: 'Systemic via SC depot',
            developmentStage: 'Phase III / Pivotal',
            targetJurisdictions: ['USFDA (United States)', 'EMA (European Union)'],
            version: '1.0',
            createdAt: '2026-12-12T00:00:00.000Z'
        };
        state.constituents = [
            makeScoredConstituent('DrugX', { C1: 5, C2: 4, C3: 4, C4: 3, C5: 2 }, true),
            makeScoredConstituent('DeviceY', { C1: 2, C2: 2, C3: 2, C4: 4, C5: 3 }, true)
        ];
        // Fill remaining constituent metadata fields for 100% constituent completeness
        state.constituents.forEach((c) => {
            c.therapeuticContribution = 'Contributes to outcome';
            c.qualityAttributes = 'Assay, sterility, actuation force';
            c.supportingEvidence = 'CSR-001';
            c.regulatoryReference = '21 CFR 3.2(e)';
        });
        const m1Keys = [
            '1.1', '1.2', '1.3', '1.4', '1.5', '1.6',
            '1.7', '1.8', '1.9', '1.10', '1.11', '1.12',
            '1.13', '1.14', '1.15', '1.16', '1.17', '1.18'
        ];
        state.evidenceItems = [
            ...m1Keys.map((key, idx) => ({
                moduleCode: 'M1',
                checklistItemKey: key,
                status: 'Accepted',
                evidenceCode: `EVD-M1-${String(idx + 1).padStart(3, '0')}`
            })),
            { moduleCode: 'M6', checklistItemKey: 'M6-1', status: 'Accepted', evidenceCode: 'EVD-M6-001' },
            { moduleCode: 'M6', checklistItemKey: 'M6-2', status: 'Accepted', evidenceCode: 'EVD-M6-002' },
            { moduleCode: 'M6', checklistItemKey: 'M6-3', status: 'Accepted', evidenceCode: 'EVD-M6-003' }
        ];

        const prodComp = computeProductCompleteness(state.product);
        const constComp = computeConstituentCompleteness(state.constituents);
        expect(prodComp.score).toBe(100);
        expect(constComp.score).toBe(100);

        const res = computeAllResults(state);
        // 21 Accepted out of 100 total required checklist items across M0(15)+M1(18)+M2(17)+M3(4)+M4(20)+M5(23)+M6(3)
        const expectedM = (21 / 100) * 100;
        const expectedE = (expectedM + 100) / 2;
        const expectedJ = 100;
        const expectedC = 100;
        const expectedS = 100;
        const expectedRCI = 0.25 * expectedE + 0.20 * expectedJ + 0.20 * expectedC + 0.15 * expectedS + 0.20 * expectedM;
        expect(res.rci).toBeCloseTo(expectedRCI, 5);

        // P=100, K=100, A=100, D=21/100*100, G=100 (jurisdiction + M1 100% + M6 100%)
        const expectedPCI = 0.20 * 100 + 0.20 * 100 + 0.20 * 100 + 0.20 * expectedM + 0.20 * 100;
        expect(res.pci).toBeCloseTo(expectedPCI, 5);

        const expectedPMOACI = 0.40 * expectedE + 0.30 * expectedC + 0.30 * 100;
        expect(res.pmoaConfidence).toBeCloseTo(expectedPMOACI, 5);

        // View Calculation explanations present for every indicator and constituent
        expect(res.explanations.pmoa_0.methodologyVersion).toBe('1.0');
        expect(res.explanations.risk_0.formula).toContain('R = w_5 · C_5');
        expect(res.explanations.rci.steps.length).toBeGreaterThan(0);
        expect(res.explanations.pci.output).toBe(`${Math.round(res.pci)} / 100`);

        const twin = runTwinScenarios(state);
        expect(twin.executed).toBe(true);
        expect(twin.scenarios).toHaveLength(3);
        expect(percentile([10, 20, 30], 0.5)).toBe(20);
        expect(classifyPMOA(4.6)).toBe('Dominant PMOA Contribution');
        expect(classifyRisk(4)).toBe('High Risk');
    });
});
