# PADE v1.0.0 — Original Source Code Index & Rule 70(5) PDF Deposit

- **Product:** PADE | PA-ITD Digital Regulatory Twin (Version 1.0.0)
- **Author / Owner (Config Constant):** Atharva Joshi
- **Generated On:** 2026-12-12T13:44:54.710Z
- **Rule 70(5) Deposit Mode:** First 10 Pages (1-10) + Last 10 Pages (212-221) of 221 total source pages
- **Exported PDF File:** `PADE_v1.0.0_Rule70_Source_Code.pdf` (20 pages, 53.6 KB / 54857 bytes — strictly under 10 MB limit)
- **Exported PDF SHA-256:** `1779fd5841513efe9f9fbfbc0bc851faf73b69b51355a98c2d86ad3c4991d5d8`
- **Total Original Source Files Included:** 26 files (13567 raw lines, 14525 wrapped monospace lines across 221 A4 source pages)
- **Redactions:** None. All source code in the exported first 10 and last 10 pages is unredacted (only non-Latin1 UI symbols are ASCII-transliterated for Courier PDF font compatibility).
- **Baseline Archive:** Original single-file prototype v0.1 (`nootp file.txt`, 5,414 lines) is preserved untouched in `legacy/nootp file.txt`.

## Included Source Files (Canonical Deposit Order)

| # | Relative Path | Lines | Size (bytes) | SHA-256 |
|---|---|---|---|---|
| 1 | `index.html` | 1147 | 71074 | `aa3cf6b647b79e5f64bb881e732d8efb7ed5b33a315f75725d10ae7deead8573` |
| 2 | `vite.config.js` | 28 | 560 | `bd55a18840c3a6f9cf86174163344408cbfa190f5b83a0c897424a3a4fd869b5` |
| 3 | `package.json` | 29 | 836 | `d0fcc56b915e54956930afe160d40e0b50dd90cc51ff198db66241bae91ff931` |
| 4 | `src/js/supabaseClient.js` | 60 | 1753 | `93a6db920eacd1688a0a1fe0469c9d65b7bae73889f322c8aa2f74ae9fc9a596` |
| 5 | `js/config.js` | 666 | 32076 | `2a2fbb38537318010d7afa830e3c4c14b07e2ceec002fffa547e3e1a8cf03ddd` |
| 6 | `js/state.js` | 221 | 6965 | `d233c794e3dc1499afac025e230827bf24b64462e082d8581d9f1eb168ba7bd2` |
| 7 | `js/calculations.js` | 1370 | 58861 | `121fbdb4fd9e61aec3bcf5f09fc0131d066e1bde2cc7a2e6a702331ddbb7e473` |
| 8 | `js/evidence.js` | 287 | 10807 | `31a2126853c074909f5ccfdbfe2a1003a8feda89aadac659fbbc11d889fa9ee9` |
| 9 | `js/modules.js` | 1095 | 47264 | `f7617d9a49bfe0db7b289cb07a548e5c0a4781db21f12e26a38a1e7dfc21656b` |
| 10 | `js/twin.js` | 395 | 18099 | `486f8f58425ed2ef2c181e1c3e45037450efa6d59fbece7d24180ed816a56a98` |
| 11 | `js/report.js` | 671 | 33927 | `9bf2bca5945a060352253b05498fc22ab991e9ca7da288fe7514b51c9d698927` |
| 12 | `js/auth.js` | 602 | 21834 | `952576432d0ae11791e329e67aab8c36bc0e82b143199c3c00aa363a7747d72e` |
| 13 | `js/storage.js` | 917 | 39045 | `002b98ae1eb27b48e98d8148609d08ca9003fce507ac3adb734797e9ee0cdc0f` |
| 14 | `js/ui.js` | 727 | 34371 | `39052f02811bc9d26d6cb095fc563f552e3eff41882efab451b9f45728a4829e` |
| 15 | `js/main.js` | 1894 | 77809 | `83988fb62a8bf231654db718b5294fbcf342a5a9de71bda4ab6e756811c85855` |
| 16 | `css/components.css` | 1105 | 20742 | `b0f8cf632b6860ffbc71749c2834fbca0ea2ae2abd17f9856eaf2106a358f440` |
| 17 | `css/layout.css` | 784 | 14233 | `2358feff2537e37b32ec92fa76db7448d8f773b4ce682421f3d169d1f84d1f35` |
| 18 | `css/report.css` | 161 | 2779 | `24408189b05a75ae39ab35feb7ceba528f59ef0d3bdd9956bab443ee7625b02f` |
| 19 | `css/tokens.css` | 111 | 2116 | `ec6b74fa058329c9e52c73dec80f8d47fd28435eec62934b0c25609a3f1b6975` |
| 20 | `public/logo.svg` | 21 | 1410 | `849072bd088428d2b96b7a0086b541891b74dbdda01407dec90e10e134263b79` |
| 21 | `public/favicon.svg` | 20 | 1181 | `8c321aa0c9ec1a905debfabcc028cb89d6922d9914beee70f88f39067e41decd` |
| 22 | `supabase/auth_profiles_setup.sql` | 104 | 3440 | `ec70956f775833db26f1be89379e3388eb3a307a9c83a5bdb859d2ec5ac19627` |
| 23 | `supabase/migrations/001_initial_schema.sql` | 351 | 13082 | `91af7077a6af20c79ee337664fb17050799b6209ede2aee859fc746ffc7880ba` |
| 24 | `supabase/migrations/002_rls_and_storage.sql` | 230 | 9100 | `7d9b79c13db28953f05582e3b4ae5686a414826111b439048f6dad22cd8f679f` |
| 25 | `supabase/migrations/003_rls_owner_id_and_evidence_bucket.sql` | 365 | 12178 | `f9c403bcb30358035630a810c91585d53e2da2daffa84a68d4bea19abbde387c` |
| 26 | `supabase/migrations/004_m0_checklist_and_delete_rls.sql` | 206 | 6146 | `f10757885645c0bc6b7abe9212651586dbda981ec7947133ab8f748fd044077d` |

## Excluded Directories / Files
- `node_modules/` (third-party dependencies)
- `dist/` (compiled Vite production bundle)
- `.git/`, `.vite/` (VCS and build cache)
- `.env`, `.env.local` (private environment configuration)
- `PADE_COPYRIGHT_DOCUMENTATION/` (generated filing documentation)
