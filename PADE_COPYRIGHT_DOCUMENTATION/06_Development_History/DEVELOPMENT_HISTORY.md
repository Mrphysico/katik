# Development History, Release Records & Git Preservation Guide (`06_Development_History`)

## 1. Baseline Preservation (v0.1 Original Prototype)
- **Original Prototype Title:** `PA-ITD | Digital Regulatory Twin`
- **Preserved File:** `legacy/nootp file.txt` (5,414 lines, 134,277 bytes)
- **SHA-256 Checksum:** `4EC244091A6841FAEDD0BD926E2B23457ADF3723BF7D003458EF761C13CB6D49`
- **Archive Metadata:** `legacy/LEGACY_VERSION.md` (archived on `2026-12-12`)

---

## 2. Recorded Git Commit History (`git log --reverse`)

Every commit observed in the repository on branch `main` (`origin`: `https://github.com/Mrphysico/katik.git`):

| Commit Hash | Timestamp | Author | Summary |
|---|---|---|---|
| `c6d007e` | `2026-12-12 14:27:08 +0530` | `Mrphysico` | `feat(stage-1): rebrand PA-ITD prototype to PADE v1.0.0 and modularize architecture` (includes preserved `/legacy/nootp file.txt` baseline) |
| `8db951b` | `2026-12-12 14:37:37 +0530` | `Mrphysico` | `feat(stage-2): implement 12-field product setup, 2+ constituents, separated AW-PMOA/Risk engine, and calculation transparency` |
| `c10cefd` | `2026-12-12 14:47:52 +0530` | `Mrphysico` | `feat(stage-3): implement M0-M6 checklist modules, SHA-256 evidence engine, PDF preview, and Supabase schema` |
| `270441b` | `2026-12-12 15:00:28 +0530` | `Mrphysico` | `feat(stage-4): add Supabase auth/RLS, upgraded Twin scenarios, 10-page/traceability PDFs, and full data management` |
| `5dc2ad9` | `2026-12-12 15:47:09 +0530` | `Mrphysico` | `feat(stage-4a): implement live Supabase Auth, profiles RLS, and modal UX fix` |
| `8da7ae5` | `2026-12-12 15:47:10 +0530` | `Mrphysico` | `Fix Render deployment: allow onrender.com host in vite preview` |
| `662f0f0` | `2026-12-12 15:52:38 +0530` | `Mrphysico` | `fix(auth): improve production env message and handle quoted env vars` |

*(Plus pending local changes for Supabase migration `003_rls_owner_id_and_evidence_bucket.sql`, storage alignment, and Stage 5 documentation ready to commit and tag `PADE-v1.0.0`.)*

---

## 3. Release History (`RELEASES` in `js/config.js`)
- **`0.1.0` (Archived Baseline):** Original single-file HTML prototype preserved untouched in `/legacy/nootp file.txt`.
- **`1.0.0-stage1` (`12 December 2026`):** PADE branding, SVG logo/favicon, global copyright/USFDA footer, modular Vite refactor, Welcome/Architecture/About/Credits/Releases/Privacy/Disclaimer pages.
- **`1.0.0-stage2` (`12 December 2026`):** 12-field Product Identity, 2+ dynamic Constituents, separated PMOA/Risk math, normalized weights, score anchors + 7 criterion evidence fields, 10 Dashboard indicators, View Calculation modals, RCI/PCI methodology pages.
- **`1.0.0-stage3` (`12 December 2026`):** M0–M6 checklists, checklist-only completion math, client-side SHA-256 evidence hashing, 9 classifications, 7 statuses, 5-way traceability, PDF preview & metadata editor, Supabase schema.
- **`1.0.0` (`12 December 2026`, Current):** Genuine Supabase Auth (verification, recovery, RLS roles), workspace meta bar, 3-scenario Digital Twin & user Risk Register, 10-page Full Assessment & Evidence Traceability PDFs with SHA-256 integrity hash, Save/Autosave/Restore/Duplicate/Delete/JSON-CSV-Backup export & Audit Log, plus Stage 5 Copyright Documentation package.

---

## 4. Git Instructions (Baseline Preservation, Dated Commits, Tag `PADE-v1.0.0`, and Backups)

### A. How v0.1 Original Prototype Was Preserved (Reference for Fresh Repositories)
If ever initializing a separate clean archival repository where v0.1 stands alone as commit #1 before v1.0.0:
```bash
git init -b main
git add legacy/nootp\ file.txt legacy/LEGACY_VERSION.md
git commit --date="2026-12-12T14:00:00+05:30" -m "chore(baseline): preserve original v0.1 PA-ITD prototype before PADE v1.0.0 evolution"
git tag -a v0.1.0 -m "Archived original single-file HTML prototype (SHA-256 4EC24409...)"
```
In this existing repository, commit `c6d007e` (`2026-12-12 14:27:08 +0530`) committed `/legacy/nootp file.txt` untouched at the start of the `main` branch, and `legacy/` has never been modified since.

### B. Commit Current Stage 5 & Schema Sync Updates, Then Create Annotated Release Tag `PADE-v1.0.0`
```bash
# 1. Verify status (confirm .env / .env.local are NOT staged)
git status

# 2. Stage and commit the Supabase schema alignment & Stage 5 copyright package
git add src/js/supabaseClient.js js/storage.js js/evidence.js js/modules.js js/report.js js/main.js package.json supabase/migrations/003_rls_owner_id_and_evidence_bucket.sql scripts/ tests/storage_report_auth.test.js PADE_COPYRIGHT_DOCUMENTATION/
git commit -m "docs(stage-5): add copyright filing package, Rule 70(5) PDF exporter, and Supabase schema/storage sync"

# 3. Create the official annotated copyright filing tag (dated release record)
git tag -a PADE-v1.0.0 -m "PADE | PA-ITD Digital Regulatory Twin — Version 1.0.0 Copyright Filing Release (Author: Atharva Joshi)"

# 4. Push commit and tag to GitHub
git push origin main
git push origin PADE-v1.0.0
```

### C. Redundant Offline Backup Procedures (Keep Off-Site / External Drive Copy)
```bash
# 1. Full portable Git bundle (preserves complete commit history + tags in one file)
git bundle create PADE_v1.0.0_full_repo.bundle --all

# 2. Clean source ZIP archive matching the exact PADE-v1.0.0 tag (excludes .git and .env secrets)
git archive --format=zip --prefix=PADE-v1.0.0/ PADE-v1.0.0 -o PADE_v1.0.0_source_archive.zip

# 3. Verify integrity checksums of backup artifacts (PowerShell)
Get-FileHash PADE_v1.0.0_full_repo.bundle, PADE_v1.0.0_source_archive.zip -Algorithm SHA256
```
