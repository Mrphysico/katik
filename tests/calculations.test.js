import { describe, expect, it } from 'vitest';
import {
    METHODOLOGY_VERSION,
    calculateConstituentPMOA,
    calculateDocumentationMetrics,
    classifyPMOA,
    computeAssessmentMetrics,
    percentile,
    runTwinSimulation
} from '../js/calculations.js';
import { createInitialState } from '../js/state.js';
import { validateCredentials } from '../js/auth.js';
import { formatBytes, isValidPdfFile } from '../js/evidence.js';

describe('Stage 1 — Pure Calculation & Helper Baseline', () => {
    it('exports METHODOLOGY_VERSION "1.0"', () => {
        expect(METHODOLOGY_VERSION).toBe('1.0');
    });

    it('computes weighted scores cleanly from default weights', () => {
        const scores = { C1: 5, C2: 4, C3: 3, C4: 2, C5: 1 };
        // 5*0.30 + 4*0.25 + 3*0.15 + 2*0.10 + 1*0.20 = 1.5 + 1.0 + 0.45 + 0.20 + 0.20 = 3.35
        expect(calculateConstituentPMOA(scores)).toBeCloseTo(3.35, 5);
    });

    it('computes documentation metrics and assessment indices deterministically', () => {
        const s = createInitialState();
        s.product = { name: 'ComboX', category: 'Drug–Device Combination', intendedUse: 'Local delivery', targetSite: 'Tissue' };
        s.constituents[0].type = 'Drug';
        s.constituents[0].name = 'ActiveX';
        s.constituents[0].scores = { C1: 4, C2: 4, C3: 3, C4: 3, C5: 2 };
        s.constituents[0].evidence = 'Clinical PK summary evidence document.';
        s.constituents[1].type = 'Device';
        s.constituents[1].name = 'InjectorY';
        s.constituents[1].scores = { C1: 2, C2: 2, C3: 2, C4: 4, C5: 2 };
        s.constituents[1].evidence = 'Device performance report.';
        s.modules.M0 = { name: 'm0.pdf', size: 1024 };

        const doc = calculateDocumentationMetrics(s.modules, s.constituents);
        expect(doc.moduleCoverage).toBeCloseTo((1 / 7) * 100, 3);
        expect(doc.pmoaEvidence).toBe(100);

        const metrics = computeAssessmentMetrics(s);
        expect(metrics.methodologyVersion).toBe('1.0');
        expect(metrics.classification).toBe(classifyPMOA(metrics.dominantScore));

        const twin = runTwinSimulation(metrics, 500);
        expect(twin.executed).toBe(true);
        expect(twin.pathways).toHaveLength(11);
        expect(percentile([10, 20, 30], 0.5)).toBe(20);
    });

    it('validates login inputs, PDFs, and byte formatting', () => {
        expect(validateCredentials('', 'secret').valid).toBe(false);
        expect(validateCredentials('bad-email', 'secret').valid).toBe(false);
        expect(validateCredentials('user@example.com', '').valid).toBe(false);
        expect(validateCredentials('user@example.com', 'pass123').valid).toBe(true);

        expect(isValidPdfFile({ name: 'doc.pdf', type: 'application/pdf' })).toBe(true);
        expect(isValidPdfFile({ name: 'doc.txt', type: 'text/plain' })).toBe(false);
        expect(formatBytes(0)).toBe('0 B');
        expect(formatBytes(1536)).toBe('1.5 KB');
    });
});
