# PADE v1.0.0 — Automated Vitest Execution Report

- **Execution Timestamp:** 2026-12-12T10:57:28.754Z
- **Command Executed:** `npx vitest run --reporter=verbose --reporter=json --outputFile=PADE_COPYRIGHT_DOCUMENTATION/09_Testing_Reports/vitest-results.json`
- **Success:** PASS
- **Test Files:** 8 passed / 8 total (0 failed)
- **Test Cases:** 39 passed / 39 total (0 failed, 0 skipped)

## Suite & Test Case Breakdown

| Suite File | Test Case | Status | Duration (ms) |
|---|---|---|---|
| `tests/auth_stage4a.test.js` | validates supabaseClient env check helper with missing, placeholder, and valid keys | PASSED | 1.2 |
| `tests/auth_stage4a.test.js` | validates email, min 8 char password, matching confirm password, and full name | PASSED | 0.4 |
| `tests/auth_stage4a.test.js` | maps Supabase auth errors to human-readable messages without leaking raw error objects | PASSED | 0.3 |
| `tests/auth_stage4a.test.js` | renders auth modal cleanly in UNCONFIGURED dev state (short hint, disabled auth buttons, demo visible) | PASSED | 115.9 |
| `tests/auth_stage4a.test.js` | renders auth modal cleanly in CONFIGURED state and hides demo mode completely in production builds | PASSED | 118.6 |
| `tests/auth_stage4a.test.js` | enforces Administrator-only weight/role changes and Read-only restrictions | PASSED | 0.2 |
| `tests/calculations.test.js` | exports METHODOLOGY_VERSION "1.0" | PASSED | 0.8 |
| `tests/calculations.test.js` | separates PMOA P = (0.30*C1 + 0.25*C2 + 0.15*C3 + 0.10*C4) / 0.80 from Risk R = 0.20*C5 | PASSED | 0.9 |
| `tests/calculations.test.js` | excludes score 0 (not assessed / no evidence) instead of treating it as zero contribution | PASSED | 0.6 |
| `tests/calculations.test.js` | returns null PMOA and Not Assessed when all criteria are unassessed (0 or null) | PASSED | 0.2 |
| `tests/calculations.test.js` | normalizes arbitrary custom weights prior to calculation | PASSED | 0.2 |
| `tests/calculations.test.js` | handles zero weights, partial zero weights, and negative/NaN weights without NaN or Infinity | PASSED | 0.3 |
| `tests/calculations.test.js` | supports 3+ constituents, ranks primary contributor, computes constituentDifference, and handles ties | PASSED | 2.1 |
| `tests/calculations.test.js` | computes RCI, PCI, PMOA-CI, completeness percentages, and View Calculation explanations identically | PASSED | 1.6 |
| `tests/evidence_modules.test.js` | defines all 7 M0–M6 modules per spec with required checklists and evidence taxonomies | PASSED | 2.5 |
| `tests/evidence_modules.test.js` | computes module completion ONLY from Accepted checklist items and tracks pending/rejected/missing separately | PASSED | 0.9 |
| `tests/evidence_modules.test.js` | computes client-side SHA-256 hash matching Node crypto digest and supports metadata search & validation | PASSED | 3.4 |
| `tests/evidence_modules.test.js` | renders M0–M6 modules, opens PDF preview & metadata editor, saves traceability, and exports module report | PASSED | 190.6 |
| `tests/stage1_identity.test.js` | defines PADE metadata, version 1.0.0, author constant, and USFDA disclaimer | PASSED | 1.3 |
| `tests/stage1_identity.test.js` | contains all four original feature cards and 9 architecture stages | PASSED | 1.3 |
| `tests/stage1_identity.test.js` | tracks real package.json dependencies without claiming third-party ownership | PASSED | 0.7 |
| `tests/stage1_identity.test.js` | renders index.html with PADE title, favicon, Welcome nav, and global footers | PASSED | 0.7 |
| `tests/stage1_identity.test.js` | renders Welcome feature cards, Architecture, About, IP Credits, Release History, and Footer | PASSED | 87.1 |
| `tests/stage1_identity.test.js` | renders PADE branding, copyright footer, and USFDA disclaimer on every generated report page | PASSED | 59.4 |
| `tests/stage2_validation.test.js` | returns clear human-readable validation errors for missing product & constituent fields | PASSED | 1.5 |
| `tests/stage2_validation.test.js` | validates 3+ constituents and rejects duplicates | PASSED | 0.4 |
| `tests/stage2_validation.test.js` | enforces role-based authorization checks for weight modification and approval | PASSED | 0.2 |
| `tests/stage2_validation.test.js` | validates login inputs, PDFs, and byte formatting | PASSED | 0.3 |
| `tests/stage2_validation.test.js` | renders View Calculation modal, RCI/PCI methodology views, and multi-constituent report from computed results | PASSED | 112.3 |
| `tests/stage5_copyright_docs.test.js` | contains all 10 required documentation folders 01_Source_Code through 10_Copyright_Application | PASSED | 1.9 |
| `tests/stage5_copyright_docs.test.js` | contains a valid unredacted Rule 70(5) Source Code PDF strictly below 10 MB | PASSED | 0.8 |
| `tests/stage5_copyright_docs.test.js` | generates THIRD_PARTY_LICENCES.md covering every package.json dependency and blank ownership template | PASSED | 1.2 |
| `tests/storage_report_auth.test.js` | validates user registration inputs and role authorization rules | PASSED | 1.0 |
| `tests/storage_report_auth.test.js` | exports and imports PADE project JSON, generates CSV, and builds full workspace backup | PASSED | 4.4 |
| `tests/storage_report_auth.test.js` | generates 10-page Full Assessment PDF and Evidence Traceability PDF with verifiable SHA-256 hashes | PASSED | 35.6 |
| `tests/storage_report_auth.test.js` | uses the private evidence bucket and user-scoped storage path prefix matching auth.uid() | PASSED | 0.3 |
| `tests/twin.test.js` | detects duplicate SHA-256 hashes, conflicting evidence, and missing checklist gaps in Harmonization | PASSED | 4.5 |
| `tests/twin.test.js` | computes risk signals strictly from user-entered Risk Register and C5 scores (no hardcoded defaults) | PASSED | 0.8 |
| `tests/twin.test.js` | executes Baseline, Evidence-Gap, and Regulatory-Change scenarios without synthetic timeline predictions | PASSED | 1.8 |

## Production Build Artifact Verification (`npm run build`)

| Artifact Path | Size (bytes) | SHA-256 |
|---|---|---|
| `dist/assets/html2canvas.esm-QH1iLAAe.js` | 202379 | `061c08e50c0dc57b8d5e6531f0b8237a52a68b233260d49ab2f2c2906ad112c4` |
| `dist/assets/index-1xApZFJV.js` | 227984 | `497b5d50517a7b3a14e0b120bfe09f0bea659831269197199b50c55b95547a84` |
| `dist/assets/index-BcniCOhu.css` | 24478 | `25bb574cc3d579a69468cb68936955c0a04e0cf6aacd3412060a8fbdc04bb399` |
| `dist/assets/index.es-BcOvl7fe.js` | 160108 | `8f7caa3e38a74f9518eca62e610dcf6b7e4bb6259d5a39a56d3e35f94f0c3ce8` |
| `dist/assets/purify.es-C5sFdLyp.js` | 32021 | `d371125c58c1bea6ce0c000bec440f5ec0e2a20595df9a596c6884a2daa69f65` |
| `dist/assets/vendor_pdf-BGt4N2IM.js` | 391329 | `83b95be7371048f43d9e9f24d2b93de368df26b6b085a10b7fea3b47f37d26c2` |
| `dist/assets/vendor_supabase-ptLrTJHV.js` | 232044 | `f3cc8741caeb988fd48f0c704f3006e195319cd4ba1a06b9cd59eb83651866dd` |
| `dist/favicon.svg` | 1181 | `8c321aa0c9ec1a905debfabcc028cb89d6922d9914beee70f88f39067e41decd` |
| `dist/index.html` | 70152 | `b877adfacb3ab8989e80b81404235239dac108aca839fb27657cffefc52f83d3` |
| `dist/logo.svg` | 1410 | `849072bd088428d2b96b7a0086b541891b74dbdda01407dec90e10e134263b79` |
