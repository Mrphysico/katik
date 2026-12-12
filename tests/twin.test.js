import { describe, expect, it } from 'vitest';
import {
    analyzeEvidenceHarmonization,
    computeAllResults,
    computeDataAcquisition,
    computeRiskSignalSummary,
    runTwinScenarios
} from '../js/calculations.js';
import { createInitialState } from '../js/state.js';

describe('Stage 4 — Digital Regulatory Twin (Data Acquisition, Harmonization, Risk & Scenarios)', () => {
    it('detects duplicate SHA-256 hashes, conflicting evidence, and missing checklist gaps in Harmonization', () => {
        const s = createInitialState();
        const duplicateHash = 'a'.repeat(64);
        s.evidenceItems = [
            {
                evidenceCode: 'EVD-M0-001',
                moduleCode: 'M0',
                checklistItemKey: 'M0-1',
                documentTitle: 'Doc One',
                version: '1.0',
                status: 'Accepted',
                fileHashSha256: duplicateHash
            },
            {
                evidenceCode: 'EVD-M1-002',
                moduleCode: 'M1',
                checklistItemKey: 'M1-1',
                documentTitle: 'Doc Two',
                version: '1.0',
                status: 'Uploaded',
                fileHashSha256: duplicateHash
            },
            {
                evidenceCode: 'EVD-M0-003',
                moduleCode: 'M0',
                checklistItemKey: 'M0-1',
                documentTitle: 'Doc One Conflict',
                version: '1.1',
                status: 'Rejected',
                fileHashSha256: 'b'.repeat(64)
            }
        ];

        // High criterion score with no supporting doc triggers conflict warning
        s.constituents[0].name = 'DrugA';
        s.constituents[0].criteriaData.C1.score = 5;
        s.constituents[0].criteriaData.C1.confidence = 'Low';

        const computed = computeAllResults(s);
        const da = computeDataAcquisition(s, computed);
        expect(da.sourceDocuments).toHaveLength(3);
        expect(da.extractionStatus).toBe('Partial — Missing Inputs');

        const harm = analyzeEvidenceHarmonization(s, computed);
        expect(harm.duplicates.some((d) => d.includes('SHA-256'))).toBe(true);
        expect(harm.conflicts.some((c) => c.includes('M0-1'))).toBe(true);
        expect(harm.conflicts.some((c) => c.includes('DrugA C1'))).toBe(true);
        expect(harm.evidenceConsistency).toBeLessThan(80);
    });

    it('computes risk signals strictly from user-entered Risk Register and C5 scores (no hardcoded defaults)', () => {
        const s = createInitialState();
        const baseComputed = computeAllResults(s);
        const emptyRisk = computeRiskSignalSummary(s.risks, baseComputed);
        expect(emptyRisk.totalEntered).toBe(0);
        expect(emptyRisk.signal).toBe('Unassessed — No Risk Entries');

        s.risks.push({
            riskCode: 'R001',
            risk: 'Container closure integrity failure',
            severity: 'Critical',
            probability: 'High',
            mitigation: 'Perform dye ingress and helium leak testing',
            status: 'Open'
        });

        const critRisk = computeRiskSignalSummary(s.risks, baseComputed);
        expect(critRisk.openRiskCount).toBe(1);
        expect(critRisk.signal).toBe('Critical Risk Signal');
    });

    it('executes Baseline, Evidence-Gap, and Regulatory-Change scenarios without synthetic timeline predictions', () => {
        const s = createInitialState();
        s.product.name = 'ComboTwinTest';
        s.product.category = 'Drug–Device Combination';
        s.product.intendedUse = 'Subcutaneous administration';
        s.product.targetJurisdictions = ['USFDA (United States)', 'EMA (European Union)'];
        s.constituents[0].name = 'DrugA';
        s.constituents[0].criteriaData.C1.score = 4;

        const out = runTwinScenarios(s, { evidenceGapPenalty: 20, regulatoryChangeFactor: 1.5 });
        expect(out.executed).toBe(true);
        expect(out.scenarios).toHaveLength(3);
        expect(out.scenarios.map((sc) => sc.type)).toEqual(['baseline', 'evidence_gap', 'regulatory_change']);

        out.scenarios.forEach((sc) => {
            expect(sc.initialAssumptions.length).toBeGreaterThan(0);
            expect(sc.limitations).toContain('Conceptual');
            expect(sc.results.conceptualLabel).toBe('Conceptual / Experimental');
            expect(typeof sc.results.scenarioImpactScore).toBe('number');
            expect(typeof sc.results.evidenceGapCount).toBe('number');
            expect(sc.results.riskSignal).toBeTruthy();
            expect(sc.results.regulatoryReadinessSignal).toBeTruthy();
            // Confirm synthetic day timelines are gone
            expect(sc.results.mean).toBeUndefined();
            expect(sc.results.median).toBeUndefined();
            expect(sc.results.p90).toBeUndefined();
        });

        // Evidence-gap and regulatory-change stress should reflect higher impact than baseline
        expect(out.scenarios[1].results.scenarioImpactScore).toBeGreaterThanOrEqual(
            out.scenarios[0].results.scenarioImpactScore
        );
        expect(out.scenarios[2].results.scenarioImpactScore).toBeGreaterThanOrEqual(
            out.scenarios[0].results.scenarioImpactScore
        );
    });
});
