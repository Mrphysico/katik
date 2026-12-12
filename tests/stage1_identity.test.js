import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import {
    APP_META,
    ARCHITECTURE_STAGES,
    FEATURE_CARDS,
    METHODOLOGY_VERSION,
    RELEASES,
    SOFTWARE_CREDITS
} from '../js/config.js';
import {
    renderAboutPage,
    renderArchitecturePage,
    renderCreditsPage,
    renderGlobalFooter,
    renderReleaseHistoryPage,
    renderWelcomeFeatures
} from '../js/ui.js';
import { buildReport } from '../js/report.js';
import { state } from '../js/state.js';

describe('Stage 1 — Identity, Ownership & New Pages', () => {
    it('defines PADE metadata, version 1.0.0, author constant, and USFDA disclaimer', () => {
        expect(APP_META.productName).toBe('PADE');
        expect(APP_META.frameworkName).toBe('PA-ITD');
        expect(APP_META.fullTitle).toBe('PADE | PA-ITD Digital Regulatory Twin');
        expect(APP_META.subtitle).toBe('Integrated Regulatory Intelligence for Combination Products');
        expect(APP_META.version).toBe('1.0.0');
        expect(APP_META.copyrightYear).toBe(2026);
        expect(APP_META.author).toBe('Atharva Joshi');
        expect(METHODOLOGY_VERSION).toBe('1.0');
        expect(APP_META.disclaimer).toContain('Not affiliated with or endorsed by the USFDA');
    });

    it('contains all four original feature cards and 9 architecture stages', () => {
        expect(FEATURE_CARDS.map((c) => c.title)).toEqual([
            'AW-PMOA Assessment Engine',
            'PA-ITD Documentation Architecture',
            'Adaptive Regulatory Assessment',
            'Digital Regulatory Twin'
        ]);
        expect(ARCHITECTURE_STAGES).toHaveLength(9);
        expect(ARCHITECTURE_STAGES[0].title).toBe('Product Information');
        expect(ARCHITECTURE_STAGES[8].title).toBe('Integrated Reporting');
    });

    it('tracks real package.json dependencies without claiming third-party ownership', () => {
        const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
        const devDeps = Object.keys(pkg.devDependencies || {});
        const creditedNames = SOFTWARE_CREDITS.externalLibraries.map((l) => l.name.toLowerCase());
        devDeps.forEach((dep) => {
            expect(creditedNames).toContain(dep.toLowerCase());
        });
        expect(SOFTWARE_CREDITS.aiDisclosure).toContain('No ownership is claimed over third-party');
    });

    it('renders index.html with PADE title, favicon, Welcome nav, and global footers', () => {
        const html = readFileSync(resolve(process.cwd(), 'index.html'), 'utf8');
        expect(html).toContain('<title>PADE | PA-ITD Digital Regulatory Twin</title>');
        expect(html).toContain('href="/favicon.svg"');
        expect(html).toContain('Digital Regulatory Intelligence &amp; Decision Support');
        expect(html).toContain('Combination Product Regulatory Platform');
        expect(html).toContain('Integrated Regulatory Intelligence for Combination Products');
        expect(html).toContain('Developed by Atharva Joshi');
        expect(html).toContain('id="publicFooter"');
        expect(html).toContain('id="appFooter"');
        expect(html).toContain('id="thankFooter"');
    });

    it('renders Welcome feature cards, Architecture, About, IP Credits, Release History, and Footer', () => {
        const div = document.createElement('div');

        renderGlobalFooter(div, () => {});
        expect(div.textContent).toContain('© 2026 Atharva Joshi. All Rights Reserved.');
        expect(div.textContent).toContain('PADE – PA-ITD Digital Regulatory Twin | Version 1.0.0');
        expect(div.textContent).toContain('Not affiliated with or endorsed by the USFDA');

        renderWelcomeFeatures(div, () => {});
        expect(div.querySelectorAll('.feature-card')).toHaveLength(4);
        expect(div.querySelectorAll('svg')).toHaveLength(4);

        renderArchitecturePage(div, () => {}, () => {});
        expect(div.textContent).toContain('9-Stage Integrated PADE Pipeline');
        expect(div.querySelectorAll('.arch-stage-card')).toHaveLength(9);

        renderAboutPage(div, () => {});
        expect(div.textContent).toContain('Atharva Joshi');
        expect(div.textContent).toContain('AW-PMOA');

        renderCreditsPage(div);
        expect(div.textContent).toContain('Original Software Modules (© 2026 Atharva Joshi & Purvi Shah. All Rights Reserved.)');
        expect(div.textContent).toContain('Atharva Joshi & Purvi Shah');
        expect(div.textContent).toContain('Purvi Shah');
        expect(div.textContent).toContain('Vite');

        renderReleaseHistoryPage(div);
        expect(div.textContent).toContain(`Version ${RELEASES[0].version}`);
    });

    it('renders PADE branding, copyright footer, and USFDA disclaimer on every generated report page', () => {
        document.body.innerHTML = '<div id="reportPrintArea"></div>';
        state.product.name = 'ComboTest';
        state.constituents[0].name = 'DrugA';
        state.constituents[1].name = 'DeviceB';

        buildReport();

        const pages = document.querySelectorAll('#reportPrintArea .report-page');
        expect(pages).toHaveLength(10);
        pages.forEach((page) => {
            expect(page.textContent).toContain('© 2026 Atharva Joshi. All Rights Reserved.');
            expect(page.textContent).toContain('PADE – PA-ITD Digital Regulatory Twin | Version 1.0.0');
            expect(page.textContent).toContain('Not affiliated with or endorsed by the USFDA.');
            expect(page.querySelectorAll('svg').length).toBeGreaterThan(0);
        });
    });
});
