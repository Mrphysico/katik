/**
 * PADE Authentication, RBAC & Session Inactivity Timeout Controller
 * Real Supabase Auth (registration, email verification, resend, login,
 * password reset, persistent sessions, profiles role enforcement) with clean
 * unconfigured developer mode fallback.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import {
    SESSION_TIMEOUT_MS,
    SESSION_WARNING_MS,
    USER_ROLES
} from './config.js';
import { resetState, state } from './state.js';
import { isSupabaseConfigured, supabase } from '../src/js/supabaseClient.js';
import { $, hide, setText, show } from './ui.js';

export function canEditProjectData(role) {
    return role === 'Administrator' || role === 'Regulatory Affairs Researcher';
}

export function canUploadOrReplaceEvidence(role) {
    return role === 'Administrator' || role === 'Regulatory Affairs Researcher';
}

export function canDeleteEvidence(role) {
    return role === 'Administrator' || role === 'Regulatory Affairs Researcher';
}

export function canEditWeights(role) {
    return role === 'Administrator';
}

export function canEditRoles(role) {
    return role === 'Administrator';
}

export function canApproveWeights(role) {
    return role === 'Administrator' || role === 'Quality Assurance Reviewer';
}

export function canReviewAssessments(role) {
    return (
        role === 'Administrator' ||
        role === 'Scientific Reviewer' ||
        role === 'Quality Assurance Reviewer'
    );
}

export function isReadOnlyRole(role) {
    return role === 'Read-only User';
}

export function validateCredentials(email, password) {
    if (!email) {
        return { valid: false, message: 'Please enter your email address.', fieldId: 'loginEmail' };
    }
    if (!/^\S+@\S+\.\S+$/.test(email)) {
        return { valid: false, message: 'Please enter a valid email address.', fieldId: 'loginEmail' };
    }
    if (!password) {
        return { valid: false, message: 'Please enter your password.', fieldId: 'loginPassword' };
    }
    if (password.length < 8) {
        return { valid: false, message: 'Password must be at least 8 characters long.', fieldId: 'loginPassword' };
    }
    return { valid: true, message: '', fieldId: null };
}

export function validateRegistrationInputs({ fullName, email, password, confirmPassword }) {
    if (!fullName?.trim()) {
        return { valid: false, message: 'Full name is required.', fieldId: 'regFullName' };
    }
    const base = validateCredentials(email, password);
    if (!base.valid) {
        return {
            valid: false,
            message: base.message,
            fieldId: base.fieldId === 'loginEmail' ? 'regEmail' : 'regPassword'
        };
    }
    if (password !== confirmPassword) {
        return { valid: false, message: 'Passwords do not match.', fieldId: 'regConfirmPassword' };
    }
    return { valid: true, message: '', fieldId: null };
}

/**
 * Translates Supabase Auth / Fetch errors into clear, human-readable messages.
 * Never returns raw error objects.
 */
export function mapAuthError(err) {
    const raw = String(err?.message || err?.error_description || '').toLowerCase();
    const status = Number(err?.status || 0);

    if (
        status === 429 ||
        raw.includes('rate limit') ||
        raw.includes('over_email_send_rate_limit') ||
        raw.includes('too many requests')
    ) {
        return { message: 'Too many emails sent, please wait a few minutes.', showResend: false };
    }
    if (raw.includes('email not confirmed') || raw.includes('not verified')) {
        return {
            message: 'Your email address is not yet verified. Please check your inbox or resend the verification email.',
            showResend: true
        };
    }
    if (
        raw.includes('invalid login credentials') ||
        raw.includes('invalid_credentials') ||
        raw.includes('invalid email or password')
    ) {
        return { message: 'Invalid email or password. Please check your credentials and try again.', showResend: false };
    }
    if (raw.includes('already registered') || raw.includes('already exists') || raw.includes('user_already_exists')) {
        return {
            message: 'An account with this email address is already registered. Try signing in or resetting your password.',
            showResend: false
        };
    }
    if (raw.includes('failed to fetch') || raw.includes('networkerror') || raw.includes('network') || raw.includes('load failed')) {
        return {
            message: 'Network error: unable to reach the authentication service. Please check your connection and try again.',
            showResend: false
        };
    }
    if (raw.includes('password should be at least') || raw.includes('weak_password')) {
        return { message: 'Password must be at least 8 characters long.', showResend: false };
    }
    return {
        message: 'An unexpected authentication error occurred. Please try again.',
        showResend: false
    };
}

export function shouldShowOfflineMode({ configured, isDev, isProd }) {
    if (isProd) return false;
    return !configured || Boolean(isDev);
}

/**
 * Configures the Auth modal UI cleanly based on whether Supabase keys are present
 * and whether the app is running in development or production mode.
 */
export function applyAuthModalConfigState({
    configured = isSupabaseConfigured,
    isDev = Boolean(import.meta.env?.DEV),
    isProd = Boolean(import.meta.env?.PROD)
} = {}) {
    const notice = $('authConfigNotice');
    const offlineSection = $('offlineModeSection');

    if (notice) {
        if (configured) {
            notice.textContent = '';
            notice.classList.add('hidden');
        } else {
            notice.textContent = isProd
                ? 'Deployment configuration required: set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in your hosting Environment settings, then rebuild and redeploy.'
                : 'Developer hint: add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to .env.local and restart npm run dev.';
            notice.classList.remove('hidden');
        }
    }

    const disabledReason = configured
        ? ''
        : isProd
          ? 'Disabled until VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY are set in hosting Environment variables and redeployed.'
          : 'Disabled until Supabase keys are configured in .env.local.';

    ['loginSubmitBtn', 'registerSubmitBtn', 'resetSubmitBtn'].forEach((btnId) => {
        const btn = $(btnId);
        if (btn) {
            btn.disabled = !configured;
            btn.title = disabledReason;
        }
    });

    ['signin', 'register', 'reset'].forEach((mode) => {
        const hint = $(`authDisabledHint-${mode}`);
        if (hint) {
            hint.textContent = disabledReason;
            hint.classList.toggle('hidden', configured);
        }
    });

    if (offlineSection) {
        const showDemo = shouldShowOfflineMode({ configured, isDev, isProd });
        offlineSection.classList.toggle('hidden', !showDemo);
    }
}

let warnTimer = null;
let expireTimer = null;
let activityListenersBound = false;

export function stopSessionTimeoutMonitor() {
    if (warnTimer) {
        clearTimeout(warnTimer);
        warnTimer = null;
    }
    if (expireTimer) {
        clearTimeout(expireTimer);
        expireTimer = null;
    }
}

export function startSessionTimeoutMonitor({
    onWarn,
    onTimeout,
    warningMs = SESSION_WARNING_MS,
    timeoutMs = SESSION_TIMEOUT_MS
}) {
    const resetTimers = () => {
        if (!state.inWorkspace) return;
        stopSessionTimeoutMonitor();
        warnTimer = setTimeout(() => {
            onWarn?.();
        }, warningMs);
        expireTimer = setTimeout(() => {
            onTimeout?.();
        }, timeoutMs);
    };

    if (!activityListenersBound && typeof document !== 'undefined') {
        ['pointerdown', 'keydown', 'scroll'].forEach((evt) => {
            document.addEventListener(evt, resetTimers, { passive: true });
        });
        activityListenersBound = true;
    }
    resetTimers();
}

export async function fetchUserProfile(client, user) {
    if (!client || !user) return null;
    const { data, error } = await client
        .from('profiles')
        .select('id, email, full_name, role')
        .eq('id', user.id)
        .maybeSingle();

    if (error || !data) {
        return {
            id: user.id,
            email: user.email,
            fullName: user.user_metadata?.full_name || user.email,
            roleLabel: 'Regulatory Affairs Researcher'
        };
    }

    const validRole = USER_ROLES.includes(data.role)
        ? data.role
        : 'Regulatory Affairs Researcher';

    return {
        id: data.id,
        email: data.email || user.email,
        fullName: data.full_name || user.email,
        roleLabel: validRole
    };
}

export async function signOutSession({ onSignedOut } = {}) {
    stopSessionTimeoutMonitor();
    if (supabase) {
        try {
            await supabase.auth.signOut();
        } catch {
            // Proceed cleanly with local state reset
        }
    }
    resetState();
    onSignedOut?.();
}

function detectVerificationRedirect() {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    return (
        hash.includes('type=signup') ||
        hash.includes('type=email') ||
        search.includes('type=signup') ||
        search.includes('verified=true') ||
        search.includes('code=')
    );
}

function detectRecoveryRedirect() {
    const hash = window.location.hash || '';
    const search = window.location.search || '';
    return hash.includes('type=recovery') || search.includes('type=recovery');
}

export function initAuthHandlers({ onAuthenticated, onSignedOut, onSessionRestored }) {
    applyAuthModalConfigState();

    let lastUnverifiedEmail = '';
    let pendingVerificationPopup = detectVerificationRedirect();

    const switchAuthTab = (mode) => {
        ['signin', 'register', 'reset'].forEach((m) => {
            $(`authPanel-${m}`)?.classList.toggle('hidden', m !== mode);
            const tabBtn = $(`authTab-${m}`);
            if (tabBtn) {
                tabBtn.classList.toggle('active', m === mode);
                tabBtn.setAttribute('aria-selected', m === mode ? 'true' : 'false');
            }
        });
        $('loginError')?.classList.add('hidden');
        $('loginInfo')?.classList.add('hidden');
        $('resendVerifWrap')?.classList.add('hidden');
    };

    ['signin', 'register', 'reset'].forEach((m) => {
        $(`authTab-${m}`)?.addEventListener('click', () => switchAuthTab(m));
    });

    const showErr = (msg, fieldId = null, allowResend = false) => {
        setText('loginError', msg);
        $('loginError')?.classList.remove('hidden');
        $('loginInfo')?.classList.add('hidden');
        $('resendVerifWrap')?.classList.toggle('hidden', !allowResend);
        if (fieldId) $(fieldId)?.focus();
    };

    const showInfo = (msg) => {
        setText('loginInfo', msg);
        $('loginInfo')?.classList.remove('hidden');
        $('loginError')?.classList.add('hidden');
        $('resendVerifWrap')?.classList.add('hidden');
    };

    $('closeLogin')?.addEventListener('click', () => {
        $('loginError')?.classList.add('hidden');
        $('loginInfo')?.classList.add('hidden');
        $('resendVerifWrap')?.classList.add('hidden');
        hide('loginModal');
    });

    // 1. SIGN IN
    $('loginSubmitBtn')?.addEventListener('click', async () => {
        if (!supabase || !isSupabaseConfigured) return;
        const email = ($('loginEmail')?.value || '').trim();
        const password = $('loginPassword')?.value || '';
        const check = validateCredentials(email, password);
        if (!check.valid) {
            showErr(check.message, check.fieldId);
            return;
        }

        const btn = $('loginSubmitBtn');
        if (btn) btn.disabled = true;
        try {
            const { data, error } = await supabase.auth.signInWithPassword({ email, password });
            if ($('loginPassword')) $('loginPassword').value = '';

            if (error) {
                const mapped = mapAuthError(error);
                if (mapped.showResend) lastUnverifiedEmail = email;
                showErr(mapped.message, null, mapped.showResend);
                return;
            }
            if (!data?.user?.email_confirmed_at) {
                lastUnverifiedEmail = email;
                await supabase.auth.signOut();
                showErr(
                    'Please verify your email address before signing in.',
                    null,
                    true
                );
                return;
            }

            const profile = await fetchUserProfile(supabase, data.user);
            state.userId = profile.id;
            state.email = profile.email;
            state.userRole = profile.roleLabel;
            state.authMode = 'supabase';
            hide('loginModal');
            onAuthenticated();
        } catch (err) {
            const mapped = mapAuthError(err);
            showErr(mapped.message, null, mapped.showResend);
        } finally {
            if (btn) btn.disabled = !isSupabaseConfigured;
        }
    });

    // 2. RESEND VERIFICATION EMAIL
    $('resendVerifBtn')?.addEventListener('click', async () => {
        if (!supabase || !isSupabaseConfigured) return;
        const email = lastUnverifiedEmail || ($('loginEmail')?.value || '').trim();
        if (!email) {
            showErr('Enter your email address first to resend verification.', 'loginEmail');
            return;
        }
        const btn = $('resendVerifBtn');
        if (btn) btn.disabled = true;
        try {
            const { error } = await supabase.auth.resend({
                type: 'signup',
                email,
                options: { emailRedirectTo: window.location.origin }
            });
            if (error) {
                const mapped = mapAuthError(error);
                showErr(mapped.message);
                return;
            }
            showInfo('Verification email sent. Check your email to verify your account.');
        } catch (err) {
            showErr(mapAuthError(err).message);
        } finally {
            if (btn) btn.disabled = false;
        }
    });

    // 3. REGISTER (Genuine Email Verification — NEVER shows verification-success popup here)
    $('registerSubmitBtn')?.addEventListener('click', async () => {
        if (!supabase || !isSupabaseConfigured) return;
        const fullName = ($('regFullName')?.value || '').trim();
        const email = ($('regEmail')?.value || '').trim();
        const password = $('regPassword')?.value || '';
        const confirmPassword = $('regConfirmPassword')?.value || '';

        const check = validateRegistrationInputs({ fullName, email, password, confirmPassword });
        if (!check.valid) {
            showErr(check.message, check.fieldId);
            return;
        }

        const btn = $('registerSubmitBtn');
        if (btn) btn.disabled = true;
        try {
            const { data, error } = await supabase.auth.signUp({
                email,
                password,
                options: {
                    data: { full_name: fullName },
                    emailRedirectTo: window.location.origin
                }
            });
            if ($('regPassword')) $('regPassword').value = '';
            if ($('regConfirmPassword')) $('regConfirmPassword').value = '';

            if (error) {
                showErr(mapAuthError(error).message);
                return;
            }
            // Supabase returns empty identities array when email is already registered under Confirm Email=ON
            if (data?.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
                showErr('An account with this email address is already registered. Try signing in or resetting your password.');
                return;
            }

            lastUnverifiedEmail = email;
            showInfo('Check your email to verify your account.');
        } catch (err) {
            showErr(mapAuthError(err).message);
        } finally {
            if (btn) btn.disabled = !isSupabaseConfigured;
        }
    });

    // 4. PASSWORD RESET REQUEST
    $('resetSubmitBtn')?.addEventListener('click', async () => {
        if (!supabase || !isSupabaseConfigured) return;
        const email = ($('resetEmail')?.value || '').trim();
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
            showErr('Please enter a valid account email address.', 'resetEmail');
            return;
        }

        const btn = $('resetSubmitBtn');
        if (btn) btn.disabled = true;
        try {
            const { error } = await supabase.auth.resetPasswordForEmail(email, {
                redirectTo: window.location.origin
            });
            if (error) {
                showErr(mapAuthError(error).message);
                return;
            }
            showInfo(`Check your email for a password reset link sent to ${email}.`);
        } catch (err) {
            showErr(mapAuthError(err).message);
        } finally {
            if (btn) btn.disabled = !isSupabaseConfigured;
        }
    });

    // 5. UPDATE PASSWORD AFTER RECOVERY EVENT
    $('saveNewPasswordBtn')?.addEventListener('click', async () => {
        if (!supabase) return;
        const newPassword = $('recoveryNewPassword')?.value || '';
        const confirm = $('recoveryConfirmPassword')?.value || '';
        if (newPassword.length < 8) {
            setText('recoveryError', 'New password must be at least 8 characters long.');
            $('recoveryError')?.classList.remove('hidden');
            return;
        }
        if (newPassword !== confirm) {
            setText('recoveryError', 'Passwords do not match.');
            $('recoveryError')?.classList.remove('hidden');
            return;
        }
        try {
            const { error } = await supabase.auth.updateUser({ password: newPassword });
            if ($('recoveryNewPassword')) $('recoveryNewPassword').value = '';
            if ($('recoveryConfirmPassword')) $('recoveryConfirmPassword').value = '';
            if (error) {
                setText('recoveryError', mapAuthError(error).message);
                $('recoveryError')?.classList.remove('hidden');
                return;
            }
            hide('passwordRecoveryModal');
            show('loginModal');
            switchAuthTab('signin');
            showInfo('Password updated successfully. You may now sign in.');
        } catch (err) {
            setText('recoveryError', mapAuthError(err).message);
            $('recoveryError')?.classList.remove('hidden');
        }
    });

    // 6. DEMO / OFFLINE EVALUATION MODE (DEV / UNCONFIGURED ONLY)
    $('offlineModeBtn')?.addEventListener('click', () => {
        if (!shouldShowOfflineMode({
            configured: isSupabaseConfigured,
            isDev: Boolean(import.meta.env?.DEV),
            isProd: Boolean(import.meta.env?.PROD)
        })) {
            return;
        }
        const selectedRole = $('offlineRoleSelect')?.value || 'Regulatory Affairs Researcher';
        state.userId = 'DEMO-LOCAL';
        state.email = 'demo@local.pade';
        state.userRole = selectedRole;
        state.authMode = 'offline';
        hide('loginModal');
        onAuthenticated();
    });

    // 7. VERIFICATION SUCCESS MODAL CONTINUE (Shown ONLY after real email link verification)
    $('continueAfterVerification')?.addEventListener('click', () => {
        hide('verificationSuccessModal');
        hide('loginModal');
        onAuthenticated();
    });

    // 8. SIGN OUT BUTTON
    $('signOutBtn')?.addEventListener('click', () => signOutSession({ onSignedOut }));

    // 9. PERSISTENT SESSION RESTORE & AUTH STATE LISTENER
    if (supabase && isSupabaseConfigured) {
        const wasRecoveryRedirect = detectRecoveryRedirect();

        supabase.auth.getSession().then(async ({ data }) => {
            const session = data?.session;
            if (wasRecoveryRedirect) {
                show('passwordRecoveryModal');
                return;
            }
            if (session?.user && session.user.email_confirmed_at) {
                const profile = await fetchUserProfile(supabase, session.user);
                state.userId = profile.id;
                state.email = profile.email;
                state.userRole = profile.roleLabel;
                state.authMode = 'supabase';
                if (pendingVerificationPopup) {
                    pendingVerificationPopup = false;
                    window.history.replaceState({}, '', '/');
                    show('verificationSuccessModal');
                } else {
                    onSessionRestored?.();
                }
            }
        });

        supabase.auth.onAuthStateChange(async (event, session) => {
            if (event === 'PASSWORD_RECOVERY') {
                show('passwordRecoveryModal');
            } else if (event === 'SIGNED_OUT') {
                stopSessionTimeoutMonitor();
            } else if (event === 'SIGNED_IN' && session?.user?.email_confirmed_at) {
                const profile = await fetchUserProfile(supabase, session.user);
                state.userId = profile.id;
                state.email = profile.email;
                state.userRole = profile.roleLabel;
                state.authMode = 'supabase';
                if (pendingVerificationPopup) {
                    pendingVerificationPopup = false;
                    window.history.replaceState({}, '', '/');
                    show('verificationSuccessModal');
                }
            }
        });
    }
}
