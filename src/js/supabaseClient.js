/**
 * PADE Supabase Client Factory
 * Reads VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from Vite env.
 * Never hard-codes keys or secrets.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { createClient } from '@supabase/supabase-js';

function stripSurroundingQuotes(value) {
    if (typeof value !== 'string') return '';
    const trimmed = value.trim();
    if (
        trimmed.length >= 2 &&
        ((trimmed.startsWith('"') && trimmed.endsWith('"')) ||
            (trimmed.startsWith("'") && trimmed.endsWith("'")))
    ) {
        return trimmed.slice(1, -1).trim();
    }
    return trimmed;
}

export function checkSupabaseEnv(env) {
    const rawUrl =
        env !== undefined
            ? env?.VITE_SUPABASE_URL
            : import.meta.env
              ? import.meta.env.VITE_SUPABASE_URL
              : '';
    const rawKey =
        env !== undefined
            ? env?.VITE_SUPABASE_ANON_KEY
            : import.meta.env
              ? import.meta.env.VITE_SUPABASE_ANON_KEY
              : '';
    const url = stripSurroundingQuotes(rawUrl);
    const key = stripSurroundingQuotes(rawKey);
    const isValidUrl = /^https?:\/\/.+/.test(url) && !url.includes('your-project-id');
    const isValidKey = key.length > 10 && !key.includes('your-supabase-anon');
    return {
        url,
        key,
        configured: isValidUrl && isValidKey
    };
}

const envCheck = checkSupabaseEnv();

export const isSupabaseConfigured = envCheck.configured;

export const supabase = isSupabaseConfigured
    ? createClient(envCheck.url, envCheck.key, {
          auth: {
              persistSession: true,
              autoRefreshToken: true,
              detectSessionInUrl: true
          }
      })
    : null;
