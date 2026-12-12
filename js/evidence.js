/**
 * PADE Evidence Management Engine
 * Client-side SHA-256 hashing, 12-field evidence metadata, 9 classifications,
 * 7 lifecycle statuses, 5-way traceability, and search filtering.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import {
    EVIDENCE_CLASSIFICATIONS,
    EVIDENCE_STATUSES,
    EVIDENCE_TYPES
} from './config.js';

export function isValidPdfFile(file) {
    if (!file) return false;
    return file.type === 'application/pdf' || String(file.name || '').toLowerCase().endsWith('.pdf');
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

    return {
        evidenceCode,
        moduleCode,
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
