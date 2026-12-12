import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
    LEGACY_M4_CHECKLIST_MAP,
    M4_CHECKLIST,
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

describe('Module M4 20-Item Grouped Nonclinical Checklist, Stepper, Links, Migration & Delete Flow', () => {
    it('defines exactly 20 unique IDs 4.1–4.20 across 4 groups (5/5/5/5) and updated M4 metadata', () => {
        expect(MODULE_INFO.M4.title).toBe('Integrated Nonclinical Documentation');
        expect(MODULE_INFO.M4.summary).toBe(
            'Pharmacology, pharmacokinetics, toxicology, device biocompatibility and performance, and nonclinical-to-clinical translation.'
        );
        expect(M4_CHECKLIST).toHaveLength(20);
        expect(MODULE_INFO.M4.checklist).toBe(M4_CHECKLIST);

        const ids = M4_CHECKLIST.map((item) => item.id);
        expect(new Set(ids).size).toBe(20);
        expect(ids).toEqual([
            '4.1', '4.2', '4.3', '4.4', '4.5',
            '4.6', '4.7', '4.8', '4.9', '4.10',
            '4.11', '4.12', '4.13', '4.14', '4.15',
            '4.16', '4.17', '4.18', '4.19', '4.20'
        ]);

        expect(M4_CHECKLIST.map((item) => item.title)).toEqual([
            'Nonclinical Development Strategy',
            'Mechanism of Action Studies',
            'Pharmacology Studies',
            'Pharmacokinetic Studies',
            'Biodistribution Studies',
            'Toxicokinetic Studies',
            'General Toxicology',
            'Local Tolerance',
            'Immunotoxicity/Immunogenicity',
            'Genotoxicity',
            'Reproductive/Developmental Toxicity',
            'Carcinogenicity',
            'Device Biocompatibility',
            'Implantation Studies',
            'Device Performance Studies',
            'Degradation Studies',
            'Degradation-Product Toxicology',
            'Interaction Toxicology',
            'Integrated Nonclinical Risk Assessment',
            'Nonclinical–Clinical Translation'
        ]);

        const countsByGroup = M4_CHECKLIST.reduce((acc, item) => {
            acc[item.group] = (acc[item.group] || 0) + 1;
            return acc;
        }, {});
        expect(countsByGroup).toEqual({
            'Strategy & Pharmacology': 5,
            Toxicology: 5,
            'Specialised Toxicity & Device': 5,
            'Degradation, Interaction & Translation': 5
        });
        expect(M4_CHECKLIST.every((item) => item.module === 'M4' && item.id === item.key && item.group)).toBe(true);
    });

    it('computes M4 overall and per-group completion % out of 20, missing IDs, and 260 total items', () => {
        const items = [
            // Group 1 (5 items): 2 Accepted -> 40%, 1 Uploaded
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.1', evidenceCode: 'EVD-M4-001', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.3', evidenceCode: 'EVD-M4-002', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.4', evidenceCode: 'EVD-M4-003', status: 'Uploaded' }),
            // Group 2 (5 items): 1 Accepted -> 20%, 1 Rejected
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.7', evidenceCode: 'EVD-M4-004', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.8', evidenceCode: 'EVD-M4-005', status: 'Rejected' }),
            // Group 3 (5 items): 1 Accepted -> 20%
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.13', evidenceCode: 'EVD-M4-006', status: 'Accepted' }),
            // Group 4 (5 items): 5 Accepted -> 100%
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.16', evidenceCode: 'EVD-M4-007', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.17', evidenceCode: 'EVD-M4-008', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.18', evidenceCode: 'EVD-M4-009', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.19', evidenceCode: 'EVD-M4-010', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M4', checklistItemKey: '4.20', evidenceCode: 'EVD-M4-011', status: 'Accepted' })
        ];

        const strictM4 = computeModuleChecklistStatus('M4', items);
        expect(strictM4.totalRequired).toBe(20);
        expect(strictM4.completedCount).toBe(9);
        expect(strictM4.pendingCount).toBe(1);
        expect(strictM4.rejectedCount).toBe(1);
        expect(strictM4.missingCount).toBe(9);
        expect(strictM4.completenessPct).toBeCloseTo((9 / 20) * 100, 5); // 45%
        expect(strictM4.missingKeys).toEqual(['4.2', '4.5', '4.6', '4.9', '4.10', '4.11', '4.12', '4.14', '4.15']);

        expect(strictM4.groupSummary).toHaveLength(4);
        expect(strictM4.groupSummary[0]).toMatchObject({
            group: 'Strategy & Pharmacology',
            totalRequired: 5,
            completedCount: 2,
            pendingCount: 1,
            completenessPct: 40
        });
        expect(strictM4.groupSummary[1]).toMatchObject({
            group: 'Toxicology',
            totalRequired: 5,
            completedCount: 1,
            rejectedCount: 1,
            completenessPct: 20
        });
        expect(strictM4.groupSummary[2]).toMatchObject({
            group: 'Specialised Toxicity & Device',
            totalRequired: 5,
            completedCount: 1,
            completenessPct: 20
        });
        expect(strictM4.groupSummary[3]).toMatchObject({
            group: 'Degradation, Interaction & Translation',
            totalRequired: 5,
            completedCount: 5,
            completenessPct: 100
        });

        const noReviewM4 = computeModuleChecklistStatus('M4', items, { requireReviewApproval: false });
        expect(noReviewM4.completedCount).toBe(10);
        expect(noReviewM4.groupSummary[0].completedCount).toBe(3);

        const summary = computeAllModuleMetrics(items);
        expect(summary.totalRequired).toBe(260); // 15 + 18 + 17 + 142 + 20 + 23 + 25
        expect(summary.totalCompleted).toBe(9);
    });

    it('migrates legacy M4-1 -> 4.3, M4-2 -> 4.7, M4-3 -> 4.13 idempotently and verifies SQL migration', () => {
        expect(LEGACY_M4_CHECKLIST_MAP).toEqual({
            'M4-1': '4.3',
            'M4-2': '4.7',
            'M4-3': '4.13'
        });

        const legacyRows = [
            { moduleCode: 'M4', checklistItemKey: 'M4-1', evidenceCode: 'EVD-M4-001' },
            { moduleCode: 'M4', checklistItemKey: 'M4-2', evidenceCode: 'EVD-M4-002' },
            { moduleCode: 'M4', checklistItemKey: 'M4-3', evidenceCode: 'EVD-M4-003' },
            { moduleCode: 'M4', checklistItemKey: 'M4-OLD', evidenceCode: 'EVD-M4-004' }
        ];

        const firstPass = migrateLegacyEvidenceItems(legacyRows);
        expect(firstPass[0].checklistItemKey).toBe('4.3');
        expect(firstPass[1].checklistItemKey).toBe('4.7');
        expect(firstPass[2].checklistItemKey).toBe('4.13');
        expect(firstPass[3].checklistItemKey).toBe('');
        expect(firstPass[3].legacyMigrationNote).toContain('Supplemental');

        const secondPass = migrateLegacyEvidenceItems(firstPass);
        expect(secondPass.map((x) => x.checklistItemKey)).toEqual(['4.3', '4.7', '4.13', '']);

        const sqlPath = resolve(process.cwd(), 'supabase', 'migrations', '007_m4_checklist_migration.sql');
        expect(existsSync(sqlPath)).toBe(true);
        const sql = readFileSync(sqlPath, 'utf8');
        expect(sql).toContain("WHEN 'M4-1' THEN '4.3'");
        expect(sql).toContain("WHEN 'M4-2' THEN '4.7'");
        expect(sql).toContain("WHEN 'M4-3' THEN '4.13'");
        expect(sql).not.toMatch(/DELETE\s+FROM\s+public\.evidence/i);
    });

    it('renders 4-group M4 stepper (5/5/5/5) & table sub-headings, risk-register link on 4.19, click-to-jump, and roles', () => {
        expect(canDeleteEvidence('Administrator')).toBe(true);
        expect(canDeleteEvidence('Regulatory Affairs Researcher')).toBe(true);
        expect(canDeleteEvidence('Scientific Reviewer')).toBe(false);
        expect(canDeleteEvidence('Quality Assurance Reviewer')).toBe(false);
        expect(canDeleteEvidence('Read-only User')).toBe(false);
        expect(canUploadOrReplaceEvidence('Scientific Reviewer')).toBe(false);

        resetState();
        mountModulesDom();
        state.risks.push({
            riskCode: 'R004',
            risk: 'Extractables toxicity hazard',
            linkedModule: 'M4',
            severity: 'High',
            probability: 'Low',
            mitigation: 'ISO 10993-18 chemical characterization',
            status: 'Open'
        });
        state.evidenceItems.push(
            createEvidenceRecord({
                file: { name: 'biocomp.pdf', size: 1024 },
                moduleCode: 'M4',
                checklistItemKey: '4.13',
                evidenceCode: 'EVD-M4-013',
                documentTitle: 'Device Biocompatibility',
                status: 'Accepted'
            })
        );

        state.userRole = 'Regulatory Affairs Researcher';
        renderModules();

        const m4Card = document.querySelector('[data-module-card="M4"]');
        expect(m4Card).not.toBeNull();
        const m4StepperWrap = m4Card.querySelector('[aria-label="M4 20-step grouped nonclinical documentation workflow"]');
        expect(m4StepperWrap).not.toBeNull();
        expect(m4StepperWrap.querySelectorAll('[data-stepper-group]')).toHaveLength(4);
        expect(m4Card.querySelectorAll('[data-group-heading]')).toHaveLength(4);
        expect(m4Card.querySelectorAll('[data-group-pill]')).toHaveLength(4);
        const m4Steps = m4Card.querySelectorAll('.m4-step-btn');
        expect(m4Steps).toHaveLength(20);

        // Status colors and arrows across 20 steps
        expect(document.querySelector('[data-jump-req="M4-4.13"]')?.classList.contains('status-completed')).toBe(true);
        expect(document.querySelector('[data-jump-req="M4-4.1"]')?.classList.contains('status-missing')).toBe(true);
        expect(m4Steps[0].querySelector('svg')).not.toBeNull();
        expect(m4Steps[19].querySelector('svg')).toBeNull();

        // Group sub-headings and link note on 4.19
        const row419 = document.querySelector('[data-req-row="M4-4.19"]');
        expect(row419?.textContent).toContain('Linked to risk register');
        expect(row419?.textContent).toContain('1 risk item(s)');

        // Click step scrolls to row
        row419.scrollIntoView = vi.fn();
        m4Steps[18].click();
        expect(row419.scrollIntoView).toHaveBeenCalledTimes(1);
        expect(row419.classList.contains('m0-row-highlight')).toBe(true);

        // Role permissions for Delete
        expect(document.querySelectorAll('[data-delete-ev="EVD-M4-013"]').length).toBeGreaterThanOrEqual(2);
        state.userRole = 'Read-only User';
        renderModules();
        expect(document.querySelectorAll('[data-delete-ev="EVD-M4-013"]')).toHaveLength(0);
    });

    it('reuses shared delete and replace flow for M4 evidence items and updates overall + group metrics', async () => {
        resetState();
        mountModulesDom();
        state.userRole = 'Administrator';
        state.userId = '11111111-2222-3333-4444-555555555555';
        state.email = 'admin@pade.example';
        state.projectId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
        state.authMode = 'supabase';

        const rec = createEvidenceRecord({
            file: { name: 'nonclinical-risk.pdf', size: 2200 },
            moduleCode: 'M4',
            checklistItemKey: '4.19',
            evidenceCode: 'EVD-M4-019',
            documentTitle: 'Integrated Nonclinical Risk Assessment',
            status: 'Accepted',
            traceability: { criterion: 'C5', risk: 'R004', conclusion: 'Margin of safety established' }
        });
        rec.filePath = `${state.userId}/${state.projectId}/M4/EVD-M4-019_nonclinical-risk.pdf`;
        state.evidenceItems.push(rec);

        expect(nextEvidenceVersion(rec.version)).toBe('2.0');
        expect(findEvidenceReferences(rec, state).some((r) => r.includes('R004'))).toBe(true);

        openEvidenceDeleteModal('EVD-M4-019');
        expect(document.getElementById('evDeleteModalMessage').textContent).toContain(
            'Integrated Nonclinical Risk Assessment (EVD-M4-019, v1.0)'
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
                details: expect.objectContaining({ moduleCode: 'M4', evidenceCode: 'EVD-M4-019' })
            })
        );

        const after = computeAllResults(state);
        expect(after.moduleSummary.byModule.M4.missingCount).toBe(20);
        expect(after.moduleSummary.byModule.M4.completenessPct).toBe(0);
        expect(after.moduleSummary.byModule.M4.groupSummary.every((g) => g.completenessPct === 0)).toBe(true);
        const twinOut = runTwinScenarios(state);
        expect(twinOut.scenarios[0].results.evidenceGapCount).toBeGreaterThanOrEqual(260);
    });
});
