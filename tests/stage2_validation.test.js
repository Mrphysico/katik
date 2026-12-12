import { describe, expect, it } from 'vitest';
import { createConstituent, createInitialState, state, validateProductAndConstituents } from '../js/state.js';
import { canApproveWeights, canEditWeights, validateCredentials } from '../js/auth.js';
import { formatBytes, isValidPdfFile } from '../js/evidence.js';
import { computeAllResults } from '../js/calculations.js';
import {
    openCalculationModal,
    renderPciMethodologyPage,
    renderRciMethodologyPage
} from '../js/ui.js';
import { buildReport } from '../js/report.js';

describe('Stage 2 — Product & Constituent Validation, Roles & Helpers', () => {
    it('returns clear human-readable validation errors for missing product & constituent fields', () => {
        const s = createInitialState();
        const invalid = validateProductAndConstituents(s.product, s.constituents);

        expect(invalid.valid).toBe(false);
        expect(invalid.errors).toContain('Product name is mandatory.');
        expect(invalid.errors).toContain('Intended use is mandatory.');
        expect(invalid.errors).toContain('Product description is missing.');
        expect(invalid.errors).toContain('Constituent A: Constituent type is not selected.');
        expect(invalid.errors).toContain('Constituent A: Constituent description/name is missing.');
        expect(invalid.errors.some((e) => e.includes('Supporting rationale'))).toBe(true);
    });

    it('validates 3+ constituents and rejects duplicates', () => {
        const s = createInitialState();
        s.product.name = 'TripleCombo';
        s.product.intendedUse = 'Targeted combination therapy';
        s.product.description = 'Drug + Biologic + Device';
        s.product.category = 'Drug–Device–Biologic Combination';
        s.product.targetJurisdictions = ['USFDA (United States)'];

        const c3 = createConstituent(2);
        s.constituents.push(c3);

        s.constituents[0].type = 'Drug';
        s.constituents[0].name = 'Molecule A';
        s.constituents[0].intendedFunction = 'Active agent';
        s.constituents[0].mechanismOfAction = 'Kinase inhibitor';

        s.constituents[1].type = 'Biological product';
        s.constituents[1].name = 'Antibody B';
        s.constituents[1].intendedFunction = 'Targeting vector';
        s.constituents[1].mechanismOfAction = 'Surface antigen binding';

        s.constituents[2].type = 'Medical device';
        s.constituents[2].name = 'Smart Injector';
        s.constituents[2].intendedFunction = 'Controlled delivery';
        s.constituents[2].mechanismOfAction = 'Spring-actuated needle insertion';

        expect(validateProductAndConstituents(s.product, s.constituents).valid).toBe(true);

        // Duplicate check
        s.constituents[2].type = 'Drug';
        s.constituents[2].name = 'molecule a';
        const dup = validateProductAndConstituents(s.product, s.constituents);
        expect(dup.valid).toBe(false);
        expect(dup.errors.some((e) => e.includes('cannot duplicate'))).toBe(true);
    });

    it('enforces role-based authorization checks for weight modification and approval', () => {
        expect(canEditWeights('Administrator')).toBe(true);
        expect(canEditWeights('Regulatory Affairs Researcher')).toBe(false);
        expect(canEditWeights('Scientific Reviewer')).toBe(false);
        expect(canEditWeights('Quality Assurance Reviewer')).toBe(false);
        expect(canEditWeights('Read-only User')).toBe(false);

        expect(canApproveWeights('Administrator')).toBe(true);
        expect(canApproveWeights('Quality Assurance Reviewer')).toBe(true);
        expect(canApproveWeights('Regulatory Affairs Researcher')).toBe(false);
    });

    it('validates login inputs, PDFs, and byte formatting', () => {
        expect(validateCredentials('', 'secret').valid).toBe(false);
        expect(validateCredentials('bad-email', 'secret').valid).toBe(false);
        expect(validateCredentials('user@example.com', '').valid).toBe(false);
        expect(validateCredentials('user@example.com', 'short').valid).toBe(false);
        expect(validateCredentials('user@example.com', 'pass1234').valid).toBe(true);

        expect(isValidPdfFile({ name: 'doc.pdf', type: 'application/pdf' })).toBe(true);
        expect(isValidPdfFile({ name: 'doc.txt', type: 'text/plain' })).toBe(false);
        expect(formatBytes(0)).toBe('0 B');
        expect(formatBytes(1536)).toBe('1.5 KB');
    });

    it('renders View Calculation modal, RCI/PCI methodology views, and multi-constituent report from computed results', () => {
        document.body.innerHTML = `
            <div id="calcModal" class="hidden"><h2 id="calcModalTitle"></h2><div id="calcModalBody"></div></div>
            <div id="methHost"></div>
            <div id="reportPrintArea"></div>
        `;

        state.product.name = 'TriCombo-1';
        state.product.category = 'Drug–Device–Biologic Combination';
        state.product.intendedUse = 'Targeted combination therapy';
        state.constituents = [createConstituent(0), createConstituent(1), createConstituent(2)];
        state.constituents[0].name = 'AlphaDrug';
        state.constituents[0].criteriaData.C1.score = 5;
        state.constituents[0].criteriaData.C5.score = 2;
        state.constituents[1].name = 'BetaDevice';
        state.constituents[1].criteriaData.C1.score = 2;
        state.constituents[2].name = 'GammaBio';
        state.constituents[2].criteriaData.C2.score = 4;

        const computed = computeAllResults(state);
        openCalculationModal(computed.explanations.pmoa_0);
        const modalText = document.getElementById('calcModalBody').textContent;
        expect(modalText).toContain('Methodology Version 1.0');
        expect(modalText).toContain('C2 is not assessed (score 0 — excluded)');
        expect(modalText).toContain('5.00 / 5.00');

        const host = document.getElementById('methHost');
        renderRciMethodologyPage(host, () => {});
        expect(host.textContent).toContain('0.25E + 0.20J + 0.20C + 0.15S + 0.20M');
        renderPciMethodologyPage(host, () => {});
        expect(host.textContent).toContain('0.20P + 0.20K + 0.20A + 0.20D + 0.20G');

        buildReport();
        const reportText = document.getElementById('reportPrintArea').textContent;
        expect(reportText).toContain('AlphaDrug');
        expect(reportText).toContain('BetaDevice');
        expect(reportText).toContain('GammaBio');
        expect(reportText).toContain('0.40');
        expect(reportText).toContain('Not Assessed (Missing)');
    });
});
