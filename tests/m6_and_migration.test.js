import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
    LEGACY_M6_CHECKLIST_MAP,
    M6_CHECKLIST,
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

describe('Module M6 25-Item Grouped Lifecycle Checklist, Stepper, Links, Conceptual Labels & Delete Flow', () => {
    it('defines exactly 25 unique IDs 6.1–6.25 across 5 groups (5/5/5/5/5) and updated M6 metadata', () => {
        expect(MODULE_INFO.M6.title).toBe('Lifecycle Regulatory Intelligence & Postmarket Management');
        expect(MODULE_INFO.M6.summary).toBe(
            'Lifecycle strategy, change management, impact assessment, postmarket surveillance and regulatory traceability.'
        );
        expect(M6_CHECKLIST).toHaveLength(25);
        expect(MODULE_INFO.M6.checklist).toBe(M6_CHECKLIST);

        const ids = M6_CHECKLIST.map((item) => item.id);
        expect(new Set(ids).size).toBe(25);
        expect(ids).toEqual([
            '6.1', '6.2', '6.3', '6.4', '6.5',
            '6.6', '6.7', '6.8', '6.9', '6.10',
            '6.11', '6.12', '6.13', '6.14', '6.15',
            '6.16', '6.17', '6.18', '6.19', '6.20',
            '6.21', '6.22', '6.23', '6.24', '6.25'
        ]);

        expect(M6_CHECKLIST.map((item) => item.title)).toEqual([
            'Lifecycle Regulatory Strategy',
            'Post-Approval Change Management',
            'Manufacturing Change Management',
            'Device Design Change Management',
            'Drug/Biologic Change Management',
            'Constituent Interaction Change Assessment',
            'Change Impact Assessment',
            'CQA/CPP Impact Assessment',
            'iCQA Impact Assessment',
            'PMOA Impact Assessment',
            'Regulatory Reporting Assessment',
            'PACMP/Prospective Change Management',
            'Postmarketing Safety Surveillance',
            'Adverse Event Monitoring',
            'Device Complaint Monitoring',
            'Product Quality Complaint Management',
            'Real-World Evidence Integration',
            'Signal Detection',
            'Benefit–Risk Reassessment',
            'AI-Assisted Change Prediction',
            'Digital Regulatory Surveillance',
            'Regulatory Knowledge Graph',
            'Regulatory Learning Loop',
            'Dossier Updating',
            'Lifecycle Regulatory Traceability'
        ]);

        const countsByGroup = M6_CHECKLIST.reduce((acc, item) => {
            acc[item.group] = (acc[item.group] || 0) + 1;
            return acc;
        }, {});
        expect(countsByGroup).toEqual({
            'Lifecycle Strategy & Change Management': 5,
            'Change Impact Assessment': 5,
            'Reporting & Postmarket Surveillance': 5,
            'Quality, Evidence & Signal Management': 5,
            'Digital Intelligence & Traceability': 5
        });
        expect(M6_CHECKLIST.every((item) => item.module === 'M6' && item.id === item.key && item.group)).toBe(true);
    });

    it('computes M6 overall and per-group completion % out of 25, missing IDs, and 260 total items', () => {
        const items = [
            // Group 1 (5 items): 2 Accepted -> 40%, 1 Uploaded
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.1', evidenceCode: 'EVD-M6-001', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.2', evidenceCode: 'EVD-M6-002', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.3', evidenceCode: 'EVD-M6-003', status: 'Uploaded' }),
            // Group 2 (5 items): 1 Accepted -> 20%, 1 Rejected
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.10', evidenceCode: 'EVD-M6-004', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.8', evidenceCode: 'EVD-M6-005', status: 'Rejected' }),
            // Group 3 (5 items): 1 Accepted -> 20%
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.13', evidenceCode: 'EVD-M6-006', status: 'Accepted' }),
            // Group 4 (5 items): 2 Accepted -> 40%
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.17', evidenceCode: 'EVD-M6-007', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.19', evidenceCode: 'EVD-M6-008', status: 'Accepted' }),
            // Group 5 (5 items): 5 Accepted -> 100%
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.21', evidenceCode: 'EVD-M6-009', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.22', evidenceCode: 'EVD-M6-010', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.23', evidenceCode: 'EVD-M6-011', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.24', evidenceCode: 'EVD-M6-012', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M6', checklistItemKey: '6.25', evidenceCode: 'EVD-M6-013', status: 'Accepted' })
        ];

        const strictM6 = computeModuleChecklistStatus('M6', items);
        expect(strictM6.totalRequired).toBe(25);
        expect(strictM6.completedCount).toBe(11);
        expect(strictM6.pendingCount).toBe(1);
        expect(strictM6.rejectedCount).toBe(1);
        expect(strictM6.missingCount).toBe(12);
        expect(strictM6.completenessPct).toBeCloseTo((11 / 25) * 100, 5); // 44%
        expect(strictM6.missingKeys).toEqual([
            '6.4', '6.5', '6.6', '6.7', '6.9', '6.11', '6.12', '6.14', '6.15', '6.16', '6.18', '6.20'
        ]);

        expect(strictM6.groupSummary).toHaveLength(5);
        expect(strictM6.groupSummary[0]).toMatchObject({
            group: 'Lifecycle Strategy & Change Management',
            totalRequired: 5,
            completedCount: 2,
            pendingCount: 1,
            completenessPct: 40
        });
        expect(strictM6.groupSummary[1]).toMatchObject({
            group: 'Change Impact Assessment',
            totalRequired: 5,
            completedCount: 1,
            rejectedCount: 1,
            completenessPct: 20
        });
        expect(strictM6.groupSummary[2]).toMatchObject({
            group: 'Reporting & Postmarket Surveillance',
            totalRequired: 5,
            completedCount: 1,
            completenessPct: 20
        });
        expect(strictM6.groupSummary[3]).toMatchObject({
            group: 'Quality, Evidence & Signal Management',
            totalRequired: 5,
            completedCount: 2,
            completenessPct: 40
        });
        expect(strictM6.groupSummary[4]).toMatchObject({
            group: 'Digital Intelligence & Traceability',
            totalRequired: 5,
            completedCount: 5,
            completenessPct: 100
        });

        const noReviewM6 = computeModuleChecklistStatus('M6', items, { requireReviewApproval: false });
        expect(noReviewM6.completedCount).toBe(12);
        expect(noReviewM6.groupSummary[0].completedCount).toBe(3);

        const summary = computeAllModuleMetrics(items);
        expect(summary.totalRequired).toBe(260); // 15 + 18 + 17 + 142 + 20 + 23 + 25
        expect(summary.totalCompleted).toBe(11);
    });

    it('migrates legacy M6-1 -> 6.13, M6-2 -> 6.2, M6-3 -> 6.21 idempotently and verifies SQL migration', () => {
        expect(LEGACY_M6_CHECKLIST_MAP).toEqual({
            'M6-1': '6.13',
            'M6-2': '6.2',
            'M6-3': '6.21'
        });

        const legacyRows = [
            { moduleCode: 'M6', checklistItemKey: 'M6-1', evidenceCode: 'EVD-M6-001' },
            { moduleCode: 'M6', checklistItemKey: 'M6-2', evidenceCode: 'EVD-M6-002' },
            { moduleCode: 'M6', checklistItemKey: 'M6-3', evidenceCode: 'EVD-M6-003' },
            { moduleCode: 'M6', checklistItemKey: 'M6-OLD', evidenceCode: 'EVD-M6-004' }
        ];

        const firstPass = migrateLegacyEvidenceItems(legacyRows);
        expect(firstPass[0].checklistItemKey).toBe('6.13');
        expect(firstPass[1].checklistItemKey).toBe('6.2');
        expect(firstPass[2].checklistItemKey).toBe('6.21');
        expect(firstPass[3].checklistItemKey).toBe('');
        expect(firstPass[3].legacyMigrationNote).toContain('Supplemental');

        const secondPass = migrateLegacyEvidenceItems(firstPass);
        expect(secondPass.map((x) => x.checklistItemKey)).toEqual(['6.13', '6.2', '6.21', '']);

        const sqlPath = resolve(process.cwd(), 'supabase', 'migrations', '009_m6_checklist_migration.sql');
        expect(existsSync(sqlPath)).toBe(true);
        const sql = readFileSync(sqlPath, 'utf8');
        expect(sql).toContain("WHEN 'M6-1' THEN '6.13'");
        expect(sql).toContain("WHEN 'M6-2' THEN '6.2'");
        expect(sql).toContain("WHEN 'M6-3' THEN '6.21'");
        expect(sql).not.toMatch(/DELETE\s+FROM\s+public\.evidence/i);
    });

    it('renders 5-group M6 stepper (5/5/5/5/5), PMOA/risk notes, conceptual labels on 6.20 & 6.22, click-to-jump & roles', () => {
        expect(canDeleteEvidence('Administrator')).toBe(true);
        expect(canDeleteEvidence('Regulatory Affairs Researcher')).toBe(true);
        expect(canDeleteEvidence('Scientific Reviewer')).toBe(false);
        expect(canDeleteEvidence('Quality Assurance Reviewer')).toBe(false);
        expect(canDeleteEvidence('Read-only User')).toBe(false);
        expect(canUploadOrReplaceEvidence('Scientific Reviewer')).toBe(false);

        resetState();
        mountModulesDom();
        state.constituents[0].name = 'DrugCoreM6';
        state.constituents[0].criteriaData.C1.score = 5;
        state.constituents[0].criteriaData.C2.score = 5;
        state.constituents[0].criteriaData.C3.score = 4;
        state.constituents[0].criteriaData.C4.score = 4;
        state.constituents[0].criteriaData.C5.score = 4;
        state.risks.push({
            riskCode: 'R006',
            risk: 'Postmarket signal escalation risk',
            linkedModule: 'M6',
            severity: 'High',
            probability: 'Medium',
            mitigation: 'Quarterly PSUR + signal detection committee review',
            status: 'Open'
        });
        state.evidenceItems.push(
            createEvidenceRecord({
                file: { name: 'pms-plan.pdf', size: 1024 },
                moduleCode: 'M6',
                checklistItemKey: '6.13',
                evidenceCode: 'EVD-M6-013',
                documentTitle: 'Postmarketing Safety Surveillance',
                status: 'Accepted'
            })
        );

        state.userRole = 'Regulatory Affairs Researcher';
        renderModules();

        const m6Card = document.querySelector('[data-module-card="M6"]');
        expect(m6Card).not.toBeNull();
        const m6StepperWrap = m6Card.querySelector('[aria-label="M6 25-step grouped lifecycle and postmarket workflow"]');
        expect(m6StepperWrap).not.toBeNull();
        expect(m6StepperWrap.querySelectorAll('[data-stepper-group]')).toHaveLength(5);
        expect(m6Card.querySelectorAll('[data-group-heading]')).toHaveLength(5);
        expect(m6Card.querySelectorAll('[data-group-pill]')).toHaveLength(5);
        const m6Steps = m6Card.querySelectorAll('.m6-step-btn');
        expect(m6Steps).toHaveLength(25);

        // Status classes and arrows across 25 steps
        expect(m6Card.querySelector('[data-jump-req="M6-6.13"]')?.classList.contains('status-completed')).toBe(true);
        expect(m6Card.querySelector('[data-jump-req="M6-6.1"]')?.classList.contains('status-missing')).toBe(true);
        expect(m6Steps[0].querySelector('svg')).not.toBeNull();
        expect(m6Steps[24].querySelector('svg')).toBeNull();

        // PMOA link on 6.10, risk register link on 6.19, conceptual/experimental labels on 6.20 & 6.22
        const row610 = m6Card.querySelector('[data-req-row="M6-6.10"]');
        const row619 = m6Card.querySelector('[data-req-row="M6-6.19"]');
        const row620 = m6Card.querySelector('[data-req-row="M6-6.20"]');
        const row622 = m6Card.querySelector('[data-req-row="M6-6.22"]');
        expect(row610?.textContent).toContain('Linked to PMOA assessment');
        expect(row610?.textContent).toContain('DrugCoreM6');
        expect(row619?.textContent).toContain('risk register');
        expect(row619?.textContent).toContain('1 risk item(s)');
        expect(row620?.textContent.toLowerCase()).toContain('conceptual / experimental');
        expect(row620?.textContent.toLowerCase()).toContain('not a validated');
        expect(row622?.textContent.toLowerCase()).toContain('conceptual / experimental');
        expect(row622?.textContent.toLowerCase()).toContain('not a validated');

        // Click step scrolls to row
        row610.scrollIntoView = vi.fn();
        m6Steps[9].click();
        expect(row610.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(row610.classList.contains('m0-row-highlight')).toBe(true);

        // Delete role permissions
        expect(document.querySelectorAll('[data-delete-ev="EVD-M6-013"]').length).toBeGreaterThanOrEqual(2);
        state.userRole = 'Quality Assurance Reviewer';
        renderModules();
        expect(document.querySelectorAll('[data-delete-ev="EVD-M6-013"]')).toHaveLength(0);
    });

    it('reuses shared delete and replace flow for M6 evidence items and updates overall + group metrics', async () => {
        resetState();
        mountModulesDom();
        state.userRole = 'Administrator';
        state.userId = '11111111-2222-3333-4444-555555555555';
        state.email = 'admin@pade.example';
        state.projectId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
        state.authMode = 'supabase';

        const rec = createEvidenceRecord({
            file: { name: 'benefit-risk-reassess.pdf', size: 2200 },
            moduleCode: 'M6',
            checklistItemKey: '6.19',
            evidenceCode: 'EVD-M6-019',
            documentTitle: 'Benefit–Risk Reassessment',
            status: 'Accepted',
            traceability: { criterion: 'C5', risk: 'R006', conclusion: 'Benefit–risk remains favorable' }
        });
        rec.filePath = `${state.userId}/${state.projectId}/M6/EVD-M6-019_benefit-risk-reassess.pdf`;
        state.evidenceItems.push(rec);

        expect(nextEvidenceVersion(rec.version)).toBe('2.0');
        expect(findEvidenceReferences(rec, state).some((r) => r.includes('R006'))).toBe(true);

        openEvidenceDeleteModal('EVD-M6-019');
        expect(document.getElementById('evDeleteModalMessage').textContent).toContain(
            'Benefit–Risk Reassessment (EVD-M6-019, v1.0)'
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
                details: expect.objectContaining({ moduleCode: 'M6', evidenceCode: 'EVD-M6-019' })
            })
        );

        const after = computeAllResults(state);
        expect(after.moduleSummary.byModule.M6.missingCount).toBe(25);
        expect(after.moduleSummary.byModule.M6.completenessPct).toBe(0);
        expect(after.moduleSummary.byModule.M6.groupSummary.every((g) => g.completenessPct === 0)).toBe(true);
        const twinOut = runTwinScenarios(state);
        expect(twinOut.scenarios[0].results.evidenceGapCount).toBeGreaterThanOrEqual(260);
    });
});
