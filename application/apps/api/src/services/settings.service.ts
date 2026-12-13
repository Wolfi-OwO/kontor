import { z } from 'zod';
import * as repo from '../repository/settings.repository.ts';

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
    return { company, invoicingBlockedBy: missingForInvoicing(company) };
}

export async function saveSettings(body: unknown) {
    await repo.updateCompany(companyPatch.parse(body));
    return getSettings();
}
