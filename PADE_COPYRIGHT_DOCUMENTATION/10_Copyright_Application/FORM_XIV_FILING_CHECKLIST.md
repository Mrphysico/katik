# Indian Copyright Registration — Form XIV & Rule 70(5) Checklist (`10_Copyright_Application`)

> **Disclaimer:** This guide is an administrative checklist prepared strictly from your project specification and official IP India portal references in the attached brief. Consult a qualified IP attorney or registered copyright agent for formal legal advice prior to filing.

---

## 1. Official References
- **Copyright Office Portal:** `https://copyright.gov.in` / IP India e-Filing (`Form XIV`)
- **Work Category:** **Computer Software / Literary Work**
- **Statutory Basis:** Copyright Act, 1957 (Section 2(ffc) & Section 2(o)) and **Copyright Rules, 2013 — Rule 70(5)** (source code deposit for computer programmes).

---

## 2. Rule 70(5) Software Deposit Requirements Checklist

- [x] **Source-code deposit PDF generated without redactions:**
  - Artifact: [PADE_v1.0.0_Rule70_Source_Code.pdf](../01_Source_Code/PADE_v1.0.0_Rule70_Source_Code.pdf)
  - Generated via: `npm run copyright:pdf` (`scripts/export-copyright-source-pdf.mjs`)
  - Format verified: **20 pages** = First 10 source pages (`1–10`) + Last 10 source pages (`191–200`) of 200 total rendered A4 source pages; **zero blocked-out or redacted portions**.
  - File size check: **55.1 KB (56,406 bytes)** — strictly below the **10 MB** portal upload limit.
- [x] **No screenshots substituted for source code** (screenshots kept strictly separated in `05_Screenshots/`).
- [x] **v0.1 baseline preserved:** Untouched prototype archived in `legacy/nootp file.txt` (`SHA-256: 4EC244091A6841FAEDD0BD926E2B23457ADF3723BF7D003458EF761C13CB6D49`).
- [x] **Third-party exclusions documented:** [THIRD_PARTY_LICENCES.md](../08_Third_Party_Licences/THIRD_PARTY_LICENCES.md).
- [ ] **Complete Ownership / NOC / Contributor Declaration:** Fill in blanks in [OWNERSHIP_AND_CONTRIBUTOR_DECLARATION_TEMPLATE.md](../07_Ownership_Documents/OWNERSHIP_AND_CONTRIBUTOR_DECLARATION_TEMPLATE.md).
- [ ] **Push & tag final release `PADE-v1.0.0` in Git + store external bundle/ZIP backup:** Follow Section 4 in [DEVELOPMENT_HISTORY.md](../06_Development_History/DEVELOPMENT_HISTORY.md).

---

## 3. Blank Form XIV Data-Preparation Sheet (Fill Before E-Filing)

| Form XIV Section | Field | Draft Value / Blank to Complete |
|---|---|---|
| Applicant Details | Name, Address, Nationality | `[FILL IN: Applicant legal name, address, Indian]` |
| Statement of Particulars (SoP) — Item 1 | Registration No. | `(Assigned upon filing)` |
| SoP — Item 2 | Name, address, nationality of applicant | `[FILL IN]` |
| SoP — Item 3 | Nature of applicant's interest | `[FILL IN: Author / Owner / Assignee]` |
| SoP — Item 4 | Class and description of work | `Computer Software (Literary Work) — PADE \| PA-ITD Digital Regulatory Twin (Version 1.0.0)` |
| SoP — Item 5 | Title of the work | `PADE \| PA-ITD Digital Regulatory Twin` |
| SoP — Item 6 | Language of the work | `English; JavaScript (ES Modules), HTML5, CSS3, SQL, SVG` |
| SoP — Item 7 | Name, address, nationality of author (if alive) | `[FILL IN: Atharva Joshi — full legal address & nationality]` |
| SoP — Item 8 | Whether work is published or unpublished | `[FILL IN: Unpublished OR Published (if publicly deployed/distributed, enter exact first publication date & country: India)]` |
| SoP — Item 9 | Year & country of first publication + Publisher name/address | `[FILL IN if Published, otherwise N/A]` |
| SoP — Item 10 | Year & country of subsequent publications | `[FILL IN or N/A]` |
| SoP — Item 11 | Names, addresses, nationalities of owners of various rights | `[FILL IN]` |
| SoP — Item 12 | Names & addresses of persons authorized to assign/license | `[FILL IN]` |
| Statement of Further Particulars (SoFP) | Is work an original work or translation/adaptation? | `Original work (and/or evolved from applicant's own archived v0.1 prototype — specify accurately)` |
| Mandatory Enclosures | Deposit Upload + NOC/POA (if any) | Upload `PADE_v1.0.0_Rule70_Source_Code.pdf` (55.1 KB); attach NOC if Employer/Institution/Co-author involved |
| Statutory Filing Fee | Fee as per Second Schedule (Literary/Computer Software) | `[VERIFY current portal fee on copyright.gov.in at filing time]` |
| Diary Number Notice | 30-day mandatory objection waiting period | Track Diary Number after online payment & submission |
