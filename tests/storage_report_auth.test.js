import { describe, expect, it } from 'vitest';
import {
    applyImportedPayload,
    buildEvidenceStoragePath,
    buildProjectCsv,
    buildProjectExportPayload,
    buildWorkspaceBackupPayload,
    EVIDENCE_BUCKET,
    validateAndParseImportedProject
} from '../js/storage.js';
import {
    canEditProjectData,
    isReadOnlyRole,
    validateRegistrationInputs
} from '../js/auth.js';
import { resetState, state } from '../js/state.js';
import {
    computeBytesSha256,
    generateFullAssessmentPdfDoc,
    generateTraceabilityPdfDoc
} from '../js/report.js';

describe('Stage 4 — Auth Validation, Export/Import, Backup & Dual PDF Reports', () => {
    it('validates user registration inputs and role authorization rules', () => {
        expect(
            validateRegistrationInputs({
                fullName: '',
                email: 'a@b.com',
                password: 'password123',
                confirmPassword: 'password123'
            }).valid
        ).toBe(false);

        expect(
            validateRegistrationInputs({
                fullName: 'Atharva',
                email: 'a@b.com',
                password: 'password123',
                confirmPassword: 'mismatch'
            }).valid
        ).toBe(false);

        expect(
            validateRegistrationInputs({
                fullName: 'Atharva',
                email: 'a@b.com',
                password: 'password123',
                confirmPassword: 'password123'
            }).valid
        ).toBe(true);

        expect(canEditProjectData('Administrator')).toBe(true);
        expect(canEditProjectData('Regulatory Affairs Researcher')).toBe(true);
        expect(canEditProjectData('Scientific Reviewer')).toBe(false);
        expect(isReadOnlyRole('Read-only User')).toBe(true);
    });

    it('exports and imports PADE project JSON, generates CSV, and builds full workspace backup', () => {
        resetState();
        state.product.name = 'ComboExportTest';
        state.product.category = 'Drug–Device Combination';
        state.product.intendedUse = 'Targeted delivery';
        state.constituents[0].name = 'DrugAlpha';
        state.constituents[1].name = 'DeviceBeta';
        state.risks.push({
            riskCode: 'R001',
            risk: 'Needle occlusion',
            severity: 'High',
            probability: 'Low',
            mitigation: 'In-process flow check',
            status: 'Open'
        });

        const payload = buildProjectExportPayload(state);
        expect(payload.schema).toBe('PADE-PROJECT-1.0');
        const jsonStr = JSON.stringify(payload);

        const parsedOk = validateAndParseImportedProject(jsonStr);
        expect(parsedOk.valid).toBe(true);

        resetState();
        applyImportedPayload(parsedOk.payload);
        expect(state.product.name).toBe('ComboExportTest');
        expect(state.risks).toHaveLength(1);

        expect(validateAndParseImportedProject('{bad json').valid).toBe(false);
        expect(validateAndParseImportedProject('{"schema":"WRONG"}').valid).toBe(false);

        const csv = buildProjectCsv(state);
        expect(csv).toContain('ComboExportTest');
        expect(csv).toContain('DrugAlpha');
        expect(csv).toContain('Needle occlusion');

        const backup = buildWorkspaceBackupPayload(state);
        expect(backup.backupSchema).toBe('PADE-WORKSPACE-BACKUP-1.0');
        expect(backup.copyright).toContain('Atharva Joshi');
    });

    it('generates 10-page Full Assessment PDF and Evidence Traceability PDF with verifiable SHA-256 hashes', async () => {
        resetState();
        state.product.name = 'PdfVerifyProduct';
        state.constituents[0].name = 'ActiveOne';
        state.constituents[0].criteriaData.C1.score = 5;
        state.constituents[1].name = 'DeviceTwo';
        state.constituents[1].criteriaData.C4.score = 3;
        state.evidenceItems.push({
            evidenceCode: 'EVD-M0-001',
            moduleCode: 'M0',
            checklistItemKey: '0.1',
            documentTitle: 'Product Identification',
            documentType: 'Study report',
            classification: 'Regulatory correspondence',
            version: '1.0',
            status: 'Accepted',
            fileHashSha256: 'c'.repeat(64),
            traceability: {
                module: 'M0',
                criterion: 'C1',
                qualityAttribute: 'Potency',
                risk: 'R001',
                conclusion: 'Supports drug MOA'
            }
        });

        const fullOut = await generateFullAssessmentPdfDoc();
        expect(fullOut.doc.getNumberOfPages()).toBe(10);
        expect(fullOut.reportCode).toMatch(/^RPT-\d{8}-[A-Z0-9]{6}$/);
        expect(fullOut.sha256Hash).toHaveLength(64);
        const recomputedFull = await computeBytesSha256(fullOut.doc.output('arraybuffer'));
        expect(fullOut.sha256Hash).toBe(recomputedFull);

        const traceOut = await generateTraceabilityPdfDoc();
        expect(traceOut.doc.getNumberOfPages()).toBeGreaterThanOrEqual(1);
        expect(traceOut.reportType).toBe('evidence_traceability');
        expect(traceOut.sha256Hash).toHaveLength(64);
    });

    it('uses the private evidence bucket and user-scoped storage path prefix matching auth.uid()', () => {
        expect(EVIDENCE_BUCKET).toBe('evidence');
        const userId = '11111111-2222-3333-4444-555555555555';
        const projectId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
        const path = buildEvidenceStoragePath(userId, projectId, 'M0', 'EVD-M0-001', 'Clinical Report (v1).pdf');
        expect(path.startsWith(`${userId}/`)).toBe(true);
        expect(path).toBe(`${userId}/${projectId}/M0/EVD-M0-001_Clinical_Report__v1_.pdf`);
    });
});
