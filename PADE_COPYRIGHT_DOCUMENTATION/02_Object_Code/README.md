# Object Code & Compiled Production Bundle Manifest (`02_Object_Code`)

## Regulatory Deposit Note (Rule 70(5))
Per Indian Copyright Rules, Rule 70(5) (amended filing instructions), computer software copyright deposits require the **first 10 and last 10 pages of unredacted source code** (or the entire source if under 20 pages), submitted as a PDF below 10 MB — provided in [01_Source_Code/PADE_v1.0.0_Rule70_Source_Code.pdf](../01_Source_Code/PADE_v1.0.0_Rule70_Source_Code.pdf).

Because PADE is a Vite + ES Module browser application, compiled browser-executable bundles are produced by running `npm run build` (`vite build`) into `/dist/`. Note that `/dist/` is listed in `.gitignore` as a generated build directory and includes bundled third-party library chunks (`vendor_supabase`, `vendor_pdf`, plus lazy `jspdf` optional chunks) which remain under their respective open-source MIT / MPL-2.0 / Apache-2.0 licences documented in [THIRD_PARTY_LICENCES.md](../08_Third_Party_Licences/THIRD_PARTY_LICENCES.md).

## Latest Observed Local Production Build (`npm run build`)

- **Bundler:** Vite v6.4.6 (`vite build`)
- **Modules Transformed:** 309
- **Entry Point:** `index.html` → `js/main.js`
- **Build Command:** `npm run build`
- **Exact Artifact List & SHA-256 Hashes:** Recorded automatically in [VITEST_REPORT.md](../09_Testing_Reports/VITEST_REPORT.md#production-build-artifact-verification-npm-run-build).
