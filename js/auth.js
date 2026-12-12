/**
 * PADE Authentication & Role Capability Helpers
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { state } from './state.js';
import { $, hide, show, setText } from './ui.js';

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
    return { valid: true, message: '', fieldId: null };
}

export function initAuthHandlers({ onAuthenticated }) {
    const loginSubmitBtn = $('loginSubmitBtn');
    const continueBtn = $('continueAfterVerification');
    const closeLoginBtn = $('closeLogin');
    const loginError = $('loginError');

    const clearLoginError = () => {
        if (loginError) {
            loginError.textContent = '';
            loginError.classList.add('hidden');
        }
    };

    const showLoginError = (msg, fieldId) => {
        if (loginError) {
            loginError.textContent = msg;
            loginError.classList.remove('hidden');
        }
        if (fieldId) {
            $(fieldId)?.focus();
        }
    };

    if (closeLoginBtn) {
        closeLoginBtn.addEventListener('click', () => {
            clearLoginError();
            hide('loginModal');
        });
    }

    if (loginSubmitBtn) {
        loginSubmitBtn.addEventListener('click', () => {
            const email = ($('loginEmail')?.value || '').trim();
            const password = ($('loginPassword')?.value || '').trim();
            const role = $('loginRole')?.value || 'Regulatory Affairs Researcher';
            const check = validateCredentials(email, password);

            if (!check.valid) {
                showLoginError(check.message, check.fieldId);
                return;
            }

            clearLoginError();
            state.email = email;
            state.userRole = role;
            if ($('loginPassword')) {
                $('loginPassword').value = '';
            }
            setText('sessionUserEmail', `${email} (${role})`);
            show('verificationSuccessModal');
            $('continueAfterVerification')?.focus();
        });
    }

    if (continueBtn) {
        continueBtn.addEventListener('click', () => {
            hide('verificationSuccessModal');
            hide('loginModal');
            onAuthenticated();
        });
    }
}
