/**
 * PADE Storage Abstraction (Stage 1: In-Memory Snapshot; Stage 4: Supabase Postgres & Storage)
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

export function hasSupabaseConfig() {
    const url = import.meta.env?.VITE_SUPABASE_URL;
    const key = import.meta.env?.VITE_SUPABASE_ANON_KEY;
    return Boolean(url && key && !url.includes('your-project-id'));
}

export function getStorageStatus() {
    if (hasSupabaseConfig()) {
        return 'Supabase environment detected (sync activates in Stage 4).';
    }
    return 'Local session mode (Stage 4 connects Supabase Postgres & Storage).';
}
