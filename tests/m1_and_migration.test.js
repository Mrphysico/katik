import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
    LEGACY_M1_CHECKLIST_MAP,
    M1_CHECKLIST,
    MODULE_INFO
} from '../js/config.js';
import {
    computeAllModuleMetrics,
    computeAllResults,
    computeModuleChecklistStatus,
    runTwinScenarios
} from '../js/calculations.js';
import { canDeleteEvidence, canUploadOrReplaceEvidence } from '../js/auth.js';
import {
    createEvidenceRecord,
    findEvidenceReferences,
    migrateLegacyEvidenceItems,
    nextEvidenceVersion
} from '../js/evidence.js';
import { resetState, state } from '../js/state.js';
import { deleteEvidenceFromCloudOrLocal } from '../js/storage.js';
import { openEvidenceDeleteModal, renderModules } from '../js/modules.js';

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

describe('Module M1 18-Item Checklist, Stepper, Migration & Delete/Replace Flow', () => {
    it('defines exactly 18 unique IDs 1.1–1.18 and keeps required M1 metadata in config', () => {
        expect(MODULE_INFO.M1.title).toBe('Administrative & Regulatory Strategy');
        expect(MODULE_INFO.M1.summary).toBe(
            'Regulatory pathway, application type, jurisdiction and administrative records.'
        );
        expect(M1_CHECKLIST).toHaveLength(18);
        expect(MODULE_INFO.M1.checklist).toBe(M1_CHECKLIST);

        const ids = M1_CHECKLIST.map((item) => item.id);
        expect(new Set(ids).size).toBe(18);
        expect(ids).toEqual([
            '1.1', '1.2', '1.3', '1.4', '1.5', '1.6',
            '1.7', '1.8', '1.9', '1.10', '1.11', '1.12',
            '1.13', '1.14', '1.15', '1.16', '1.17', '1.18'
        ]);
        expect(M1_CHECKLIST.map((item) => item.title)).toEqual([
            'Administrative Information',
            'Applicant/Sponsor Information',
            'Product Regulatory History',
            'Regulatory Classification Statement',
            'Combination Product Designation',
            'PMOA Justification',
            'Regulatory Pathway Justification',
            'FDA Jurisdiction and Center Assignment',
            'Regulatory Strategy',
            'FDA Interaction and Meeting Strategy',
            'Pre-Submission Strategy',
            'Application/Submissions Strategy',
            'Global Regulatory Jurisdiction Mapping',
            'Labeling Strategy',
            'Instructions for Use',
            'Regulatory Commitments',
            'Regulatory Traceability Matrix',
            'Post-Market Strategy'
        ]);
        expect(M1_CHECKLIST.every((item) => item.module === 'M1' && item.id === item.key)).toBe(true);
    });

    it('computes M1 completion percentages out of 18, totals out of 49, and lists missing IDs', () => {
        const items = [
            createEvidenceRecord({ moduleCode: 'M1', checklistItemKey: '1.1', evidenceCode: 'EVD-M1-001', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M1', checklistItemKey: '1.2', evidenceCode: 'EVD-M1-002', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M1', checklistItemKey: '1.3', evidenceCode: 'EVD-M1-003', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M1', checklistItemKey: '1.4', evidenceCode: 'EVD-M1-004', status: 'Uploaded' }),
            createEvidenceRecord({ moduleCode: 'M1', checklistItemKey: '1.5', evidenceCode: 'EVD-M1-005', status: 'Rejected' })
        ];

        const strictM1 = computeModuleChecklistStatus('M1', items);
        expect(strictM1.totalRequired).toBe(18);
        expect(strictM1.completedCount).toBe(3);
        expect(strictM1.pendingCount).toBe(1);
        expect(strictM1.rejectedCount).toBe(1);
        expect(strictM1.missingCount).toBe(13);
        expect(strictM1.completenessPct).toBeCloseTo((3 / 18) * 100, 5);
        expect(strictM1.missingKeys).toEqual([
            '1.6', '1.7', '1.8', '1.9', '1.10', '1.11', '1.12', '1.13', '1.14', '1.15', '1.16', '1.17', '1.18'
        ]);

        const noReviewM1 = computeModuleChecklistStatus('M1', items, { requireReviewApproval: false });
        expect(noReviewM1.completedCount).toBe(4); // Accepted (3) + Uploaded (1)
        expect(noReviewM1.completenessPct).toBeCloseTo((4 / 18) * 100, 5);

        const summary = computeAllModuleMetrics(items);
        expect(summary.totalRequired).toBe(260); // 15 + 18 + 17 + 142 + 20 + 23 + 25
        expect(summary.totalCompleted).toBe(3);
    });

    it('migrates legacy M1-1..M1-3 keys idempotently and moves unknown legacy M1 keys to Supplemental', () => {
        expect(LEGACY_M1_CHECKLIST_MAP).toEqual({
            'M1-1': '1.7',
            'M1-2': '1.10',
            'M1-3': '1.12'
        });

        const legacyRows = [
            { moduleCode: 'M1', checklistItemKey: 'M1-1', evidenceCode: 'EVD-M1-001' },
            { moduleCode: 'M1', checklistItemKey: 'M1-2', evidenceCode: 'EVD-M1-002' },
            { moduleCode: 'M1', checklistItemKey: 'M1-3', evidenceCode: 'EVD-M1-003' },
            { moduleCode: 'M1', checklistItemKey: 'M1-CUSTOM', evidenceCode: 'EVD-M1-004' }
        ];

        const firstPass = migrateLegacyEvidenceItems(legacyRows);
        expect(firstPass[0].checklistItemKey).toBe('1.7');
        expect(firstPass[1].checklistItemKey).toBe('1.10');
        expect(firstPass[2].checklistItemKey).toBe('1.12');
        expect(firstPass[3].checklistItemKey).toBe('');
        expect(firstPass[3].legacyMigrationNote).toContain('Supplemental');

        const secondPass = migrateLegacyEvidenceItems(firstPass);
        expect(secondPass.map((x) => x.checklistItemKey)).toEqual(['1.7', '1.10', '1.12', '']);

        const sqlPath = resolve(process.cwd(), 'supabase', 'migrations', '005_m1_checklist_migration.sql');
        expect(existsSync(sqlPath)).toBe(true);
        const sql = readFileSync(sqlPath, 'utf8');
        expect(sql).toContain("WHEN 'M1-1' THEN '1.7'");
        expect(sql).toContain("WHEN 'M1-2' THEN '1.10'");
        expect(sql).toContain("WHEN 'M1-3' THEN '1.12'");
        expect(sql).not.toMatch(/DELETE\s+FROM\s+public\.evidence/i);
    });

    it('renders the 18-step M1 workflow stepper, supports click-to-jump and preserves role permissions', () => {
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
                file: { name: 'pathway.pdf', size: 1024 },
                moduleCode: 'M1',
                checklistItemKey: '1.7',
                evidenceCode: 'EVD-M1-007',
                documentTitle: 'Regulatory Pathway Justification',
                status: 'Accepted'
            })
        );

        state.userRole = 'Regulatory Affairs Researcher';
        renderModules();

        const m1Steps = document.querySelectorAll('.m1-step-btn');
        expect(m1Steps).toHaveLength(18);
        expect(document.querySelector('[data-jump-req="M1-1.7"]')?.classList.contains('status-completed')).toBe(true);
        expect(document.querySelector('[data-jump-req="M1-1.1"]')?.classList.contains('status-missing')).toBe(true);

        // First 17 steps have directional arrow SVGs; last step terminates cleanly
        expect(m1Steps[0].querySelector('svg')).not.toBeNull();
        expect(m1Steps[17].querySelector('svg')).toBeNull();

        // Clicking a step scrolls to & highlights the matching M1 checklist row
        const targetRow = document.querySelector('[data-req-row="M1-1.7"]');
        expect(targetRow).not.toBeNull();
        targetRow.scrollIntoView = vi.fn();
        m1Steps[6].click();
        expect(targetRow.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(targetRow.classList.contains('m0-row-highlight')).toBe(true);

        // Action buttons: Delete present for Researcher, absent for Reviewer & Read-only
        expect(document.querySelectorAll('[data-delete-ev="EVD-M1-007"]').length).toBeGreaterThanOrEqual(2);
        state.userRole = 'Scientific Reviewer';
        renderModules();
        expect(document.querySelectorAll('[data-delete-ev="EVD-M1-007"]')).toHaveLength(0);
    });

    it('reuses shared delete and replace flow for M1 evidence items and updates metrics', async () => {
        resetState();
        mountModulesDom();
        state.userRole = 'Regulatory Affairs Researcher';
        state.userId = '11111111-2222-3333-4444-555555555555';
        state.email = 'researcher@pade.example';
        state.projectId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
        state.authMode = 'supabase';

        const rec = createEvidenceRecord({
            file: { name: 'submission-strategy.pdf', size: 1500 },
            moduleCode: 'M1',
            checklistItemKey: '1.12',
            evidenceCode: 'EVD-M1-012',
            documentTitle: 'Application/Submissions Strategy',
            status: 'Accepted',
            traceability: { criterion: 'C2', risk: 'R005', conclusion: '505(b)(2) path selected' }
        });
        rec.filePath = `${state.userId}/${state.projectId}/M1/EVD-M1-012_submission-strategy.pdf`;
        state.evidenceItems.push(rec);

        expect(nextEvidenceVersion(rec.version)).toBe('2.0');
        expect(findEvidenceReferences(rec, state).some((r) => r.includes('C2'))).toBe(true);

        openEvidenceDeleteModal('EVD-M1-012');
        expect(document.getElementById('evDeleteModalMessage').textContent).toContain(
            'Application/Submissions Strategy (EVD-M1-012, v1.0)'
        );
        expect(document.getElementById('evDeleteRefWarning').classList.contains('hidden')).toBe(false);

        const auditInsertMock = vi.fn().mockResolvedValue({ error: null });
        const mockClient = {
            storage: {
                from: () => ({
                    remove: vi.fn().mockResolvedValue({ error: null }),
                    download: vi.fn().mockResolvedValue({ data: new Blob(['pdf']), error: null })
                })
            },
            from: (tbl) =>
                tbl === 'audit_log'
                    ? { insert: auditInsertMock }
                    : { delete: () => ({ eq: () => ({ eq: vi.fn().mockResolvedValue({ error: null }) }) }) }
        };

        const res = await deleteEvidenceFromCloudOrLocal(rec, { clientOverride: mockClient });
        expect(res).toEqual({ ok: true, mode: 'supabase' });
        expect(state.evidenceItems).toHaveLength(0);
        expect(auditInsertMock).toHaveBeenCalledWith(
            expect.objectContaining({
                action: 'delete_evidence',
                details: expect.objectContaining({ moduleCode: 'M1', evidenceCode: 'EVD-M1-012' })
            })
        );

        const after = computeAllResults(state);
        expect(after.moduleSummary.byModule.M1.missingCount).toBe(18);
        expect(after.moduleSummary.byModule.M1.completenessPct).toBe(0);
        const twinOut = runTwinScenarios(state);
        expect(twinOut.scenarios[0].results.evidenceGapCount).toBeGreaterThanOrEqual(260);
    });
});
