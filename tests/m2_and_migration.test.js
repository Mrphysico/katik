import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
    LEGACY_M2_CHECKLIST_MAP,
    M2_CHECKLIST,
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

describe('Module M2 17-Item Grouped Checklist, Stepper, Links, Migration & Delete Flow', () => {
    it('defines exactly 17 unique IDs 2.1–2.17 across 4 groups (6/4/5/2) and updated M2 metadata', () => {
        expect(MODULE_INFO.M2.title).toBe('Integrated Product & Benefit–Risk Summaries');
        expect(MODULE_INFO.M2.summary).toBe(
            'Integrated product, quality, assessment and benefit–risk summaries with regulatory readiness.'
        );
        expect(M2_CHECKLIST).toHaveLength(17);
        expect(MODULE_INFO.M2.checklist).toBe(M2_CHECKLIST);

        const ids = M2_CHECKLIST.map((item) => item.id);
        expect(new Set(ids).size).toBe(17);
        expect(ids).toEqual([
            '2.1', '2.2', '2.3', '2.4', '2.5', '2.6',
            '2.7', '2.8', '2.9', '2.10',
            '2.11', '2.12', '2.13', '2.14', '2.15',
            '2.16', '2.17'
        ]);

        expect(M2_CHECKLIST.map((item) => item.title)).toEqual([
            'Executive Product Summary',
            'Overall Product Description',
            'Constituent-Component Summary',
            'Drug Component Quality Summary',
            'Biologic Component Quality Summary',
            'Device Component Quality Summary',
            'Integrated Quality Summary',
            'Integrated Manufacturing Summary',
            'Integrated Interaction Summary',
            'Interaction Critical Quality Attribute Summary',
            'Integrated Nonclinical Summary',
            'Integrated Clinical Summary',
            'Integrated PMOA Summary',
            'Integrated Benefit–Risk Summary',
            'Integrated Risk Summary',
            'Evidence Confidence Summary',
            'Overall Regulatory Readiness Summary'
        ]);

        const countsByGroup = M2_CHECKLIST.reduce((acc, item) => {
            acc[item.group] = (acc[item.group] || 0) + 1;
            return acc;
        }, {});
        expect(countsByGroup).toEqual({
            'Foundational & Component': 6,
            'Integration & Quality': 4,
            'Assessment & Confidence': 5,
            'Readiness & Output': 2
        });
        expect(M2_CHECKLIST.every((item) => item.module === 'M2' && item.id === item.key && item.group)).toBe(true);
    });

    it('computes M2 overall and per-group completion % out of 17, missing IDs, and 260 total items', () => {
        const items = [
            // Group 1 (6 items): 3 Accepted -> 50%, 1 Uploaded
            createEvidenceRecord({ moduleCode: 'M2', checklistItemKey: '2.1', evidenceCode: 'EVD-M2-001', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M2', checklistItemKey: '2.2', evidenceCode: 'EVD-M2-002', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M2', checklistItemKey: '2.3', evidenceCode: 'EVD-M2-003', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M2', checklistItemKey: '2.4', evidenceCode: 'EVD-M2-004', status: 'Uploaded' }),
            // Group 2 (4 items): 1 Accepted -> 25%
            createEvidenceRecord({ moduleCode: 'M2', checklistItemKey: '2.7', evidenceCode: 'EVD-M2-005', status: 'Accepted' }),
            // Group 3 (5 items): 1 Rejected -> 0%
            createEvidenceRecord({ moduleCode: 'M2', checklistItemKey: '2.14', evidenceCode: 'EVD-M2-006', status: 'Rejected' }),
            // Group 4 (2 items): 2 Accepted -> 100%
            createEvidenceRecord({ moduleCode: 'M2', checklistItemKey: '2.16', evidenceCode: 'EVD-M2-007', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M2', checklistItemKey: '2.17', evidenceCode: 'EVD-M2-008', status: 'Accepted' })
        ];

        const strictM2 = computeModuleChecklistStatus('M2', items);
        expect(strictM2.totalRequired).toBe(17);
        expect(strictM2.completedCount).toBe(6);
        expect(strictM2.pendingCount).toBe(1);
        expect(strictM2.rejectedCount).toBe(1);
        expect(strictM2.missingCount).toBe(9);
        expect(strictM2.completenessPct).toBeCloseTo((6 / 17) * 100, 5);
        expect(strictM2.missingKeys).toEqual(['2.5', '2.6', '2.8', '2.9', '2.10', '2.11', '2.12', '2.13', '2.15']);

        expect(strictM2.groupSummary).toHaveLength(4);
        expect(strictM2.groupSummary[0]).toMatchObject({
            group: 'Foundational & Component',
            totalRequired: 6,
            completedCount: 3,
            pendingCount: 1,
            completenessPct: 50
        });
        expect(strictM2.groupSummary[1]).toMatchObject({
            group: 'Integration & Quality',
            totalRequired: 4,
            completedCount: 1,
            completenessPct: 25
        });
        expect(strictM2.groupSummary[2]).toMatchObject({
            group: 'Assessment & Confidence',
            totalRequired: 5,
            completedCount: 0,
            rejectedCount: 1,
            completenessPct: 0
        });
        expect(strictM2.groupSummary[3]).toMatchObject({
            group: 'Readiness & Output',
            totalRequired: 2,
            completedCount: 2,
            completenessPct: 100
        });

        const noReviewM2 = computeModuleChecklistStatus('M2', items, { requireReviewApproval: false });
        expect(noReviewM2.completedCount).toBe(7);
        expect(noReviewM2.groupSummary[0].completedCount).toBe(4);

        const summary = computeAllModuleMetrics(items);
        expect(summary.totalRequired).toBe(260); // 15 + 18 + 17 + 142 + 20 + 23 + 25
        expect(summary.totalCompleted).toBe(6);
    });

    it('migrates legacy M2-1 -> 2.14, M2-2 -> 2.15, and marks M2-3 as Supplemental idempotently', () => {
        expect(LEGACY_M2_CHECKLIST_MAP).toEqual({
            'M2-1': '2.14',
            'M2-2': '2.15',
            'M2-3': ''
        });

        const legacyRows = [
            { moduleCode: 'M2', checklistItemKey: 'M2-1', evidenceCode: 'EVD-M2-001' },
            { moduleCode: 'M2', checklistItemKey: 'M2-2', evidenceCode: 'EVD-M2-002' },
            { moduleCode: 'M2', checklistItemKey: 'M2-3', evidenceCode: 'EVD-M2-003' },
            { moduleCode: 'M2', checklistItemKey: 'M2-EXTRA', evidenceCode: 'EVD-M2-004' }
        ];

        const firstPass = migrateLegacyEvidenceItems(legacyRows);
        expect(firstPass[0].checklistItemKey).toBe('2.14');
        expect(firstPass[1].checklistItemKey).toBe('2.15');
        expect(firstPass[2].checklistItemKey).toBe('');
        expect(firstPass[2].legacyMigrationNote).toContain('M2-3');
        expect(firstPass[2].legacyMigrationNote).toContain('Supplemental');
        expect(firstPass[3].checklistItemKey).toBe('');
        expect(firstPass[3].legacyMigrationNote).toContain('Supplemental');

        const secondPass = migrateLegacyEvidenceItems(firstPass);
        expect(secondPass.map((x) => x.checklistItemKey)).toEqual(['2.14', '2.15', '', '']);

        const sqlPath = resolve(process.cwd(), 'supabase', 'migrations', '006_m2_checklist_migration.sql');
        expect(existsSync(sqlPath)).toBe(true);
        const sql = readFileSync(sqlPath, 'utf8');
        expect(sql).toContain("WHEN 'M2-1' THEN '2.14'");
        expect(sql).toContain("WHEN 'M2-2' THEN '2.15'");
        expect(sql).toContain('checklist_item_key = NULL');
        expect(sql).not.toMatch(/DELETE\s+FROM\s+public\.evidence/i);
    });

    it('renders 4-group M2 stepper & table sub-headings, PMOA/Benefit–Risk notes, click-to-jump, and role controls', () => {
        expect(canDeleteEvidence('Administrator')).toBe(true);
        expect(canDeleteEvidence('Regulatory Affairs Researcher')).toBe(true);
        expect(canDeleteEvidence('Scientific Reviewer')).toBe(false);
        expect(canDeleteEvidence('Quality Assurance Reviewer')).toBe(false);
        expect(canDeleteEvidence('Read-only User')).toBe(false);
        expect(canUploadOrReplaceEvidence('Scientific Reviewer')).toBe(false);

        resetState();
        mountModulesDom();
        state.constituents[0].name = 'DrugAlpha';
        state.constituents[0].criteriaData.C1.score = 5;
        state.constituents[0].criteriaData.C2.score = 4;
        state.constituents[0].criteriaData.C3.score = 4;
        state.constituents[0].criteriaData.C4.score = 4;
        state.constituents[0].criteriaData.C5.score = 3;
        state.risks.push({
            riskCode: 'R001',
            risk: 'Delivery inaccuracy',
            severity: 'Medium',
            probability: 'Low',
            mitigation: 'Bench tolerance verification',
            status: 'Open'
        });
        state.evidenceItems.push(
            createEvidenceRecord({
                file: { name: 'benefit-risk.pdf', size: 1024 },
                moduleCode: 'M2',
                checklistItemKey: '2.14',
                evidenceCode: 'EVD-M2-014',
                documentTitle: 'Integrated Benefit–Risk Summary',
                status: 'Accepted'
            })
        );

        state.userRole = 'Regulatory Affairs Researcher';
        renderModules();

        // 4-group stepper & table group headings scoped to M2 card
        const m2Card = document.querySelector('[data-module-card="M2"]');
        expect(m2Card).not.toBeNull();
        expect(m2Card.querySelectorAll('[data-stepper-group]')).toHaveLength(4);
        const m2Steps = m2Card.querySelectorAll('.m2-step-btn');
        expect(m2Steps).toHaveLength(17);
        expect(m2Card.querySelectorAll('[data-group-heading]')).toHaveLength(4);
        expect(m2Card.querySelectorAll('[data-group-pill]')).toHaveLength(4);

        // Status classes & step arrows (first 16 have arrow SVG, step 17 ends cleanly)
        expect(document.querySelector('[data-jump-req="M2-2.14"]')?.classList.contains('status-completed')).toBe(true);
        expect(document.querySelector('[data-jump-req="M2-2.1"]')?.classList.contains('status-missing')).toBe(true);
        expect(m2Steps[0].querySelector('svg')).not.toBeNull();
        expect(m2Steps[16].querySelector('svg')).toBeNull();

        // Live PMOA & Benefit-Risk links on 2.13 and 2.14
        const row213 = document.querySelector('[data-req-row="M2-2.13"]');
        const row214 = document.querySelector('[data-req-row="M2-2.14"]');
        expect(row213?.textContent).toContain('Linked to PMOA assessment');
        expect(row213?.textContent).toContain('DrugAlpha');
        expect(row214?.textContent).toContain('Benefit–Risk');
        expect(row214?.textContent).toContain('1 register item(s)');

        // Click step scrolls to row
        row214.scrollIntoView = vi.fn();
        m2Steps[13].click();
        expect(row214.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(row214.classList.contains('m0-row-highlight')).toBe(true);

        // Delete role permissions
        expect(document.querySelectorAll('[data-delete-ev="EVD-M2-014"]').length).toBeGreaterThanOrEqual(2);
        state.userRole = 'Scientific Reviewer';
        renderModules();
        expect(document.querySelectorAll('[data-delete-ev="EVD-M2-014"]')).toHaveLength(0);
    });

    it('reuses shared delete and replace flow for M2 evidence items and updates overall + group metrics', async () => {
        resetState();
        mountModulesDom();
        state.userRole = 'Administrator';
        state.userId = '11111111-2222-3333-4444-555555555555';
        state.email = 'admin@pade.example';
        state.projectId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
        state.authMode = 'supabase';

        const rec = createEvidenceRecord({
            file: { name: 'integrated-risk.pdf', size: 2200 },
            moduleCode: 'M2',
            checklistItemKey: '2.15',
            evidenceCode: 'EVD-M2-015',
            documentTitle: 'Integrated Risk Summary',
            status: 'Accepted',
            traceability: { criterion: 'C5', risk: 'R002', conclusion: 'Residual risk acceptable' }
        });
        rec.filePath = `${state.userId}/${state.projectId}/M2/EVD-M2-015_integrated-risk.pdf`;
        state.evidenceItems.push(rec);

        expect(nextEvidenceVersion(rec.version)).toBe('2.0');
        expect(findEvidenceReferences(rec, state).some((r) => r.includes('C5'))).toBe(true);

        openEvidenceDeleteModal('EVD-M2-015');
        expect(document.getElementById('evDeleteModalMessage').textContent).toContain(
            'Integrated Risk Summary (EVD-M2-015, v1.0)'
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
                details: expect.objectContaining({ moduleCode: 'M2', evidenceCode: 'EVD-M2-015' })
            })
        );

        const after = computeAllResults(state);
        expect(after.moduleSummary.byModule.M2.missingCount).toBe(17);
        expect(after.moduleSummary.byModule.M2.completenessPct).toBe(0);
        expect(after.moduleSummary.byModule.M2.groupSummary.every((g) => g.completenessPct === 0)).toBe(true);
        const twinOut = runTwinScenarios(state);
        expect(twinOut.scenarios[0].results.evidenceGapCount).toBeGreaterThanOrEqual(260);
    });
});
