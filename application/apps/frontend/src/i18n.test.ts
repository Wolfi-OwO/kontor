import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { de } from './de.ts';
import { setLocale, tr } from './i18n.ts';

const walk = (dir: string): string[] => readdirSync(dir).flatMap((f) => {
    const p = join(dir, f);
    return statSync(p).isDirectory() ? walk(p) : /\.tsx?$/.test(p) && !/\.test\.|de\.ts$|i18n\.ts$/.test(p) ? [p] : [];
});
const CALL = /\bt\(\s*(?:'((?:\\.|[^'\\])*)'|"((?:\\.|[^"\\])*)"|`((?:\\.|[^`\\$])*)`)/g;
const used = new Set<string>();
for (const f of walk(join(import.meta.dirname, '.'))) for (const m of readFileSync(f, 'utf8').matchAll(CALL)) used.add((m[1] ?? m[2] ?? m[3]!).replace(/\\'/g, "'").replace(/\\"/g, '"'));
const holes = (s: string) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort().join(',');

describe('German catalogue', () => {
    it('has a translation for every literal passed to t()', () => {
        expect([...used].filter((k) => !(k in de))).toEqual([]);
    });
    it('keeps the same {placeholders} as the English text', () => {
        expect(Object.entries(de).filter(([k, v]) => holes(k) !== holes(v)).map(([k]) => k)).toEqual([]);
    });
    it('translates server sentences that carry numbers', () => {
        setLocale('de');
        expect(tr('5 of 8 images have no alt text.')).toBe('5 von 8 Bildern haben keinen Alt-Text.');
        expect(tr('Payment was due 9 days ago.')).toBe('Die Zahlung war vor 9 Tagen fällig.');
        expect(tr('Something unknown')).toBe('Something unknown');
        setLocale('en');
    });
});
