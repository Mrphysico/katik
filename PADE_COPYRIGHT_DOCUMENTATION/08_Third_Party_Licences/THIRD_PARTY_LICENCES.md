# Third-Party Software & Open-Source Licences

Generated programmatically from `package.json` and `node_modules/*/package.json` on 2026-12-12T10:57:25.417Z.

> **Ownership Notice:** Atharva Joshi claims **no ownership** over any third-party open-source package, framework, API, or browser standard listed below. Each third-party component remains the copyright of its respective authors and is used under its stated open-source licence.

## 1. Direct Runtime Dependencies (`package.json` → `dependencies`)

| Package | Declared Version | Installed Version | Licence | Role in PADE | Source / Homepage |
|---|---|---|---|---|---|
| `@supabase/supabase-js` | `^2.120.0` | `2.120.0` | MIT | Authentication, Postgres RLS queries, and private Storage uploads/signed URLs. | https://github.com/supabase/supabase-js/tree/master/packages/core/supabase-js |
| `jspdf` | `^4.2.1` | `4.2.1` | MIT | Client-side A4 PDF generation for 10-page assessment, traceability, and Rule 70(5) deposit PDFs. | https://github.com/parallax/jsPDF |

## 2. Development & Testing Dependencies (`package.json` → `devDependencies`)

| Package | Declared Version | Installed Version | Licence | Role in Workflow | Source / Homepage |
|---|---|---|---|---|---|
| `jsdom` | `^25.0.1` | `25.0.1` | MIT | Browser DOM emulation for Vitest unit tests. | https://github.com/jsdom/jsdom.git |
| `vite` | `^6.0.5` | `6.4.6` | MIT | Local development server and static production bundler (not owned by PADE). | https://vite.dev |
| `vitest` | `^2.1.8` | `2.1.9` | MIT | Automated unit and DOM test runner. | https://github.com/vitest-dev/vitest#readme |

## 3. Direct & Optional Sub-Dependencies of Production Packages

| Sub-Package | Required By | Range | Installed Version | Licence | Source / Homepage |
|---|---|---|---|---|---|
| `@supabase/functions-js` | `@supabase/supabase-js` | `2.120.0` | `2.120.0` | MIT | https://github.com/supabase/supabase-js/tree/master/packages/core/functions-js |
| `@supabase/auth-js` | `@supabase/supabase-js` | `2.120.0` | `2.120.0` | MIT | https://github.com/supabase/supabase-js/tree/master/packages/core/auth-js |
| `@supabase/realtime-js` | `@supabase/supabase-js` | `2.120.0` | `2.120.0` | MIT | https://github.com/supabase/supabase-js/tree/master/packages/core/realtime-js |
| `@supabase/storage-js` | `@supabase/supabase-js` | `2.120.0` | `2.120.0` | MIT | https://github.com/supabase/supabase-js/tree/master/packages/core/storage-js |
| `@supabase/postgrest-js` | `@supabase/supabase-js` | `2.120.0` | `2.120.0` | MIT | https://github.com/supabase/supabase-js/tree/master/packages/core/postgrest-js |
| `@babel/runtime` | `jspdf` | `^7.28.6` | `7.29.19` | MIT | https://babel.dev/docs/en/next/babel-runtime |
| `fflate` | `jspdf` | `^0.8.1` | `0.8.4` | MIT | https://101arrowz.github.io/fflate |
| `fast-png` | `jspdf` | `^6.2.0` | `6.4.0` | MIT | https://github.com/image-js/fast-png#readme |
| `canvg` | `jspdf` | `^3.0.11` | `3.0.11` | MIT | https://github.com/canvg/canvg |
| `core-js` | `jspdf` | `^3.6.0` | `3.51.0` | MIT | https://core-js.io |
| `dompurify` | `jspdf` | `^3.3.1` | `3.5.1` | (MPL-2.0 OR Apache-2.0) | https://github.com/cure53/DOMPurify |
| `html2canvas` | `jspdf` | `^1.0.0-rc.5` | `1.4.1` | MIT | https://html2canvas.hertzen.com |

## 4. Third-Party Platform Services & Web Standards Used

- **Supabase (Auth, PostgreSQL, Storage)** — Managed cloud backend service configured via environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`); client SDK `@supabase/supabase-js` is MIT-licensed.
- **Render / Vercel Static Hosting** — Optional third-party deployment hosting for static `dist/` bundles.
- **W3C / WHATWG Browser Web APIs** — Standard browser Web Crypto (`crypto.subtle.digest` SHA-256), DOM, History API, Blob/URL object previews, and Print Media stylesheets.
