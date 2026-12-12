/**
 * PADE Authentication Controller (Stage 1 Baseline Flow; Supabase Auth arrives in Stage 4)
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { state } from './state.js';
import { $, hide, show, setText } from './ui.js';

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
            const check = validateCredentials(email, password);

            if (!check.valid) {
                showLoginError(check.message, check.fieldId);
                return;
            }

            clearLoginError();
            state.email = email;
            // Clear password field immediately so plaintext credential does not linger in DOM
            if ($('loginPassword')) {
                $('loginPassword').value = '';
            }
            setText('sessionUserEmail', email);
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
