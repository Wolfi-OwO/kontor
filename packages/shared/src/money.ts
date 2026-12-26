/**
 * Deterministic invoice arithmetic. Everything is integer: money in cents,
 * quantities in thousandths, VAT rates in basis points (2000 = 20 %).
 * Floats never touch an amount, and no LLM computes one.
 */

export interface LineInput {
    quantityMilli: number;
    unitNetCents: number;
    vatRateBp: number;
}

export interface VatGroup {
    rateBp: number;
    netCents: number;
    vatCents: number;
}

export interface Totals {
    lines: { netCents: number }[];
    groups: VatGroup[];
    netCents: number;
    vatCents: number;
    grossCents: number;
}

/** Integer division rounding half away from zero. */
export function divRound(numerator: bigint, denominator: bigint): bigint {
    const negative = numerator < 0n !== denominator < 0n;
    const n = numerator < 0n ? -numerator : numerator;
    const d = denominator < 0n ? -denominator : denominator;
    const q = (2n * n + d) / (2n * d);
    return negative ? -q : q;
}

/** Net amount of one line: quantity (milli) times unit price, rounded to a cent. */
export function lineNet(line: Pick<LineInput, 'quantityMilli' | 'unitNetCents'>): number {
    assertInt(line.quantityMilli, 'quantityMilli');
    assertInt(line.unitNetCents, 'unitNetCents');
    return Number(divRound(BigInt(line.quantityMilli) * BigInt(line.unitNetCents), 1000n));
}

/**
 * Totals with VAT computed once per rate on the summed net, which is the
 * rounding the invoice shows in its VAT breakdown table, so the printed
 * lines always add up to the printed total.
 */
export function computeTotals(lines: LineInput[], vatApplies = true): Totals {
    const byRate = new Map<number, number>();
    const perLine = lines.map((l) => {
        assertInt(l.vatRateBp, 'vatRateBp');
        const net = lineNet(l);
        const rate = vatApplies ? l.vatRateBp : 0;
        byRate.set(rate, (byRate.get(rate) ?? 0) + net);
        return { netCents: net };
    });
    const groups = [...byRate.entries()]
        .sort(([a], [b]) => a - b)
        .map(([rateBp, netCents]) => ({
            rateBp,
            netCents,
            vatCents: Number(divRound(BigInt(netCents) * BigInt(rateBp), 10000n)),
        }));
    const netCents = groups.reduce((s, g) => s + g.netCents, 0);
    const vatCents = groups.reduce((s, g) => s + g.vatCents, 0);
    return { lines: perLine, groups, netCents, vatCents, grossCents: netCents + vatCents };
}

/** "1.234,50 €" in Austrian formatting. */
export function formatEuro(cents: number): string {
    const sign = cents < 0 ? '-' : '';
    const abs = Math.abs(cents);
    const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
    return `${sign}${whole},${(abs % 100).toString().padStart(2, '0')} €`;
}

/** "2026-000007" style number; the counter itself is allocated in the database. */
export function formatDocumentNumber(prefix: string, year: number, sequence: number): string {
    return `${prefix}${year}-${sequence.toString().padStart(6, '0')}`;
}

function assertInt(v: number, name: string): void {
    if (!Number.isSafeInteger(v)) throw new RangeError(`${name} must be an integer, got ${v}`);
}
