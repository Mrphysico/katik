/**
 * PADE Configuration, Ownership Metadata, Methodology Constants & Release History
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

export const METHODOLOGY_VERSION = '1.0';

export const APP_META = Object.freeze({
    productName: 'PADE',
    frameworkName: 'PA-ITD',
    methodName: 'AW-PMOA',
    fullTitle: 'PADE | PA-ITD Digital Regulatory Twin',
    heading: 'PADE Digital Regulatory Twin',
    subtitle: 'Integrated Regulatory Intelligence for Combination Products',
    categoryLabel: 'Digital Regulatory Intelligence & Decision Support',
    platformLabel: 'Combination Product Regulatory Platform',
    version: '1.0.0',
    methodologyVersion: METHODOLOGY_VERSION,
    copyrightYear: 2026,
    releaseDate: '12 December 2026',
    author: 'Atharva Joshi',
    owner: 'Atharva Joshi',
    contactEmail: 'atharva.joshi@pade-regulatory.example',
    copyrightNotice: '© 2026 Atharva Joshi. All Rights Reserved.',
    productBanner: 'PADE – PA-ITD Digital Regulatory Twin | Version 1.0.0',
    ipRightsNotice:
        'Original software architecture, source code, interface design and documentation are subject to applicable intellectual property rights.',
    disclaimer:
        'Independent regulatory decision-support software. Not affiliated with or endorsed by the USFDA.',
    methodologyDisclaimer:
        'RCI, PCI, AW-PMOA, and Digital Regulatory Twin outputs represent a proposed PADE methodology / conceptual / experimental decision-support construct — not validated, not an FDA-prescribed formula.',
    description:
        'PADE (PA-ITD Digital Regulatory Twin) is an independently developed regulatory affairs decision-support software designed to integrate Primary Mode of Action assessment, evidence-based technical documentation, regulatory complexity assessment, adaptive assessment and lifecycle regulatory intelligence for pharmaceutical, biologic and medical-device combination products.',
    contributors: [
        {
            name: 'Atharva Joshi',
            role: 'Creator, Principal Software Author & Regulatory Framework Designer',
            contribution:
                'Original PA-ITD architecture, AW-PMOA methodology concept, RCI/PCI/Twin design, UI/UX ownership, and product direction.'
        }
    ]
});

export const FEATURE_CARDS = Object.freeze([
    {
        id: 'aw-pmoa',
        icon: 'pmoa',
        title: 'AW-PMOA Assessment Engine',
        description:
            'Proposed Adaptive Weighted PMOA scoring across C1–C5 criteria with transparent constituent-by-constituent evaluation.',
        actionLabel: 'Inspect Engine →',
        targetPublicView: 'architecture',
        targetAnchor: 'stage-pmoa',
        targetAppPage: 'matrix'
    },
    {
        id: 'pa-itd-docs',
        icon: 'docs',
        title: 'PA-ITD Documentation Architecture',
        description:
            'Structured M0–M6 regulatory technical documentation architecture mapping product, quality, nonclinical, clinical, and lifecycle evidence.',
        actionLabel: 'Explore M0–M6 →',
        targetPublicView: 'architecture',
        targetAnchor: 'pa-itd-modules',
        targetAppPage: 'modules'
    },
    {
        id: 'adaptive-assessment',
        icon: 'indices',
        title: 'Adaptive Regulatory Assessment',
        description:
            'Experimental Regulatory Complexity Index (RCI), Submission Clarity Index (PCI), and Adaptive Assessment Matrix.',
        actionLabel: 'View Indices Flow →',
        targetPublicView: 'architecture',
        targetAnchor: 'stage-adaptive',
        targetAppPage: 'dashboard'
    },
    {
        id: 'digital-twin',
        icon: 'twin',
        title: 'Digital Regulatory Twin',
        description:
            'Conceptual Digital Regulatory Intelligence & Decision Support pipeline integrating risk signals, pathways, and scenario exploration.',
        actionLabel: 'Explore Twin Flow →',
        targetPublicView: 'architecture',
        targetAnchor: 'stage-twin',
        targetAppPage: 'twin'
    }
]);

export const ARCHITECTURE_STAGES = Object.freeze([
    {
        step: 1,
        id: 'stage-product',
        title: 'Product Information',
        tag: 'Identity',
        summary: 'Capture product identity, category, intended use, and primary site of action.'
    },
    {
        step: 2,
        id: 'stage-constituents',
        title: 'Constituent Identification',
        tag: 'Constituents',
        summary: 'Define combination product constituents (Drug, Biologic, Medical Device) and their roles.'
    },
    {
        step: 3,
        id: 'stage-pmoa',
        title: 'PMOA Evaluation',
        tag: 'AW-PMOA',
        summary: 'Review C1–C5 criteria matrix and score each constituent independently on a structured scale.'
    },
    {
        step: 4,
        id: 'stage-evidence',
        title: 'Evidence Management',
        tag: 'Traceability',
        summary: 'Attach, verify, and map PDF technical evidence to criteria and documentation modules.'
    },
    {
        step: 5,
        id: 'stage-docs',
        title: 'PA-ITD Documentation',
        tag: 'M0–M6',
        summary: 'Track M0–M6 documentation completeness across strategy, quality, nonclinical, clinical, and lifecycle.'
    },
    {
        step: 6,
        id: 'stage-indices',
        title: 'Regulatory Indices',
        tag: 'RCI / PCI',
        summary: 'Compute conceptual PMOA Confidence, Regulatory Complexity Index (RCI), and Submission Clarity Index (PCI).'
    },
    {
        step: 7,
        id: 'stage-adaptive',
        title: 'Adaptive Assessment',
        tag: 'Matrix',
        summary: 'Compare constituent strengths across dimensions in the Adaptive Assessment Matrix.'
    },
    {
        step: 8,
        id: 'stage-twin',
        title: 'Digital Twin',
        tag: 'Simulation',
        summary: 'Execute the 6-engine conceptual Digital Regulatory Twin workflow and jurisdiction scenarios.'
    },
    {
        step: 9,
        id: 'stage-report',
        title: 'Integrated Reporting',
        tag: 'Output',
        summary: 'Compile a reproducible, print-ready regulatory assessment report directly from computed metrics.'
    }
]);

export const CRITERIA = Object.freeze([
    { id: 'C1', name: 'Mechanism-of-Action Strength', weight: 0.30 },
    { id: 'C2', name: 'Therapeutic Contribution', weight: 0.25 },
    { id: 'C3', name: 'Duration of Therapeutic Action', weight: 0.15 },
    { id: 'C4', name: 'Site of Action', weight: 0.10 },
    { id: 'C5', name: 'Risk Contribution', weight: 0.20 }
]);

export const MODULE_INFO = Object.freeze({
    M0: {
        title: 'Product Identification & PMOA Assessment',
        summary: 'Product details, constituent identity, intended use, and PMOA rationale.'
    },
    M1: {
        title: 'Administrative & Regulatory Strategy',
        summary: 'Regulatory pathway, application type, jurisdiction, and administrative records.'
    },
    M2: {
        title: 'Benefit–Risk Summary',
        summary: 'Benefits, risks, uncertainty, evidence, and justification.'
    },
    M3: {
        title: 'Integrated Quality / Manufacturing / Interaction',
        summary: 'Constituent specifications, CPPs, CQAs, iCQAs, and interaction evidence.'
    },
    M4: {
        title: 'Nonclinical Evidence',
        summary: 'Pharmacology, toxicology, biocompatibility, and performance.'
    },
    M5: {
        title: 'Clinical Evidence',
        summary: 'Clinical protocols, outcomes, safety, and performance.'
    },
    M6: {
        title: 'Lifecycle Regulatory Intelligence',
        summary: 'Change management, post-market information, and regulatory updates.'
    }
});

export const PATHWAY_BASELINES = Object.freeze([
    { name: 'FDA / United States', baseline: 485 },
    { name: 'EU', baseline: 515 },
    { name: 'PMDA / Japan', baseline: 450 },
    { name: 'NMPA / China', baseline: 520 },
    { name: 'CDSCO / India', baseline: 420 },
    { name: 'MHRA / United Kingdom', baseline: 450 },
    { name: 'Health Canada', baseline: 480 },
    { name: 'TGA / Australia', baseline: 430 },
    { name: 'HSA / Singapore', baseline: 390 },
    { name: 'MFDS / South Korea', baseline: 460 },
    { name: 'ANVISA / Brazil', baseline: 540 }
]);

/**
 * Release History — ONLY lists features actually implemented in the codebase.
 */
export const RELEASES = Object.freeze([
    {
        version: '1.0.0',
        stageLabel: 'Stage 1 — Identity, Ownership & Modular Foundation',
        date: '12 December 2026',
        status: 'Current',
        highlights: [
            'Rebranded platform identity to PADE (PA-ITD Digital Regulatory Twin) with version 1.0.0 and author metadata configured in js/config.js.',
            'Created original geometric SVG logo (/public/logo.svg) and favicon (/public/favicon.svg) with zero third-party artwork.',
            'Refactored single-file prototype into modular Vite + vanilla JS ES modules (/css and /js) while preserving untouched v0.1 source in /legacy.',
            'Redesigned Welcome page with top navigation (Home, Architecture, Features, About), four feature cards with custom SVG icons, and developer attribution.',
            'Added dedicated Architecture page featuring a 9-stage SVG and CSS workflow diagram plus PA-ITD M0–M6 overview.',
            'Added About PADE, IP & Software Credits, Release History, Privacy, and Disclaimer pages.',
            'Added persistent copyright footer and USFDA non-affiliation disclaimer across every application view and generated report page.',
            'Extracted pure calculation functions into js/calculations.js (METHODOLOGY_VERSION = "1.0") and added keyboard navigation and ARIA landmarks.'
        ]
    },
    {
        version: '0.1.0',
        stageLabel: 'Legacy Single-File Prototype',
        date: 'Archived Baseline',
        status: 'Legacy',
        highlights: [
            'Original single-file HTML prototype ("PA-ITD | Digital Regulatory Twin") preserved untouched in /legacy/nootp file.txt.',
            'Included welcome view, simulated prototype login modal, product/2-constituent setup, C1–C5 scoring, M0–M6 PDF selection, dashboard, twin simulator, and 5-page print report.'
        ]
    }
]);

export const SOFTWARE_CREDITS = Object.freeze({
    originalModules: [
        { path: 'index.html', purpose: 'Application shell, public navigation, accessible workspace landmarks, and print mount.' },
        { path: 'css/tokens.css, layout.css, components.css, report.css', purpose: 'Original theme tokens, responsive layouts, UI components, and A4 print stylesheet.' },
        { path: 'public/logo.svg, public/favicon.svg', purpose: 'Original hand-authored PADE geometric SVG vector logo and favicon.' },
        { path: 'js/config.js', purpose: 'PADE ownership constants, methodology metadata, module definitions, and release history.' },
        { path: 'js/state.js', purpose: 'Centralized reactive state management and reset lifecycle.' },
        { path: 'js/calculations.js', purpose: 'Pure, deterministic PMOA, index, and twin calculation functions (METHODOLOGY_VERSION = "1.0").' },
        { path: 'js/ui.js & js/main.js', purpose: 'Accessible page rendering, SPA routing, modal keyboard handling, and global copyright footer.' },
        { path: 'js/evidence.js, modules.js, twin.js, report.js, auth.js, storage.js', purpose: 'Modular domain controllers for M0–M6 uploads, twin workflow, reports, and session flow.' }
    ],
    externalLibraries: [
        {
            name: 'Vite',
            version: '^6.0.5',
            license: 'MIT License',
            role: 'Development server and static production bundler (build tooling only; not redistributed as authored IP).',
            url: 'https://vite.dev'
        },
        {
            name: 'Vitest',
            version: '^2.1.8',
            license: 'MIT License',
            role: 'Automated unit test runner (devDependency).',
            url: 'https://vitest.dev'
        },
        {
            name: 'jsdom',
            version: '^25.0.1',
            license: 'MIT License',
            role: 'DOM test environment for Vitest (devDependency).',
            url: 'https://github.com/jsdom/jsdom'
        }
    ],
    thirdPartyApis: [
        {
            name: 'Browser Web APIs (DOM, History API, Print Media)',
            provider: 'W3C / WHATWG Browser Standards',
            usage: 'Client-side routing, accessible form interaction, and A4 print report output.'
        },
        {
            name: 'Supabase (Auth, Postgres, Storage)',
            provider: 'Supabase Inc. (Apache-2.0 / MIT client planned for Stage 4)',
            usage: 'Planned backend authentication, Row-Level Security persistence, and PDF object storage (not yet connected in Stage 1).'
        }
    ],
    aiDisclosure:
        'Portions of software refactoring, modularization scaffolding, and test boilerplate were assisted by AI engineering tools under the explicit specification, review, architectural control, and modification of Atharva Joshi. No ownership is claimed over third-party open-source packages or standard browser APIs.'
});
