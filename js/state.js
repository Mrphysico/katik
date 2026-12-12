/**
 * PADE Application State Store
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

export function createInitialState() {
    return {
        email: '',
        publicView: 'home',
        inWorkspace: false,
        inThankYou: false,
        activePage: 'setup',

        product: {
            name: '',
            category: '',
            intendedUse: '',
            targetSite: ''
        },

        constituents: [
            {
                type: '',
                name: '',
                scores: { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0 },
                evidence: ''
            },
            {
                type: '',
                name: '',
                scores: { C1: 0, C2: 0, C3: 0, C4: 0, C5: 0 },
                evidence: ''
            }
        ],

        modules: {
            M0: null,
            M1: null,
            M2: null,
            M3: null,
            M4: null,
            M5: null,
            M6: null
        },

        metrics: {
            moduleCoverage: 0,
            evidenceCoverage: 0,
            documentationReadiness: 0,
            pmoaEvidence: 0,
            pmoaA: 0,
            pmoaB: 0,
            pmoaConfidence: 0,
            rci: 0,
            pci: 0
        },

        twin: {
            executed: false,
            mean: 0,
            median: 0,
            p90: 0,
            signal: '—',
            pathways: []
        }
    };
}

export const state = createInitialState();

export function resetState() {
    const fresh = createInitialState();
    state.email = fresh.email;
    state.publicView = fresh.publicView;
    state.inWorkspace = fresh.inWorkspace;
    state.inThankYou = fresh.inThankYou;
    state.activePage = fresh.activePage;
    state.product = fresh.product;
    state.constituents = fresh.constituents;
    state.modules = fresh.modules;
    state.metrics = fresh.metrics;
    state.twin = fresh.twin;
}
