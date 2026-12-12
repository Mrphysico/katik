import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it, vi } from 'vitest';
import {
    LEGACY_M3_CHECKLIST_MAP,
    M3_CHECKLIST,
    M3_SUBMODULES,
    MODULE_INFO
} from '../js/config.js';
import {
    computeAllModuleMetrics,
    computeAllResults,
    computeModuleChecklistStatus,
    getM3ApplicabilitySuggestions,
    resolveSubModuleFromKey,
    runTwinScenarios
} from '../js/calculations.js';
import { canDeleteEvidence, canReviewAssessments, canUploadOrReplaceEvidence } from '../js/auth.js';
import {
    createEvidenceRecord,
    findEvidenceReferences,
    migrateLegacyEvidenceItems,
    nextEvidenceVersion
} from '../js/evidence.js';
import { createInitialModulesState, resetState, state } from '../js/state.js';
import { deleteEvidenceFromCloudOrLocal } from '../js/storage.js';
import {
    applyM3ItemApplicability,
    applyM3SubModuleApplicability,
    exportModuleReport,
    openEvidenceDeleteModal,
    renderModules,
    setOpenM3SubModules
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
        <div id="moduleExportModal" class="modal-overlay hidden">
            <h2 id="moduleExportTitle"></h2>
            <div id="moduleExportBody"></div>
            <button id="downloadModuleJsonBtn"></button>
        </div>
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

describe('Module M3 8 Sub-Modules (3A–3H), 142 Items, Applicability, Lazy Rendering & Delete Flow', () => {
    it('defines exactly 142 unique IDs across 3A–3H with exact counts 16/18/21/15/20/15/18/19 and zero duplicates', () => {
        expect(MODULE_INFO.M3.title).toBe('Integrated Quality, Manufacturing & Interaction');
        expect(MODULE_INFO.M3.summary).toBe(
            'Constituent specifications, CPPs, CQAs, iCQAs and interaction evidence.'
        );
        expect(M3_SUBMODULES.map((s) => s.code)).toEqual(['3A', '3B', '3C', '3D', '3E', '3F', '3G', '3H']);
        expect(M3_CHECKLIST).toHaveLength(142);
        expect(MODULE_INFO.M3.checklist).toBe(M3_CHECKLIST);

        const ids = M3_CHECKLIST.map((item) => item.id);
        expect(new Set(ids).size).toBe(142);

        const countsBySubModule = M3_CHECKLIST.reduce((acc, item) => {
            acc[item.subModule] = (acc[item.subModule] || 0) + 1;
            return acc;
        }, {});
        expect(countsBySubModule).toEqual({
            '3A': 16,
            '3B': 18,
            '3C': 21,
            '3D': 15,
            '3E': 20,
            '3F': 15,
            '3G': 18,
            '3H': 19
        });

        expect(M3_CHECKLIST.find((i) => i.id === '3H.1')?.title).toBe('Risk Management Strategy');
        expect(M3_CHECKLIST.find((i) => i.id === '3F.14')?.title).toBe('CQA–PMOA Relationship');
        expect(M3_CHECKLIST.find((i) => i.id === '3H.14')?.title).toBe('Benefit–Risk Assessment');
        expect(M3_CHECKLIST.find((i) => i.id === '3H.19')?.title).toBe('Integrated Risk Traceability');
        expect(
            M3_CHECKLIST.every(
                (item) =>
                    item.module === 'M3' &&
                    item.id === item.key &&
                    /^3[A-H]\.\d+$/.test(item.id) &&
                    item.subModule === item.id.split('.')[0]
            )
        ).toBe(true);
    });

    it('computes per-sub-module and overall M3 completion excluding N/A items from the denominator (total 260 baseline)', () => {
        const modulesState = createInitialModulesState();
        const items = [
            // 2 Accepted in 3A (out of 16), 1 Uploaded, 1 Rejected
            createEvidenceRecord({ moduleCode: 'M3', checklistItemKey: '3A.1', evidenceCode: 'EVD-M3-001', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M3', checklistItemKey: '3A.2', evidenceCode: 'EVD-M3-002', status: 'Accepted' }),
            createEvidenceRecord({ moduleCode: 'M3', checklistItemKey: '3A.3', evidenceCode: 'EVD-M3-003', status: 'Uploaded' }),
            createEvidenceRecord({ moduleCode: 'M3', checklistItemKey: '3A.4', evidenceCode: 'EVD-M3-004', status: 'Rejected' }),
            // 1 Accepted in 3F
            createEvidenceRecord({ moduleCode: 'M3', checklistItemKey: '3F.14', evidenceCode: 'EVD-M3-005', status: 'Accepted' })
        ];
        expect(items[0].subModule).toBe('3A');
        expect(items[4].subModule).toBe('3F');

        const fullM3 = computeModuleChecklistStatus('M3', items, { moduleState: modulesState.M3 });
        expect(fullM3.totalCatalogCount).toBe(142);
        expect(fullM3.totalRequired).toBe(142);
        expect(fullM3.completedCount).toBe(3);
        expect(fullM3.completenessPct).toBeCloseTo((3 / 142) * 100, 5);
        expect(fullM3.subModuleSummary).toHaveLength(8);
        expect(fullM3.subModuleSummary[0]).toMatchObject({
            code: '3A',
            applicableCount: 16,
            completedCount: 2,
            pendingCount: 1,
            rejectedCount: 1,
            missingCount: 12,
            completenessPct: 12.5
        });

        const baseAll = computeAllModuleMetrics(items, modulesState);
        expect(baseAll.totalRequired).toBe(260); // 15 + 18 + 17 + 142 + 20 + 23 + 25

        // Mark entire sub-module 3B (18 items) Not applicable and 1 individual item (3C.13) Not applicable
        modulesState.M3.subModules['3B'].notApplicable = true;
        modulesState.M3.subModules['3B'].naJustification = 'Drug–device product has no biological constituent.';
        modulesState.M3.itemApplicability['3C.13'] = {
            notApplicable: true,
            justification: 'Mechanical auto-injector has no electrical/software components.'
        };

        const naM3 = computeModuleChecklistStatus('M3', items, { moduleState: modulesState.M3 });
        expect(naM3.totalCatalogCount).toBe(142);
        expect(naM3.notApplicableCount).toBe(19); // 18 (3B) + 1 (3C.13)
        expect(naM3.totalRequired).toBe(123); // 142 - 19
        expect(naM3.completedCount).toBe(3);
        expect(naM3.completenessPct).toBeCloseTo((3 / 123) * 100, 5);

        const sub3B = naM3.subModuleSummary.find((s) => s.code === '3B');
        const sub3C = naM3.subModuleSummary.find((s) => s.code === '3C');
        expect(sub3B).toMatchObject({
            notApplicable: true,
            applicableCount: 0,
            notApplicableCount: 18,
            missingCount: 0
        });
        expect(sub3C).toMatchObject({
            notApplicable: false,
            applicableCount: 20,
            notApplicableCount: 1,
            missingCount: 20
        });

        const noReviewM3 = computeModuleChecklistStatus('M3', items, {
            requireReviewApproval: false,
            moduleState: modulesState.M3
        });
        expect(noReviewM3.completedCount).toBe(4); // 3 Accepted + 1 Uploaded (3A.3)

        const allWithNa = computeAllModuleMetrics(items, modulesState);
        expect(allWithNa.totalRequired).toBe(241); // 260 - 19
        expect(allWithNa.totalNotApplicable).toBe(19);
    });

    it('provides advisory constituent-type N/A suggestions without automatically hiding or excluding anything', () => {
        const s = createInitialModulesState();
        const constituents = [
            { type: 'Drug', name: 'SmallMolX' },
            { type: 'Medical device', name: 'InjectorPen' }
        ];
        const sugg = getM3ApplicabilitySuggestions(constituents);
        expect(sugg.hasTypedConstituents).toBe(true);
        expect(sugg.bySubModule['3A'].suggestedNotApplicable).toBe(false);
        expect(sugg.bySubModule['3B'].suggestedNotApplicable).toBe(true);
        expect(sugg.bySubModule['3C'].suggestedNotApplicable).toBe(false);

        // Suggesting 3B does NOT automatically mark 3B N/A or shrink the denominator
        const m3 = computeModuleChecklistStatus('M3', [], { moduleState: s.M3 });
        expect(m3.totalRequired).toBe(142);
        expect(m3.notApplicableCount).toBe(0);
    });

    it('migrates legacy M3-1..M3-4 keys to 3F.3 / 3D.1 / 3E.2 / 3G.16 with subModule and verifies SQL migration', () => {
        expect(LEGACY_M3_CHECKLIST_MAP).toEqual({
            'M3-1': '3F.3',
            'M3-2': '3D.1',
            'M3-3': '3E.2',
            'M3-4': '3G.16'
        });
        expect(resolveSubModuleFromKey('3F.3', 'M3')).toBe('3F');

        const legacyRows = [
            { moduleCode: 'M3', checklistItemKey: 'M3-1', evidenceCode: 'EVD-M3-001' },
            { moduleCode: 'M3', checklistItemKey: 'M3-2', evidenceCode: 'EVD-M3-002' },
            { moduleCode: 'M3', checklistItemKey: 'M3-3', evidenceCode: 'EVD-M3-003' },
            { moduleCode: 'M3', checklistItemKey: 'M3-4', evidenceCode: 'EVD-M3-004' },
            { moduleCode: 'M3', checklistItemKey: 'M3-OTHER', evidenceCode: 'EVD-M3-005' }
        ];

        const firstPass = migrateLegacyEvidenceItems(legacyRows);
        expect(firstPass.map((r) => [r.checklistItemKey, r.subModule])).toEqual([
            ['3F.3', '3F'],
            ['3D.1', '3D'],
            ['3E.2', '3E'],
            ['3G.16', '3G'],
            ['', '']
        ]);
        expect(firstPass[4].legacyMigrationNote).toContain('Supplemental');

        const secondPass = migrateLegacyEvidenceItems(firstPass);
        expect(secondPass.map((r) => [r.checklistItemKey, r.subModule])).toEqual([
            ['3F.3', '3F'],
            ['3D.1', '3D'],
            ['3E.2', '3E'],
            ['3G.16', '3G'],
            ['', '']
        ]);

        const sqlPath = resolve(process.cwd(), 'supabase', 'migrations', '010_m3_checklist_migration.sql');
        expect(existsSync(sqlPath)).toBe(true);
        const sql = readFileSync(sqlPath, 'utf8');
        expect(sql).toContain('ADD COLUMN IF NOT EXISTS sub_module text');
        expect(sql).toContain("WHEN 'M3-1' THEN '3F.3'");
        expect(sql).toContain("WHEN 'M3-2' THEN '3D.1'");
        expect(sql).toContain("WHEN 'M3-3' THEN '3E.2'");
        expect(sql).toContain("WHEN 'M3-4' THEN '3G.16'");
        expect(sql).not.toMatch(/DELETE\s+FROM\s+public\.evidence/i);
    });

    it('renders M3 lazily by sub-module, enforces Reviewer/Admin applicability + justification, links 3F.14/3H.14/3H.19 & exports sections', async () => {
        resetState();
        mountModulesDom();
        setOpenM3SubModules(['3A']);

        state.constituents[0].type = 'Drug';
        state.constituents[0].name = 'DrugM3';
        state.constituents[0].criteriaData.C1.score = 5;
        state.constituents[0].criteriaData.C2.score = 4;
        state.constituents[0].criteriaData.C3.score = 4;
        state.constituents[0].criteriaData.C4.score = 4;
        state.constituents[0].criteriaData.C5.score = 3;
        state.constituents[1].type = 'Medical device';
        state.constituents[1].name = 'DeviceM3';
        state.risks.push({
            riskCode: 'R003',
            risk: 'CQA drift risk',
            linkedModule: 'M3',
            severity: 'High',
            probability: 'Low',
            mitigation: 'In-process CQA statistical check',
            status: 'Open'
        });

        state.userRole = 'Scientific Reviewer';
        renderModules();

        const m3Card = document.querySelector('[data-module-card="M3"]');
        expect(m3Card).not.toBeNull();
        expect(m3Card.querySelectorAll('[data-submod-card]')).toHaveLength(8);
        expect(m3Card.querySelectorAll('.m3-summary-chip')).toHaveLength(8);
        // Advisory constituent suggestion visible for 3B, yet 3B remains visible
        expect(m3Card.querySelector('[data-m3-advisory]')?.textContent).toContain('3B');

        // Lazy rendering: only 3A body (16 rows & 16 stepper buttons) rendered initially
        expect(m3Card.querySelectorAll('[data-submod-body]')).toHaveLength(1);
        expect(m3Card.querySelectorAll('.m3-step-btn')).toHaveLength(16);

        // Click step scrolls to row
        const row3a16 = m3Card.querySelector('[data-req-row="M3-3A.16"]');
        row3a16.scrollIntoView = vi.fn();
        m3Card.querySelectorAll('.m3-step-btn')[15].click();
        expect(row3a16.scrollIntoView).toHaveBeenCalledTimes(1);

        // Open 3F and 3H lazily and check links 3F.14, 3H.14, 3H.19
        m3Card.querySelector('[data-toggle-submod="3F"]').click();
        document.querySelector('[data-module-card="M3"] [data-toggle-submod="3H"]').click();
        const refreshedM3 = document.querySelector('[data-module-card="M3"]');
        expect(refreshedM3.querySelectorAll('[data-submod-body]')).toHaveLength(3); // 3A, 3F, 3H
        expect(refreshedM3.querySelector('[data-req-row="M3-3F.14"]')?.textContent).toContain('Linked to PMOA assessment');
        expect(refreshedM3.querySelector('[data-req-row="M3-3H.14"]')?.textContent).toContain('risk register');
        expect(refreshedM3.querySelector('[data-req-row="M3-3H.19"]')?.textContent).toContain('risk register');

        // Applicability permissions & required written justification check
        state.userRole = 'Regulatory Affairs Researcher';
        expect(canReviewAssessments(state.userRole)).toBe(false);
        const deniedRes = await applyM3SubModuleApplicability('3B', { notApplicable: true, justification: 'Valid reason' });
        expect(deniedRes.ok).toBe(false);

        state.userRole = 'Scientific Reviewer';
        const blankJustRes = await applyM3SubModuleApplicability('3B', { notApplicable: true, justification: '   ' });
        expect(blankJustRes.ok).toBe(false);

        const okSubNa = await applyM3SubModuleApplicability('3B', {
            notApplicable: true,
            justification: 'No biological component present in drug-device combination product.'
        });
        expect(okSubNa.ok).toBe(true);
        expect(state.modules.M3.subModules['3B'].notApplicable).toBe(true);

        const okItemNa = await applyM3ItemApplicability('3C.13', {
            notApplicable: true,
            justification: 'Mechanical injector has no electrical components.'
        });
        expect(okItemNa.ok).toBe(true);

        // Export module report includes dedicated per-sub-module sections 3A-3H
        exportModuleReport('M3');
        const exportHtml = document.getElementById('moduleExportBody').textContent;
        ['3A — Drug Component', '3B — Biologic Component', '3H — Integrated Risk Management'].forEach((heading) => {
            expect(exportHtml).toContain(heading);
        });
        expect(exportHtml).toContain('Not Applicable');
    });

    it('reuses shared delete and replace flow for M3 evidence items and recalculates sub-module + overall M3 completion', async () => {
        resetState();
        mountModulesDom();
        setOpenM3SubModules(['3A']);
        state.userRole = 'Regulatory Affairs Researcher';
        state.userId = '11111111-2222-3333-4444-555555555555';
        state.email = 'researcher@pade.example';
        state.projectId = 'aaaaaaaa-bbbb-cccc-dddd-eeeeeeeeeeee';
        state.authMode = 'supabase';

        const rec = createEvidenceRecord({
            file: { name: 'api-spec.pdf', size: 2200 },
            moduleCode: 'M3',
            checklistItemKey: '3A.1',
            evidenceCode: 'EVD-M3-03A',
            documentTitle: 'Drug Substance Description',
            status: 'Accepted',
            traceability: { criterion: 'C3', qualityAttribute: 'Assay', risk: 'R003', conclusion: 'API spec verified' }
        });
        expect(rec.subModule).toBe('3A');
        rec.filePath = `${state.userId}/${state.projectId}/M3/EVD-M3-03A_api-spec.pdf`;
        state.evidenceItems.push(rec);

        expect(canDeleteEvidence('Administrator')).toBe(true);
        expect(canDeleteEvidence('Regulatory Affairs Researcher')).toBe(true);
        expect(canDeleteEvidence('Scientific Reviewer')).toBe(false);
        expect(canDeleteEvidence('Read-only User')).toBe(false);
        expect(canUploadOrReplaceEvidence('Scientific Reviewer')).toBe(false);

        renderModules();
        expect(document.querySelectorAll('[data-delete-ev="EVD-M3-03A"]').length).toBeGreaterThanOrEqual(2);
        expect(findEvidenceReferences(rec, state).some((r) => r.includes('C3'))).toBe(true);
        expect(nextEvidenceVersion(rec.version)).toBe('2.0');

        openEvidenceDeleteModal('EVD-M3-03A');
        expect(document.getElementById('evDeleteModalMessage').textContent).toContain(
            'Drug Substance Description (EVD-M3-03A, v1.0)'
        );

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
                details: expect.objectContaining({ moduleCode: 'M3', evidenceCode: 'EVD-M3-03A' })
            })
        );

        const after = computeAllResults(state);
        expect(after.moduleSummary.byModule.M3.missingCount).toBe(142);
        expect(after.moduleSummary.byModule.M3.subModuleSummary[0].missingCount).toBe(16);
        expect(after.moduleSummary.byModule.M3.completenessPct).toBe(0);
        const twinOut = runTwinScenarios(state);
        expect(twinOut.scenarios[0].results.evidenceGapCount).toBeGreaterThanOrEqual(260);
    });
});
