import { z } from 'zod';
import * as repo from '../repository/settings.repository.ts';
import { pool } from '../database/connection.ts';
import { formatDocumentNumber } from '@kontor/shared';

// Prefixes are fixed on purpose: Austrian invoice numbers must be gapless and unique, so they are shown here but not editable.
const PREFIX = { invoice: 'RE-', credit_note: 'GS-', receipt: 'QU-' } as const;

/** Last issued and next number per document kind for the current year. */
export async function numbering() {
    const year = new Date().getFullYear();
    const { rows } = await pool.query<{ kind: keyof typeof PREFIX; last: number }>('SELECT kind, last FROM document_counters WHERE year = $1', [year]);
    return (Object.keys(PREFIX) as (keyof typeof PREFIX)[]).map((kind) => {
        const last = rows.find((r) => r.kind === kind)?.last ?? 0;
        return { kind, year, last: last ? formatDocumentNumber(PREFIX[kind], year, last) : null, next: formatDocumentNumber(PREFIX[kind], year, last + 1) };
    });
}

const EXPORT_TABLES = ['company_settings', 'companies', 'contacts', 'leads', 'website_findings', 'tasks', 'proposals', 'projects', 'time_entries', 'invoices', 'invoice_lines', 'payments', 'receipts'] as const;

/** Everything the owner entered, without sessions, OAuth identities or integration secrets. */
export async function exportAll() {
    const out: Record<string, unknown> = { exportedAt: new Date().toISOString() };
    for (const t of EXPORT_TABLES) out[t] = (await pool.query(`SELECT * FROM ${t}`)).rows;
    return out;
}

const text = z.string().trim().max(300).nullable();

export const companyPatch = z.object({
    legal_name: text, trade_name: text, street: text, postal_code: text, city: text,
    country: z.string().length(2), email: z.email().nullable(), phone: text, website: text,
    tax_number: text, vat_id: z.string().regex(/^[A-Z]{2}[A-Z0-9]{2,12}$/, 'UID such as ATU12345678').nullable(),
    register_number: text, iban: z.string().regex(/^[A-Z]{2}\d{2}[A-Z0-9 ]{11,30}$/).nullable(), bic: text,
    vat_regime: z.enum(['unset', 'standard', 'small_business']),
    default_vat_rate_bp: z.number().int().min(0).max(10000),
    payment_terms_days: z.number().int().min(0).max(365),
    invoice_footer: z.string().max(1000).nullable(),
}).partial().strict();

/** Fields an Austrian invoice cannot be issued without. Nothing is guessed or pre-filled. */
export function missingForInvoicing(c: Record<string, any>): string[] {
    const missing = ['legal_name', 'street', 'postal_code', 'city', 'iban'].filter((k) => !c[k]);
    if (c.vat_regime === 'unset') missing.push('vat_regime');
    if (c.vat_regime === 'standard' && !c.vat_id) missing.push('vat_id');
    if (c.vat_regime !== 'small_business' && !c.vat_id && !c.tax_number) missing.push('tax_number');
    return missing;
}

export async function getSettings() {
    const company = await repo.getCompany();
    return { company, invoicingBlockedBy: missingForInvoicing(company), numbering: await numbering() };
}

export async function saveSettings(body: unknown) {
    await repo.updateCompany(companyPatch.parse(body));
    return getSettings();
}
