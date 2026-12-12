/**
 * PADE Evidence Management Engine
 * Client-side SHA-256 hashing, 12-field evidence metadata, 9 classifications,
 * 7 lifecycle statuses, 5-way traceability, and search filtering.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import {
    CRITERIA,
    EVIDENCE_CLASSIFICATIONS,
    EVIDENCE_STATUSES,
    EVIDENCE_TYPES,
    LEGACY_CHECKLIST_MAPS,
    MODULE_INFO
} from './config.js';
import { resolveSubModuleFromKey } from './calculations.js';

export const MAX_EVIDENCE_PDF_BYTES = 10 * 1024 * 1024; // 10 MB maximum PDF upload

export function isValidPdfFile(file) {
    if (!file) return false;
    return file.type === 'application/pdf' || String(file.name || '').toLowerCase().endsWith('.pdf');
}

export function validatePdfUploadFile(file, maxBytes = MAX_EVIDENCE_PDF_BYTES) {
    if (!file) {
        return { valid: false, error: 'Please select a PDF file to upload.' };
    }
    if (!isValidPdfFile(file)) {
        return {
            valid: false,
            error: `Invalid file type for "${file.name || 'selected file'}". Only PDF files (.pdf) are accepted.`
        };
    }
    const size = Number(file.size || 0);
    if (size > maxBytes) {
        return {
            valid: false,
            error: `File "${file.name || 'document.pdf'}" is ${formatBytes(size)}, exceeding the ${formatBytes(maxBytes)} upload limit.`
        };
    }
    return { valid: true, error: '' };
}

export function nextEvidenceVersion(currentVersion) {
    const raw = String(currentVersion || '1.0').trim();
    const majorMatch = raw.match(/^(\d+)(?:\.\d+)?$/);
    if (majorMatch) {
        const nextMajor = Number(majorMatch[1]) + 1;
        return raw.includes('.') ? `${nextMajor}.0` : String(nextMajor);
    }
    return `${raw}-rev2`;
}

/**
 * Migrates legacy M0 (M0-1..M0-3), M1 (M1-1..M1-3), M2 (M2-1..M2-3),
 * M3 (M3-1..M3-4), M4 (M4-1..M4-3), M5 (M5-1..M5-3), and M6 (M6-1..M6-3)
 * checklist keys to updated IDs (and subModule for M3, or Supplemental '') safely.
 */
export function migrateLegacyEvidenceItems(evidenceItems = []) {
    return (evidenceItems || []).map((item) => {
        if (!item || !item.moduleCode) return item;
        if (!item.checklistItemKey) {
            return item.subModule ? { ...item, subModule: '' } : item;
        }
        const legacyMap = LEGACY_CHECKLIST_MAPS[item.moduleCode];
        const checklist = MODULE_INFO[item.moduleCode]?.checklist;
        if (!legacyMap || !checklist) return item;

        const validKeys = new Set(checklist.map((entry) => entry.key));
        const rawKey = String(item.checklistItemKey).trim();
        if (validKeys.has(rawKey)) {
            const subMod = resolveSubModuleFromKey(rawKey, item.moduleCode);
            return subMod && item.subModule !== subMod ? { ...item, subModule: subMod } : item;
        }

        if (Object.prototype.hasOwnProperty.call(legacyMap, rawKey)) {
            const mappedKey = legacyMap[rawKey];
            if (mappedKey) {
                const subMod = resolveSubModuleFromKey(mappedKey, item.moduleCode);
                return {
                    ...item,
                    checklistItemKey: mappedKey,
                    ...(subMod ? { subModule: subMod } : {}),
                    legacyMigratedFrom: item.legacyMigratedFrom || rawKey,
                    legacyMigrationNote: `Mapped legacy checklist ID ${rawKey} → ${mappedKey}`
                };
            }
            return {
                ...item,
                checklistItemKey: '',
                subModule: '',
                legacyMigratedFrom: item.legacyMigratedFrom || rawKey,
                legacyMigrationNote: `Moved legacy checklist ID ${rawKey} to Supplemental ${item.moduleCode}`
            };
        }
        return {
            ...item,
            checklistItemKey: '',
            subModule: '',
            legacyMigratedFrom: item.legacyMigratedFrom || rawKey,
            legacyMigrationNote: `Moved unmapped legacy checklist ID ${rawKey} to Supplemental ${item.moduleCode}`
        };
    });
}

export const migrateLegacyM0EvidenceItems = migrateLegacyEvidenceItems;

/**
 * Returns human-readable references if an evidence record is cited in C1–C5 scores,
 * Risk Register entries, or an assessment conclusion traceability link.
 */
export function findEvidenceReferences(evidenceItem, workspaceState) {
    if (!evidenceItem) return [];
    const refs = [];
    const fileLower = String(evidenceItem.fileName || '').trim().toLowerCase();
    const titleLower = String(evidenceItem.documentTitle || '').trim().toLowerCase();
    const codeLower = String(evidenceItem.evidenceCode || '').trim().toLowerCase();
    const refLower = String(evidenceItem.reference || '').trim().toLowerCase();

    if (evidenceItem.traceability?.criterion) {
        refs.push(`PMOA Criterion ${evidenceItem.traceability.criterion}`);
    }
    if (evidenceItem.traceability?.qualityAttribute) {
        refs.push(`Quality Attribute "${evidenceItem.traceability.qualityAttribute}"`);
    }
    if (evidenceItem.traceability?.risk) {
        refs.push(`Risk ${evidenceItem.traceability.risk}`);
    }
    if (evidenceItem.traceability?.conclusion) {
        refs.push(`Assessment Conclusion "${evidenceItem.traceability.conclusion}"`);
    }

    (workspaceState?.constituents || []).forEach((c, idx) => {
        const cLabel = c?.name?.trim() || `Constituent ${String.fromCharCode(65 + idx)}`;
        CRITERIA.forEach((cr) => {
            const entry = c?.criteriaData?.[cr.id];
            if (!entry) return;
            const sup = String(entry.supportingDoc || '').trim().toLowerCase();
            const rNo = String(entry.referenceNo || '').trim().toLowerCase();
            const matchDoc =
                (sup && ((fileLower && sup.includes(fileLower)) || (titleLower && sup.includes(titleLower)) || (codeLower && sup.includes(codeLower)))) ||
                (rNo && ((codeLower && rNo.includes(codeLower)) || (refLower && rNo === refLower)));
            if (matchDoc) {
                refs.push(`Score ${cLabel} ${cr.id}`);
            }
        });
    });

    (workspaceState?.risks || []).forEach((r) => {
        const riskText = `${r.riskCode || ''} ${r.risk || ''} ${r.description || ''}`.toLowerCase();
        if (
            (codeLower && riskText.includes(codeLower)) ||
            (evidenceItem.traceability?.risk && r.riskCode === evidenceItem.traceability.risk)
        ) {
            refs.push(`Risk Register ${r.riskCode || r.risk}`);
        }
    });

    return Array.from(new Set(refs));
}

export function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}

async function readFileAsArrayBuffer(file) {
    if (typeof file.arrayBuffer === 'function') {
        return file.arrayBuffer();
    }
    if (typeof FileReader !== 'undefined') {
        return new Promise((resolve, reject) => {
            const reader = new FileReader();
            reader.onload = () => resolve(reader.result);
            reader.onerror = () => reject(reader.error || new Error('Failed to read file.'));
            reader.readAsArrayBuffer(file);
        });
    }
    // Fallback for plain mock objects in Node/Vitest
    const text = String(file.content || file.name || '');
    return new TextEncoder().encode(text).buffer;
}

/**
 * Computes client-side SHA-256 hex digest of an uploaded PDF using Web Crypto API.
 */
export async function computeFileSha256(file) {
    if (!file) return '';
    const buffer = await readFileAsArrayBuffer(file);
    const cryptoApi = globalThis.crypto;
    if (!cryptoApi?.subtle) {
        throw new Error('Web Crypto API (crypto.subtle) is unavailable in this environment.');
    }
    const digest = await cryptoApi.subtle.digest('SHA-256', buffer);
    return Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
}

export function generateEvidenceCode(moduleCode, sequenceNumber) {
    const seq = String(sequenceNumber).padStart(3, '0');
    return `EVD-${moduleCode}-${seq}`;
}

export function getAllowedEvidenceStatusesForRole(role) {
    if (role === 'Administrator' || role === 'Scientific Reviewer' || role === 'Quality Assurance Reviewer') {
        return [...EVIDENCE_STATUSES];
    }
    if (role === 'Regulatory Affairs Researcher') {
        return ['Not uploaded', 'Uploaded', 'Under review', 'Superseded'];
    }
    return [];
}

export function createEvidenceRecord({
    file = null,
    moduleCode,
    subModule = '',
    checklistItemKey = '',
    evidenceCode,
    documentTitle = '',
    documentType = EVIDENCE_TYPES[0],
    classification = EVIDENCE_CLASSIFICATIONS[0],
    version = '1.0',
    documentDate = '',
    source = '',
    author = '',
    reviewer = '',
    status = null,
    fileHashSha256 = '',
    reference = '',
    storageBucket = 'evidence',
    traceability = {}
}) {
    const hasFile = Boolean(file);
    const resolvedStatus = status || (hasFile ? 'Uploaded' : 'Not uploaded');
    const resolvedDate = documentDate || new Date().toISOString().slice(0, 10);

    const resolvedSubModule = subModule || resolveSubModuleFromKey(checklistItemKey, moduleCode);

    return {
        evidenceCode,
        moduleCode,
        subModule: resolvedSubModule,
        checklistItemKey,
        documentTitle: documentTitle || (file ? file.name.replace(/\.pdf$/i, '') : 'Untitled Evidence'),
        documentType,
        classification,
        version: version || '1.0',
        documentDate: resolvedDate,
        source: source || 'Internal Regulatory Submission Dossier',
        author: author || 'Regulatory Affairs Researcher',
        reviewer: reviewer || 'Pending Assignment',
        status: resolvedStatus,
        fileHashSha256: fileHashSha256 || (hasFile ? '' : 'N/A — No file uploaded'),
        reference: reference || '',
        storageBucket: storageBucket || 'evidence',
        fileName: file?.name || '',
        fileSize: file?.size || 0,
        filePath: null,
        localFile: file || null,
        traceability: {
            module: moduleCode,
            subModule: resolvedSubModule,
            criterion: traceability.criterion || '',
            qualityAttribute: traceability.qualityAttribute || '',
            risk: traceability.risk || '',
            conclusion: traceability.conclusion || ''
        },
        updatedAt: new Date().toISOString()
    };
}

export function validateEvidenceMetadata(record) {
    const errors = [];
    if (!record?.evidenceCode?.trim()) errors.push('Evidence ID is mandatory.');
    if (!record?.documentTitle?.trim()) errors.push('Document title is mandatory.');
    if (!record?.documentType) errors.push('Document type is mandatory.');
    if (!record?.moduleCode) errors.push('Target PA-ITD module is mandatory.');
    if (!record?.classification) errors.push('Evidence classification is mandatory.');
    if (!record?.version?.trim()) errors.push('Document version is mandatory.');
    if (!EVIDENCE_STATUSES.includes(record?.status)) errors.push('Valid evidence status is required.');
    return { valid: errors.length === 0, errors };
}

export function filterEvidenceItems(evidenceItems, query) {
    const q = String(query || '').trim().toLowerCase();
    if (!q) return evidenceItems || [];

    return (evidenceItems || []).filter((item) => {
        const haystack = [
            item.evidenceCode,
            item.documentTitle,
            item.documentType,
            item.moduleCode,
            item.checklistItemKey,
            item.classification,
            item.status,
            item.reference,
            item.author,
            item.reviewer,
            item.fileName,
            item.fileHashSha256,
            item.traceability?.criterion,
            item.traceability?.qualityAttribute,
            item.traceability?.risk,
            item.traceability?.conclusion
        ]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();

        return haystack.includes(q);
    });
}
