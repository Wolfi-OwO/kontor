import { pool } from '../database/connection.ts';

export const COMPANY_FIELDS = [
    'legal_name', 'trade_name', 'street', 'postal_code', 'city', 'country', 'email', 'phone', 'website',
    'tax_number', 'vat_id', 'register_number', 'iban', 'bic', 'vat_regime', 'default_vat_rate_bp',
    'payment_terms_days', 'invoice_footer',
] as const;

export async function getCompany() {
    return (await pool.query('SELECT * FROM company_settings')).rows[0];
}

export async function updateCompany(patch: Record<string, unknown>) {
    const keys = Object.keys(patch).filter((k) => (COMPANY_FIELDS as readonly string[]).includes(k));
    if (!keys.length) return getCompany();
    const sets = keys.map((k, i) => `${k} = $${i + 1}`).join(', ');
    await pool.query(`UPDATE company_settings SET ${sets}, updated_at = now()`, keys.map((k) => patch[k]));
    return getCompany();
}
