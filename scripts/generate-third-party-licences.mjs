/**
 * Generates PADE_COPYRIGHT_DOCUMENTATION/08_Third_Party_Licences/THIRD_PARTY_LICENCES.md
 * directly from package.json and installed node_modules package manifests.
 * Never claims ownership over third-party code or invents version/licence strings.
 *
 * Usage: node scripts/generate-third-party-licences.mjs
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import fs from 'node:fs';
import path from 'node:path';

const ROOT_DIR = process.cwd();
const OUT_FILE = path.join(ROOT_DIR, 'PADE_COPYRIGHT_DOCUMENTATION', '08_Third_Party_Licences', 'THIRD_PARTY_LICENCES.md');

function readPackageMeta(pkgName) {
    const manifestPath = path.join(ROOT_DIR, 'node_modules', ...pkgName.split('/'), 'package.json');
    if (!fs.existsSync(manifestPath)) {
        return { installed: 'Not installed in node_modules', license: 'See package repository', homepage: '', author: '' };
    }
    const raw = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
    const repo =
        typeof raw.repository === 'string'
            ? raw.repository
            : raw.repository?.url || '';
    const author =
        typeof raw.author === 'string'
            ? raw.author
            : raw.author?.name || '';
    return {
        installed: raw.version || 'Unknown',
        license: raw.license || 'Unknown',
        homepage: raw.homepage || repo.replace(/^git\+/, ''),
        author
    };
}

function main() {
    fs.mkdirSync(path.dirname(OUT_FILE), { recursive: true });
    const rootPkg = JSON.parse(fs.readFileSync(path.join(ROOT_DIR, 'package.json'), 'utf8'));

    const runtimeRoles = {
        '@supabase/supabase-js': 'Authentication, Postgres RLS queries, and private Storage uploads/signed URLs.',
        jspdf: 'Client-side A4 PDF generation for 10-page assessment, traceability, and Rule 70(5) deposit PDFs.'
    };
    const devRoles = {
        vite: 'Local development server and static production bundler (not owned by PADE).',
        vitest: 'Automated unit and DOM test runner.',
        jsdom: 'Browser DOM emulation for Vitest unit tests.'
    };

    const runtimeRows = Object.entries(rootPkg.dependencies || {}).map(([name, range]) => {
        const meta = readPackageMeta(name);
        return `| \`${name}\` | \`${range}\` | \`${meta.installed}\` | ${meta.license} | ${runtimeRoles[name] || 'Runtime dependency'} | ${meta.homepage || '—'} |`;
    });

    const devRows = Object.entries(rootPkg.devDependencies || {}).map(([name, range]) => {
        const meta = readPackageMeta(name);
        return `| \`${name}\` | \`${range}\` | \`${meta.installed}\` | ${meta.license} | ${devRoles[name] || 'Development/test dependency'} | ${meta.homepage || '—'} |`;
    });

    // Inspect direct dependencies & optionalDependencies of production packages for full transparency
    const transitiveSeen = new Set();
    const transitiveRows = [];
    for (const parent of Object.keys(rootPkg.dependencies || {})) {
        const parentManifestPath = path.join(ROOT_DIR, 'node_modules', ...parent.split('/'), 'package.json');
        if (!fs.existsSync(parentManifestPath)) continue;
        const parentManifest = JSON.parse(fs.readFileSync(parentManifestPath, 'utf8'));
        const subDeps = {
            ...(parentManifest.dependencies || {}),
            ...(parentManifest.optionalDependencies || {})
        };
        for (const [depName, depRange] of Object.entries(subDeps)) {
            const key = `${parent}:${depName}`;
            if (transitiveSeen.has(key)) continue;
            transitiveSeen.add(key);
            const meta = readPackageMeta(depName);
            transitiveRows.push(
                `| \`${depName}\` | \`${parent}\` | \`${depRange}\` | \`${meta.installed}\` | ${meta.license} | ${meta.homepage || '—'} |`
            );
        }
    }

    const lines = [
        '# Third-Party Software & Open-Source Licences',
        '',
        `Generated programmatically from \`package.json\` and \`node_modules/*/package.json\` on ${new Date().toISOString()}.`,
        '',
        '> **Ownership Notice:** Atharva Joshi claims **no ownership** over any third-party open-source package, framework, API, or browser standard listed below. Each third-party component remains the copyright of its respective authors and is used under its stated open-source licence.',
        '',
        '## 1. Direct Runtime Dependencies (`package.json` → `dependencies`)',
        '',
        '| Package | Declared Version | Installed Version | Licence | Role in PADE | Source / Homepage |',
        '|---|---|---|---|---|---|',
        ...runtimeRows,
        '',
        '## 2. Development & Testing Dependencies (`package.json` → `devDependencies`)',
        '',
        '| Package | Declared Version | Installed Version | Licence | Role in Workflow | Source / Homepage |',
        '|---|---|---|---|---|---|',
        ...devRows,
        '',
        '## 3. Direct & Optional Sub-Dependencies of Production Packages',
        '',
        '| Sub-Package | Required By | Range | Installed Version | Licence | Source / Homepage |',
        '|---|---|---|---|---|---|',
        ...transitiveRows,
        '',
        '## 4. Third-Party Platform Services & Web Standards Used',
        '',
        '- **Supabase (Auth, PostgreSQL, Storage)** — Managed cloud backend service configured via environment variables (`VITE_SUPABASE_URL`, `VITE_SUPABASE_ANON_KEY`); client SDK `@supabase/supabase-js` is MIT-licensed.',
        '- **Render / Vercel Static Hosting** — Optional third-party deployment hosting for static `dist/` bundles.',
        '- **W3C / WHATWG Browser Web APIs** — Standard browser Web Crypto (`crypto.subtle.digest` SHA-256), DOM, History API, Blob/URL object previews, and Print Media stylesheets.',
        ''
    ];

    fs.writeFileSync(OUT_FILE, lines.join('\n'), 'utf8');
    console.log(`Generated ${OUT_FILE} (${runtimeRows.length} runtime, ${devRows.length} dev, ${transitiveRows.length} direct/optional sub-dependencies)`);
}

main();
