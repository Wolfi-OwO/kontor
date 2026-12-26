import { describe, expect, it } from 'vitest';
import { computeTotals, divRound, formatDocumentNumber, formatEuro, lineNet } from './money.ts';

describe('lineNet', () => {
    it('multiplies hours by rate in integers', () => {
        expect(lineNet({ quantityMilli: 1500, unitNetCents: 8000 })).toBe(12000);
    });
    it('rounds half away from zero', () => {
        expect(lineNet({ quantityMilli: 1, unitNetCents: 500 })).toBe(1); // 0.5 cent
        expect(lineNet({ quantityMilli: -1, unitNetCents: 500 })).toBe(-1);
    });
    it('rejects floats', () => {
        expect(() => lineNet({ quantityMilli: 1.5, unitNetCents: 100 })).toThrow(RangeError);
    });
});

describe('computeTotals', () => {
    it('adds 20 % VAT on the summed net', () => {
        const t = computeTotals([
            { quantityMilli: 1000, unitNetCents: 99999, vatRateBp: 2000 },
            { quantityMilli: 2000, unitNetCents: 1, vatRateBp: 2000 },
        ]);
        expect(t.netCents).toBe(100001);
        expect(t.vatCents).toBe(20000); // 20000.2 rounds down
        expect(t.grossCents).toBe(120001);
    });
    it('groups by rate', () => {
        const t = computeTotals([
            { quantityMilli: 1000, unitNetCents: 10000, vatRateBp: 2000 },
            { quantityMilli: 1000, unitNetCents: 10000, vatRateBp: 1000 },
        ]);
        expect(t.groups).toEqual([
            { rateBp: 1000, netCents: 10000, vatCents: 1000 },
            { rateBp: 2000, netCents: 10000, vatCents: 2000 },
        ]);
        expect(t.grossCents).toBe(23000);
    });
    it('charges no VAT for the small-business regime', () => {
        const t = computeTotals([{ quantityMilli: 1000, unitNetCents: 10000, vatRateBp: 2000 }], false);
        expect(t.vatCents).toBe(0);
        expect(t.grossCents).toBe(10000);
    });
    it('gross always equals net plus vat', () => {
        for (let i = 1; i < 200; i++) {
            const t = computeTotals([{ quantityMilli: i * 37, unitNetCents: i * 113, vatRateBp: 2000 }]);
            expect(t.grossCents).toBe(t.netCents + t.vatCents);
        }
    });
});

describe('formatting', () => {
    it('formats euros the Austrian way', () => {
        expect(formatEuro(123450)).toBe('1.234,50 €');
        expect(formatEuro(5)).toBe('0,05 €');
        expect(formatEuro(-100000)).toBe('-1.000,00 €');
    });
    it('pads document numbers', () => {
        expect(formatDocumentNumber('RE-', 2026, 7)).toBe('RE-2026-000007');
    });
    it('divRound handles negatives', () => {
        expect(divRound(-5n, 2n)).toBe(-3n);
    });
});
