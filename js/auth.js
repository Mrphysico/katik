/**
 * PADE Authentication, RBAC & Session Inactivity Timeout Controller
 * Integrates genuine Supabase Auth (registration, email verification, login,
 * password reset, persistent sessions, Postgres role lookup) without storing
 * passwords or secrets in localStorage or JS variables.
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import {
    ROLE_DB_TO_LABEL,
    SESSION_TIMEOUT_MS,
    SESSION_WARNING_MS
} from './config.js';
import { resetState, state } from './state.js';
import { getSupabaseClient, hasSupabaseConfig } from './storage.js';
import { $, hide, setText, show } from './ui.js';

export function canEditProjectData(role) {
    return role === 'Administrator' || role === 'Regulatory Affairs Researcher';
}

export function canEditWeights(role) {
    return role === 'Administrator' || role === 'Regulatory Affairs Researcher';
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
        .select('id, email, full_name, role, organization')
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

    return {
        id: data.id,
        email: data.email || user.email,
        fullName: data.full_name || user.email,
        roleLabel: ROLE_DB_TO_LABEL[data.role] || 'Regulatory Affairs Researcher'
    };
}

export async function signOutSession({ onSignedOut } = {}) {
    stopSessionTimeoutMonitor();
    const client = getSupabaseClient();
    if (client) {
        try {
            await client.auth.signOut();
        } catch {
            // Proceed cleanly with local state reset even if network sign-out fails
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
    const authConfigured = hasSupabaseConfig();
    const offlineBtn = $('offlineModeBtn');
    const authConfigNotice = $('authConfigNotice');

    if (authConfigNotice) {
        authConfigNotice.textContent = authConfigured
            ? 'Supabase Authentication active: registration requires email verification before login.'
            : 'Supabase .env keys are not configured in this environment. Configure VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY for live email verification & cloud persistence, or use Offline Evaluation Mode below.';
    }
    if (offlineBtn) {
        offlineBtn.classList.toggle('hidden', authConfigured);
    }

    // Tab switching inside auth modal (signin | register | reset)
    const switchAuthTab = (mode) => {
        ['signin', 'register', 'reset'].forEach((m) => {
            $(`authPanel-${m}`)?.classList.toggle('hidden', m !== mode);
            $(`authTab-${m}`)?.classList.toggle('active', m === mode);
        });
        $('loginError')?.classList.add('hidden');
        $('loginInfo')?.classList.add('hidden');
    };

    ['signin', 'register', 'reset'].forEach((m) => {
        $(`authTab-${m}`)?.addEventListener('click', () => switchAuthTab(m));
    });

    const showErr = (msg, fieldId = null) => {
        setText('loginError', msg);
        $('loginError')?.classList.remove('hidden');
        $('loginInfo')?.classList.add('hidden');
        if (fieldId) $(fieldId)?.focus();
    };

    const showInfo = (msg) => {
        setText('loginInfo', msg);
        $('loginInfo')?.classList.remove('hidden');
        $('loginError')?.classList.add('hidden');
    };

    $('closeLogin')?.addEventListener('click', () => {
        $('loginError')?.classList.add('hidden');
        $('loginInfo')?.classList.add('hidden');
        hide('loginModal');
    });

    // 1. SIGN IN
    $('loginSubmitBtn')?.addEventListener('click', async () => {
        const email = ($('loginEmail')?.value || '').trim();
        const password = $('loginPassword')?.value || '';
        const check = validateCredentials(email, password);
        if (!check.valid) {
            showErr(check.message, check.fieldId);
            return;
        }

        const client = getSupabaseClient();
        if (!client) {
            showErr('Supabase is not configured. Add VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY in .env or use Offline Evaluation Mode.');
            return;
        }

        const btn = $('loginSubmitBtn');
        if (btn) btn.disabled = true;
        try {
            const { data, error } = await client.auth.signInWithPassword({ email, password });
            if ($('loginPassword')) $('loginPassword').value = '';
            if (error) {
                showErr(error.message);
                return;
            }
            if (!data?.user?.email_confirmed_at) {
                await client.auth.signOut();
                showErr('Your email address has not been verified yet. Please click the verification link in your inbox.');
                return;
            }

            const profile = await fetchUserProfile(client, data.user);
            state.userId = profile.id;
            state.email = profile.email;
            state.userRole = profile.roleLabel;
            state.authMode = 'supabase';
            hide('loginModal');
            onAuthenticated();
        } catch (err) {
            showErr(err?.message || 'Unable to sign in right now.');
        } finally {
            if (btn) btn.disabled = false;
        }
    });

    // 2. REGISTER (Genuine Email Verification — NEVER auto-verifies)
    $('registerSubmitBtn')?.addEventListener('click', async () => {
        const fullName = ($('regFullName')?.value || '').trim();
        const email = ($('regEmail')?.value || '').trim();
        const password = $('regPassword')?.value || '';
        const confirmPassword = $('regConfirmPassword')?.value || '';

        const check = validateRegistrationInputs({ fullName, email, password, confirmPassword });
        if (!check.valid) {
            showErr(check.message, check.fieldId);
            return;
        }

        const client = getSupabaseClient();
        if (!client) {
            showErr('Supabase is not configured. Configure .env keys to enable account registration.');
            return;
        }

        const btn = $('registerSubmitBtn');
        if (btn) btn.disabled = true;
        try {
            const { data, error } = await client.auth.signUp({
                email,
                password,
                options: {
                    data: { full_name: fullName },
                    emailRedirectTo: `${window.location.origin}/?verified=true`
                }
            });
            if ($('regPassword')) $('regPassword').value = '';
            if ($('regConfirmPassword')) $('regConfirmPassword').value = '';

            if (error) {
                showErr(error.message);
                return;
            }

            if (data?.user && !data.user.email_confirmed_at) {
                showInfo(
                    `Verification email sent to ${email}. Open the verification link in your email before signing in.`
                );
            } else {
                showInfo(`Account registered for ${email}. You may now sign in.`);
            }
        } catch (err) {
            showErr(err?.message || 'Registration failed.');
        } finally {
            if (btn) btn.disabled = false;
        }
    });

    // 3. PASSWORD RESET REQUEST
    $('resetSubmitBtn')?.addEventListener('click', async () => {
        const email = ($('resetEmail')?.value || '').trim();
        if (!email || !/^\S+@\S+\.\S+$/.test(email)) {
            showErr('Please enter a valid account email address.', 'resetEmail');
            return;
        }
        const client = getSupabaseClient();
        if (!client) {
            showErr('Supabase is not configured. Configure .env keys to enable password reset.');
            return;
        }
        try {
            const { error } = await client.auth.resetPasswordForEmail(email, {
                redirectTo: `${window.location.origin}/?type=recovery`
            });
            if (error) {
                showErr(error.message);
                return;
            }
            showInfo(`Password reset link sent to ${email}. Follow the email instructions to set a new password.`);
        } catch (err) {
            showErr(err?.message || 'Failed to initiate password reset.');
        }
    });

    // 4. PASSWORD UPDATE AFTER RECOVERY REDIRECT
    $('saveNewPasswordBtn')?.addEventListener('click', async () => {
        const newPassword = $('recoveryNewPassword')?.value || '';
        const confirm = $('recoveryConfirmPassword')?.value || '';
        if (newPassword.length < 8) {
            setText('recoveryError', 'New password must be at least 8 characters.');
            $('recoveryError')?.classList.remove('hidden');
            return;
        }
        if (newPassword !== confirm) {
            setText('recoveryError', 'Passwords do not match.');
            $('recoveryError')?.classList.remove('hidden');
            return;
        }
        const client = getSupabaseClient();
        if (!client) return;
        const { error } = await client.auth.updateUser({ password: newPassword });
        if ($('recoveryNewPassword')) $('recoveryNewPassword').value = '';
        if ($('recoveryConfirmPassword')) $('recoveryConfirmPassword').value = '';
        if (error) {
            setText('recoveryError', error.message);
            $('recoveryError')?.classList.remove('hidden');
            return;
        }
        hide('passwordRecoveryModal');
        show('loginModal');
        showInfo('Password updated successfully. Sign in with your new password.');
    });

    // 5. OFFLINE EVALUATION MODE (Explicitly separated from real auth)
    offlineBtn?.addEventListener('click', () => {
        const selectedRole = $('offlineRoleSelect')?.value || 'Regulatory Affairs Researcher';
        state.userId = 'LOCAL-PREVIEW';
        state.email = 'offline-preview@local.pade';
        state.userRole = selectedRole;
        state.authMode = 'offline';
        hide('loginModal');
        onAuthenticated();
    });

    // 6. VERIFICATION SUCCESS MODAL CONTINUE (Shown ONLY after real email verification)
    $('continueAfterVerification')?.addEventListener('click', () => {
        hide('verificationSuccessModal');
        hide('loginModal');
        onAuthenticated();
    });

    // 7. SIGN OUT BUTTON
    $('signOutBtn')?.addEventListener('click', () => signOutSession({ onSignedOut }));

    // 8. PERSISTENT SESSION RESTORE & AUTH STATE LISTENER
    const client = getSupabaseClient();
    if (client) {
        const wasVerificationRedirect = detectVerificationRedirect();
        const wasRecoveryRedirect = detectRecoveryRedirect();

        client.auth.getSession().then(async ({ data }) => {
            const session = data?.session;
            if (wasRecoveryRedirect) {
                show('passwordRecoveryModal');
                return;
            }
            if (session?.user && session.user.email_confirmed_at) {
                const profile = await fetchUserProfile(client, session.user);
                state.userId = profile.id;
                state.email = profile.email;
                state.userRole = profile.roleLabel;
                state.authMode = 'supabase';
                if (wasVerificationRedirect) {
                    window.history.replaceState({}, '', '/');
                    show('verificationSuccessModal');
                } else {
                    onSessionRestored?.();
                }
            }
        });

        client.auth.onAuthStateChange(async (event, session) => {
            if (event === 'PASSWORD_RECOVERY') {
                show('passwordRecoveryModal');
            } else if (event === 'SIGNED_OUT') {
                stopSessionTimeoutMonitor();
            } else if (event === 'SIGNED_IN' && session?.user?.email_confirmed_at) {
                const profile = await fetchUserProfile(client, session.user);
                state.userId = profile.id;
                state.email = profile.email;
                state.userRole = profile.roleLabel;
                state.authMode = 'supabase';
            }
        });
    }
}
