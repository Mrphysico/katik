/**
 * PADE Evidence Helper Module (Stage 1: File Validation & Formatting; Stage 3 expands metadata & SHA-256)
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

export function isValidPdfFile(file) {
    if (!file) return false;
    return file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf');
}

export function formatBytes(bytes) {
    if (!bytes || bytes === 0) return '0 B';
    const units = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(1024));
    return `${(bytes / Math.pow(1024, i)).toFixed(i === 0 ? 0 : 1)} ${units[i]}`;
}
