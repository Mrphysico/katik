import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
    LEGACY_M5_CHECKLIST_MAP,
    M5_CHECKLIST,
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

describe('Module M5 23-Item Grouped Clinical Checklist, Stepper, Links, Migration & Delete Flow', () => {
    it('defines exactly 23 unique IDs 5.1–5.23 across 5 groups (5/5/5/5/3) and updated M5 metadata', () => {
        expect(MODULE_INFO.M5.title).toBe('Integrated Clinical Documentation');
        expect(MODULE_INFO.M5.summary).toBe(
            'Clinical strategy, study design, endpoints, safety, failure analysis, benefit–risk and PMOA-linked clinical evidence.'
        );
        expect(M5_CHECKLIST).toHaveLength(23);
        expect(MODULE_INFO.M5.checklist).toBe(M5_CHECKLIST);

        const ids = M5_CHECKLIST.map((item) => item.id);
        expect(new Set(ids).size).toBe(23);
        expect(ids).toEqual([
            '5.1', '5.2', '5.3', '5.4', '5.5',
            '5.6', '5.7', '5.8', '5.9', '5.10',
            '5.11', '5.12', '5.13', '5.14', '5.15',
            '5.16', '5.17', '5.18', '5.19', '5.20',
            '5.21', '5.22', '5.23'
        ]);

        expect(M5_CHECKLIST.map((item) => item.title)).toEqual([
            'Clinical Development Strategy',
            'Clinical Investigation',
            'Clinical Protocol',
            'Study Population',
            'Dose/Exposure/Administration',
            'Device Use/Implantation Procedure',
            'Comparator Strategy',
            'Safety Endpoints',
            'Efficacy Endpoints',
            'Device Performance Endpoints',
            'Drug/Biologic Activity Endpoints',
            'Interaction Endpoints',
            'Integrated Clinical Endpoints',
            'PMOA-Related Clinical Evidence',
            'Clinical Safety Assessment',
            'Clinical Efficacy Assessment',
            'Device Failure Analysis',
            'Biological/Drug Failure Analysis',
            'Interaction Failure Analysis',
            'Integrated Benefit–Risk Assessment',
            'Clinical Evidence–PMOA Relationship',
            'Long-Term Follow-Up',
            'Clinical Data Traceability'
        ]);

        const countsByGroup = M5_CHECKLIST.reduce((acc, item) => {
            acc[item.group] = (acc[item.group] || 0) + 1;
            return acc;
        }, {});
        expect(countsByGroup).toEqual({
            'Strategy & Study Design': 5,
            'Procedure & Core Endpoints': 5,
            'Integrated Endpoints & Safety': 5,
            'Efficacy, Failure & Benefit–Risk': 5,
            'PMOA Link & Follow-Up': 3
        });
        expect(M5_CHECKLIST.every((item) => item.module === 'M5' && item.id === item.key && item.group)).toBe(true);
    });

    it('computes M5 overall and per-group completion % out of 23, missing IDs, and 260 total items', () => {
        const items = [
            // Group 1 (5 items): 2 Accepted -> 40%, 1 Uploaded
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.1', evidenceCode: 'EVD-M5-001', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.3', evidenceCode: 'EVD-M5-002', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.4', evidenceCode: 'EVD-M5-003', status: 'Uploaded' }),
            // Group 2 (5 items): 1 Accepted -> 20%, 1 Rejected
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.9', evidenceCode: 'EVD-M5-004', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.8', evidenceCode: 'EVD-M5-005', status: 'Rejected' }),
            // Group 3 (5 items): 1 Accepted -> 20%
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.15', evidenceCode: 'EVD-M5-006', status: 'Accepted' }),
            // Group 4 (5 items): 2 Accepted -> 40%
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.16', evidenceCode: 'EVD-M5-007', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.20', evidenceCode: 'EVD-M5-008', status: 'Accepted' }),
            // Group 5 (3 items): 3 Accepted -> 100%
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.21', evidenceCode: 'EVD-M5-009', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.22', evidenceCode: 'EVD-M5-010', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M5', checklistItemKey: '5.23', evidenceCode: 'EVD-M5-011', status: 'Accepted' })
        ];

        const strictM5 = computeModuleChecklistStatus('M5', items);
        expect(strictM5.totalRequired).toBe(23);
        expect(strictM5.completedCount).toBe(9);
        expect(strictM5.pendingCount).toBe(1);
        expect(strictM5.rejectedCount).toBe(1);
        expect(strictM5.missingCount).toBe(12);
        expect(strictM5.completenessPct).toBeCloseTo((9 / 23) * 100, 5);
        expect(strictM5.missingKeys).toEqual([
            '5.2', '5.5', '5.6', '5.7', '5.10', '5.11', '5.12', '5.13', '5.14', '5.17', '5.18', '5.19'
        ]);

        expect(strictM5.groupSummary).toHaveLength(5);
        expect(strictM5.groupSummary[0]).toMatchObject({
            group: 'Strategy & Study Design',
            totalRequired: 5,
            completedCount: 2,
            pendingCount: 1,
            completenessPct: 40
        });
        expect(strictM5.groupSummary[1]).toMatchObject({
            group: 'Procedure & Core Endpoints',
            totalRequired: 5,
            completedCount: 1,
            rejectedCount: 1,
            completenessPct: 20
        });
        expect(strictM5.groupSummary[2]).toMatchObject({
            group: 'Integrated Endpoints & Safety',
            totalRequired: 5,
            completedCount: 1,
            completenessPct: 20
        });
        expect(strictM5.groupSummary[3]).toMatchObject({
            group: 'Efficacy, Failure & Benefit–Risk',
            totalRequired: 5,
            completedCount: 2,
            completenessPct: 40
        });
        expect(strictM5.groupSummary[4]).toMatchObject({
            group: 'PMOA Link & Follow-Up',
            totalRequired: 3,
            completedCount: 3,
            completenessPct: 100
        });

        const noReviewM5 = computeModuleChecklistStatus('M5', items, { requireReviewApproval: false });
        expect(noReviewM5.completedCount).toBe(10);
        expect(noReviewM5.groupSummary[0].completedCount).toBe(3);

        const summary = computeAllModuleMetrics(items);
        expect(summary.totalRequired).toBe(260); // 15 + 18 + 17 + 142 + 20 + 23 + 25
        expect(summary.totalCompleted).toBe(9);
    });

    it('migrates legacy M5-1 -> 5.3, M5-2 -> 5.9, M5-3 -> 5.15 idempotently and verifies SQL migration', () => {
        expect(LEGACY_M5_CHECKLIST_MAP).toEqual({
            'M5-1': '5.3',
            'M5-2': '5.9',
            'M5-3': '5.15'
        });

        const legacyRows = [
            { moduleCode: 'M5', checklistItemKey: 'M5-1', evidenceCode: 'EVD-M5-001' },
            { moduleCode: 'M5', checklistItemKey: 'M5-2', evidenceCode: 'EVD-M5-002' },
            { moduleCode: 'M5', checklistItemKey: 'M5-3', evidenceCode: 'EVD-M5-003' },
            { moduleCode: 'M5', checklistItemKey: 'M5-LEGACY', evidenceCode: 'EVD-M5-004' }
        ];

        const firstPass = migrateLegacyEvidenceItems(legacyRows);
        expect(firstPass[0].checklistItemKey).toBe('5.3');
        expect(firstPass[1].checklistItemKey).toBe('5.9');
        expect(firstPass[2].checklistItemKey).toBe('5.15');
        expect(firstPass[3].checklistItemKey).toBe('');
        expect(firstPass[3].legacyMigrationNote).toContain('Supplemental');

        const secondPass = migrateLegacyEvidenceItems(firstPass);
        expect(secondPass.map((x) => x.checklistItemKey)).toEqual(['5.3', '5.9', '5.15', '']);

        const sqlPath = resolve(process.cwd(), 'supabase', 'migrations', '008_m5_checklist_migration.sql');
        expect(existsSync(sqlPath)).toBe(true);
        const sql = readFileSync(sqlPath, 'utf8');
        expect(sql).toContain("WHEN 'M5-1' THEN '5.3'");
        expect(sql).toContain("WHEN 'M5-2' THEN '5.9'");
        expect(sql).toContain("WHEN 'M5-3' THEN '5.15'");
        expect(sql).not.toMatch(/DELETE\s+FROM\s+public\.evidence/i);
    });

    it('renders 5-group M5 stepper (5/5/5/5/3) & sub-headings, PMOA/risk-register notes, click-to-jump, and roles', () => {
        expect(canDeleteEvidence('Administrator')).toBe(true);
        expect(canDeleteEvidence('Regulatory Affairs Researcher')).toBe(true);
        expect(canDeleteEvidence('Scientific Reviewer')).toBe(false);
        expect(canDeleteEvidence('Quality Assurance Reviewer')).toBe(false);
        expect(canDeleteEvidence('Read-only User')).toBe(false);
        expect(canUploadOrReplaceEvidence('Scientific Reviewer')).toBe(false);

        resetState();
        mountModulesDom();
        state.constituents[0].name = 'BioAgentX';
        state.constituents[0].criteriaData.C1.score = 5;
        state.constituents[0].criteriaData.C2.score = 4;
        state.constituents[0].criteriaData.C3.score = 4;
        state.constituents[0].criteriaData.C4.score = 4;
        state.constituents[0].criteriaData.C5.score = 3;
        state.risks.push({
            riskCode: 'R005',
            risk: 'Clinical adverse device event risk',
            linkedModule: 'M5',
            severity: 'High',
            probability: 'Low',
            mitigation: 'Mandatory clinician training & DSMB oversight',
            status: 'Open'
        });
        state.evidenceItems.push(
            createEvidenceRecord({
                file: { name: 'protocol.pdf', size: 1024 },
                moduleCode: 'M5',
                checklistItemKey: '5.3',
                evidenceCode: 'EVD-M5-003',
                documentTitle: 'Clinical Protocol',
                status: 'Accepted'
            })
        );

        state.userRole = 'Regulatory Affairs Researcher';
        renderModules();

        const m5Card = document.querySelector('[data-module-card="M5"]');
        expect(m5Card).not.toBeNull();
        const m5StepperWrap = m5Card.querySelector('[aria-label="M5 23-step grouped clinical documentation workflow"]');
        expect(m5StepperWrap).not.toBeNull();
        expect(m5StepperWrap.querySelectorAll('[data-stepper-group]')).toHaveLength(5);
        expect(m5Card.querySelectorAll('[data-group-heading]')).toHaveLength(5);
        expect(m5Card.querySelectorAll('[data-group-pill]')).toHaveLength(5);
        const m5Steps = m5Card.querySelectorAll('.m5-step-btn');
        expect(m5Steps).toHaveLength(23);

        // Status classes and arrows across 23 steps
        expect(m5Card.querySelector('[data-jump-req="M5-5.3"]')?.classList.contains('status-completed')).toBe(true);
        expect(m5Card.querySelector('[data-jump-req="M5-5.1"]')?.classList.contains('status-missing')).toBe(true);
        expect(m5Steps[0].querySelector('svg')).not.toBeNull();
        expect(m5Steps[22].querySelector('svg')).toBeNull();

        // PMOA links on 5.14 & 5.21 and Benefit-Risk / risk register link on 5.20
        const row514 = m5Card.querySelector('[data-req-row="M5-5.14"]');
        const row520 = m5Card.querySelector('[data-req-row="M5-5.20"]');
        const row521 = m5Card.querySelector('[data-req-row="M5-5.21"]');
        expect(row514?.textContent).toContain('Linked to PMOA assessment');
        expect(row514?.textContent).toContain('BioAgentX');
        expect(row521?.textContent).toContain('Linked to PMOA assessment');
        expect(row520?.textContent).toContain('risk register');
        expect(row520?.textContent).toContain('1 risk item(s)');

        // Click step scrolls to row
        row521.scrollIntoView = vi.fn();
        m5Steps[20].click();
        expect(row521.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(row521.classList.contains('m0-row-highlight')).toBe(true);

        // Delete role permissions
        expect(document.querySelectorAll('[data-delete-ev="EVD-M5-003"]').length).toBeGreaterThanOrEqual(2);
        state.userRole = 'Scientific Reviewer';
        renderModules();
        expect(document.querySelectorAll('[data-delete-ev="EVD-M5-003"]')).toHaveLength(0);
    });

    it('reuses shared delete and replace flow for M5 evidence items and updates overall + group metrics', async () => {
        resetState();
        mountModulesDom();
        state.userRole = 'Administrator';
        state.userId = '11111111-2222-3333-4444-555555555555';
        state.email = 'admin@pade.example';
        state.projectId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
        state.authMode = 'supabase';

        const rec = createEvidenceRecord({
            file: { name: 'clinical-benefit-risk.pdf', size: 2200 },
            moduleCode: 'M5',
            checklistItemKey: '5.20',
            evidenceCode: 'EVD-M5-020',
            documentTitle: 'Integrated Benefit–Risk Assessment',
            status: 'Accepted',
            traceability: { criterion: 'C1', risk: 'R005', conclusion: 'Positive clinical benefit–risk balance' }
        });
        rec.filePath = `${state.userId}/${state.projectId}/M5/EVD-M5-020_clinical-benefit-risk.pdf`;
        state.evidenceItems.push(rec);

        expect(nextEvidenceVersion(rec.version)).toBe('2.0');
        expect(findEvidenceReferences(rec, state).some((r) => r.includes('R005'))).toBe(true);

        openEvidenceDeleteModal('EVD-M5-020');
        expect(document.getElementById('evDeleteModalMessage').textContent).toContain(
            'Integrated Benefit–Risk Assessment (EVD-M5-020, v1.0)'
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
                details: expect.objectContaining({ moduleCode: 'M5', evidenceCode: 'EVD-M5-020' })
            })
        );

        const after = computeAllResults(state);
        expect(after.moduleSummary.byModule.M5.missingCount).toBe(23);
        expect(after.moduleSummary.byModule.M5.completenessPct).toBe(0);
        expect(after.moduleSummary.byModule.M5.groupSummary.every((g) => g.completenessPct === 0)).toBe(true);
        const twinOut = runTwinScenarios(state);
        expect(twinOut.scenarios[0].results.evidenceGapCount).toBeGreaterThanOrEqual(260);
    });
});
