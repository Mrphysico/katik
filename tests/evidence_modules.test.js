import { createHash } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import {
    EVIDENCE_CLASSIFICATIONS,
    EVIDENCE_STATUSES,
    MODULE_INFO
} from '../js/config.js';
import {
    computeAllModuleMetrics,
    computeModuleChecklistStatus
} from '../js/calculations.js';
import {
    computeFileSha256,
    createEvidenceRecord,
    filterEvidenceItems,
    generateEvidenceCode,
    getAllowedEvidenceStatusesForRole,
    validateEvidenceMetadata
} from '../js/evidence.js';
import { state, resetState } from '../js/state.js';
import {
    exportModuleReport,
    openEvidenceEditor,
    openPdfPreview,
    renderModules,
    saveEvidenceEditor
} from '../js/modules.js';

describe('Stage 3 — PA-ITD M0–M6 Modules & Evidence Management Engine', () => {
    it('defines all 7 M0–M6 modules per spec with required checklists and evidence taxonomies', () => {
        expect(Object.keys(MODULE_INFO)).toEqual(['M0', 'M1', 'M2', 'M3', 'M4', 'M5', 'M6']);
        expect(MODULE_INFO.M0.title).toBe('Regulatory Intelligence & Product Characterization');
        expect(MODULE_INFO.M3.title).toBe('Integrated Quality, Manufacturing & Interaction');
        expect(MODULE_INFO.M6.title).toBe('Lifecycle Regulatory Intelligence & Postmarket Management');

        Object.values(MODULE_INFO).forEach((m) => {
            expect(m.summary.length).toBeGreaterThan(10);
            expect(m.checklist.length).toBeGreaterThanOrEqual(3);
        });

        expect(EVIDENCE_CLASSIFICATIONS).toHaveLength(9);
        expect(EVIDENCE_STATUSES).toEqual([
            'Not uploaded',
            'Uploaded',
            'Under review',
            'Accepted',
            'Rejected',
            'Requires revision',
            'Superseded'
        ]);
    });

    it('computes module completion ONLY from Accepted checklist items and tracks pending/rejected/missing separately', () => {
        // M3 has 4 required checklist items: M3-1, M3-2, M3-3, M3-4
        const evidenceItems = [
            createEvidenceRecord({
                file: { name: 'cqa.pdf', size: 100 },
                moduleCode: 'M3',
                checklistItemKey: 'M3-1',
                evidenceCode: 'EVD-M3-001',
                status: 'Accepted'
            }),
            createEvidenceRecord({
                file: { name: 'compat.pdf', size: 100 },
                moduleCode: 'M3',
                checklistItemKey: 'M3-2',
                evidenceCode: 'EVD-M3-002',
                status: 'Under review'
            }),
            createEvidenceRecord({
                file: { name: 'cpp.pdf', size: 100 },
                moduleCode: 'M3',
                checklistItemKey: 'M3-3',
                evidenceCode: 'EVD-M3-003',
                status: 'Rejected'
            }),
            // Old superseded file in M3-1 must NOT double-count or inflate
            createEvidenceRecord({
                file: { name: 'old_cqa.pdf', size: 100 },
                moduleCode: 'M3',
                checklistItemKey: 'M3-1',
                evidenceCode: 'EVD-M3-000',
                status: 'Superseded'
            }),
            // Supplemental file without checklist key must NOT inflate checklist completion %
            createEvidenceRecord({
                file: { name: 'extra.pdf', size: 100 },
                moduleCode: 'M3',
                checklistItemKey: '',
                evidenceCode: 'EVD-M3-004',
                status: 'Accepted'
            })
        ];

        const m3 = computeModuleChecklistStatus('M3', evidenceItems);
        expect(m3.totalRequired).toBe(4);
        expect(m3.completedCount).toBe(1);
        expect(m3.pendingCount).toBe(1);
        expect(m3.rejectedCount).toBe(1);
        expect(m3.missingCount).toBe(1); // M3-4
        expect(m3.supplementalCount).toBe(1);
        expect(m3.completenessPct).toBeCloseTo(25, 5); // 1/4 Accepted = 25%
        expect(m3.submissionPct).toBeCloseTo(50, 5); // (1 Accepted + 1 Pending)/4 = 50%

        const summary = computeAllModuleMetrics(evidenceItems);
        expect(summary.totalRequired).toBe(122);
        expect(summary.totalCompleted).toBe(1);
        expect(summary.overallCompletenessPct).toBeCloseTo((1 / 122) * 100, 5);
    });

    it('computes client-side SHA-256 hash matching Node crypto digest and supports metadata search & validation', async () => {
        const bytes = new TextEncoder().encode('%PDF-1.4 PADE Sample Regulatory Evidence');
        const mockFile = {
            name: 'sample.pdf',
            size: bytes.byteLength,
            type: 'application/pdf',
            async arrayBuffer() {
                return bytes.buffer;
            }
        };

        const clientHash = await computeFileSha256(mockFile);
        const expectedHash = createHash('sha256').update(bytes).digest('hex');
        expect(clientHash).toBe(expectedHash);
        expect(clientHash).toHaveLength(64);

        const rec = createEvidenceRecord({
            file: mockFile,
            moduleCode: 'M4',
            checklistItemKey: '4.3',
            evidenceCode: generateEvidenceCode('M4', 1),
            classification: 'Nonclinical evidence',
            fileHashSha256: clientHash,
            reference: 'STUDY-PK-2026',
            traceability: {
                criterion: 'C1',
                qualityAttribute: 'Bioavailability',
                risk: 'R001',
                conclusion: 'Supports primary MOA'
            }
        });

        expect(validateEvidenceMetadata(rec).valid).toBe(true);
        expect(filterEvidenceItems([rec], 'Bioavailability')).toHaveLength(1);
        expect(filterEvidenceItems([rec], clientHash.slice(0, 12))).toHaveLength(1);
        expect(filterEvidenceItems([rec], 'nonexistent-query')).toHaveLength(0);

        expect(getAllowedEvidenceStatusesForRole('Regulatory Affairs Researcher')).not.toContain('Accepted');
        expect(getAllowedEvidenceStatusesForRole('Scientific Reviewer')).toContain('Accepted');
    });

    it('renders M0–M6 modules, opens PDF preview & metadata editor, saves traceability, and exports module report', async () => {
        resetState();
        document.body.innerHTML = `
            <div id="storageModeBanner"></div>
            <div id="evidenceNotifications"></div>
            <div id="modulesAlert" class="hidden"></div>
            <div id="moduleCoverage"></div><span id="moduleCoverageBar"></span>
            <div id="evidenceCoverage"></div><span id="evidenceCoverageBar"></span>
            <div id="docReadiness"></div><span id="docReadinessBar"></span>
            <div id="pmoaEvidence"></div><span id="pmoaEvidenceBar"></span>
            <div id="moduleSummaryCounts"></div>
            <table><tbody id="evidenceRegistryBody"></tbody></table>
            <div id="moduleUploads"></div>

            <div id="pdfPreviewModal" class="hidden">
                <h2 id="pdfPreviewTitle"></h2><p id="pdfPreviewMeta"></p>
                <iframe id="pdfPreviewFrame"></iframe><div id="pdfPreviewFallback" class="hidden"></div>
                <button id="closePdfPreview"></button>
            </div>
            <div id="evidenceEditorModal" class="hidden">
                <div id="editEvError" class="hidden"></div>
                <input id="editEvId"><input id="editEvTitle"><select id="editEvDocType"></select>
                <select id="editEvModule"></select><select id="editEvClassification"></select>
                <select id="editEvStatus"></select><input id="editEvVersion"><input id="editEvDate">
                <input id="editEvSource"><input id="editEvAuthor"><input id="editEvReviewer">
                <input id="editEvReference"><input id="editEvHash"><input id="editEvFileInput" type="file">
                <select id="editEvCriterion"></select><input id="editEvQualityAttr">
                <input id="editEvRisk"><input id="editEvConclusion">
            </div>
            <div id="moduleExportModal" class="hidden">
                <h2 id="moduleExportTitle"></h2><div id="moduleExportBody"></div>
                <button id="downloadModuleJsonBtn"></button>
            </div>
        `;

        state.userRole = 'Scientific Reviewer';
        state.evidenceItems.push(
            createEvidenceRecord({
                file: null,
                moduleCode: 'M0',
                checklistItemKey: '0.1',
                evidenceCode: 'EVD-M0-001',
                documentTitle: 'Product Identification',
                status: 'Uploaded',
                fileHashSha256: 'abc123hash'
            })
        );

        renderModules();
        expect(document.querySelectorAll('.module-card-full')).toHaveLength(7);

        openEvidenceEditor('EVD-M0-001');
        document.getElementById('editEvStatus').value = 'Accepted';
        document.getElementById('editEvQualityAttr').value = 'Delivered Dose';
        document.getElementById('editEvRisk').value = 'R002';
        await saveEvidenceEditor();

        expect(state.evidenceItems[0].status).toBe('Accepted');
        expect(state.evidenceItems[0].traceability.risk).toBe('R002');
        expect(document.getElementById('moduleCoverage').textContent).toBe('1%'); // 1/122 = 0.82% -> 1%

        await openPdfPreview('EVD-M0-001');
        expect(document.getElementById('pdfPreviewModal').classList.contains('hidden')).toBe(false);

        exportModuleReport('M0');
        expect(document.getElementById('moduleExportBody').textContent).toContain('EVD-M0-001');
        expect(document.getElementById('moduleExportBody').textContent).toContain('© 2026 Atharva Joshi');
    });
});
