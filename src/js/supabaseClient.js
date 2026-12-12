/**
 * PADE Supabase Client Factory
 * Reads VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY from Vite env.
 * Never hard-codes keys or secrets.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { createClient } from '@supabase/supabase-js';

export function checkSupabaseEnv(env = import.meta.env) {
    const url = typeof env?.VITE_SUPABASE_URL === 'string' ? env.VITE_SUPABASE_URL.trim() : '';
    const key = typeof env?.VITE_SUPABASE_ANON_KEY === 'string' ? env.VITE_SUPABASE_ANON_KEY.trim() : '';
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
