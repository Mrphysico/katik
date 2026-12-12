import { existsSync, readFileSync, statSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

const DOC_ROOT = resolve(process.cwd(), 'PADE_COPYRIGHT_DOCUMENTATION');

describe('Stage 5 — Copyright Documentation Package & Rule 70(5) Deposit Verification', () => {
    it('contains all 10 required documentation folders 01_Source_Code through 10_Copyright_Application', () => {
        const expectedDirs = [
            '01_Source_Code',
            '02_Object_Code',
            '03_Software_Description',
            '04_Architecture_Diagrams',
            '05_Screenshots',
            '06_Development_History',
            '07_Ownership_Documents',
            '08_Third_Party_Licences',
            '09_Testing_Reports',
            '10_Copyright_Application'
        ];
        expectedDirs.forEach((dir) => {
            const p = resolve(DOC_ROOT, dir);
            expect(existsSync(p)).toBe(true);
            expect(statSync(p).isDirectory()).toBe(true);
        });
    });

    it('contains a valid unredacted Rule 70(5) Source Code PDF strictly below 10 MB', () => {
        const pdfPath = resolve(DOC_ROOT, '01_Source_Code', 'PADE_v1.0.0_Rule70_Source_Code.pdf');
        expect(existsSync(pdfPath)).toBe(true);
        const bytes = readFileSync(pdfPath);
        expect(bytes.subarray(0, 5).toString('ascii')).toBe('%PDF-');
        expect(bytes.byteLength).toBeGreaterThan(1024);
        expect(bytes.byteLength).toBeLessThan(10 * 1024 * 1024);
    });

    it('generates THIRD_PARTY_LICENCES.md covering every package.json dependency and blank ownership template', () => {
        const pkg = JSON.parse(readFileSync(resolve(process.cwd(), 'package.json'), 'utf8'));
        const licMd = readFileSync(resolve(DOC_ROOT, '08_Third_Party_Licences', 'THIRD_PARTY_LICENCES.md'), 'utf8');
        [...Object.keys(pkg.dependencies || {}), ...Object.keys(pkg.devDependencies || {})].forEach((dep) => {
            expect(licMd).toContain(`\`${dep}\``);
        });
        expect(licMd).toContain('claims **no ownership**');

        const ownerMd = readFileSync(
            resolve(DOC_ROOT, '07_Ownership_Documents', 'OWNERSHIP_AND_CONTRIBUTOR_DECLARATION_TEMPLATE.md'),
            'utf8'
        );
        expect(ownerMd).toContain('[FILL IN');

        const casesMd = readFileSync(resolve(DOC_ROOT, '09_Testing_Reports', 'TEST_CASES.md'), 'utf8');
        ['Login', 'Product Creation', 'Constituent', 'C1–C5', 'Weights', 'Evidence Upload', 'Module Completion', 'RCI', 'PCI', 'PDF Generation', 'Save', 'Error Handling'].forEach(
            (topic) => {
                expect(casesMd).toContain(topic);
            }
        );
    });
});
