/**
 * PADE UI Rendering & Accessibility Helpers
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import {
    APP_META,
    ARCHITECTURE_STAGES,
    FEATURE_CARDS,
    METHODOLOGY_VERSION,
    MODULE_INFO,
    PCI_VARIABLES,
    RCI_VARIABLES,
    RELEASES,
    SOFTWARE_CREDITS
} from './config.js';

export function $(id) {
    return document.getElementById(id);
}

export function setText(id, value) {
    const el = $(id);
    if (el) {
        el.textContent = value;
    }
}

export function setValue(id, value) {
    const el = $(id);
    if (el) {
        el.value = value;
    }
}

export function show(id) {
    const el = $(id);
    if (el) {
        el.classList.remove('hidden');
    }
}

export function hide(id) {
    const el = $(id);
    if (el) {
        el.classList.add('hidden');
    }
}

export function escapeHtml(value) {
    return String(value ?? '')
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#039;');
}

export function setMetricBar(id, value) {
    setText(id, `${Math.round(value)}%`);
    const bar = $(`${id}Bar`);
    if (bar) {
        const clamped = Math.max(0, Math.min(100, value));
        bar.style.width = `${clamped}%`;
    }
}

export function renderLogoSvg(size = 42, uid = 'main') {
    const safeId = escapeHtml(uid);
    return `
        <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="${size}" height="${size}" aria-hidden="true">
            <defs>
                <linearGradient id="padeMarkGrad-${safeId}" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#5b8cff" />
                    <stop offset="55%" stop-color="#36d6ff" />
                    <stop offset="100%" stop-color="#9a6cff" />
                </linearGradient>
                <linearGradient id="padeMarkBg-${safeId}" x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stop-color="#0a1628" />
                    <stop offset="100%" stop-color="#132642" />
                </linearGradient>
            </defs>
            <rect x="3" y="3" width="58" height="58" rx="16" fill="url(#padeMarkBg-${safeId})" stroke="url(#padeMarkGrad-${safeId})" stroke-width="2.5" />
            <path d="M21 47V17h13.5c7.2 0 12 4.3 12 10.6 0 6.4-4.8 10.8-12 10.8H27.5V47H21z" fill="none" stroke="url(#padeMarkGrad-${safeId})" stroke-width="4.2" stroke-linecap="round" stroke-linejoin="round" />
            <circle cx="21" cy="17" r="3.2" fill="#36d6ff" />
            <circle cx="44" cy="27.6" r="3.2" fill="#9a6cff" />
            <circle cx="21" cy="47" r="3.2" fill="#5b8cff" />
        </svg>
    `;
}

export function renderFeatureIconSvg(iconKey) {
    const common = 'width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="#8fb4ff" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"';
    if (iconKey === 'pmoa') {
        return `<svg ${common}><path d="M12 3v18"/><path d="M5 7h14"/><path d="M3 14l2-7 2 7a2 2 0 0 1-4 0z"/><path d="M17 14l2-7 2 7a2 2 0 0 1-4 0z"/><path d="M8 21h8"/></svg>`;
    }
    if (iconKey === 'docs') {
        return `<svg ${common}><path d="M4 6a2 2 0 0 1 2-2h5l2 2h5a2 2 0 0 1 2 2v10a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6z"/><path d="M8 12h8"/><path d="M8 16h5"/></svg>`;
    }
    if (iconKey === 'indices') {
        return `<svg ${common}><rect x="3" y="3" width="18" height="18" rx="3"/><path d="M7 16v-4"/><path d="M12 16V8"/><path d="M17 16v-6"/></svg>`;
    }
    return `<svg ${common}><circle cx="12" cy="12" r="3"/><circle cx="5" cy="6" r="2"/><circle cx="19" cy="6" r="2"/><circle cx="5" cy="18" r="2"/><circle cx="19" cy="18" r="2"/><path d="M6.8 7.5L10 10.3"/><path d="M17.2 7.5L14 10.3"/><path d="M6.8 16.5L10 13.7"/><path d="M17.2 16.5L14 13.7"/></svg>`;
}

export function renderGlobalFooter(container, onNavigatePublic) {
    if (!container) return;
    container.innerHTML = `
        <div class="global-footer-inner">
            <div class="footer-legal">
                <div>
                    <strong>${escapeHtml(APP_META.copyrightNotice)}</strong>
                    &nbsp;|&nbsp; ${escapeHtml(APP_META.productBanner)}
                </div>
                <div>${escapeHtml(APP_META.ipRightsNotice)}</div>
                <div class="footer-disclaimer">${escapeHtml(APP_META.disclaimer)}</div>
            </div>
            <nav class="footer-nav" aria-label="Legal and governance navigation">
                <button type="button" class="footer-link" data-public-view="privacy">Privacy</button>
                <button type="button" class="footer-link" data-public-view="disclaimer">Disclaimer</button>
                <button type="button" class="footer-link" data-public-view="credits">IP &amp; Credits</button>
                <button type="button" class="footer-link" data-public-view="about">About PADE</button>
                <button type="button" class="footer-link" data-public-view="releases">Release History</button>
            </nav>
        </div>
    `;

    container.querySelectorAll('[data-public-view]').forEach((btn) => {
        btn.addEventListener('click', () => {
            onNavigatePublic(btn.dataset.publicView);
        });
    });
}

export function renderWelcomeFeatures(container, onNavigatePublic) {
    if (!container) return;
    container.innerHTML = FEATURE_CARDS.map(
        (card) => `
        <article class="feature-card">
            <div>
                <div class="feature-icon">${renderFeatureIconSvg(card.icon)}</div>
                <h3 style="margin-top:14px">${escapeHtml(card.title)}</h3>
                <p>${escapeHtml(card.description)}</p>
            </div>
            <button type="button" class="feature-action" data-feature-target="${escapeHtml(card.targetPublicView)}" data-feature-anchor="${escapeHtml(card.targetAnchor)}">
                ${escapeHtml(card.actionLabel)}
            </button>
        </article>
    `
    ).join('');

    container.querySelectorAll('[data-feature-target]').forEach((btn) => {
        btn.addEventListener('click', () => {
            onNavigatePublic(btn.dataset.featureTarget, btn.dataset.featureAnchor);
        });
    });
}

export function renderArchitecturePage(container, onOpenLogin, onNavigatePublic) {
    if (!container) return;

    const moduleCards = Object.keys(MODULE_INFO)
        .map(
            (code) => `
        <div class="module-card">
            <strong>${escapeHtml(code)} — ${escapeHtml(MODULE_INFO[code].title)}</strong>
            <p class="card-sub" style="margin-bottom:0">${escapeHtml(MODULE_INFO[code].summary)}</p>
        </div>
    `
        )
        .join('');

    const stageCards = ARCHITECTURE_STAGES.map(
        (st) => `
        <article class="arch-stage-card" id="${escapeHtml(st.id)}">
            <div class="arch-stage-top">
                <span class="arch-stage-num">${st.step}</span>
                <span class="arch-stage-tag">${escapeHtml(st.tag)}</span>
            </div>
            <h3>${escapeHtml(st.title)}</h3>
            <p>${escapeHtml(st.summary)}</p>
        </article>
    `
    ).join('');

    container.innerHTML = `
        <div class="page-container">
            <div class="page-hero">
                <div class="eyebrow">${escapeHtml(APP_META.categoryLabel)} • ${escapeHtml(APP_META.frameworkName)}</div>
                <h1>PADE Software &amp; Regulatory Workflow Architecture</h1>
                <p>
                    End-to-end modular architecture connecting product definition, constituent evaluation,
                    AW-PMOA scoring, evidence traceability, M0–M6 PA-ITD documentation, conceptual indices,
                    Digital Twin simulation, and reproducible reporting.
                </p>
            </div>

            <section class="arch-diagram-card" aria-labelledby="arch-flow-heading">
                <h2 id="arch-flow-heading">9-Stage Integrated PADE Pipeline</h2>
                <p class="card-sub">Original vector schematic and workflow breakdown (Version ${escapeHtml(APP_META.version)}).</p>

                <div class="arch-svg-wrap">
                    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1080 210" width="100%" style="min-width:760px" role="img" aria-label="Nine stage PADE workflow diagram">
                        <defs>
                            <linearGradient id="flowGrad" x1="0%" y1="0%" x2="100%" y2="0%">
                                <stop offset="0%" stop-color="#5b8cff" />
                                <stop offset="50%" stop-color="#36d6ff" />
                                <stop offset="100%" stop-color="#9a6cff" />
                            </linearGradient>
                            <marker id="arrowHead" markerWidth="8" markerHeight="8" refX="7" refY="4" orient="auto">
                                <polygon points="0 1, 8 4, 0 7" fill="#79a8ff" />
                            </marker>
                        </defs>
                        <!-- Row 1: Stages 1 -> 5 -->
                        <rect x="10" y="18" width="180" height="62" rx="12" fill="#0d1e36" stroke="#5b8cff" stroke-opacity="0.55" />
                        <text x="100" y="44" text-anchor="middle" fill="#f4f7fb" font-size="12" font-weight="700">1. Product Info</text>
                        <text x="100" y="62" text-anchor="middle" fill="#9eacc0" font-size="10">Identity &amp; Intended Use</text>

                        <line x1="190" y1="49" x2="222" y2="49" stroke="#79a8ff" stroke-width="2" marker-end="url(#arrowHead)" />

                        <rect x="228" y="18" width="180" height="62" rx="12" fill="#0d1e36" stroke="#5b8cff" stroke-opacity="0.55" />
                        <text x="318" y="44" text-anchor="middle" fill="#f4f7fb" font-size="12" font-weight="700">2. Constituents</text>
                        <text x="318" y="62" text-anchor="middle" fill="#9eacc0" font-size="10">Drug / Biologic / Device</text>

                        <line x1="408" y1="49" x2="440" y2="49" stroke="#79a8ff" stroke-width="2" marker-end="url(#arrowHead)" />

                        <rect x="446" y="18" width="180" height="62" rx="12" fill="#0d1e36" stroke="#36d6ff" stroke-opacity="0.55" />
                        <text x="536" y="44" text-anchor="middle" fill="#f4f7fb" font-size="12" font-weight="700">3. PMOA Evaluation</text>
                        <text x="536" y="62" text-anchor="middle" fill="#9eacc0" font-size="10">AW-PMOA C1–C5 Matrix</text>

                        <line x1="626" y1="49" x2="658" y2="49" stroke="#79a8ff" stroke-width="2" marker-end="url(#arrowHead)" />

                        <rect x="664" y="18" width="180" height="62" rx="12" fill="#0d1e36" stroke="#36d6ff" stroke-opacity="0.55" />
                        <text x="754" y="44" text-anchor="middle" fill="#f4f7fb" font-size="12" font-weight="700">4. Evidence Layer</text>
                        <text x="754" y="62" text-anchor="middle" fill="#9eacc0" font-size="10">PDFs, Hashes &amp; Links</text>

                        <line x1="844" y1="49" x2="876" y2="49" stroke="#79a8ff" stroke-width="2" marker-end="url(#arrowHead)" />

                        <rect x="882" y="18" width="188" height="62" rx="12" fill="#0d1e36" stroke="#9a6cff" stroke-opacity="0.65" />
                        <text x="976" y="44" text-anchor="middle" fill="#f4f7fb" font-size="12" font-weight="700">5. PA-ITD Docs</text>
                        <text x="976" y="62" text-anchor="middle" fill="#9eacc0" font-size="10">M0–M6 Modules</text>

                        <!-- Connector down -->
                        <path d="M976 80 L976 105 L125 105 L125 124" fill="none" stroke="url(#flowGrad)" stroke-width="2" marker-end="url(#arrowHead)" />

                        <!-- Row 2: Stages 6 -> 9 -->
                        <rect x="25" y="130" width="215" height="62" rx="12" fill="#0d1e36" stroke="#5b8cff" stroke-opacity="0.55" />
                        <text x="132" y="156" text-anchor="middle" fill="#f4f7fb" font-size="12" font-weight="700">6. Regulatory Indices</text>
                        <text x="132" y="174" text-anchor="middle" fill="#9eacc0" font-size="10">PMOA-CI, RCI, PCI</text>

                        <line x1="240" y1="161" x2="282" y2="161" stroke="#79a8ff" stroke-width="2" marker-end="url(#arrowHead)" />

                        <rect x="288" y="130" width="215" height="62" rx="12" fill="#0d1e36" stroke="#36d6ff" stroke-opacity="0.55" />
                        <text x="395" y="156" text-anchor="middle" fill="#f4f7fb" font-size="12" font-weight="700">7. Adaptive Assessment</text>
                        <text x="395" y="174" text-anchor="middle" fill="#9eacc0" font-size="10">Constituent Signal Matrix</text>

                        <line x1="503" y1="161" x2="545" y2="161" stroke="#79a8ff" stroke-width="2" marker-end="url(#arrowHead)" />

                        <rect x="551" y="130" width="215" height="62" rx="12" fill="#0d1e36" stroke="#9a6cff" stroke-opacity="0.6" />
                        <text x="658" y="156" text-anchor="middle" fill="#f4f7fb" font-size="12" font-weight="700">8. Digital Twin</text>
                        <text x="658" y="174" text-anchor="middle" fill="#9eacc0" font-size="10">6-Engine Scenario Analysis</text>

                        <line x1="766" y1="161" x2="808" y2="161" stroke="#79a8ff" stroke-width="2" marker-end="url(#arrowHead)" />

                        <rect x="814" y="130" width="240" height="62" rx="12" fill="#102544" stroke="#35d39a" stroke-opacity="0.7" />
                        <text x="934" y="156" text-anchor="middle" fill="#f4f7fb" font-size="12" font-weight="700">9. Integrated Reporting</text>
                        <text x="934" y="174" text-anchor="middle" fill="#7ce7bd" font-size="10">Reproducible PDF Record</text>
                    </svg>
                </div>

                <div class="arch-flow-grid">${stageCards}</div>
            </section>

            <section class="card" id="pa-itd-modules">
                <h2>PA-ITD M0–M6 Technical Documentation Modules</h2>
                <p class="card-sub">Structured modular dossier architecture preserved across all PADE releases.</p>
                <div class="module-overview">${moduleCards}</div>
            </section>

            <section class="card">
                <h2>Methodology Transparency (Version ${escapeHtml(METHODOLOGY_VERSION)})</h2>
                <div class="alert warn">${escapeHtml(APP_META.methodologyDisclaimer)}</div>
                <div class="formula">
                    <code>RCI = 0.25E + 0.20J + 0.20C + 0.15S + 0.20M</code>
                    <small>E = Evidence completeness, J = Justification completeness, C = Score consistency, S = Source quality, M = Module coverage.</small>
                </div>
                <div class="formula">
                    <code>PCI = 0.20P + 0.20K + 0.20A + 0.20D + 0.20G</code>
                    <small>P = Product identity, K = Constituent completeness, A = PMOA assessment, D = Documentation completeness, G = Global/lifecycle readiness.</small>
                </div>
                <div class="section-actions">
                    <button type="button" class="secondary-btn" id="archCreditsBtn">View IP &amp; Software Credits</button>
                    <button type="button" class="primary-btn" id="archLaunchBtn">Enter PADE Workspace →</button>
                </div>
            </section>
        </div>
    `;

    container.querySelector('#archCreditsBtn')?.addEventListener('click', () => onNavigatePublic('credits'));
    container.querySelector('#archLaunchBtn')?.addEventListener('click', onOpenLogin);
}

export function renderAboutPage(container, onNavigatePublic) {
    if (!container) return;
    container.innerHTML = `
        <div class="page-container">
            <div class="page-hero">
                <div class="eyebrow">Software Identity &amp; Ownership</div>
                <h1>About PADE</h1>
                <p>${escapeHtml(APP_META.description)}</p>
            </div>

            <div class="card">
                <h2>Software &amp; Authorship Particulars</h2>
                <div class="kv-list" style="margin-top:14px">
                    <div class="kv-item"><small>Application Name</small><strong>${escapeHtml(APP_META.fullTitle)}</strong></div>
                    <div class="kv-item"><small>Subtitle</small><strong>${escapeHtml(APP_META.subtitle)}</strong></div>
                    <div class="kv-item"><small>Software Version</small><strong>${escapeHtml(APP_META.version)}</strong></div>
                    <div class="kv-item"><small>Development Year</small><strong>${APP_META.copyrightYear}</strong></div>
                    <div class="kv-item"><small>Developer / Author</small><strong>${escapeHtml(APP_META.author)}</strong></div>
                    <div class="kv-item"><small>Underlying Framework</small><strong>${escapeHtml(APP_META.frameworkName)} (PMOA-Integrated Technical Documentation)</strong></div>
                    <div class="kv-item"><small>Original Methodology</small><strong>${escapeHtml(APP_META.methodName)} (Adaptive Weighted PMOA) — v${escapeHtml(APP_META.methodologyVersion)}</strong></div>
                    <div class="kv-item"><small>Contact Information</small><strong>${escapeHtml(APP_META.contactEmail)}</strong></div>
                </div>
            </div>

            <div class="card">
                <h2>Framework &amp; Methodology Scope</h2>
                <p class="card-sub" style="font-size:14px;color:#d0dcf0">
                    The platform incorporates the proposed <strong>${escapeHtml(APP_META.frameworkName)}</strong> documentation architecture
                    (M0–M6) and the <strong>${escapeHtml(APP_META.methodName)}</strong> assessment methodology alongside experimental
                    indices (PMOA-CI, RCI, PCI) and a conceptual Digital Regulatory Twin workflow.
                </p>
                <div class="alert warn">${escapeHtml(APP_META.methodologyDisclaimer)}</div>
                <div class="alert">
                    <strong>Copyright Statement:</strong> ${escapeHtml(APP_META.copyrightNotice)}<br>
                    ${escapeHtml(APP_META.ipRightsNotice)}<br>
                    ${escapeHtml(APP_META.disclaimer)}
                </div>
                <div class="section-actions">
                    <button type="button" class="secondary-btn" id="aboutToCredits">Third-Party Acknowledgements &amp; IP Credits →</button>
                    <button type="button" class="secondary-btn" id="aboutToReleases">View Release History →</button>
                </div>
            </div>
        </div>
    `;

    container.querySelector('#aboutToCredits')?.addEventListener('click', () => onNavigatePublic('credits'));
    container.querySelector('#aboutToReleases')?.addEventListener('click', () => onNavigatePublic('releases'));
}

export function renderCreditsPage(container) {
    if (!container) return;

    const moduleCreditsLabel = (APP_META.contributors || []).length
        ? APP_META.contributors.map((c) => c.name).join(' & ')
        : APP_META.author;

    const moduleRows = SOFTWARE_CREDITS.originalModules
        .map(
            (m) => `
        <tr>
            <td><code>${escapeHtml(m.path)}</code></td>
            <td>${escapeHtml(m.purpose)}</td>
            <td>${escapeHtml(moduleCreditsLabel)}</td>
        </tr>
    `
        )
        .join('');

    const libRows = SOFTWARE_CREDITS.externalLibraries
        .map(
            (lib) => `
        <tr>
            <td><strong>${escapeHtml(lib.name)}</strong> (${escapeHtml(lib.version)})</td>
            <td>${escapeHtml(lib.license)}</td>
            <td>${escapeHtml(lib.role)}</td>
        </tr>
    `
        )
        .join('');

    const apiRows = SOFTWARE_CREDITS.thirdPartyApis
        .map(
            (api) => `
        <tr>
            <td><strong>${escapeHtml(api.name)}</strong></td>
            <td>${escapeHtml(api.provider)}</td>
            <td>${escapeHtml(api.usage)}</td>
        </tr>
    `
        )
        .join('');

    const contributorRows = APP_META.contributors
        .map(
            (c) => `
        <div class="kv-item">
            <small>${escapeHtml(c.role)}</small>
            <strong>${escapeHtml(c.name)}</strong>
            <p class="card-sub" style="margin:6px 0 0">${escapeHtml(c.contribution)}</p>
        </div>
    `
        )
        .join('');

    container.innerHTML = `
        <div class="page-container">
            <div class="page-hero">
                <div class="eyebrow">Intellectual Property Transparency</div>
                <h1>IP &amp; Software Credits</h1>
                <p>
                    Clear separation between original software components authored for PADE and external
                    open-source tooling or platform APIs. No ownership is claimed over third-party software.
                </p>
            </div>

            <div class="card">
                <h2>Original Software Modules (© ${APP_META.copyrightYear} ${escapeHtml(moduleCreditsLabel)}. All Rights Reserved.)</h2>
                <div class="table-wrap" style="margin-top:12px">
                    <table>
                        <thead><tr><th>Module / Asset</th><th>Purpose</th><th>Author / Contributors</th></tr></thead>
                        <tbody>${moduleRows}</tbody>
                    </table>
                </div>
            </div>

            <div class="card">
                <h2>External Libraries, Frameworks &amp; Open-Source Licences</h2>
                <p class="card-sub">Accurately tracked against package.json dependencies.</p>
                <div class="table-wrap">
                    <table>
                        <thead><tr><th>Package</th><th>Licence</th><th>Role in PADE</th></tr></thead>
                        <tbody>${libRows}</tbody>
                    </table>
                </div>
            </div>

            <div class="card">
                <h2>Third-Party &amp; Platform APIs</h2>
                <div class="table-wrap" style="margin-top:12px">
                    <table>
                        <thead><tr><th>API / Standard</th><th>Provider / Specification</th><th>Usage</th></tr></thead>
                        <tbody>${apiRows}</tbody>
                    </table>
                </div>
            </div>

            <div class="card">
                <h2>AI-Assisted Code Disclosure &amp; Contributors</h2>
                <div class="alert" style="margin-top:10px">${escapeHtml(SOFTWARE_CREDITS.aiDisclosure)}</div>
                <div class="grid grid-2" style="margin-top:14px">${contributorRows}</div>
            </div>
        </div>
    `;
}

export function renderReleaseHistoryPage(container) {
    if (!container) return;

    const entries = RELEASES.map(
        (rel) => `
        <article class="release-entry">
            <div class="release-header">
                <div>
                    <h3>Version ${escapeHtml(rel.version)} — ${escapeHtml(rel.stageLabel)}</h3>
                    <small style="color:var(--muted)">Release Date: ${escapeHtml(rel.date)}</small>
                </div>
                <span class="release-badge ${rel.status === 'Legacy' ? 'legacy' : ''}">${escapeHtml(rel.status)}</span>
            </div>
            <ul class="clean-list">
                ${rel.highlights.map((item) => `<li>${escapeHtml(item)}</li>`).join('')}
            </ul>
        </article>
    `
    ).join('');

    container.innerHTML = `
        <div class="page-container">
            <div class="page-hero">
                <div class="eyebrow">Version Control &amp; Traceability</div>
                <h1>PADE Release History</h1>
                <p>
                    Generated directly from the versioned <code>RELEASES</code> registry in <code>js/config.js</code>.
                    Only features actually implemented and verified in the codebase are listed.
                </p>
            </div>
            <div class="card">${entries}</div>
        </div>
    `;
}

export function renderPrivacyPage(container) {
    if (!container) return;
    container.innerHTML = `
        <div class="page-container">
            <div class="page-hero">
                <div class="eyebrow">Data Handling</div>
                <h1>Privacy Notice</h1>
                <p>How PADE Version ${escapeHtml(APP_META.version)} handles workspace credentials and uploaded PDF files.</p>
            </div>
            <div class="card">
                <h2>Current Stage (Stage 1 — Browser Session)</h2>
                <ul class="clean-list" style="margin-top:10px">
                    <li>No passwords or secrets are persisted in <code>localStorage</code>, <code>sessionStorage</code>, or plain-text JavaScript variables.</li>
                    <li>In Stage 1, assessment inputs and PDF file references remain exclusively in transient browser memory for the active session.</li>
                    <li>In Stage 4, authenticated sessions, projects, and PDF evidence will migrate to Supabase Auth, Postgres (with Row-Level Security), and private Storage buckets.</li>
                </ul>
            </div>
        </div>
    `;
}

export function renderDisclaimerPage(container) {
    if (!container) return;
    container.innerHTML = `
        <div class="page-container">
            <div class="page-hero">
                <div class="eyebrow">Regulatory &amp; Legal Notice</div>
                <h1>Regulatory &amp; Methodology Disclaimer</h1>
                <p>${escapeHtml(APP_META.disclaimer)}</p>
            </div>
            <div class="card">
                <div class="alert warn">${escapeHtml(APP_META.methodologyDisclaimer)}</div>
                <p class="card-sub" style="font-size:14px;color:#d0dcf0;margin-top:12px">
                    All scores, indices (PMOA-CI, RCI, PCI), adaptive matrix indicators, and Digital Regulatory Twin outputs are
                    analytical decision-support constructs intended for structured regulatory research and documentation organization.
                    They do not replace formal regulatory authority review (such as USFDA Request for Designation / OCP determinations)
                    and require independent scientific and regulatory validation prior to any submission or clinical decision.
                </p>
            </div>
        </div>
    `;
}

function renderIndexMethodologyView(container, { title, eyebrow, formula, variables, missingRule, onBack }) {
    if (!container) return;
    const rows = variables
        .map(
            (v) => `
        <tr>
            <td><strong>${escapeHtml(v.symbol)}</strong></td>
            <td>${escapeHtml(v.name)}</td>
            <td class="weight">${(v.weight * 100).toFixed(0)}%</td>
            <td>${escapeHtml(v.scale)}</td>
            <td>${escapeHtml(v.description)}</td>
        </tr>
    `
        )
        .join('');

    container.innerHTML = `
        <div class="page-container">
            <div class="page-hero">
                <div class="eyebrow">${escapeHtml(eyebrow)} • Methodology v${escapeHtml(METHODOLOGY_VERSION)}</div>
                <h1>${escapeHtml(title)}</h1>
                <p>${escapeHtml(APP_META.methodologyDisclaimer)}</p>
            </div>
            <div class="card">
                <h2>Formula</h2>
                <div class="formula"><code>${escapeHtml(formula)}</code></div>
                <div class="alert warn" style="margin-top:12px">
                    This index is a proposed PADE decision-support metric and is <strong>not</strong> a validated regulatory standard or FDA-prescribed formula.
                </div>
            </div>
            <div class="card">
                <h2>Variable Definitions, Permitted Scales &amp; Measurement</h2>
                <div class="table-wrap" style="margin-top:12px">
                    <table>
                        <thead>
                            <tr><th>Variable</th><th>Name</th><th>Weight</th><th>Permitted Scale</th><th>How It Is Measured</th></tr>
                        </thead>
                        <tbody>${rows}</tbody>
                    </table>
                </div>
            </div>
            <div class="card">
                <h2>Missing-Value Handling</h2>
                <p class="card-sub" style="font-size:14px;color:#dce6f5">${escapeHtml(missingRule)}</p>
                <div class="section-actions">
                    <button type="button" class="secondary-btn" id="methBackBtn">← Return</button>
                </div>
            </div>
        </div>
    `;

    container.querySelector('#methBackBtn')?.addEventListener('click', onBack);
}

export function renderRciMethodologyPage(container, onBack) {
    renderIndexMethodologyView(container, {
        title: 'Regulatory Complexity Index (RCI) Methodology',
        eyebrow: 'Conceptual Index Documentation',
        formula: 'RCI = 0.25E + 0.20J + 0.20C + 0.15S + 0.20M',
        variables: RCI_VARIABLES,
        missingRule:
            'Unassessed criteria (score 0) are excluded from PMOA/Risk calculations and flagged separately as missing evidence. Missing documentation or citation fields reduce E, J, C, S, and M transparently rather than fabricating fallback values.',
        onBack
    });
}

export function renderPciMethodologyPage(container, onBack) {
    renderIndexMethodologyView(container, {
        title: 'Submission Clarity Index (PCI) Methodology',
        eyebrow: 'Conceptual Index Documentation',
        formula: 'PCI = 0.20P + 0.20K + 0.20A + 0.20D + 0.20G',
        variables: PCI_VARIABLES,
        missingRule:
            'Each component is calculated directly from completed identity fields (P), constituent metadata (K), explicitly assessed C1–C4 criteria (A), uploaded M0–M6 modules (D), and jurisdiction/lifecycle readiness (G). Missing fields are itemized explicitly in View Calculation.',
        onBack
    });
}

let lastTriggerElement = null;

export function openCalculationModal(explanation, triggerEl = null) {
    const modal = $('calcModal');
    const body = $('calcModalBody');
    if (!modal || !body || !explanation) return;

    lastTriggerElement = triggerEl;
    setText('calcModalTitle', explanation.title);

    const inputsHtml = (explanation.inputs || [])
        .map(
            (inp) => `
        <tr>
            <td><strong>${escapeHtml(inp.label)}</strong></td>
            <td>${escapeHtml(inp.value)}</td>
        </tr>
    `
        )
        .join('');

    const weightingHtml = Array.isArray(explanation.weighting)
        ? `
            <div class="table-wrap">
                <table style="min-width:0">
                    <thead><tr><th>Criterion</th><th>Default</th><th>Active Input</th><th>Schema Norm.</th><th>PMOA Norm.</th></tr></thead>
                    <tbody>
                        ${explanation.weighting
                            .map(
                                (w) => `
                            <tr>
                                <td><strong>${escapeHtml(w.criterion)}</strong></td>
                                <td>${(w.defaultWeight * 100).toFixed(1)}%</td>
                                <td>${w.rawWeight.toFixed(2)}</td>
                                <td>${(w.schemaNormalizedWeight * 100).toFixed(1)}%</td>
                                <td>${w.pmoaNormalizedWeight === null ? 'Separate (Risk)' : `${(w.pmoaNormalizedWeight * 100).toFixed(1)}%`}</td>
                            </tr>
                        `
                            )
                            .join('')}
                    </tbody>
                </table>
            </div>
        `
        : `<p class="card-sub" style="margin-bottom:0;color:#dce6f5">${escapeHtml(explanation.weighting)}</p>`;

    const stepsHtml = (explanation.steps || [])
        .map((step) => `<li>${escapeHtml(step)}</li>`)
        .join('');

    const missingHtml =
        explanation.missingData && explanation.missingData.length
            ? `<div class="alert warn"><strong>Missing / Unassessed Data:</strong><ul class="clean-list" style="margin-top:6px">${explanation.missingData.map((m) => `<li>${escapeHtml(m)}</li>`).join('')}</ul></div>`
            : `<div class="alert good">No missing inputs detected for this calculation.</div>`;

    body.innerHTML = `
        <div class="calc-section">
            <span class="pill info">Methodology Version ${escapeHtml(explanation.methodologyVersion)}</span>
        </div>
        <div class="calc-section">
            <h4>Formula</h4>
            <div class="formula"><code>${escapeHtml(explanation.formula)}</code></div>
        </div>
        <div class="calc-section">
            <h4>Input Values</h4>
            <div class="table-wrap">
                <table style="min-width:0">
                    <tbody>${inputsHtml}</tbody>
                </table>
            </div>
        </div>
        <div class="calc-section">
            <h4>Weighting</h4>
            ${weightingHtml}
        </div>
        <div class="calc-section">
            <h4>Calculation Steps</h4>
            <ol class="clean-list">${stepsHtml}</ol>
        </div>
        <div class="calc-section">
            <h4>Computed Output</h4>
            <div class="alert good"><strong>${escapeHtml(explanation.output)}</strong></div>
        </div>
        <div class="calc-section">
            <h4>Missing Data Check</h4>
            ${missingHtml}
        </div>
        <div class="alert" style="font-size:12px;margin-bottom:0">${escapeHtml(explanation.disclaimer)}</div>
    `;

    show('calcModal');
    $('closeCalcModal')?.focus();
}

export function closeCalculationModal() {
    hide('calcModal');
    if (lastTriggerElement && typeof lastTriggerElement.focus === 'function') {
        lastTriggerElement.focus();
    }
    lastTriggerElement = null;
}

export function showToast(message, variant = 'good', durationMs = 4200) {
    const host = $('toastRegion');
    if (!host || !message) return;
    const item = document.createElement('div');
    item.className = `toast-item ${variant}`;
    item.textContent = message;
    host.appendChild(item);
    setTimeout(() => {
        item.remove();
    }, durationMs);
}
