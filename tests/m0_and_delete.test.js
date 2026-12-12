import { describe, expect, it, vi } from 'vitest';
import {
    LEGACY_M0_CHECKLIST_MAP,
    M0_CHECKLIST,
    MODULE_INFO
} from '../js/config.js';
import {
    computeAllResults,
    computeModuleChecklistStatus,
    runTwinScenarios
} from '../js/calculations.js';
import { canDeleteEvidence, canUploadOrReplaceEvidence } from '../js/auth.js';
import {
    createEvidenceRecord,
    findEvidenceReferences,
    MAX_EVIDENCE_PDF_BYTES,
    migrateLegacyM0EvidenceItems,
    nextEvidenceVersion,
    validatePdfUploadFile
} from '../js/evidence.js';
import { resetState, state } from '../js/state.js';
import { deleteEvidenceFromCloudOrLocal } from '../js/storage.js';
import {
    confirmEvidenceDeletion,
    openEvidenceDeleteModal,
    renderModules
} from '../js/modules.js';

function mountModulesDom() {
    document.body.innerHTML = `
        <div id="storageModeBanner"></div>
        <div id="evidenceNotifications"></div>
        <div id="modulesAlert" class="hidden"></div>
        <div id="moduleCoverage"></div><span id="moduleCoverageBar"></span>
        <div id="evidenceCoverage"></div><span id="evidenceCoverageBar"></span>
        <div id="docReadiness"></div><span id="docReadinessBar"></span>
        <div id="pmoaEvidence"></div><span id="pmoaEvidenceBar"></span>
        <div id="moduleSummaryCounts"></div>
        <input id="evidenceSearchInput">
        <table><tbody id="evidenceRegistryBody"></tbody></table>
        <div id="moduleUploads"></div>
        <div id="toastRegion"></div>
        <div id="confirmEvidenceDeleteModal" class="modal-overlay hidden">
            <button id="closeEvDeleteModal"></button>
            <h2 id="evDeleteModalTitle"></h2>
            <p id="evDeleteModalMessage"></p>
            <div id="evDeleteRefWarning" class="alert warn hidden"></div>
            <div id="evDeleteError" class="alert danger hidden"></div>
            <button id="cancelEvDeleteBtn"></button>
            <button id="confirmEvDeleteBtn"></button>
        </div>
    `;
}

describe('Module M0 15-Item Checklist, Legacy Mapping & Evidence Delete Flow', () => {
    it('defines exactly 15 unique IDs 0.1–0.15 and required M0 metadata in config', () => {
        expect(MODULE_INFO.M0.title).toBe('Regulatory Intelligence & Product Characterization');
        expect(MODULE_INFO.M0.summary).toBe(
            'Product characterization, PMOA assessment, regulatory pathway and evidence readiness.'
        );
        expect(M0_CHECKLIST).toHaveLength(15);

        const ids = M0_CHECKLIST.map((item) => item.id);
        expect(new Set(ids).size).toBe(15);
        expect(ids).toEqual([
            '0.1', '0.2', '0.3', '0.4', '0.5',
            '0.6', '0.7', '0.8', '0.9', '0.10',
            '0.11', '0.12', '0.13', '0.14', '0.15'
        ]);
        expect(M0_CHECKLIST[0].title).toBe('Product Identification');
        expect(M0_CHECKLIST[7].title).toBe('PMOA Assessment');
        expect(M0_CHECKLIST[14].title).toBe('Regulatory Evidence Readiness Assessment');
        expect(M0_CHECKLIST.every((item) => item.module === 'M0' && item.id === item.key)).toBe(true);
    });

    it('computes M0 completion percentages out of 15 and lists missing item IDs', () => {
        const items = [
            createEvidenceRecord({ moduleCode: 'M0', checklistItemKey: '0.1', evidenceCode: 'EVD-M0-001', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M0', checklistItemKey: '0.2', evidenceCode: 'EVD-M0-002', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M0', checklistItemKey: '0.3', evidenceCode: 'EVD-M0-003', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M0', checklistItemKey: '0.4', evidenceCode: 'EVD-M0-004', status: 'Uploaded' }),
            createEvidenceRecord({ moduleCode: 'M0', checklistItemKey: '0.5', evidenceCode: 'EVD-M0-005', status: 'Rejected' })
        ];

        const strictM0 = computeModuleChecklistStatus('M0', items);
        expect(strictM0.totalRequired).toBe(15);
        expect(strictM0.completedCount).toBe(3);
        expect(strictM0.pendingCount).toBe(1);
        expect(strictM0.rejectedCount).toBe(1);
        expect(strictM0.missingCount).toBe(10);
        expect(strictM0.completenessPct).toBeCloseTo((3 / 15) * 100, 5); // 20%
        expect(strictM0.missingKeys).toEqual(['0.6', '0.7', '0.8', '0.9', '0.10', '0.11', '0.12', '0.13', '0.14', '0.15']);

        const noReviewM0 = computeModuleChecklistStatus('M0', items, { requireReviewApproval: false });
        expect(noReviewM0.completedCount).toBe(4); // Accepted (3) + Uploaded (1)
        expect(noReviewM0.completenessPct).toBeCloseTo((4 / 15) * 100, 5);
    });

    it('validates upload file type & 10 MB limit, increments replacement versions, and migrates legacy M0-1..3 keys', () => {
        expect(validatePdfUploadFile({ name: 'bad.docx', type: 'application/msword', size: 500 }).valid).toBe(false);
        expect(
            validatePdfUploadFile({ name: 'huge.pdf', type: 'application/pdf', size: MAX_EVIDENCE_PDF_BYTES + 1 }).valid
        ).toBe(false);
        expect(
            validatePdfUploadFile({ name: 'ok.pdf', type: 'application/pdf', size: 2048 }).valid
        ).toBe(true);
        expect(nextEvidenceVersion('1.0')).toBe('2.0');
        expect(nextEvidenceVersion('2.0')).toBe('3.0');

        expect(LEGACY_M0_CHECKLIST_MAP).toEqual({ 'M0-1': '0.1', 'M0-2': '0.4', 'M0-3': '0.8' });
        const migrated = migrateLegacyM0EvidenceItems([
            { moduleCode: 'M0', checklistItemKey: 'M0-1', evidenceCode: 'EVD-M0-001' },
            { moduleCode: 'M0', checklistItemKey: 'M0-2', evidenceCode: 'EVD-M0-002' },
            { moduleCode: 'M0', checklistItemKey: 'M0-3', evidenceCode: 'EVD-M0-003' },
            { moduleCode: 'M0', checklistItemKey: 'M0-OLD', evidenceCode: 'EVD-M0-004' }
        ]);
        expect(migrated[0].checklistItemKey).toBe('0.1');
        expect(migrated[1].checklistItemKey).toBe('0.4');
        expect(migrated[2].checklistItemKey).toBe('0.8');
        expect(migrated[3].checklistItemKey).toBe(''); // moved to Supplemental
        expect(migrated[3].legacyMigrationNote).toContain('Supplemental');
    });

    it('enforces delete permissions by role in helpers and UI Delete buttons', () => {
        expect(canDeleteEvidence('Administrator')).toBe(true);
        expect(canDeleteEvidence('Regulatory Affairs Researcher')).toBe(true);
        expect(canDeleteEvidence('Scientific Reviewer')).toBe(false);
        expect(canDeleteEvidence('Quality Assurance Reviewer')).toBe(false);
        expect(canDeleteEvidence('Read-only User')).toBe(false);
        expect(canUploadOrReplaceEvidence('Scientific Reviewer')).toBe(false);

        resetState();
        mountModulesDom();
        state.evidenceItems.push(
            createEvidenceRecord({
                file: { name: 'id.pdf', size: 100 },
                moduleCode: 'M0',
                checklistItemKey: '0.1',
                evidenceCode: 'EVD-M0-001',
                status: 'Accepted'
            })
        );

        state.userRole = 'Regulatory Affairs Researcher';
        renderModules();
        expect(document.querySelectorAll('.m0-step-btn')).toHaveLength(15);
        expect(document.querySelectorAll('[data-delete-ev="EVD-M0-001"]').length).toBeGreaterThanOrEqual(2); // row + registry

        state.userRole = 'Scientific Reviewer';
        renderModules();
        expect(document.querySelectorAll('[data-delete-ev="EVD-M0-001"]')).toHaveLength(0);

        state.userRole = 'Read-only User';
        renderModules();
        expect(document.querySelectorAll('[data-delete-ev="EVD-M0-001"]')).toHaveLength(0);
    });

    it('deletes evidence from Storage & DB, logs audit_log, resets checklist item to Missing, warns on references, and rolls back on DB failure', async () => {
        resetState();
        mountModulesDom();
        state.userRole = 'Regulatory Affairs Researcher';
        state.userId = '11111111-2222-3333-4444-555555555555';
        state.email = 'owner@pade.example';
        state.projectId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
        state.authMode = 'supabase';

        const mockRec = createEvidenceRecord({
            file: { name: 'pmoa.pdf', size: 2048 },
            moduleCode: 'M0',
            checklistItemKey: '0.8',
            evidenceCode: 'EVD-M0-010',
            documentTitle: 'PMOA Assessment',
            status: 'Accepted',
            traceability: { criterion: 'C1', risk: 'R001', conclusion: 'Supports Drug PMOA' }
        });
        mockRec.filePath = `${state.userId}/${state.projectId}/M0/EVD-M0-010_pmoa.pdf`;
        state.evidenceItems.push(mockRec);
        state.risks.push({ riskCode: 'R001', risk: 'PMOA ambiguity', severity: 'High', probability: 'Low', mitigation: 'Verify', status: 'Open' });

        // Reference warning check before delete
        const refs = findEvidenceReferences(mockRec, state);
        expect(refs.some((r) => r.includes('C1'))).toBe(true);
        expect(refs.some((r) => r.includes('R001'))).toBe(true);

        openEvidenceDeleteModal('EVD-M0-010');
        expect(document.getElementById('evDeleteModalMessage').textContent).toContain('PMOA Assessment (EVD-M0-010, v1.0)');
        expect(document.getElementById('evDeleteRefWarning').classList.contains('hidden')).toBe(false);
        expect(document.getElementById('evDeleteRefWarning').textContent).toContain('referenced by');

        // 1) Storage failure aborts cleanly without hitting DB delete
        const storageErrRemove = vi.fn().mockResolvedValue({ error: { message: 'Storage network down' } });
        const untouchedDbDelete = vi.fn();
        const failStorageClient = {
            storage: {
                from: () => ({
                    remove: storageErrRemove,
                    download: vi.fn().mockResolvedValue({ data: new Blob(['pdf']), error: null })
                })
            },
            from: () => ({ delete: untouchedDbDelete })
        };
        const stErrRes = await deleteEvidenceFromCloudOrLocal(mockRec, { clientOverride: failStorageClient });
        expect(stErrRes.ok).toBe(false);
        expect(storageErrRemove).toHaveBeenCalledTimes(2); // retried once
        expect(untouchedDbDelete).not.toHaveBeenCalled();

        // 2) Atomic rollback test: Storage succeeds, DB delete fails -> Storage upload restores file
        const uploadMock = vi.fn().mockResolvedValue({ error: null });
        const removeMock = vi.fn().mockResolvedValue({ error: null });
        const eqSecondFail = vi.fn().mockResolvedValue({ error: { message: 'Simulated DB failure' } });
        const failingDbClient = {
            storage: {
                from: () => ({
                    remove: removeMock,
                    upload: uploadMock,
                    download: vi.fn().mockResolvedValue({ data: new Blob(['pdf']), error: null })
                })
            },
            from: () => ({
                delete: () => ({ eq: () => ({ eq: eqSecondFail }) })
            })
        };

        const rbRes = await deleteEvidenceFromCloudOrLocal(mockRec, { clientOverride: failingDbClient });
        expect(rbRes.ok).toBe(false);
        expect(removeMock).toHaveBeenCalledTimes(1);
        expect(eqSecondFail).toHaveBeenCalledTimes(2); // retried once
        expect(uploadMock).toHaveBeenCalledTimes(1); // rolled back Storage deletion!
        expect(state.evidenceItems).toHaveLength(1); // state preserved

        // 2) Full successful delete flow: Storage remove -> DB delete -> state reset -> audit_log -> recalculated metrics & Twin
        const auditInsertMock = vi.fn().mockResolvedValue({ error: null });
        const dbDeleteOk = vi.fn().mockResolvedValue({ error: null });
        const okClient = {
            storage: {
                from: () => ({
                    remove: removeMock,
                    download: vi.fn().mockResolvedValue({ data: new Blob(['pdf']), error: null })
                })
            },
            from: (tbl) => {
                if (tbl === 'audit_log') return { insert: auditInsertMock };
                return { delete: () => ({ eq: () => ({ eq: dbDeleteOk }) }) };
            }
        };

        const okRes = await deleteEvidenceFromCloudOrLocal(mockRec, { clientOverride: okClient });
        expect(okRes).toEqual({ ok: true, mode: 'supabase' });
        expect(state.evidenceItems).toHaveLength(0);
        expect(auditInsertMock).toHaveBeenCalledWith(
            expect.objectContaining({
                action: 'delete_evidence',
                entity_table: 'evidence',
                details: expect.objectContaining({ evidenceCode: 'EVD-M0-010', fileName: 'pmoa.pdf' })
            })
        );

        const afterComputed = computeAllResults(state);
        expect(afterComputed.moduleSummary.byModule.M0.missingCount).toBe(15);
        expect(afterComputed.moduleSummary.byModule.M0.completenessPct).toBe(0);
        const twinOut = runTwinScenarios(state);
        expect(twinOut.scenarios[0].results.evidenceGapCount).toBeGreaterThanOrEqual(34);

        // 3) Offline mode UI confirmation modal reset + toast
        state.authMode = 'offline';
        state.evidenceItems.push(
            createEvidenceRecord({
                file: { name: 'supp.pdf', size: 120 },
                moduleCode: 'M0',
                checklistItemKey: '',
                evidenceCode: 'EVD-M0-099',
                documentTitle: 'Supplemental M0 Doc',
                status: 'Uploaded'
            })
        );
        renderModules();
        openEvidenceDeleteModal('EVD-M0-099');
        await confirmEvidenceDeletion();
        expect(state.evidenceItems).toHaveLength(0);
        expect(document.getElementById('toastRegion').textContent).toContain('Deleted "Supplemental M0 Doc"');
    });
});
