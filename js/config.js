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
        'Proposed PADE methodology (AW-PMOA, RCI, PCI, and Digital Regulatory Twin) is conceptual and experimental — not validated, not an FDA-prescribed formula.',
    description:
        'PADE (PA-ITD Digital Regulatory Twin) is an independently developed regulatory affairs decision-support software designed to integrate Primary Mode of Action assessment, evidence-based technical documentation, regulatory complexity assessment, adaptive assessment and lifecycle regulatory intelligence for pharmaceutical, biologic and medical-device combination products.',
    contributors: [
        {
            name: 'Atharva Joshi',
            role: 'Creator, Principal Software Author & Regulatory Framework Designer',
            contribution:
                'Original PA-ITD architecture, AW-PMOA methodology concept, RCI/PCI/Twin design, UI/UX ownership, and product direction.'
        },
        {
            name: 'Purvi Shah',
            role: 'Contributor',
            contribution:
                'PADE Version 1.0.0 credited contributor (refer to 07_Ownership_Documents for formal allocation).'
        }
    ]
});

export const SESSION_TIMEOUT_MS = 30 * 60 * 1000; // 30 minutes inactivity timeout
export const SESSION_WARNING_MS = 28 * 60 * 1000; // Warning 2 minutes before expiry
export const AUTOSAVE_DEBOUNCE_MS = 2500;

export const RISK_SEVERITIES = Object.freeze(['Low', 'Medium', 'High', 'Critical']);
export const RISK_PROBABILITIES = Object.freeze(['Low', 'Medium', 'High']);
export const RISK_STATUSES = Object.freeze(['Open', 'Mitigated', 'Closed']);

export const ROLE_DB_TO_LABEL = Object.freeze({
    administrator: 'Administrator',
    regulatory_affairs_researcher: 'Regulatory Affairs Researcher',
    scientific_reviewer: 'Scientific Reviewer',
    quality_assurance_reviewer: 'Quality Assurance Reviewer',
    read_only_user: 'Read-only User'
});

export const ROLE_LABEL_TO_DB = Object.freeze(
    Object.fromEntries(Object.entries(ROLE_DB_TO_LABEL).map(([k, v]) => [v, k]))
);

export const USER_ROLES = Object.freeze([
    'Administrator',
    'Regulatory Affairs Researcher',
    'Scientific Reviewer',
    'Quality Assurance Reviewer',
    'Read-only User'
]);

export const PRODUCT_CATEGORIES = Object.freeze([
    'Drug–Device Combination',
    'Biologic–Device Combination',
    'Drug–Biologic Combination',
    'Drug–Device–Biologic Combination',
    'Other Combination Product'
]);

export const ROUTES_OF_ADMINISTRATION = Object.freeze([
    'Subcutaneous (SC)',
    'Intravenous (IV)',
    'Intramuscular (IM)',
    'Oral',
    'Inhalation / Pulmonary',
    'Topical / Transdermal',
    'Ophthalmic',
    'Local Surgical / Implantable',
    'Intradermal',
    'Other'
]);

export const DOSAGE_FORMS = Object.freeze([
    'Prefilled Syringe',
    'Auto-Injector / Pen Injector',
    'Drug-Eluting Stent / Coated Implant',
    'Transdermal Patch / Microneedle Array',
    'Metered-Dose / Dry Powder Inhaler',
    'Vial + Dedicated Delivery Device (Co-packaged)',
    'Wound Matrix / Biologic Scaffold',
    'Ophthalmic Delivery System',
    'Other Combination Form'
]);

export const DEVELOPMENT_STAGES = Object.freeze([
    'Discovery / Concept',
    'Preclinical / Nonclinical',
    'Pre-IND / RFD Preparation',
    'Phase I Clinical',
    'Phase II Clinical',
    'Phase III / Pivotal',
    'Marketing Application / Pre-Submission',
    'Approved / Post-Market Lifecycle'
]);

export const TARGET_JURISDICTIONS = Object.freeze([
    'USFDA (United States)',
    'EMA (European Union)',
    'CDSCO (India)',
    'PMDA (Japan)',
    'MHRA (United Kingdom)',
    'Health Canada',
    'TGA (Australia)',
    'NMPA (China)',
    'HSA (Singapore)',
    'MFDS (South Korea)',
    'ANVISA (Brazil)'
]);

export const CONSTITUENT_TYPES = Object.freeze([
    'Drug',
    'Biological product',
    'Medical device'
]);

export const SCORE_DEFINITIONS = Object.freeze([
    { score: 0, label: 'No evidence / not assessed', note: 'Excluded from calculation and flagged as missing; not treated as zero contribution.' },
    { score: 1, label: 'Very low contribution', note: 'Minimal or incidental role backed by weak or indirect evidence.' },
    { score: 2, label: 'Low contribution', note: 'Secondary supportive action with limited therapeutic impact.' },
    { score: 3, label: 'Moderate contribution', note: 'Material or shared therapeutic/risk contribution.' },
    { score: 4, label: 'High contribution', note: 'Substantial direct contribution supported by strong evidence.' },
    { score: 5, label: 'Very high contribution', note: 'Primary or decisive contribution backed by definitive evidence.' }
]);

export const CONFIDENCE_LEVELS = Object.freeze(['Low', 'Medium', 'High']);

export const DEFAULT_WEIGHTS = Object.freeze({
    C1: 0.30,
    C2: 0.25,
    C3: 0.15,
    C4: 0.10,
    C5: 0.20
});

export const CRITERIA = Object.freeze([
    {
        id: 'C1',
        name: 'Mechanism-of-Action Strength',
        domain: 'PMOA',
        weight: 0.30,
        evaluates: 'Directness and mechanistic strength in producing the primary intended therapeutic effect.',
        anchors: {
            1: 'Very low: indirect or ancillary mechanism only',
            2: 'Low: minor supportive pharmacological/physical mechanism',
            3: 'Moderate: meaningful shared mechanism of action',
            4: 'High: direct major therapeutic mechanism',
            5: 'Very high: primary, dominant mechanism driving intended use'
        },
        interpretation: 'Higher C1 indicates stronger mechanistic contribution to PMOA.'
    },
    {
        id: 'C2',
        name: 'Therapeutic Contribution',
        domain: 'PMOA',
        weight: 0.25,
        evaluates: 'Relative magnitude of therapeutic outcome contributed compared with other constituents.',
        anchors: {
            1: 'Very low: negligible clinical or functional benefit alone',
            2: 'Low: minor incremental benefit to overall efficacy',
            3: 'Moderate: material / shared therapeutic contribution',
            4: 'High: major driver of clinical efficacy endpoint',
            5: 'Very high: decisive / essential therapeutic contribution'
        },
        interpretation: 'Higher C2 indicates greater relative therapeutic contribution.'
    },
    {
        id: 'C3',
        name: 'Duration of Therapeutic Action',
        domain: 'PMOA',
        weight: 0.15,
        evaluates: 'Temporal persistence and therapeutic relevance over the treatment window.',
        anchors: {
            1: 'Very low: transient delivery-only or momentary presence',
            2: 'Low: brief action relative to clinical window',
            3: 'Moderate: intermediate sustained relevance',
            4: 'High: prolonged action covering most of clinical course',
            5: 'Very high: sustained / decisive duration driving outcome'
        },
        interpretation: 'Higher C3 indicates sustained therapeutic relevance.'
    },
    {
        id: 'C4',
        name: 'Site of Action',
        domain: 'PMOA',
        weight: 0.10,
        evaluates: 'Site-specific contribution at the anatomical or physiological target site.',
        anchors: {
            1: 'Very low: no site-specific therapeutic action',
            2: 'Low: general localization without target specificity',
            3: 'Moderate: relevant localized or targeted action',
            4: 'High: strong site-directed therapeutic interaction',
            5: 'Very high: dominant site-specific therapeutic determinant'
        },
        interpretation: 'Higher C4 indicates stronger site-specific contribution.'
    },
    {
        id: 'C5',
        name: 'Risk Contribution',
        domain: 'Risk',
        weight: 0.20,
        evaluates: 'Clinically significant safety, toxicity, or failure-mode risk associated with the constituent.',
        anchors: {
            1: 'Very low: minimal incremental safety risk',
            2: 'Low: minor manageable safety/device risk',
            3: 'Moderate: material clinical or engineering risk requiring mitigation',
            4: 'High: serious safety/performance hazard profile',
            5: 'Very high: critical / life-threatening risk determinant'
        },
        interpretation: 'C5 is a separate regulatory-risk dimension (R = 0.20·C5), never included inside PMOA score P.'
    }
]);

export const RCI_VARIABLES = Object.freeze([
    { symbol: 'E', name: 'Evidence Completeness', weight: 0.25, scale: '0–100', description: 'Combined proportion of M0–M6 documentation uploaded and assessed criteria backed by supporting documents.' },
    { symbol: 'J', name: 'Justification Completeness', weight: 0.20, scale: '0–100', description: 'Proportion of criterion slots containing substantive scientific justification.' },
    { symbol: 'C', name: 'Scoring Consistency', weight: 0.20, scale: '0–100', description: 'Assessment coverage parity across constituents and score-to-justification/confidence alignment.' },
    { symbol: 'S', name: 'Source Quality', weight: 0.15, scale: '0–100', description: 'Proportion of assessed criteria containing full citation metadata (reference number, page, date, reviewer, confidence).' },
    { symbol: 'M', name: 'Module Coverage', weight: 0.20, scale: '0–100', description: 'Percentage of M0–M6 PA-ITD modules populated with documentation inputs.' }
]);

export const PCI_VARIABLES = Object.freeze([
    { symbol: 'P', name: 'Product Identity Completeness', weight: 0.20, scale: '0–100', description: 'Proportion of the 11 user-entered product identity fields completed.' },
    { symbol: 'K', name: 'Constituent Completeness', weight: 0.20, scale: '0–100', description: 'Proportion of the 10 metadata fields completed across all configured constituents.' },
    { symbol: 'A', name: 'PMOA Assessment Completeness', weight: 0.20, scale: '0–100', description: 'Proportion of C1–C4 PMOA criteria explicitly assessed (scores 1–5; 0/unassessed excluded).' },
    { symbol: 'D', name: 'Documentation Completeness', weight: 0.20, scale: '0–100', description: 'Percentage of M0–M6 PA-ITD documentation modules populated.' },
    { symbol: 'G', name: 'Global & Lifecycle Readiness', weight: 0.20, scale: '0–100', description: 'Target jurisdiction selection completeness combined with M1 strategy and M6 lifecycle coverage.' }
]);

export const FEATURE_CARDS = Object.freeze([
    {
        id: 'aw-pmoa',
        icon: 'pmoa',
        title: 'AW-PMOA Assessment Engine',
        description:
            'Proposed Adaptive Weighted PMOA scoring separating C1–C4 therapeutic contribution from C5 risk, with normalized weights and missing-evidence exclusion.',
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
            'Experimental Regulatory Complexity Index (RCI), Submission Clarity Index (PCI), View Calculation breakdowns, and multi-constituent matrix.',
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
    { step: 1, id: 'stage-product', title: 'Product Information', tag: 'Identity', summary: 'Capture 12 product identity attributes including category, route, dosage form, stage, and target jurisdictions.' },
    { step: 2, id: 'stage-constituents', title: 'Constituent Identification', tag: '2+ Constituents', summary: 'Configure two or more Drug, Biological product, or Medical device constituents with 10 structured attributes.' },
    { step: 3, id: 'stage-pmoa', title: 'PMOA Evaluation', tag: 'AW-PMOA', summary: 'Evaluate C1–C4 PMOA separately from C5 Risk with scoring anchors, evidence fields, and normalized weights.' },
    { step: 4, id: 'stage-evidence', title: 'Evidence Management', tag: 'Traceability', summary: 'Attach, verify, and map PDF technical evidence to criteria and documentation modules.' },
    { step: 5, id: 'stage-docs', title: 'PA-ITD Documentation', tag: 'M0–M6', summary: 'Track M0–M6 documentation completeness across strategy, quality, nonclinical, clinical, and lifecycle.' },
    { step: 6, id: 'stage-indices', title: 'Regulatory Indices', tag: 'RCI / PCI', summary: 'Compute conceptual PMOA Confidence, Regulatory Complexity Index (RCI), and Submission Clarity Index (PCI).' },
    { step: 7, id: 'stage-adaptive', title: 'Adaptive Assessment', tag: 'Matrix', summary: 'Compare constituent strengths across dimensions with full View Calculation breakdowns.' },
    { step: 8, id: 'stage-twin', title: 'Digital Twin', tag: 'Simulation', summary: 'Execute the 6-engine conceptual Digital Regulatory Twin workflow and jurisdiction scenarios.' },
    { step: 9, id: 'stage-report', title: 'Integrated Reporting', tag: 'Output', summary: 'Compile a reproducible, print-ready regulatory assessment report directly from the single computed result object.' }
]);

export const EVIDENCE_TYPES = Object.freeze([
    'Study report',
    'Specification',
    'Protocol',
    'SOP / Manufacturing record',
    'Risk management file',
    'Clinical evaluation report',
    'Regulatory correspondence',
    'Other'
]);

export const EVIDENCE_CLASSIFICATIONS = Object.freeze([
    'Clinical evidence',
    'Nonclinical evidence',
    'CMC evidence',
    'Device performance evidence',
    'Biological characterisation',
    'Manufacturing evidence',
    'Stability evidence',
    'Risk assessment',
    'Regulatory correspondence'
]);

export const EVIDENCE_STATUSES = Object.freeze([
    'Not uploaded',
    'Uploaded',
    'Under review',
    'Accepted',
    'Rejected',
    'Requires revision',
    'Superseded'
]);

export const MODULE_APPROVAL_STATUSES = Object.freeze([
    'Draft',
    'Pending Review',
    'Approved',
    'Requires Revision',
    'Rejected'
]);

export const M0_CHECKLIST = Object.freeze([
    {
        id: '0.1',
        key: '0.1',
        title: 'Product Identification',
        label: 'Product Identification',
        description: 'Core combination product name, internal identifier, description, dosage form, and baseline version.',
        module: 'M0',
        required: true
    },
    {
        id: '0.2',
        key: '0.2',
        title: 'Intended Use and Indication',
        label: 'Intended Use and Indication',
        description: 'Documented clinical indication, target patient population, route of administration, and site of action.',
        module: 'M0',
        required: true
    },
    {
        id: '0.3',
        key: '0.3',
        title: 'Product Composition',
        label: 'Product Composition',
        description: 'Qualitative and quantitative composition, delivery configuration, and integrated packaging format.',
        module: 'M0',
        required: true
    },
    {
        id: '0.4',
        key: '0.4',
        title: 'Constituent-Component Identification',
        label: 'Constituent-Component Identification',
        description: 'Characterization of all drug, biologic, and medical-device constituent components, CQAs, and roles.',
        module: 'M0',
        required: true
    },
    {
        id: '0.5',
        key: '0.5',
        title: 'Combination Product Classification',
        label: 'Combination Product Classification',
        description: 'Formal classification rationale (single-entity, co-packaged, or cross-labeled combination product).',
        module: 'M0',
        required: true
    },
    {
        id: '0.6',
        key: '0.6',
        title: 'Regulatory Jurisdiction Assessment',
        label: 'Regulatory Jurisdiction Assessment',
        description: 'Jurisdictional applicability evaluation across USFDA, EMA, CDSCO, and other target regulatory authorities.',
        module: 'M0',
        required: true
    },
    {
        id: '0.7',
        key: '0.7',
        title: 'Lead FDA Center Assessment',
        label: 'Lead FDA Center Assessment',
        description: 'Center assignment analysis (CDER, CBER, CDRH) and Request for Designation (RFD/Pre-RFD) rationale.',
        module: 'M0',
        required: true
    },
    {
        id: '0.8',
        key: '0.8',
        title: 'PMOA Assessment',
        label: 'PMOA Assessment',
        description: 'Primary Mode of Action evaluation separating therapeutic contribution (C1–C4) from risk profile (C5).',
        module: 'M0',
        required: true
    },
    {
        id: '0.9',
        key: '0.9',
        title: 'PMOA Evidence Mapping',
        label: 'PMOA Evidence Mapping',
        description: 'Source-to-criterion traceability linking scientific reports, references, and page citations to PMOA scores.',
        module: 'M0',
        required: true
    },
    {
        id: '0.10',
        key: '0.10',
        title: 'Regulatory Pathway Assessment',
        label: 'Regulatory Pathway Assessment',
        description: 'Primary and secondary marketing pathway evaluation (NDA, BLA, PMA, 510(k), MAA) and inter-center consults.',
        module: 'M0',
        required: true
    },
    {
        id: '0.11',
        key: '0.11',
        title: 'Regulatory Designation Assessment',
        label: 'Regulatory Designation Assessment',
        description: 'Eligibility review for expedited or special regulatory designations (Breakthrough, Orphan, Fast Track, Priority).',
        module: 'M0',
        required: true
    },
    {
        id: '0.12',
        key: '0.12',
        title: 'Regulatory Complexity Assessment',
        label: 'Regulatory Complexity Assessment',
        description: 'Structured evaluation of cross-constituent technical, evidentiary, and multi-jurisdiction complexity factors.',
        module: 'M0',
        required: true
    },
    {
        id: '0.13',
        key: '0.13',
        title: 'Regulatory Gap Analysis',
        label: 'Regulatory Gap Analysis',
        description: 'Identification of missing, incomplete, or inconsistent preclinical, clinical, CMC, or device evidence.',
        module: 'M0',
        required: true
    },
    {
        id: '0.14',
        key: '0.14',
        title: 'Regulatory Intelligence Database',
        label: 'Regulatory Intelligence Database',
        description: 'Precedent combination product approvals, RFD decisions, guidance benchmarks, and predicate log.',
        module: 'M0',
        required: true
    },
    {
        id: '0.15',
        key: '0.15',
        title: 'Regulatory Evidence Readiness Assessment',
        label: 'Regulatory Evidence Readiness Assessment',
        description: 'Consolidated M0 dossier readiness sign-off confirming evidence completeness prior to downstream submission work.',
        module: 'M0',
        required: true
    }
]);

export const LEGACY_M0_CHECKLIST_MAP = Object.freeze({
    'M0-1': '0.1',
    'M0-2': '0.4',
    'M0-3': '0.8'
});

export const M1_CHECKLIST = Object.freeze([
    {
        id: '1.1',
        key: '1.1',
        title: 'Administrative Information',
        label: 'Administrative Information',
        description: 'Core submission identifiers, dossier control records, forms, and cover administrative metadata.',
        module: 'M1',
        required: true
    },
    {
        id: '1.2',
        key: '1.2',
        title: 'Applicant/Sponsor Information',
        label: 'Applicant/Sponsor Information',
        description: 'Legal sponsor/applicant entity details, authorized regulatory representative, and contact records.',
        module: 'M1',
        required: true
    },
    {
        id: '1.3',
        key: '1.3',
        title: 'Product Regulatory History',
        label: 'Product Regulatory History',
        description: 'Prior INDs, IDEs, PMAs, NDAs, BLAs, 510(k)s, foreign authorizations, and historical agency actions.',
        module: 'M1',
        required: true
    },
    {
        id: '1.4',
        key: '1.4',
        title: 'Regulatory Classification Statement',
        label: 'Regulatory Classification Statement',
        description: 'Formal regulatory classification basis under applicable drug, biologic, medical-device, or combination provisions.',
        module: 'M1',
        required: true
    },
    {
        id: '1.5',
        key: '1.5',
        title: 'Combination Product Designation',
        label: 'Combination Product Designation',
        description: 'Written combination product status determination under 21 CFR Part 3 (or global equivalent).',
        module: 'M1',
        required: true
    },
    {
        id: '1.6',
        key: '1.6',
        title: 'PMOA Justification',
        label: 'PMOA Justification',
        description: 'Detailed regulatory narrative justifying the Primary Mode of Action (AW-PMOA output & scientific basis).',
        module: 'M1',
        required: true
    },
    {
        id: '1.7',
        key: '1.7',
        title: 'Regulatory Pathway Justification',
        label: 'Regulatory Pathway Justification',
        description: 'Selection rationale for the chosen marketing application pathway across target jurisdictions.',
        module: 'M1',
        required: true
    },
    {
        id: '1.8',
        key: '1.8',
        title: 'FDA Jurisdiction and Center Assignment',
        label: 'FDA Jurisdiction and Center Assignment',
        description: 'Lead FDA Center (CDER, CBER, CDRH) assignment rationale, OCP RFD records, and inter-center consult roles.',
        module: 'M1',
        required: true
    },
    {
        id: '1.9',
        key: '1.9',
        title: 'Regulatory Strategy',
        label: 'Regulatory Strategy',
        description: 'Master global and regional regulatory filing plan sequencing nonclinical, CMC/quality, and clinical milestones.',
        module: 'M1',
        required: true
    },
    {
        id: '1.10',
        key: '1.10',
        title: 'FDA Interaction and Meeting Strategy',
        label: 'FDA Interaction and Meeting Strategy',
        description: 'Planned Pre-RFD, Pre-IND, Pre-Sub (Q-Sub), End-of-Phase, and agency correspondence governance.',
        module: 'M1',
        required: true
    },
    {
        id: '1.11',
        key: '1.11',
        title: 'Pre-Submission Strategy',
        label: 'Pre-Submission Strategy',
        description: 'Pre-submission briefing package plan, key regulatory questions, and agency feedback alignment objectives.',
        module: 'M1',
        required: true
    },
    {
        id: '1.12',
        key: '1.12',
        title: 'Application/Submissions Strategy',
        label: 'Application/Submissions Strategy',
        description: 'Dossier structure (eCTD/STED/hybrid), filing waves, cross-referenced master files, and submission timeline plan.',
        module: 'M1',
        required: true
    },
    {
        id: '1.13',
        key: '1.13',
        title: 'Global Regulatory Jurisdiction Mapping',
        label: 'Global Regulatory Jurisdiction Mapping',
        description: 'Cross-jurisdiction requirement matrix mapping USFDA, EMA, CDSCO, PMDA, and MHRA regulatory differences.',
        module: 'M1',
        required: true
    },
    {
        id: '1.14',
        key: '1.14',
        title: 'Labeling Strategy',
        label: 'Labeling Strategy',
        description: 'Target Product Profile, Prescribing Information, UDI/device labeling alignment, and core safety labeling strategy.',
        module: 'M1',
        required: true
    },
    {
        id: '1.15',
        key: '1.15',
        title: 'Instructions for Use',
        label: 'Instructions for Use',
        description: 'Human-factors validated Instructions for Use (IFU) plan covering constituent delivery, handling, and disposal.',
        module: 'M1',
        required: true
    },
    {
        id: '1.16',
        key: '1.16',
        title: 'Regulatory Commitments',
        label: 'Regulatory Commitments',
        description: 'Tracked pre-approval agreements, post-marketing requirements (PMRs/PMCs), and authority commitments register.',
        module: 'M1',
        required: true
    },
    {
        id: '1.17',
        key: '1.17',
        title: 'Regulatory Traceability Matrix',
        label: 'Regulatory Traceability Matrix',
        description: 'End-to-end linkage between M0–M6 documentation, PMOA criteria, quality attributes, and regulatory claims.',
        module: 'M1',
        required: true
    },
    {
        id: '1.18',
        key: '1.18',
        title: 'Post-Market Strategy',
        label: 'Post-Market Strategy',
        description: 'Combination product post-marketing safety reporting (21 CFR Part 4B), PMS plan, and change-control governance.',
        module: 'M1',
        required: true
    }
]);

export const LEGACY_M1_CHECKLIST_MAP = Object.freeze({
    'M1-1': '1.7',
    'M1-2': '1.10',
    'M1-3': '1.12'
});

/**
 * Module M2 required 17-item grouped checklist (single source of truth).
 * IDs 2.1 through 2.17 organized into 4 groups (6 / 4 / 5 / 2 items).
 */
export const M2_CHECKLIST = Object.freeze([
    // Group 1: Foundational & Component (6 items)
    {
        id: '2.1',
        key: '2.1',
        title: 'Executive Product Summary',
        label: 'Executive Product Summary',
        description: 'High-level regulatory and scientific executive summary across all constituent components.',
        group: 'Foundational & Component',
        module: 'M2',
        required: true
    },
    {
        id: '2.2',
        key: '2.2',
        title: 'Overall Product Description',
        label: 'Overall Product Description',
        description: 'Comprehensive integrated physical, chemical, biological, and device architecture description.',
        group: 'Foundational & Component',
        module: 'M2',
        required: true
    },
    {
        id: '2.3',
        key: '2.3',
        title: 'Constituent-Component Summary',
        label: 'Constituent-Component Summary',
        description: 'Cross-constituent summary detailing roles, interfaces, and combined intended therapeutic function.',
        group: 'Foundational & Component',
        module: 'M2',
        required: true
    },
    {
        id: '2.4',
        key: '2.4',
        title: 'Drug Component Quality Summary',
        label: 'Drug Component Quality Summary',
        description: 'Quality Overall Summary (QOS) for drug constituent specification, impurities, and control strategy.',
        group: 'Foundational & Component',
        module: 'M2',
        required: true
    },
    {
        id: '2.5',
        key: '2.5',
        title: 'Biologic Component Quality Summary',
        label: 'Biologic Component Quality Summary',
        description: 'Quality summary for biological constituent characterization, potency, immunogenicity, and sterility.',
        group: 'Foundational & Component',
        module: 'M2',
        required: true
    },
    {
        id: '2.6',
        key: '2.6',
        title: 'Device Component Quality Summary',
        label: 'Device Component Quality Summary',
        description: 'Device design controls, materials, verification/validation, and performance quality summary.',
        group: 'Foundational & Component',
        module: 'M2',
        required: true
    },

    // Group 2: Integration & Quality (4 items)
    {
        id: '2.7',
        key: '2.7',
        title: 'Integrated Quality Summary',
        label: 'Integrated Quality Summary',
        description: 'Combined finished combination-product quality profile bridging constituent-level specifications.',
        group: 'Integration & Quality',
        module: 'M2',
        required: true
    },
    {
        id: '2.8',
        key: '2.8',
        title: 'Integrated Manufacturing Summary',
        label: 'Integrated Manufacturing Summary',
        description: 'Co-packaging, co-formulation, assembly, sterilization, and 21 CFR Part 4 CGMP process summary.',
        group: 'Integration & Quality',
        module: 'M2',
        required: true
    },
    {
        id: '2.9',
        key: '2.9',
        title: 'Integrated Interaction Summary',
        label: 'Integrated Interaction Summary',
        description: 'Physicochemical, leachables/extractables, compatibility, and delivery-interface interaction summary.',
        group: 'Integration & Quality',
        module: 'M2',
        required: true
    },
    {
        id: '2.10',
        key: '2.10',
        title: 'Interaction Critical Quality Attribute Summary',
        label: 'Interaction Critical Quality Attribute Summary',
        description: 'Identification and control of interaction CQAs (iCQAs) emerging from constituent interfaces.',
        group: 'Integration & Quality',
        module: 'M2',
        required: true
    },

    // Group 3: Assessment & Confidence (5 items)
    {
        id: '2.11',
        key: '2.11',
        title: 'Integrated Nonclinical Summary',
        label: 'Integrated Nonclinical Summary',
        description: 'Bridging pharmacology, pharmacokinetics, biocompatibility, and toxicology overall summary.',
        group: 'Assessment & Confidence',
        module: 'M2',
        required: true
    },
    {
        id: '2.12',
        key: '2.12',
        title: 'Integrated Clinical Summary',
        label: 'Integrated Clinical Summary',
        description: 'Integrated clinical efficacy, device usability/human factors, and combined safety summary.',
        group: 'Assessment & Confidence',
        module: 'M2',
        required: true
    },
    {
        id: '2.13',
        key: '2.13',
        title: 'Integrated PMOA Summary',
        label: 'Integrated PMOA Summary',
        description: 'Integrated synthesis of AW-PMOA scoring, constituent differentiation, and supporting evidence.',
        group: 'Assessment & Confidence',
        module: 'M2',
        required: true
    },
    {
        id: '2.14',
        key: '2.14',
        title: 'Integrated Benefit–Risk Summary',
        label: 'Integrated Benefit–Risk Summary',
        description: 'Structured benefit–risk justification linking clinical value against residual constituent risks.',
        group: 'Assessment & Confidence',
        module: 'M2',
        required: true
    },
    {
        id: '2.15',
        key: '2.15',
        title: 'Integrated Risk Summary',
        label: 'Integrated Risk Summary',
        description: 'Residual risk evaluation, ISO 14971 / ICH Q9 controls, and cross-constituent uncertainty analysis.',
        group: 'Assessment & Confidence',
        module: 'M2',
        required: true
    },

    // Group 4: Readiness & Output (2 items)
    {
        id: '2.16',
        key: '2.16',
        title: 'Evidence Confidence Summary',
        label: 'Evidence Confidence Summary',
        description: 'Overall dossier evidence completeness, source reliability, and confidence index synthesis.',
        group: 'Readiness & Output',
        module: 'M2',
        required: true
    },
    {
        id: '2.17',
        key: '2.17',
        title: 'Overall Regulatory Readiness Summary',
        label: 'Overall Regulatory Readiness Summary',
        description: 'Consolidated readiness gate review summarizing gaps, commitments, and submission preparedness.',
        group: 'Readiness & Output',
        module: 'M2',
        required: true
    }
]);

export const LEGACY_M2_CHECKLIST_MAP = Object.freeze({
    'M2-1': '2.14',
    'M2-2': '2.15',
    'M2-3': ''
});

/**
 * Module M4 required 20-item grouped checklist (single source of truth).
 * IDs 4.1 through 4.20 organized into 4 groups (5 / 5 / 5 / 5 items).
 */
export const M4_CHECKLIST = Object.freeze([
    // Group 1: Strategy & Pharmacology (5 items)
    {
        id: '4.1',
        key: '4.1',
        title: 'Nonclinical Development Strategy',
        label: 'Nonclinical Development Strategy',
        description: 'Integrated nonclinical testing roadmap spanning drug, biologic, and device safety/efficacy needs.',
        group: 'Strategy & Pharmacology',
        module: 'M4',
        required: true
    },
    {
        id: '4.2',
        key: '4.2',
        title: 'Mechanism of Action Studies',
        label: 'Mechanism of Action Studies',
        description: 'Experimental verification of constituent biological, pharmacological, and mechanical mechanisms.',
        group: 'Strategy & Pharmacology',
        module: 'M4',
        required: true
    },
    {
        id: '4.3',
        key: '4.3',
        title: 'Pharmacology Studies',
        label: 'Pharmacology Studies',
        description: 'Primary pharmacodynamics, secondary pharmacology, and safety pharmacology studies.',
        group: 'Strategy & Pharmacology',
        module: 'M4',
        required: true
    },
    {
        id: '4.4',
        key: '4.4',
        title: 'Pharmacokinetic Studies',
        label: 'Pharmacokinetic Studies',
        description: 'ADME profiles, constituent release kinetics, and exposure characterization.',
        group: 'Strategy & Pharmacology',
        module: 'M4',
        required: true
    },
    {
        id: '4.5',
        key: '4.5',
        title: 'Biodistribution Studies',
        label: 'Biodistribution Studies',
        description: 'Local tissue persistence, systemic distribution, and clearance kinetics across delivery sites.',
        group: 'Strategy & Pharmacology',
        module: 'M4',
        required: true
    },

    // Group 2: Toxicology (5 items)
    {
        id: '4.6',
        key: '4.6',
        title: 'Toxicokinetic Studies',
        label: 'Toxicokinetic Studies',
        description: 'Systemic and local exposure-toxicity profiling from nonclinical safety studies.',
        group: 'Toxicology',
        module: 'M4',
        required: true
    },
    {
        id: '4.7',
        key: '4.7',
        title: 'General Toxicology',
        label: 'General Toxicology',
        description: 'Single-dose and repeat-dose toxicity studies determining NOAEL and target organ effects.',
        group: 'Toxicology',
        module: 'M4',
        required: true
    },
    {
        id: '4.8',
        key: '4.8',
        title: 'Local Tolerance',
        label: 'Local Tolerance',
        description: 'Injection/implantation site irritation, sensitization, and tissue compatibility assessments.',
        group: 'Toxicology',
        module: 'M4',
        required: true
    },
    {
        id: '4.9',
        key: '4.9',
        title: 'Immunotoxicity/Immunogenicity',
        label: 'Immunotoxicity/Immunogenicity',
        description: 'Anti-drug antibodies, cytokine release, immune activation, or suppression evaluations.',
        group: 'Toxicology',
        module: 'M4',
        required: true
    },
    {
        id: '4.10',
        key: '4.10',
        title: 'Genotoxicity',
        label: 'Genotoxicity',
        description: 'In vitro and in vivo mutagenicity, clastogenicity, and DNA-damage evaluations.',
        group: 'Toxicology',
        module: 'M4',
        required: true
    },

    // Group 3: Specialised Toxicity & Device (5 items)
    {
        id: '4.11',
        key: '4.11',
        title: 'Reproductive/Developmental Toxicity',
        label: 'Reproductive/Developmental Toxicity',
        description: 'Fertility, embryo-fetal, and pre-/post-natal developmental toxicity evaluations.',
        group: 'Specialised Toxicity & Device',
        module: 'M4',
        required: true
    },
    {
        id: '4.12',
        key: '4.12',
        title: 'Carcinogenicity',
        label: 'Carcinogenicity',
        description: 'Long-term tumorigenicity assessment or scientific weight-of-evidence justification.',
        group: 'Specialised Toxicity & Device',
        module: 'M4',
        required: true
    },
    {
        id: '4.13',
        key: '4.13',
        title: 'Device Biocompatibility',
        label: 'Device Biocompatibility',
        description: 'ISO 10993 biological evaluation covering cytotoxicity, sensitization, hemocompatibility, and pyrogenicity.',
        group: 'Specialised Toxicity & Device',
        module: 'M4',
        required: true
    },
    {
        id: '4.14',
        key: '4.14',
        title: 'Implantation Studies',
        label: 'Implantation Studies',
        description: 'Histopathology and local biological response over short- and long-term implantation durations.',
        group: 'Specialised Toxicity & Device',
        module: 'M4',
        required: true
    },
    {
        id: '4.15',
        key: '4.15',
        title: 'Device Performance Studies',
        label: 'Device Performance Studies',
        description: 'Bench, preclinical simulated-use, delivery accuracy, and mechanical durability performance reports.',
        group: 'Specialised Toxicity & Device',
        module: 'M4',
        required: true
    },

    // Group 4: Degradation, Interaction & Translation (5 items)
    {
        id: '4.16',
        key: '4.16',
        title: 'Degradation Studies',
        label: 'Degradation Studies',
        description: 'Chemical/enzymatic polymer, carrier, or constituent degradation profile and kinetics.',
        group: 'Degradation, Interaction & Translation',
        module: 'M4',
        required: true
    },
    {
        id: '4.17',
        key: '4.17',
        title: 'Degradation-Product Toxicology',
        label: 'Degradation-Product Toxicology',
        description: 'Safety qualification and biological risk assessment of leachables, extractables, and degradants.',
        group: 'Degradation, Interaction & Translation',
        module: 'M4',
        required: true
    },
    {
        id: '4.18',
        key: '4.18',
        title: 'Interaction Toxicology',
        label: 'Interaction Toxicology',
        description: 'Combined constituent toxicological synergy, carrier-drug alteration, and device-mediated safety checks.',
        group: 'Degradation, Interaction & Translation',
        module: 'M4',
        required: true
    },
    {
        id: '4.19',
        key: '4.19',
        title: 'Integrated Nonclinical Risk Assessment',
        label: 'Integrated Nonclinical Risk Assessment',
        description: 'Cross-disciplinary nonclinical hazard identification, safety margins, and Risk Register integration.',
        group: 'Degradation, Interaction & Translation',
        module: 'M4',
        required: true
    },
    {
        id: '4.20',
        key: '4.20',
        title: 'Nonclinical–Clinical Translation',
        label: 'Nonclinical–Clinical Translation',
        description: 'First-in-human dose selection, MABEL/NOAEL bridging margins, and clinical monitoring rationale.',
        group: 'Degradation, Interaction & Translation',
        module: 'M4',
        required: true
    }
]);

export const LEGACY_M4_CHECKLIST_MAP = Object.freeze({
    'M4-1': '4.3',
    'M4-2': '4.7',
    'M4-3': '4.13'
});

/**
 * Module M5 required 23-item grouped checklist (single source of truth).
 * IDs 5.1 through 5.23 organized into 5 groups (5 / 5 / 5 / 5 / 3 items).
 */
export const M5_CHECKLIST = Object.freeze([
    // Group 1: Strategy & Study Design (5 items)
    {
        id: '5.1',
        key: '5.1',
        title: 'Clinical Development Strategy',
        label: 'Clinical Development Strategy',
        description: 'Overall clinical development roadmap bridging drug, biologic, and device clinical evidence needs.',
        group: 'Strategy & Study Design',
        module: 'M5',
        required: true
    },
    {
        id: '5.2',
        key: '5.2',
        title: 'Clinical Investigation',
        label: 'Clinical Investigation',
        description: 'Clinical trial and IDE/IND investigation master plan and trial objectives across phases.',
        group: 'Strategy & Study Design',
        module: 'M5',
        required: true
    },
    {
        id: '5.3',
        key: '5.3',
        title: 'Clinical Protocol',
        label: 'Clinical Protocol',
        description: 'Clinical study protocols, Statistical Analysis Plan, and inclusion/exclusion governance.',
        group: 'Strategy & Study Design',
        module: 'M5',
        required: true
    },
    {
        id: '5.4',
        key: '5.4',
        title: 'Study Population',
        label: 'Study Population',
        description: 'Target indication cohorts, demographics, baseline risk stratification, and subgroup definitions.',
        group: 'Strategy & Study Design',
        module: 'M5',
        required: true
    },
    {
        id: '5.5',
        key: '5.5',
        title: 'Dose/Exposure/Administration',
        label: 'Dose/Exposure/Administration',
        description: 'Clinical dosing regimens, systemic/local exposure justification, and administration schedules.',
        group: 'Strategy & Study Design',
        module: 'M5',
        required: true
    },

    // Group 2: Procedure & Core Endpoints (5 items)
    {
        id: '5.6',
        key: '5.6',
        title: 'Device Use/Implantation Procedure',
        label: 'Device Use/Implantation Procedure',
        description: 'Clinical deployment, implantation/surgical instructions, user training, and procedural controls.',
        group: 'Procedure & Core Endpoints',
        module: 'M5',
        required: true
    },
    {
        id: '5.7',
        key: '5.7',
        title: 'Comparator Strategy',
        label: 'Comparator Strategy',
        description: 'Active control, placebo/sham, or standard-of-care comparator arms and constituent-contribution justification.',
        group: 'Procedure & Core Endpoints',
        module: 'M5',
        required: true
    },
    {
        id: '5.8',
        key: '5.8',
        title: 'Safety Endpoints',
        label: 'Safety Endpoints',
        description: 'Primary and secondary adverse event, serious adverse device effect (SADE), and monitoring endpoints.',
        group: 'Procedure & Core Endpoints',
        module: 'M5',
        required: true
    },
    {
        id: '5.9',
        key: '5.9',
        title: 'Efficacy Endpoints',
        label: 'Efficacy Endpoints',
        description: 'Primary and secondary therapeutic effectiveness outcome measures and responder definitions.',
        group: 'Procedure & Core Endpoints',
        module: 'M5',
        required: true
    },
    {
        id: '5.10',
        key: '5.10',
        title: 'Device Performance Endpoints',
        label: 'Device Performance Endpoints',
        description: 'Clinical technical success, delivery accuracy, usability/human factors, and malfunction rates.',
        group: 'Procedure & Core Endpoints',
        module: 'M5',
        required: true
    },

    // Group 3: Integrated Endpoints & Safety (5 items)
    {
        id: '5.11',
        key: '5.11',
        title: 'Drug/Biologic Activity Endpoints',
        label: 'Drug/Biologic Activity Endpoints',
        description: 'Clinical pharmacodynamic, biomarker, pharmacokinetic, and biological activity outcome measures.',
        group: 'Integrated Endpoints & Safety',
        module: 'M5',
        required: true
    },
    {
        id: '5.12',
        key: '5.12',
        title: 'Interaction Endpoints',
        label: 'Interaction Endpoints',
        description: 'Clinical outcomes evaluating combined constituent synergy, additive effects, or device-mediated exposure.',
        group: 'Integrated Endpoints & Safety',
        module: 'M5',
        required: true
    },
    {
        id: '5.13',
        key: '5.13',
        title: 'Integrated Clinical Endpoints',
        label: 'Integrated Clinical Endpoints',
        description: 'Composite overall clinical success criteria unifying therapeutic efficacy, delivery, and safety.',
        group: 'Integrated Endpoints & Safety',
        module: 'M5',
        required: true
    },
    {
        id: '5.14',
        key: '5.14',
        title: 'PMOA-Related Clinical Evidence',
        label: 'PMOA-Related Clinical Evidence',
        description: 'Clinical dataset directly demonstrating the Primary Mode of Action in human subjects.',
        group: 'Integrated Endpoints & Safety',
        module: 'M5',
        required: true
    },
    {
        id: '5.15',
        key: '5.15',
        title: 'Clinical Safety Assessment',
        label: 'Clinical Safety Assessment',
        description: 'Integrated safety summary covering AEs, SAEs, immunogenicity, human factors, and device safety.',
        group: 'Integrated Endpoints & Safety',
        module: 'M5',
        required: true
    },

    // Group 4: Efficacy, Failure & Benefit–Risk (5 items)
    {
        id: '5.16',
        key: '5.16',
        title: 'Clinical Efficacy Assessment',
        label: 'Clinical Efficacy Assessment',
        description: 'Pivotal and supportive efficacy outcomes confirming statistically and clinically meaningful benefit.',
        group: 'Efficacy, Failure & Benefit–Risk',
        module: 'M5',
        required: true
    },
    {
        id: '5.17',
        key: '5.17',
        title: 'Device Failure Analysis',
        label: 'Device Failure Analysis',
        description: 'Root-cause investigation of clinical device malfunctions, delivery failures, and misuse modes.',
        group: 'Efficacy, Failure & Benefit–Risk',
        module: 'M5',
        required: true
    },
    {
        id: '5.18',
        key: '5.18',
        title: 'Biological/Drug Failure Analysis',
        label: 'Biological/Drug Failure Analysis',
        description: 'Clinical lack-of-efficacy, loss-of-potency, immune clearance, or dose-failure evaluation.',
        group: 'Efficacy, Failure & Benefit–Risk',
        module: 'M5',
        required: true
    },
    {
        id: '5.19',
        key: '5.19',
        title: 'Interaction Failure Analysis',
        label: 'Interaction Failure Analysis',
        description: 'Analysis of unexpected adverse events or reduced performance from constituent-constituent interactions.',
        group: 'Efficacy, Failure & Benefit–Risk',
        module: 'M5',
        required: true
    },
    {
        id: '5.20',
        key: '5.20',
        title: 'Integrated Benefit–Risk Assessment',
        label: 'Integrated Benefit–Risk Assessment',
        description: 'Clinical benefit–risk synthesis integrating efficacy magnitudes, severity/probability risks, and mitigations.',
        group: 'Efficacy, Failure & Benefit–Risk',
        module: 'M5',
        required: true
    },

    // Group 5: PMOA Link & Follow-Up (3 items)
    {
        id: '5.21',
        key: '5.21',
        title: 'Clinical Evidence–PMOA Relationship',
        label: 'Clinical Evidence–PMOA Relationship',
        description: 'Explicit scientific bridging tying observed clinical outcomes back to AW-PMOA mechanism scoring.',
        group: 'PMOA Link & Follow-Up',
        module: 'M5',
        required: true
    },
    {
        id: '5.22',
        key: '5.22',
        title: 'Long-Term Follow-Up',
        label: 'Long-Term Follow-Up',
        description: 'Longitudinal durability, late adverse event surveillance, and post-trial follow-up study plans.',
        group: 'PMOA Link & Follow-Up',
        module: 'M5',
        required: true
    },
    {
        id: '5.23',
        key: '5.23',
        title: 'Clinical Data Traceability',
        label: 'Clinical Data Traceability',
        description: 'End-to-end audit trail from CSR tables/listings and clinical datasets to regulatory conclusions.',
        group: 'PMOA Link & Follow-Up',
        module: 'M5',
        required: true
    }
]);

export const LEGACY_M5_CHECKLIST_MAP = Object.freeze({
    'M5-1': '5.3',
    'M5-2': '5.9',
    'M5-3': '5.15'
});

/**
 * Module M6 required 25-item grouped checklist (single source of truth).
 * IDs 6.1 through 6.25 organized into 5 groups (5 / 5 / 5 / 5 / 5 items).
 */
export const M6_CHECKLIST = Object.freeze([
    // Group 1: Lifecycle Strategy & Change Management (5 items)
    {
        id: '6.1',
        key: '6.1',
        title: 'Lifecycle Regulatory Strategy',
        label: 'Lifecycle Regulatory Strategy',
        description: 'Post-approval lifecycle regulatory governance spanning USFDA, global regions, and combination constituents.',
        group: 'Lifecycle Strategy & Change Management',
        module: 'M6',
        required: true
    },
    {
        id: '6.2',
        key: '6.2',
        title: 'Post-Approval Change Management',
        label: 'Post-Approval Change Management',
        description: 'Integrated change control governance across drug, biologic, and medical device post-approval modifications.',
        group: 'Lifecycle Strategy & Change Management',
        module: 'M6',
        required: true
    },
    {
        id: '6.3',
        key: '6.3',
        title: 'Manufacturing Change Management',
        label: 'Manufacturing Change Management',
        description: 'CMC, site transfer, sterilization, process parameter, and 21 CFR Part 4 manufacturing change protocols.',
        group: 'Lifecycle Strategy & Change Management',
        module: 'M6',
        required: true
    },
    {
        id: '6.4',
        key: '6.4',
        title: 'Device Design Change Management',
        label: 'Device Design Change Management',
        description: 'Design-control change verification/validation for device hardware, materials, and software updates.',
        group: 'Lifecycle Strategy & Change Management',
        module: 'M6',
        required: true
    },
    {
        id: '6.5',
        key: '6.5',
        title: 'Drug/Biologic Change Management',
        label: 'Drug/Biologic Change Management',
        description: 'Formulation, analytical method, specification, and comparability protocols for drug/biologic components.',
        group: 'Lifecycle Strategy & Change Management',
        module: 'M6',
        required: true
    },

    // Group 2: Change Impact Assessment (5 items)
    {
        id: '6.6',
        key: '6.6',
        title: 'Constituent Interaction Change Assessment',
        label: 'Constituent Interaction Change Assessment',
        description: 'Assessment of how a proposed change affects constituent interface, compatibility, or delivery behavior.',
        group: 'Change Impact Assessment',
        module: 'M6',
        required: true
    },
    {
        id: '6.7',
        key: '6.7',
        title: 'Change Impact Assessment',
        label: 'Change Impact Assessment',
        description: 'Cross-functional regulatory, safety, clinical, and quality risk evaluation for lifecycle modifications.',
        group: 'Change Impact Assessment',
        module: 'M6',
        required: true
    },
    {
        id: '6.8',
        key: '6.8',
        title: 'CQA/CPP Impact Assessment',
        label: 'CQA/CPP Impact Assessment',
        description: 'Evaluation of post-approval change impact on Critical Quality Attributes and Critical Process Parameters.',
        group: 'Change Impact Assessment',
        module: 'M6',
        required: true
    },
    {
        id: '6.9',
        key: '6.9',
        title: 'iCQA Impact Assessment',
        label: 'iCQA Impact Assessment',
        description: 'Evaluation of change impact on interaction Critical Quality Attributes emerging across constituents.',
        group: 'Change Impact Assessment',
        module: 'M6',
        required: true
    },
    {
        id: '6.10',
        key: '6.10',
        title: 'PMOA Impact Assessment',
        label: 'PMOA Impact Assessment',
        description: 'Re-evaluation of Primary Mode of Action determination and constituent weighting after product changes.',
        group: 'Change Impact Assessment',
        module: 'M6',
        required: true
    },

    // Group 3: Reporting & Postmarket Surveillance (5 items)
    {
        id: '6.11',
        key: '6.11',
        title: 'Regulatory Reporting Assessment',
        label: 'Regulatory Reporting Assessment',
        description: 'Filing category assessment (PAS, CBE-30, CBE-0, Annual Report, 30-day Notice, 180-day Supplement).',
        group: 'Reporting & Postmarket Surveillance',
        module: 'M6',
        required: true
    },
    {
        id: '6.12',
        key: '6.12',
        title: 'PACMP/Prospective Change Management',
        label: 'PACMP/Prospective Change Management',
        description: 'Post-Approval Change Management Protocols (ICH Q12) and Predetermined Change Control Plan (PCCP) governance.',
        group: 'Reporting & Postmarket Surveillance',
        module: 'M6',
        required: true
    },
    {
        id: '6.13',
        key: '6.13',
        title: 'Postmarketing Safety Surveillance',
        label: 'Postmarketing Safety Surveillance',
        description: '21 CFR Part 4 Subpart B Postmarketing Safety Reporting (PMSR) and periodic safety update governance.',
        group: 'Reporting & Postmarket Surveillance',
        module: 'M6',
        required: true
    },
    {
        id: '6.14',
        key: '6.14',
        title: 'Adverse Event Monitoring',
        label: 'Adverse Event Monitoring',
        description: 'Individual case safety reports (ICSR), FAERS/MAUDE/EudraVigilance submission, and clinical AE tracking.',
        group: 'Reporting & Postmarket Surveillance',
        module: 'M6',
        required: true
    },
    {
        id: '6.15',
        key: '6.15',
        title: 'Device Complaint Monitoring',
        label: 'Device Complaint Monitoring',
        description: 'Postmarket device malfunction complaints, MDR evaluation, field corrective actions, and trend analysis.',
        group: 'Reporting & Postmarket Surveillance',
        module: 'M6',
        required: true
    },

    // Group 4: Quality, Evidence & Signal Management (5 items)
    {
        id: '6.16',
        key: '6.16',
        title: 'Product Quality Complaint Management',
        label: 'Product Quality Complaint Management',
        description: 'Field alert reports, product defect investigations, OOS/CAPA linkages, and recall readiness.',
        group: 'Quality, Evidence & Signal Management',
        module: 'M6',
        required: true
    },
    {
        id: '6.17',
        key: '6.17',
        title: 'Real-World Evidence Integration',
        label: 'Real-World Evidence Integration',
        description: 'Registries, EHR, claims datasets, and real-world performance evidence supporting postmarket evaluations.',
        group: 'Quality, Evidence & Signal Management',
        module: 'M6',
        required: true
    },
    {
        id: '6.18',
        key: '6.18',
        title: 'Signal Detection',
        label: 'Signal Detection',
        description: 'Disproportionality analysis, threshold monitoring, and emerging safety/quality signal validation.',
        group: 'Quality, Evidence & Signal Management',
        module: 'M6',
        required: true
    },
    {
        id: '6.19',
        key: '6.19',
        title: 'Benefit–Risk Reassessment',
        label: 'Benefit–Risk Reassessment',
        description: 'Periodic postmarket benefit–risk re-evaluation incorporating Risk Register updates and mitigation controls.',
        group: 'Quality, Evidence & Signal Management',
        module: 'M6',
        required: true
    },
    {
        id: '6.20',
        key: '6.20',
        title: 'AI-Assisted Change Prediction',
        label: 'AI-Assisted Change Prediction',
        description: 'Conceptual / experimental decision-support exploration for predicting downstream dossier & change impacts (not validated).',
        group: 'Quality, Evidence & Signal Management',
        module: 'M6',
        conceptual: true,
        required: true
    },

    // Group 5: Digital Intelligence & Traceability (5 items)
    {
        id: '6.21',
        key: '6.21',
        title: 'Digital Regulatory Surveillance',
        label: 'Digital Regulatory Surveillance',
        description: 'Continuous tracking of USFDA, EMA, CDSCO, ICH, and ISO combination-product guidance updates.',
        group: 'Digital Intelligence & Traceability',
        module: 'M6',
        required: true
    },
    {
        id: '6.22',
        key: '6.22',
        title: 'Regulatory Knowledge Graph',
        label: 'Regulatory Knowledge Graph',
        description: 'Conceptual / experimental structured relationship mapping across regulations, precedents, CQAs, and evidence (not validated).',
        group: 'Digital Intelligence & Traceability',
        module: 'M6',
        conceptual: true,
        required: true
    },
    {
        id: '6.23',
        key: '6.23',
        title: 'Regulatory Learning Loop',
        label: 'Regulatory Learning Loop',
        description: 'Feedback governance integrating agency queries, inspection findings, and postmarket learnings into product controls.',
        group: 'Digital Intelligence & Traceability',
        module: 'M6',
        required: true
    },
    {
        id: '6.24',
        key: '6.24',
        title: 'Dossier Updating',
        label: 'Dossier Updating',
        description: 'Synchronized global lifecycle updates across eCTD, STED, PMF/DMF, and regional submission sequences.',
        group: 'Digital Intelligence & Traceability',
        module: 'M6',
        required: true
    },
    {
        id: '6.25',
        key: '6.25',
        title: 'Lifecycle Regulatory Traceability',
        label: 'Lifecycle Regulatory Traceability',
        description: 'End-to-end longitudinal audit trail from initial PMOA & dossier baseline through every postmarket change.',
        group: 'Digital Intelligence & Traceability',
        module: 'M6',
        required: true
    }
]);

export const LEGACY_M6_CHECKLIST_MAP = Object.freeze({
    'M6-1': '6.13',
    'M6-2': '6.2',
    'M6-3': '6.21'
});

export const LEGACY_CHECKLIST_MAPS = Object.freeze({
    M0: LEGACY_M0_CHECKLIST_MAP,
    M1: LEGACY_M1_CHECKLIST_MAP,
    M2: LEGACY_M2_CHECKLIST_MAP,
    M4: LEGACY_M4_CHECKLIST_MAP,
    M5: LEGACY_M5_CHECKLIST_MAP,
    M6: LEGACY_M6_CHECKLIST_MAP
});

export const MODULE_INFO = Object.freeze({
    M0: {
        code: 'M0',
        title: 'Regulatory Intelligence & Product Characterization',
        summary: 'Product characterization, PMOA assessment, regulatory pathway and evidence readiness.',
        checklist: M0_CHECKLIST
    },
    M1: {
        code: 'M1',
        title: 'Administrative & Regulatory Strategy',
        summary: 'Regulatory pathway, application type, jurisdiction and administrative records.',
        checklist: M1_CHECKLIST
    },
    M2: {
        code: 'M2',
        title: 'Integrated Product & Benefit–Risk Summaries',
        summary: 'Integrated product, quality, assessment and benefit–risk summaries with regulatory readiness.',
        checklist: M2_CHECKLIST
    },
    M3: {
        code: 'M3',
        title: 'Integrated Quality, Manufacturing & Interaction',
        summary: 'Constituent specifications, CPPs, CQAs, iCQAs and interaction evidence.',
        checklist: [
            { key: 'M3-1', label: 'Constituent Specifications, CQAs & iCQAs', required: true },
            { key: 'M3-2', label: 'Constituent Interaction & Compatibility Study', required: true },
            { key: 'M3-3', label: 'Manufacturing Process, CPPs & Control Strategy', required: true },
            { key: 'M3-4', label: 'Stability & Shelf-Life Summary', required: true }
        ]
    },
    M4: {
        code: 'M4',
        title: 'Integrated Nonclinical Documentation',
        summary: 'Pharmacology, pharmacokinetics, toxicology, device biocompatibility and performance, and nonclinical-to-clinical translation.',
        checklist: M4_CHECKLIST
    },
    M5: {
        code: 'M5',
        title: 'Integrated Clinical Documentation',
        summary: 'Clinical strategy, study design, endpoints, safety, failure analysis, benefit–risk and PMOA-linked clinical evidence.',
        checklist: M5_CHECKLIST
    },
    M6: {
        code: 'M6',
        title: 'Lifecycle Regulatory Intelligence & Postmarket Management',
        summary: 'Lifecycle strategy, change management, impact assessment, postmarket surveillance and regulatory traceability.',
        checklist: M6_CHECKLIST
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
        stageLabel: 'Stage 4 — Full Auth, Digital Twin, 10-Page PDFs & Data Management',
        date: '12 December 2026',
        status: 'Current',
        highlights: [
            'Implemented Supabase Authentication (registration with genuine email verification, login, password reset, persistent sessions, inactivity timeout) and Postgres/RLS role enforcement across 5 user roles.',
            'Upgraded workspace header displaying User ID, current project, creation/modification timestamps, software version, project status, and saved assessments count.',
            'Upgraded Digital Regulatory Twin with Data Acquisition summary, Evidence Harmonization (duplicate, conflict, gap, consistency, and source reliability checks), user-entered Risk Register (no hard-coded risks), and 3 scenarios (Baseline, Evidence-gap, Regulatory-change) outputting Scenario Impact Score, Evidence-Gap Count, Risk Signal, and Readiness Signal (conceptual/experimental).',
            'Implemented 10-page Full Assessment PDF and dedicated Evidence Traceability PDF downloads via jsPDF with SHA-256 integrity verification hash (explicitly not a digital signature), Report ID, PADE logo, copyright notice, and USFDA disclaimer.',
            'Implemented project Save, Autosave, Restore, Duplicate, Delete (with confirmation), JSON/CSV Export, JSON Import, Search, Notifications, Version History snapshots, Audit Log, and Backup Export.'
        ]
    },
    {
        version: '1.0.0-stage3',
        stageLabel: 'Stage 3 — PA-ITD M0–M6 Modules & Evidence Management Engine',
        date: '12 December 2026',
        status: 'Completed',
        highlights: [
            'M0–M6 spec renaming, checklists, checklist-only completion math, 12-field evidence metadata with client-side SHA-256 hashing, 9 classifications, 7 statuses, 5-way traceability, PDF preview, metadata editing, and Supabase schema.'
        ]
    },
    {
        version: '1.0.0-stage2',
        stageLabel: 'Stage 2 — Product Configuration & AW-PMOA Calculation Engine',
        date: '12 December 2026',
        status: 'Completed',
        highlights: [
            '12-field Product Identity form, dynamic 2+ Constituents (Drug, Biological product, Medical device), separated PMOA (C1–C4) and Risk (C5) formulas, normalized weights, score anchors, 7 evidence fields per criterion, 10 Dashboard indicators, View Calculation modals, and RCI/PCI methodology views.'
        ]
    },
    {
        version: '1.0.0-stage1',
        stageLabel: 'Stage 1 — Identity, Ownership & Modular Foundation',
        date: '12 December 2026',
        status: 'Completed',
        highlights: [
            'Rebranded platform identity to PADE (PA-ITD Digital Regulatory Twin) with original SVG logo/favicon and global copyright/USFDA disclaimer footer.',
            'Refactored single-file prototype into modular Vite + vanilla JS modules and added Welcome, dedicated Architecture, About PADE, IP & Software Credits, Release History, Privacy, and Disclaimer pages.'
        ]
    },
    {
        version: '0.1.0',
        stageLabel: 'Legacy Single-File Prototype',
        date: 'Archived Baseline',
        status: 'Legacy',
        highlights: [
            'Original single-file HTML prototype ("PA-ITD | Digital Regulatory Twin") preserved untouched in /legacy/nootp file.txt.'
        ]
    }
]);

export const SOFTWARE_CREDITS = Object.freeze({
    originalModules: [
        { path: 'index.html', purpose: 'Application shell, public navigation, accessible workspace landmarks, and print mount.' },
        { path: 'css/tokens.css, layout.css, components.css, report.css', purpose: 'Original theme tokens, responsive layouts, UI components, and A4 print stylesheet.' },
        { path: 'public/logo.svg, public/favicon.svg', purpose: 'Original hand-authored PADE geometric SVG vector logo and favicon.' },
        { path: 'js/config.js', purpose: 'PADE ownership constants, methodology metadata, checklists, evidence taxonomies, and release history.' },
        { path: 'js/state.js', purpose: 'Centralized state schema for products, dynamic constituents, weights, modules, evidence, and computed results.' },
        { path: 'js/calculations.js', purpose: 'Pure, deterministic AW-PMOA, Risk, checklist completion, RCI, PCI, PMOA-CI, and explanation engine (METHODOLOGY_VERSION = "1.0").' },
        { path: 'js/evidence.js & js/modules.js', purpose: 'Client-side SHA-256 file hashing, 12-field evidence metadata, 5-way traceability, and M0–M6 checklist module controller.' },
        { path: 'src/js/supabaseClient.js & js/storage.js', purpose: 'Supabase client environment initialization, Postgres RLS persistence, and Storage sync.' },
        { path: 'js/ui.js & js/main.js', purpose: 'Accessible page rendering, SPA routing, View Calculation modal, PDF preview, and global copyright footer.' },
        { path: 'js/twin.js, report.js, auth.js', purpose: 'Modular domain controllers for Twin workflow, reports, and role/session controls.' }
    ],
    externalLibraries: [
        { name: '@supabase/supabase-js', version: '^2.120.0', license: 'MIT License', role: 'Official Supabase JavaScript client for Auth, Postgres, and Storage.', url: 'https://supabase.com' },
        { name: 'jspdf', version: '^4.2.1', license: 'MIT License', role: 'Client-side PDF generation for 10-page Full Assessment and Evidence Traceability reports.', url: 'https://github.com/parallax/jsPDF' },
        { name: 'Vite', version: '^6.0.5', license: 'MIT License', role: 'Development server and static production bundler (devDependency).', url: 'https://vite.dev' },
        { name: 'Vitest', version: '^2.1.8', license: 'MIT License', role: 'Automated unit test runner (devDependency).', url: 'https://vitest.dev' },
        { name: 'jsdom', version: '^25.0.1', license: 'MIT License', role: 'DOM test environment for Vitest (devDependency).', url: 'https://github.com/jsdom/jsdom' }
    ],
    thirdPartyApis: [
        { name: 'Browser Web APIs (Web Crypto SHA-256, DOM, History API, Print Media)', provider: 'W3C / WHATWG Browser Standards', usage: 'Client-side SHA-256 file integrity hashing, PDF blob previews, SPA routing, and print output.' },
        { name: 'Supabase (Auth, Postgres, Storage)', provider: 'Supabase Inc.', usage: 'Postgres metadata persistence, private PDF object storage, and Row-Level Security.' }
    ],
    aiDisclosure:
        'Portions of software refactoring, modularization scaffolding, and test boilerplate were assisted by AI engineering tools under the explicit specification, review, architectural control, and modification of Atharva Joshi. No ownership is claimed over third-party open-source packages or standard browser APIs.'
});
