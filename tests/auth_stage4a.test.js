import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSupabaseEnv } from '../src/js/supabaseClient.js';
import {
    applyAuthModalConfigState,
    canEditRoles,
    canEditWeights,
    isReadOnlyRole,
    mapAuthError,
    shouldShowOfflineMode,
    validateCredentials,
    validateRegistrationInputs
} from '../js/auth.js';

function loadAuthModalDom() {
    const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
    document.documentElement.innerHTML = html;
}

describe('Stage 4A — Supabase Auth Validation, Errors, Roles & Modal Rendering', () => {
    it('validates supabaseClient env check helper with missing, placeholder, and valid keys', () => {
        expect(checkSupabaseEnv({}).configured).toBe(false);
        expect(checkSupabaseEnv({ VITE_SUPABASE_URL: 'https://your-project-id.supabase.co', VITE_SUPABASE_ANON_KEY: 'abc' }).configured).toBe(false);
        expect(
            checkSupabaseEnv({
                VITE_SUPABASE_URL: 'https://abcdefg.supabase.co',
                VITE_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9_sample_anon_key'
            }).configured
        ).toBe(true);
        expect(
            checkSupabaseEnv({
                VITE_SUPABASE_URL: ' "https://abcdefg.supabase.co" ',
                VITE_SUPABASE_ANON_KEY: " 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9_sample_anon_key' "
            })
        ).toEqual({
            url: 'https://abcdefg.supabase.co',
            key: 'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9_sample_anon_key',
            configured: true
        });
    });

    it('validates email, min 8 char password, matching confirm password, and full name', () => {
        expect(validateCredentials('', '12345678').valid).toBe(false);
        expect(validateCredentials('not-an-email', '12345678').valid).toBe(false);
        expect(validateCredentials('user@example.com', '1234567').valid).toBe(false);
        expect(validateCredentials('user@example.com', '12345678').valid).toBe(true);

        expect(
            validateRegistrationInputs({
                fullName: '   ',
                email: 'user@example.com',
                password: 'password123',
                confirmPassword: 'password123'
            }).valid
        ).toBe(false);

        expect(
            validateRegistrationInputs({
                fullName: 'Atharva Joshi',
                email: 'user@example.com',
                password: 'password123',
                confirmPassword: 'differentpassword'
            }).valid
        ).toBe(false);

        expect(
            validateRegistrationInputs({
                fullName: 'Atharva Joshi',
                email: 'user@example.com',
                password: 'password123',
                confirmPassword: 'password123'
            }).valid
        ).toBe(true);
    });

    it('maps Supabase auth errors to human-readable messages without leaking raw error objects', () => {
        expect(mapAuthError({ message: 'Invalid login credentials' })).toEqual({
            message: 'Invalid email or password. Please check your credentials and try again.',
            showResend: false
        });
        expect(mapAuthError({ message: 'User already registered' }).message).toContain('already registered');
        expect(mapAuthError({ message: 'Email not confirmed' })).toEqual({
            message: 'Your email address is not yet verified. Please check your inbox or resend the verification email.',
            showResend: true
        });
        expect(mapAuthError({ message: 'Email rate limit exceeded', status: 429 }).message).toBe(
            'Too many emails sent, please wait a few minutes.'
        );
        expect(mapAuthError({ message: 'TypeError: Failed to fetch' }).message).toContain('Network error');
        expect(mapAuthError({ message: 'Weird internal Postgres error 99812' }).message).toBe(
            'An unexpected authentication error occurred. Please try again.'
        );
    });

    it('renders auth modal cleanly in UNCONFIGURED dev state (short hint, disabled auth buttons, demo visible)', () => {
        loadAuthModalDom();
        applyAuthModalConfigState({ configured: false, isDev: true, isProd: false });

        const notice = document.getElementById('authConfigNotice');
        expect(notice.classList.contains('hidden')).toBe(false);
        expect(notice.textContent).toContain('.env.local');

        expect(document.getElementById('loginSubmitBtn').disabled).toBe(true);
        expect(document.getElementById('registerSubmitBtn').disabled).toBe(true);
        expect(document.getElementById('resetSubmitBtn').disabled).toBe(true);
        expect(document.getElementById('authDisabledHint-signin').classList.contains('hidden')).toBe(false);

        const offline = document.getElementById('offlineModeSection');
        expect(offline.classList.contains('hidden')).toBe(false);
        expect(offline.textContent).toContain('Demo only: no authentication, data not saved to cloud');
    });

    it('renders auth modal cleanly in CONFIGURED state and hides demo mode completely in production builds', () => {
        loadAuthModalDom();
        applyAuthModalConfigState({ configured: true, isDev: false, isProd: true });

        const notice = document.getElementById('authConfigNotice');
        expect(notice.classList.contains('hidden')).toBe(true);
        expect(document.getElementById('loginSubmitBtn').disabled).toBe(false);
        expect(document.getElementById('registerSubmitBtn').disabled).toBe(false);
        expect(document.getElementById('resetSubmitBtn').disabled).toBe(false);
        expect(document.getElementById('authDisabledHint-signin').classList.contains('hidden')).toBe(true);
        expect(document.getElementById('offlineModeSection').classList.contains('hidden')).toBe(true);

        expect(shouldShowOfflineMode({ configured: true, isDev: true, isProd: false })).toBe(true);
        expect(shouldShowOfflineMode({ configured: false, isDev: false, isProd: true })).toBe(false);
        expect(shouldShowOfflineMode({ configured: true, isDev: false, isProd: true })).toBe(false);

        loadAuthModalDom();
        applyAuthModalConfigState({ configured: false, isDev: false, isProd: true });
        expect(document.getElementById('authConfigNotice').textContent).toContain('hosting Environment settings');
        expect(document.getElementById('authConfigNotice').textContent).not.toContain('.env.local');
        expect(document.getElementById('authDisabledHint-signin').textContent).toContain('hosting Environment variables');
    });

    it('enforces Administrator-only weight/role changes and Read-only restrictions', () => {
        expect(canEditWeights('Administrator')).toBe(true);
        expect(canEditWeights('Regulatory Affairs Researcher')).toBe(false);
        expect(canEditRoles('Administrator')).toBe(true);
        expect(canEditRoles('Regulatory Affairs Researcher')).toBe(false);
        expect(isReadOnlyRole('Read-only User')).toBe(true);
    });
});
