/**
 * PADE Application Entry Point
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { APP_META, CRITERIA } from './config.js';
import { resetState, state } from './state.js';
import { computeAssessmentMetrics } from './calculations.js';
import { initAuthHandlers } from './auth.js';
import { renderModules } from './modules.js';
import { animateAndRunTwin } from './twin.js';
import { buildReport } from './report.js';
import {
    $,
    escapeHtml,
    hide,
    renderAboutPage,
    renderArchitecturePage,
    renderCreditsPage,
    renderDisclaimerPage,
    renderGlobalFooter,
    renderLogoSvg,
    renderPrivacyPage,
    renderReleaseHistoryPage,
    renderWelcomeFeatures,
    setText,
    setValue,
    show
} from './ui.js';

const PAGE_TITLES = {
    setup: ['Product & Constituents', 'Define the product and select two constituents.'],
    matrix: ['C1–C5 AW-PMOA Matrix', 'Review the complete scoring matrix before assessment.'],
    assessment: ['C1–C5 PMOA Assessment', 'Assess each constituent independently.'],
    modules: ['M0–M6 Upload', 'Select PDF evidence across PA-ITD documentation modules.'],
    dashboard: ['Assessment Dashboard', 'Review PMOA, confidence, RCI, PCI, and adaptive assessment.'],
    twin: ['Digital Regulatory Twin', 'Execute the conceptual scenario analysis engine.'],
    integrated: ['Integrated Dashboard', 'Combined PADE assessment and Digital Regulatory Twin results.'],
    report: ['PADE Assessment Report', 'Print-ready regulatory assessment report with copyright & methodology notices.']
};

const PUBLIC_ROUTES = {
    home: '/',
    architecture: '/architecture',
    about: '/about',
    credits: '/credits',
    releases: '/releases',
    privacy: '/privacy',
    disclaimer: '/disclaimer'
};

const ROUTE_TO_VIEW = Object.fromEntries(
    Object.entries(PUBLIC_ROUTES).map(([view, path]) => [path, view])
);

function syncDocumentTitle(contextTitle) {
    document.title = contextTitle ? `${contextTitle} — ${APP_META.fullTitle}` : APP_META.fullTitle;
}

function navigatePublic(view, anchorId = null, pushHistory = true) {
    const targetView = PUBLIC_ROUTES[view] ? view : 'home';
    state.publicView = targetView;

    if (pushHistory && window.location.pathname !== PUBLIC_ROUTES[targetView]) {
        window.history.pushState({ publicView: targetView }, '', PUBLIC_ROUTES[targetView]);
    }

    document.querySelectorAll('.public-view').forEach((sec) => {
        sec.classList.toggle('active', sec.id === `public-${targetView}`);
    });

    document.querySelectorAll('[data-nav-view]').forEach((btn) => {
        const isActive =
            btn.dataset.navView === targetView ||
            (targetView === 'home' && btn.dataset.navView === 'features' && anchorId === 'featuresSection');
        btn.classList.toggle('active', isActive);
        if (isActive) {
            btn.setAttribute('aria-current', 'page');
        } else {
            btn.removeAttribute('aria-current');
        }
    });

    const viewTitles = {
        home: '',
        architecture: 'Architecture',
        about: 'About PADE',
        credits: 'IP & Software Credits',
        releases: 'Release History',
        privacy: 'Privacy Notice',
        disclaimer: 'Disclaimer'
    };
    syncDocumentTitle(viewTitles[targetView]);

    if (anchorId) {
        requestAnimationFrame(() => {
            $(anchorId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
        });
    } else {
        window.scrollTo({ top: 0, behavior: 'smooth' });
    }
}

function navigateWorkspace(page) {
    state.activePage = page;
    document.querySelectorAll('.page').forEach((el) => el.classList.remove('active'));
    $(`page-${page}`)?.classList.add('active');

    document.querySelectorAll('.side-menu button[data-page]').forEach((btn) => {
        const isCurrent = btn.dataset.page === page;
        btn.classList.toggle('active', isCurrent);
        if (isCurrent) {
            btn.setAttribute('aria-current', 'page');
        } else {
            btn.removeAttribute('aria-current');
        }
    });

    if (PAGE_TITLES[page]) {
        setText('pageTitle', PAGE_TITLES[page][0]);
        setText('pageSubtitle', PAGE_TITLES[page][1]);
        syncDocumentTitle(PAGE_TITLES[page][0]);
    }
    window.scrollTo({ top: 0, behavior: 'smooth' });
}

function readSetup() {
    state.product.name = ($('productName')?.value || '').trim();
    state.product.category = $('productCategory')?.value || '';
    state.product.intendedUse = ($('intendedUse')?.value || '').trim();
    state.product.targetSite = ($('targetSite')?.value || '').trim();

    state.constituents[0].type = $('constTypeA')?.value || '';
    state.constituents[0].name = ($('constNameA')?.value || '').trim();
    state.constituents[1].type = $('constTypeB')?.value || '';
    state.constituents[1].name = ($('constNameB')?.value || '').trim();
}

function constituentsValid() {
    readSetup();
    const a = state.constituents[0];
    const b = state.constituents[1];
    const status = $('constituentStatus');

    if (!a.type || !a.name || !b.type || !b.name) {
        setText('constituentStatus', 'Both constituent type and name are required.');
        status?.classList.remove('good');
        status?.classList.add('warn');
        return false;
    }

    if (a.type === b.type && a.name.toLowerCase() === b.name.toLowerCase()) {
        setText('constituentStatus', 'Constituent A and Constituent B cannot be identical.');
        status?.classList.remove('good');
        status?.classList.add('warn');
        return false;
    }

    setText('constituentStatus', '✓ Both constituents configured successfully.');
    status?.classList.remove('warn');
    status?.classList.add('good');
    return true;
}

function updateLivePMOA() {
    const metrics = computeAssessmentMetrics(state);
    Object.assign(state.metrics, metrics);

    setText('livePmoaA', metrics.pmoaA.toFixed(2));
    setText('livePmoaB', metrics.pmoaB.toFixed(2));

    let primary = '—';
    if (metrics.pmoaA > metrics.pmoaB) {
        primary = state.constituents[0].name || 'Constituent A';
    } else if (metrics.pmoaB > metrics.pmoaA) {
        primary = state.constituents[1].name || 'Constituent B';
    } else if (metrics.pmoaA === metrics.pmoaB && metrics.pmoaA > 0) {
        primary = 'Equal contribution';
    }
    setText('livePrimary', primary);
}

function renderAssessmentFor(index, containerId) {
    const container = $(containerId);
    if (!container) return;
    container.innerHTML = '';

    CRITERIA.forEach((c) => {
        const row = document.createElement('div');
        row.className = 'score-row';
        const inputId = `range-${index}-${c.id}`;
        const val = state.constituents[index].scores[c.id];
        row.innerHTML = `
            <label for="${inputId}">${escapeHtml(c.id)}</label>
            <input id="${inputId}" class="score-range" type="range" min="0" max="5" step="1" value="${val}">
            <div class="score-value" id="score-${index}-${c.id}">${val}</div>
        `;
        container.appendChild(row);

        const range = row.querySelector('.score-range');
        range?.addEventListener('input', () => {
            const score = Number(range.value);
            state.constituents[index].scores[c.id] = score;
            setText(`score-${index}-${c.id}`, score);
            updateLivePMOA();
        });
    });
}

function renderAssessment() {
    setText('assessmentNameA', state.constituents[0].name || 'Constituent A');
    setText('assessmentNameB', state.constituents[1].name || 'Constituent B');
    renderAssessmentFor(0, 'assessmentA');
    renderAssessmentFor(1, 'assessmentB');
    updateLivePMOA();
}

function renderAdaptiveMatrix() {
    const body = $('adaptiveMatrixBody');
    if (!body) return;
    const a = state.constituents[0].scores;
    const b = state.constituents[1].scores;
    body.innerHTML = '';

    CRITERIA.forEach((c) => {
        const av = Number(a[c.id]);
        const bv = Number(b[c.id]);
        let signal = 'Balanced';
        if (av > bv) {
            signal = `${state.constituents[0].name || 'Constituent A'} stronger`;
        } else if (bv > av) {
            signal = `${state.constituents[1].name || 'Constituent B'} stronger`;
        }
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${escapeHtml(c.id)} — ${escapeHtml(c.name)}</strong></td>
            <td>${av}</td>
            <td>${bv}</td>
            <td>${escapeHtml(signal)}</td>
        `;
        body.appendChild(tr);
    });
}

function renderAssessmentDashboard() {
    const metrics = computeAssessmentMetrics(state);
    Object.assign(state.metrics, metrics);

    setText('pmoaClassification', metrics.classification);
    setText('pmoaConfidence', `${Math.round(metrics.pmoaConfidence)}%`);
    if ($('pmoaConfidenceBar')) $('pmoaConfidenceBar').style.width = `${metrics.pmoaConfidence}%`;
    setText('rciValue', Math.round(metrics.rci));
    setText('pciValue', Math.round(metrics.pci));
    if ($('rciBar')) $('rciBar').style.width = `${metrics.rci}%`;
    if ($('pciBar')) $('pciBar').style.width = `${metrics.pci}%`;

    renderAdaptiveMatrix();

    const box = $('assessmentSummary');
    if (!box) return;
    const primary =
        metrics.pmoaA > metrics.pmoaB
            ? state.constituents[0].name
            : metrics.pmoaB > metrics.pmoaA
                ? state.constituents[1].name
                : 'Equal contribution';

    box.innerHTML = `
        <div class="alert good"><strong>Primary PMOA Contributor:</strong> ${escapeHtml(primary || '—')}</div>
        <div class="alert"><strong>${escapeHtml(state.constituents[0].name || 'Constituent A')}</strong> weighted score = <strong>${metrics.pmoaA.toFixed(2)}</strong></div>
        <div class="alert"><strong>${escapeHtml(state.constituents[1].name || 'Constituent B')}</strong> weighted score = <strong>${metrics.pmoaB.toFixed(2)}</strong></div>
        <div class="alert"><strong>PMOA Confidence:</strong> ${Math.round(metrics.pmoaConfidence)}%</div>
    `;
}

function renderIntegratedDashboard() {
    const metrics = computeAssessmentMetrics(state);
    Object.assign(state.metrics, metrics);

    setText('intClassification', metrics.classification);
    setText('intConfidence', `${Math.round(metrics.pmoaConfidence)}%`);
    setText('intRCI', Math.round(metrics.rci));
    setText('intPCI', Math.round(metrics.pci));
    setText('intMedian', Math.round(state.twin.median));
    setText('intP90', Math.round(state.twin.p90));
    setText('intTwinSignal', state.twin.signal);
    setText('intModuleCoverage', `${Math.round(metrics.moduleCoverage)}%`);
    setText('intNameA', state.constituents[0].name || 'Constituent A');
    setText('intNameB', state.constituents[1].name || 'Constituent B');

    const body = $('integratedScoreBody');
    if (body) {
        body.innerHTML = '';
        CRITERIA.forEach((c) => {
            const a = state.constituents[0].scores[c.id];
            const b = state.constituents[1].scores[c.id];
            const tr = document.createElement('tr');
            tr.innerHTML = `
                <td><strong>${escapeHtml(c.id)}</strong><br>${escapeHtml(c.name)}</td>
                <td>${(c.weight * 100).toFixed(0)}%</td>
                <td>Score: ${a}<br>Weighted: ${(a * c.weight).toFixed(2)}</td>
                <td>Score: ${b}<br>Weighted: ${(b * c.weight).toFixed(2)}</td>
            `;
            body.appendChild(tr);
        });
        const total = document.createElement('tr');
        total.innerHTML = `
            <td><strong>Total Weighted Score</strong></td>
            <td>100%</td>
            <td><strong>${metrics.pmoaA.toFixed(2)}</strong></td>
            <td><strong>${metrics.pmoaB.toFixed(2)}</strong></td>
        `;
        body.appendChild(total);
    }

    const recBox = $('finalRecommendations');
    if (recBox) {
        const recs = [];
        if (metrics.moduleCoverage < 100) {
            recs.push({ cls: 'warn', text: 'Complete the missing PA-ITD M0–M6 documentation modules.' });
        }
        if (metrics.pmoaConfidence < 70) {
            recs.push({ cls: 'warn', text: 'Strengthen evidence and assessment justification to improve PMOA confidence.' });
        }
        recs.push(
            metrics.rci >= 70
                ? { cls: 'danger', text: 'High regulatory complexity signal detected by the conceptual index.' }
                : { cls: 'good', text: 'Regulatory complexity is not classified as high by the conceptual index.' }
        );
        recs.push(
            state.twin.signal.includes('High')
                ? { cls: 'danger', text: 'Digital Twin indicates an elevated delay signal under the selected scenario.' }
                : { cls: 'good', text: 'Digital Twin does not indicate a high delay signal under the selected scenario.' }
        );
        recBox.innerHTML = recs
            .map((r) => `<div class="alert ${r.cls}">${escapeHtml(r.text)}</div>`)
            .join('');
    }
}

function enterWorkspace() {
    state.inWorkspace = true;
    state.inThankYou = false;
    $('publicShell')?.classList.add('hidden');
    $('thankYouPage')?.classList.remove('active');
    $('app')?.classList.add('active');
    navigateWorkspace('setup');
}

function exitToPublic(view = 'home') {
    state.inWorkspace = false;
    state.inThankYou = false;
    $('app')?.classList.remove('active');
    $('thankYouPage')?.classList.remove('active');
    $('publicShell')?.classList.remove('hidden');
    navigatePublic(view);
}

function triggerPrintReport() {
    buildReport();
    navigateWorkspace('report');
    setTimeout(() => window.print(), 300);
}

function bootstrap() {
    syncDocumentTitle();

    // Render SVG brand marks
    const navMark = $('navLogoMark');
    const sideMark = $('sideLogoMark');
    if (navMark) navMark.innerHTML = renderLogoSvg(42, 'nav');
    if (sideMark) sideMark.innerHTML = renderLogoSvg(36, 'side');

    // Render public pages & welcome features
    const openLoginModal = () => {
        show('loginModal');
        $('loginEmail')?.focus();
    };

    renderWelcomeFeatures($('featureStrip'), (view, anchor) => {
        navigatePublic(view, anchor);
    });
    renderArchitecturePage($('public-architecture'), openLoginModal, (v) => navigatePublic(v));
    renderAboutPage($('public-about'), (v) => navigatePublic(v));
    renderCreditsPage($('public-credits'));
    renderReleaseHistoryPage($('public-releases'));
    renderPrivacyPage($('public-privacy'));
    renderDisclaimerPage($('public-disclaimer'));

    // Render global copyright footer across public shell, workspace, and thank-you view
    renderGlobalFooter($('publicFooter'), (v) => navigatePublic(v));
    renderGlobalFooter($('appFooter'), (v) => exitToPublic(v));
    renderGlobalFooter($('thankFooter'), (v) => exitToPublic(v));

    // Top navbar navigation
    $('brandHomeBtn')?.addEventListener('click', () => navigatePublic('home'));
    document.querySelectorAll('[data-nav-view]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const target = btn.dataset.navView;
            if (target === 'features') {
                navigatePublic('home', 'featuresSection');
            } else {
                navigatePublic(target);
            }
        });
    });

    $('exploreBtn')?.addEventListener('click', () => navigatePublic('architecture'));
    $('navLoginBtn')?.addEventListener('click', openLoginModal);
    $('loginBtn')?.addEventListener('click', openLoginModal);

    // Keyboard Escape to close modals
    document.addEventListener('keydown', (e) => {
        if (e.key === 'Escape') {
            hide('loginModal');
            hide('verificationSuccessModal');
        }
    });

    initAuthHandlers({ onAuthenticated: enterWorkspace });

    // Workspace workflow handlers
    $('continueToMatrix')?.addEventListener('click', () => {
        if (!constituentsValid()) return;
        navigateWorkspace('matrix');
    });

    $('matrixProceed')?.addEventListener('click', () => {
        if (!constituentsValid()) {
            navigateWorkspace('setup');
            return;
        }
        renderAssessment();
        navigateWorkspace('assessment');
    });

    $('assessmentProceed')?.addEventListener('click', () => {
        state.constituents[0].evidence = ($('evidenceA')?.value || '').trim();
        state.constituents[1].evidence = ($('evidenceB')?.value || '').trim();
        updateLivePMOA();
        renderModules();
        navigateWorkspace('modules');
    });

    $('modulesProceed')?.addEventListener('click', () => {
        renderAssessmentDashboard();
        navigateWorkspace('dashboard');
    });

    $('dashboardProceed')?.addEventListener('click', () => {
        const metrics = computeAssessmentMetrics(state);
        Object.assign(state.metrics, metrics);
        navigateWorkspace('twin');
    });

    $('runTwinBtn')?.addEventListener('click', animateAndRunTwin);

    $('twinProceed')?.addEventListener('click', () => {
        if (!state.twin.executed) {
            $('twinAlert')?.classList.remove('hidden');
            return;
        }
        $('twinAlert')?.classList.add('hidden');
        renderIntegratedDashboard();
        navigateWorkspace('integrated');
    });

    $('downloadPdfBtn')?.addEventListener('click', triggerPrintReport);
    $('reportDownloadBtn')?.addEventListener('click', triggerPrintReport);

    $('doneBtn')?.addEventListener('click', () => {
        buildReport();
        $('app')?.classList.remove('active');
        $('thankYouPage')?.classList.add('active');
    });

    $('backWelcomeBtn')?.addEventListener('click', () => {
        resetState();
        ['productName', 'intendedUse', 'targetSite', 'constNameA', 'constNameB', 'evidenceA', 'evidenceB'].forEach(
            (id) => setValue(id, '')
        );
        setValue('productCategory', '');
        setValue('constTypeA', '');
        setValue('constTypeB', '');
        setText('constituentStatus', 'Please select both constituents.');
        $('constituentStatus')?.classList.remove('good');
        $('constituentStatus')?.classList.add('warn');
        renderAssessment();
        renderModules();
        exitToPublic('home');
    });

    // Sidebar navigation with workflow guards
    document.querySelectorAll('.side-menu button[data-page]').forEach((btn) => {
        btn.addEventListener('click', () => {
            const page = btn.dataset.page;
            if (page === 'matrix' || page === 'assessment') {
                if (!constituentsValid()) {
                    navigateWorkspace('setup');
                    return;
                }
                if (page === 'assessment') renderAssessment();
            } else if (page === 'modules') {
                renderModules();
            } else if (page === 'dashboard') {
                renderAssessmentDashboard();
            } else if (page === 'integrated') {
                if (!state.twin.executed) {
                    setText('twinAlert', 'Complete the Digital Regulatory Twin before opening the Integrated Dashboard.');
                    $('twinAlert')?.classList.remove('hidden');
                    navigateWorkspace('twin');
                    return;
                }
                renderIntegratedDashboard();
            } else if (page === 'report') {
                buildReport();
            }
            navigateWorkspace(page);
        });
    });

    // Sidebar governance shortcuts
    document.querySelectorAll('.side-menu button[data-exit-public]').forEach((btn) => {
        btn.addEventListener('click', () => exitToPublic(btn.dataset.exitPublic));
    });

    // Live setup bindings
    ['productName', 'productCategory', 'intendedUse', 'targetSite', 'constTypeA', 'constNameA', 'constTypeB', 'constNameB'].forEach(
        (id) => {
            $(id)?.addEventListener('input', readSetup);
            $(id)?.addEventListener('change', readSetup);
        }
    );

    // Handle direct route entry & browser Back/Forward
    const initialView = ROUTE_TO_VIEW[window.location.pathname] || 'home';
    navigatePublic(initialView, null, false);
    window.addEventListener('popstate', () => {
        const view = ROUTE_TO_VIEW[window.location.pathname] || 'home';
        if (!state.inWorkspace && !state.inThankYou) {
            navigatePublic(view, null, false);
        }
    });

    renderAssessment();
    renderModules();
    renderAssessmentDashboard();
}

document.addEventListener('DOMContentLoaded', bootstrap);
