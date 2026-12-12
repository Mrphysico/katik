# Software Description Document — PADE Version 1.0.0

## 1. Software Identity & Purpose
- **Product Name:** PADE
- **Full Title:** `PADE | PA-ITD Digital Regulatory Twin`
- **Subtitle:** `Integrated Regulatory Intelligence for Combination Products`
- **Software Version:** `1.0.0`
- **Methodology Version (`METHODOLOGY_VERSION`):** `"1.0"`
- **Underlying Architecture / Methodological Framework:** PA-ITD (Product Architecture – Integrated Technical Documentation)
- **Primary Mode of Action Method:** AW-PMOA (Adaptive Weighted Primary Mode of Action)
- **Author / Owner Constant (`APP_META.author`):** `Atharva Joshi` (Copyright © 2026)
- **Disclaimer:** Independent regulatory decision-support software. Not affiliated with or endorsed by the USFDA. Proposed PADE methodologies (AW-PMOA, RCI, PCI, and Digital Regulatory Twin outputs) are conceptual/experimental decision-support constructs, not validated regulatory standards or FDA-prescribed formulas.

PADE assists regulatory-affairs researchers, scientific reviewers, and quality assurance teams in structuring Primary Mode of Action (PMOA) assessments, tracking M0–M6 PA-ITD evidence completeness, maintaining user-entered Risk Registers, exploring conceptual scenario sensitivity in a Digital Regulatory Twin, and generating reproducible 10-page assessment and evidence-traceability PDF reports backed by SHA-256 integrity hashes.

---

## 2. Module & Function Architecture

All client application source files are written in modular ES2022 JavaScript (`type: "module"`) built with Vite (`vite.config.js`), paired with CSS stylesheets (`css/*.css`), hand-authored SVG artwork (`public/logo.svg`, `public/favicon.svg`), and PostgreSQL + Row-Level Security migrations (`supabase/`).

### 2.1 Core Configuration & State
- **`js/config.js` (520 lines)** — Single configuration source of constants:
  - Exports `METHODOLOGY_VERSION`, `APP_META`, `SESSION_TIMEOUT_MS`, `SESSION_WARNING_MS`, `AUTOSAVE_DEBOUNCE_MS`, `RISK_SEVERITIES`, `RISK_PROBABILITIES`, `RISK_STATUSES`, `ROLE_DB_TO_LABEL`, `ROLE_LABEL_TO_DB`, `USER_ROLES`, `PRODUCT_CATEGORIES`, `ROUTES_OF_ADMINISTRATION`, `DOSAGE_FORMS`, `DEVELOPMENT_STAGES`, `TARGET_JURISDICTIONS`, `CONSTITUENT_TYPES`, `SCORE_DEFINITIONS`, `CONFIDENCE_LEVELS`, `DEFAULT_WEIGHTS`, `CRITERIA`, `RCI_VARIABLES`, `PCI_VARIABLES`, `FEATURE_CARDS`, `ARCHITECTURE_STAGES`, `EVIDENCE_TYPES`, `EVIDENCE_CLASSIFICATIONS`, `EVIDENCE_STATUSES`, `MODULE_APPROVAL_STATUSES`, `MODULE_INFO`, `PATHWAY_BASELINES`, `RELEASES`, and `SOFTWARE_CREDITS`.
- **`js/state.js` (221 lines)** — Centralized reactive workspace state & product/constituent validation:
  - Exports `createEmptyCriterionEvidence`, `createConstituent`, `createInitialModulesState`, `createInitialState`, `state`, `resetState`, and `validateProductAndConstituents`.
  - Supports **2 or more dynamic constituents** (`Drug`, `Biological product`, `Medical device`) and a **12-field product identity specification** (`productName`, `internalId`, `description`, `category`, `intendedUse`, `routeOfAdministration`, `dosageForm`, `siteOfAction`, `developmentStage`, `targetJurisdictions`, `version`, automatic `createdAt`).

### 2.2 Pure Mathematical & Conceptual Indices Engine (Single Source of Truth)
- **`js/calculations.js` (1,355 lines)** — Strictly pure functions shared identically across Dashboard, "View Calculation" drawers, Digital Twin, and PDF reports:
  - `normalizeWeights`: Normalizes schema weights (`C1`–`C5`) and PMOA-only weights (`C1`–`C4`) prior to computation, safely guarding against negative, `NaN`, or zero weights.
  - `calculateConstituentPMOAAndRisk`: Computes **separated PMOA score** $P = (w_1 C_1 + w_2 C_2 + w_3 C_3 + w_4 C_4) / \sum_{i=1}^4 w_i$ (default weights: `0.30, 0.25, 0.15, 0.10`, denominator `0.80`) and **Risk score** $R = w_5 C_5$ (default weight: `0.20`). Criterion scores of `0` ("No evidence / not assessed") are **excluded** and flagged as missing rather than treated as zero contribution.
  - `classifyPMOA`, `classifyRisk`, `getScoreLabel`, `clamp`, `seededRandom`, `percentile`: Classification and numeric helpers.
  - `computeProductCompleteness`, `computeConstituentCompleteness`: Field-level completeness percentages.
  - `computeModuleChecklistStatus`, `computeAllModuleMetrics`, `computeDocumentationMetrics`: Computes M0–M6 checklist percentages strictly from `Accepted` required checklist documents (never from arbitrary hard-coded numbers, never inflated by `Superseded` or supplemental files; tracks Completed, Pending, Rejected, Missing separately).
  - `computeAllResults`: Master calculation object returning constituent scores, primary PMOA contributor, constituent difference, normalized weights, `PMOA-CI`, conceptual `RCI = 0.25E + 0.20J + 0.20C + 0.15S + 0.20M`, conceptual `PCI = 0.20P + 0.20K + 0.20A + 0.20D + 0.20G`, module metrics, and structured `explanations` payloads for every "View Calculation" modal.
  - `computeDataAcquisition`, `analyzeEvidenceHarmonization`, `computeRiskSignalSummary`, `runTwinScenarios`: Digital Twin acquisition manifest, SHA-256 duplicate/conflict/gap harmonization, user Risk Register aggregation, and 3-scenario evaluation (`baseline`, `evidence_gap`, `regulatory_change`) outputting Scenario Impact Score, Evidence-Gap Count, Risk Signal, and Regulatory Readiness Signal (labeled conceptual/experimental; no synthetic mean/median/P90 day timelines).

### 2.3 Evidence, Modules, Twin & Reporting Controllers
- **`js/evidence.js` (170 lines)** — Evidence hashing & validation helpers:
  - Exports `isValidPdfFile`, `formatBytes`, `computeFileSha256` (client-side Web Crypto SHA-256), `generateEvidenceCode`, `getAllowedEvidenceStatusesForRole`, `createEvidenceRecord`, `validateEvidenceMetadata`, `filterEvidenceItems`.
- **`js/modules.js` (707 lines)** — M0–M6 PA-ITD workspace controller:
  - Exports `closePdfPreviewModal`, `closeEvidenceEditorModal`, `closeModuleExportModal`, `refreshDocumentationMetrics`, `openPdfPreview`, `openEvidenceEditor`, `saveEvidenceEditor`, `exportModuleReport`, `renderEvidenceRegistryTable`, `renderModules`.
- **`js/twin.js` (395 lines)** — Digital Regulatory Twin & Risk Register UI:
  - Exports `renderRiskRegister`, `addRiskEntry`, `populateDraftRisksFromAssessmentGaps`, `initTwinControls`, `renderTwinResults`, `animateAndRunTwin`.
- **`js/report.js` (667 lines)** — Dual PDF generation & print reporting:
  - Exports `generateReportCode`, `computeBytesSha256`, `buildReport`, `generateFullAssessmentPdfDoc` (10-page A4 report via `jsPDF`), `generateTraceabilityPdfDoc` (Evidence Traceability PDF), `downloadFullAssessmentPdf`, `downloadTraceabilityPdf`.
  - Computes SHA-256 byte integrity hashes (`computeBytesSha256`), explicitly labeled as an integrity hash (NOT a digital signature).

### 2.4 Authentication, Cloud Persistence & UI Shell
- **`src/js/supabaseClient.js` (60 lines)** — Supabase initialization:
  - Exports `checkSupabaseEnv`, `isSupabaseConfigured`, `supabase`. Reads only `VITE_SUPABASE_URL` and `VITE_SUPABASE_ANON_KEY` from Vite build/dev environment variables with zero hard-coded secrets.
- **`js/auth.js` (594 lines)** — Real Supabase Auth, role enforcement & timeout monitoring:
  - Exports `canEditProjectData`, `canEditWeights`, `canEditRoles`, `canApproveWeights`, `canReviewAssessments`, `isReadOnlyRole`, `validateCredentials`, `validateRegistrationInputs`, `mapAuthError`, `shouldShowOfflineMode`, `applyAuthModalConfigState`, `stopSessionTimeoutMonitor`, `startSessionTimeoutMonitor`, `fetchUserProfile`, `signOutSession`, `initAuthHandlers`.
- **`js/storage.js` (801 lines)** — Postgres RLS persistence, `'evidence'` Storage bucket sync, and portable export/import:
  - Exports `EVIDENCE_BUCKET` (`"evidence"`), `buildEvidenceStoragePath` (`${userId}/${projectId}/${moduleCode}/${evidenceCode}_${filename}`), `hasSupabaseConfig`, `getSupabaseClient`, `getStorageStatus`, `recordAuditEvent`, `persistEvidenceToSupabase`, `getEvidenceSignedPreviewUrl`, `persistModuleStatusToSupabase`, `saveProjectToCloudOrLocal`, `listProjects`, `restoreProjectById`, `duplicateCurrentProject`, `deleteProjectById`, `scheduleAutosave`, `buildProjectExportPayload`, `validateAndParseImportedProject`, `applyImportedPayload`, `buildProjectCsv`, `buildWorkspaceBackupPayload`.
- **`js/ui.js` (711 lines)** — Shared DOM utilities, SVG logo/icons, public informational pages (`Architecture`, `About PADE`, `IP & Software Credits`, `Release History`, `Privacy`, `Disclaimer`, `RCI/PCI Methodology`), `View Calculation` modal (`openCalculationModal`, `closeCalculationModal`), and global copyright footer (`renderGlobalFooter`).
- **`js/main.js` (1,873 lines)** — Application bootstrap, public/workspace SPA navigation, setup/matrix/assessment/dashboard/integrated/projects page binding, autosave triggers, and global keyboard/Escape handlers.

---

## 3. End-to-End Application Data Flow

1. **Public Welcome & Access:** User opens `/` (or `/architecture`, `/about`, `/credits`, `/releases`, `/privacy`, `/disclaimer`, `/methodology/rci`, `/methodology/pci`). Clicking **Enter PADE** opens the **PADE Workspace Access** modal (`Sign In`, `Register`, `Reset Password` via Supabase Auth; offline evaluation demo is disabled in production builds).
2. **Product & Constituent Configuration:** Authenticated user enters 12 product identity attributes (`state.product`) and configures 2 or more constituents (`state.constituents`) validated by `validateProductAndConstituents()`.
3. **AW-PMOA Scoring & Weight Governance:** User scores criteria `C1`–`C5` (`0–5` with 7 required citation/justification fields per criterion). Authorized `Administrator` users may modify weights with reason & approval metadata.
4. **Evidence Upload & M0–M6 Checklists:** PDFs uploaded to M0–M6 checklists or supplemental slots are hashed client-side (`computeFileSha256`), uploaded to the private Supabase Storage bucket `'evidence'` under `{auth.uid()}/{projectId}/{moduleCode}/...`, and indexed in `public.evidence` (`owner_id = auth.uid()`).
5. **Single-Pass Calculation Engine:** Whenever workspace views, "View Calculation" drawers, or PDF exports execute, `computeAllResults(state)` computes one deterministic result object (`PMOA`, `Risk`, `PMOA-CI`, `RCI`, `PCI`, module completeness, and calculation steps).
6. **Digital Regulatory Twin & Integrated View:** `runTwinScenarios()` consumes `state` and `computed` to report Data Acquisition, Evidence Harmonization (duplicates/conflicts/gaps), user-entered Risk Signals, and 3 conceptual scenarios (`Baseline`, `Evidence-Gap`, `Regulatory-Change`).
7. **Reports, Persistence & Export:** `js/report.js` generates 10-page Full Assessment and Traceability PDFs reading the same `computed` object, records report metadata + SHA-256 integrity hash in `public.reports`, and `js/storage.js` persists projects, assessments, and `audit_log` events to Supabase Postgres (RLS enforced) or exports portable `PADE-PROJECT-1.0` JSON / CSV / backup bundles.
