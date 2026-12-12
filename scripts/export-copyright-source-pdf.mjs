/**
 * PADE Copyright Deposit Script — Indian Copyright Rules, Rule 70(5)
 * Exports the first 10 pages and last 10 pages of unredacted source code
 * (or the entire source code if <= 20 pages) as a single PDF strictly < 10 MB.
 *
 * Usage: node scripts/export-copyright-source-pdf.mjs
 * Copyright (c) 2026 Atharva Joshi. All Rights Reserved.
 */

import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { jsPDF } from 'jspdf';

const ROOT_DIR = process.cwd();
const OUT_DIR = path.join(ROOT_DIR, 'PADE_COPYRIGHT_DOCUMENTATION', '01_Source_Code');
const OUT_PDF = path.join(OUT_DIR, 'PADE_v1.0.0_Rule70_Source_Code.pdf');
const OUT_INDEX = path.join(OUT_DIR, 'SOURCE_FILE_INDEX.md');

const MAX_BYTES = 10 * 1024 * 1024; // 10 MB IP India portal limit
const MAX_LINE_CHARS = 102;
const LINES_PER_PAGE = 66;

const ORDERED_JS_FILES = [
    'src/js/supabaseClient.js',
    'js/config.js',
    'js/state.js',
    'js/calculations.js',
    'js/evidence.js',
    'js/modules.js',
    'js/twin.js',
    'js/report.js',
    'js/auth.js',
    'js/storage.js',
    'js/ui.js',
    'js/main.js'
];

function collectSourceFiles() {
    const picked = new Set();
    const result = [];

    const addIfExists = (relPath) => {
        const normalized = relPath.replace(/\\/g, '/');
        if (picked.has(normalized)) return;
        const abs = path.join(ROOT_DIR, normalized);
        if (fs.existsSync(abs) && fs.statSync(abs).isFile()) {
            picked.add(normalized);
            result.push(normalized);
        }
    };

    addIfExists('index.html');
    addIfExists('vite.config.js');
    addIfExists('package.json');

    for (const f of ORDERED_JS_FILES) {
        addIfExists(f);
    }

    // Pick up any additional js/ or src/js/ files deterministically
    for (const dir of ['src/js', 'js']) {
        const absDir = path.join(ROOT_DIR, dir);
        if (fs.existsSync(absDir)) {
            for (const entry of fs.readdirSync(absDir).sort()) {
                if (entry.endsWith('.js')) addIfExists(`${dir}/${entry}`);
            }
        }
    }

    const cssDir = path.join(ROOT_DIR, 'css');
    if (fs.existsSync(cssDir)) {
        for (const entry of fs.readdirSync(cssDir).sort()) {
            if (entry.endsWith('.css')) addIfExists(`css/${entry}`);
        }
    }

    addIfExists('public/logo.svg');
    addIfExists('public/favicon.svg');
    addIfExists('supabase/auth_profiles_setup.sql');

    const migDir = path.join(ROOT_DIR, 'supabase', 'migrations');
    if (fs.existsSync(migDir)) {
        for (const entry of fs.readdirSync(migDir).sort()) {
            if (entry.endsWith('.sql')) addIfExists(`supabase/migrations/${entry}`);
        }
    }

    return result;
}

/**
 * Converts non-Latin1 characters into readable ASCII sequences so Type1 Courier
 * renders every line accurately without glyph loss or any content redaction.
 */
function normalizeForCourierFont(text) {
    const replacements = {
        '\u2014': '--',
        '\u2013': '-',
        '\u2192': '->',
        '\u2190': '<-',
        '\u279c': '->',
        '\u2713': '[check]',
        '\u2715': 'x',
        '\u00d7': 'x',
        '\u2265': '>=',
        '\u2264': '<=',
        '\u2026': '...',
        '\u2022': '*',
        '\u00b7': '*',
        '\u2018': "'",
        '\u2019': "'",
        '\u201c': '"',
        '\u201d': '"'
    };
    let out = '';
    for (const ch of String(text || '')) {
        if (ch === '\t') {
            out += '    ';
        } else if (replacements[ch]) {
            out += replacements[ch];
        } else if (ch.charCodeAt(0) >= 32 && ch.charCodeAt(0) <= 255) {
            out += ch;
        } else {
            out += `\\u${ch.charCodeAt(0).toString(16).padStart(4, '0')}`;
        }
    }
    return out;
}

function wrapSourceLine(lineNumStr, rawLine) {
    const clean = normalizeForCourierFont(rawLine);
    if (!clean.length) {
        return [`${lineNumStr} | `];
    }
    const wrapped = [];
    const padPrefix = ' '.repeat(lineNumStr.length);
    for (let i = 0; i < clean.length; i += MAX_LINE_CHARS) {
        const prefix = i === 0 ? lineNumStr : padPrefix;
        wrapped.push(`${prefix} | ${clean.slice(i, i + MAX_LINE_CHARS)}`);
    }
    return wrapped;
}

function buildSourcePages(relFiles) {
    const allLines = [];
    const fileStats = [];

    for (const relPath of relFiles) {
        const abs = path.join(ROOT_DIR, relPath);
        const content = fs.readFileSync(abs, 'utf8');
        const sha256 = createHash('sha256').update(content, 'utf8').digest('hex');
        const rawLines = content.split(/\r?\n/);

        allLines.push('');
        allLines.push(`===== FILE: ${relPath} (${rawLines.length} lines | SHA-256: ${sha256.slice(0, 16)}...) =====`);
        rawLines.forEach((line, idx) => {
            const num = String(idx + 1).padStart(4, ' ');
            const chunks = wrapSourceLine(num, line);
            allLines.push(...chunks);
        });

        fileStats.push({
            relPath,
            lines: rawLines.length,
            bytes: Buffer.byteLength(content, 'utf8'),
            sha256
        });
    }

    const pages = [];
    for (let i = 0; i < allLines.length; i += LINES_PER_PAGE) {
        pages.push(allLines.slice(i, i + LINES_PER_PAGE));
    }

    return { pages, fileStats, totalRenderedLines: allLines.length };
}

function selectRule70Pages(pages) {
    const total = pages.length;
    if (total <= 20) {
        return {
            selectedIndices: pages.map((_, idx) => idx),
            mode: `Full Source Export (${total} <= 20 pages)`
        };
    }
    const first10 = Array.from({ length: 10 }, (_, idx) => idx);
    const last10 = Array.from({ length: 10 }, (_, idx) => total - 10 + idx);
    return {
        selectedIndices: [...first10, ...last10],
        mode: `First 10 Pages (1-10) + Last 10 Pages (${total - 9}-${total}) of ${total} total source pages`
    };
}

function main() {
    fs.mkdirSync(OUT_DIR, { recursive: true });
    const relFiles = collectSourceFiles();
    const { pages, fileStats, totalRenderedLines } = buildSourcePages(relFiles);
    const { selectedIndices, mode } = selectRule70Pages(pages);

    const doc = new jsPDF({ unit: 'mm', format: 'a4', compress: true });
    selectedIndices.forEach((srcIdx, outIdx) => {
        if (outIdx > 0) doc.addPage();
        const sourcePageNumber = srcIdx + 1;
        const sectionTag =
            pages.length <= 20
                ? 'Complete Source'
                : outIdx < 10
                  ? 'First 10 Pages (Rule 70(5))'
                  : 'Last 10 Pages (Rule 70(5))';

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(8.5);
        doc.setTextColor(30, 41, 59);
        doc.text('PADE | PA-ITD Digital Regulatory Twin v1.0.0 — Unredacted Source Code Deposit', 12, 11);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(71, 85, 105);
        doc.text(
            `Copyright (c) 2026 Atharva Joshi. All Rights Reserved. | ${sectionTag} | Source Page ${sourcePageNumber} of ${pages.length}`,
            12,
            16
        );
        doc.setDrawColor(203, 213, 225);
        doc.line(12, 18.5, 198, 18.5);

        doc.setFont('courier', 'normal');
        doc.setFontSize(7.2);
        doc.setTextColor(15, 23, 42);
        let y = 23;
        for (const codeLine of pages[srcIdx]) {
            doc.text(codeLine, 12, y);
            y += 3.85;
        }

        doc.setDrawColor(203, 213, 225);
        doc.line(12, 283, 198, 283);
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(
            `Export Page ${outIdx + 1} of ${selectedIndices.length} | Source Page ${sourcePageNumber}/${pages.length} | No Redactions Applied`,
            12,
            288
        );
        doc.text('Independent decision-support software — Not affiliated with USFDA', 198, 288, { align: 'right' });
    });

    const pdfBytes = Buffer.from(doc.output('arraybuffer'));
    if (pdfBytes.byteLength >= MAX_BYTES) {
        throw new Error(`Generated PDF exceeds 10 MB portal limit (${pdfBytes.byteLength} bytes).`);
    }
    fs.writeFileSync(OUT_PDF, pdfBytes);

    const pdfSha256 = createHash('sha256').update(pdfBytes).digest('hex');
    const sizeKb = (pdfBytes.byteLength / 1024).toFixed(1);
    const totalRawLines = fileStats.reduce((sum, f) => sum + f.lines, 0);

    const mdLines = [
        '# PADE v1.0.0 — Original Source Code Index & Rule 70(5) PDF Deposit',
        '',
        '- **Product:** PADE | PA-ITD Digital Regulatory Twin (Version 1.0.0)',
        '- **Author / Owner (Config Constant):** Atharva Joshi',
        `- **Generated On:** ${new Date().toISOString()}`,
        `- **Rule 70(5) Deposit Mode:** ${mode}`,
        `- **Exported PDF File:** \`PADE_v1.0.0_Rule70_Source_Code.pdf\` (${selectedIndices.length} pages, ${sizeKb} KB / ${pdfBytes.byteLength} bytes — strictly under 10 MB limit)`,
        `- **Exported PDF SHA-256:** \`${pdfSha256}\``,
        `- **Total Original Source Files Included:** ${fileStats.length} files (${totalRawLines} raw lines, ${totalRenderedLines} wrapped monospace lines across ${pages.length} A4 source pages)`,
        '- **Redactions:** None. All source code in the exported first 10 and last 10 pages is unredacted (only non-Latin1 UI symbols are ASCII-transliterated for Courier PDF font compatibility).',
        '- **Baseline Archive:** Original single-file prototype v0.1 (`nootp file.txt`, 5,414 lines) is preserved untouched in `legacy/nootp file.txt`.',
        '',
        '## Included Source Files (Canonical Deposit Order)',
        '',
        '| # | Relative Path | Lines | Size (bytes) | SHA-256 |',
        '|---|---|---|---|---|',
        ...fileStats.map(
            (f, idx) => `| ${idx + 1} | \`${f.relPath}\` | ${f.lines} | ${f.bytes} | \`${f.sha256}\` |`
        ),
        '',
        '## Excluded Directories / Files',
        '- `node_modules/` (third-party dependencies)',
        '- `dist/` (compiled Vite production bundle)',
        '- `.git/`, `.vite/` (VCS and build cache)',
        '- `.env`, `.env.local` (private environment configuration)',
        '- `PADE_COPYRIGHT_DOCUMENTATION/` (generated filing documentation)',
        ''
    ];
    fs.writeFileSync(OUT_INDEX, mdLines.join('\n'), 'utf8');

    console.log(`Generated ${OUT_PDF}`);
    console.log(`Pages exported: ${selectedIndices.length} (${mode})`);
    console.log(`PDF size: ${sizeKb} KB (${pdfBytes.byteLength} bytes, < 10 MB OK)`);
    console.log(`PDF SHA-256: ${pdfSha256}`);
}

main();
