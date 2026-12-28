import { z } from 'zod';
import { pool, withTransaction } from '../database/connection.ts';
import { audit } from '../repository/audit.repository.ts';
import * as repo from '../repository/crm.repository.ts';
import { ApiError } from '../lib/types.ts';

export const COLUMNS = ['name', 'industry', 'street', 'postal_code', 'city', 'website', 'email', 'phone', 'stage', 'source', 'created'] as const;
const MAX_ROWS = 500;

/** A cell that starts with = + - @ would run as a formula when opened in a spreadsheet, so it is prefixed with an apostrophe. */
const cell = (v: unknown) => {
    let s = v == null ? '' : String(v);
    if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

export async function exportCsv(): Promise<string> {
    const { rows } = await pool.query(`SELECT c.name, c.industry, c.street, c.postal_code, c.city, c.website, c.email, c.phone, l.stage, l.source, l.created_at AS created
        FROM leads l JOIN companies c ON c.id = l.company_id ORDER BY l.created_at`);
    return [COLUMNS.join(','), ...rows.map((r) => COLUMNS.map((k) => cell(k === 'created' ? new Date(r.created).toISOString().slice(0, 10) : r[k])).join(','))].join('\n') + '\n';
}

/** Minimal RFC 4180 reader: quoted cells, doubled quotes, commas or semicolons (Excel in Austria writes semicolons), CRLF. */
export function parseCsv(text: string): string[][] {
    const first = text.split(/\r?\n/, 1)[0] ?? '';
    const sep = (first.match(/;/g)?.length ?? 0) > (first.match(/,/g)?.length ?? 0) ? ';' : ',';
    const rows: string[][] = []; let row: string[] = [], cur = '', quoted = false;
    for (let i = 0; i < text.length; i++) {
        const ch = text[i]!;
        if (quoted) { if (ch === '"') { if (text[i + 1] === '"') { cur += '"'; i++; } else quoted = false; } else cur += ch; }
        else if (ch === '"') quoted = true;
        else if (ch === sep) { row.push(cur); cur = ''; }
        else if (ch === '\n' || ch === '\r') { if (ch === '\r' && text[i + 1] === '\n') i++; row.push(cur); cur = ''; if (row.some((c) => c.trim())) rows.push(row); row = []; }
        else cur += ch;
    }
    row.push(cur); if (row.some((c) => c.trim())) rows.push(row);
    return rows;
}

const line = z.object({
    name: z.string().trim().min(1).max(200), industry: z.string().trim().max(200).optional(), street: z.string().trim().max(200).optional(),
    postal_code: z.string().trim().max(20).optional(), city: z.string().trim().max(200).optional(), website: z.url({ protocol: /^https?$/ }).optional(),
    email: z.email().optional(), phone: z.string().trim().max(60).optional(),
});

const key = (name: string, city?: string | null) => `${name.trim().toLowerCase()}|${(city ?? '').trim().toLowerCase()}`;

/** Adds leads from CSV. A row whose name and city already exist is skipped, never merged, so an import cannot overwrite what you edited. */
export async function importCsv(body: unknown, actor: string) {
    const { csv } = z.object({ csv: z.string().max(250_000) }).strict().parse(body);
    const rows = parseCsv(csv.replace(/^\uFEFF/, ''));
    if (rows.length < 2) throw new ApiError(422, 'The file needs a header row and at least one lead');
    if (rows.length - 1 > MAX_ROWS) throw new ApiError(422, `At most ${MAX_ROWS} leads per import`);
    const head = rows[0]!.map((h) => h.trim().toLowerCase());
    if (!head.includes('name')) throw new ApiError(422, 'The header row needs a "name" column');
    const existing = new Set((await pool.query('SELECT name, city FROM companies')).rows.map((r) => key(r.name, r.city)));
    const result = { added: 0, duplicates: 0, invalid: [] as { row: number; problem: string }[] };
    await withTransaction(async (db) => {
        for (let n = 1; n < rows.length; n++) {
            const raw: Record<string, string> = {};
            head.forEach((h, i) => { const v = rows[n]![i]?.trim().replace(/^'(?=[=+\-@])/, ''); if (v && (COLUMNS as readonly string[]).includes(h)) raw[h] = v; });
            const p = line.safeParse(raw);
            if (!p.success) { result.invalid.push({ row: n + 1, problem: `${p.error.issues[0]!.path.join('.') || 'row'}: ${p.error.issues[0]!.message}` }); continue; }
            const k = key(p.data.name, p.data.city);
            if (existing.has(k)) { result.duplicates++; continue; }
            existing.add(k);
            const leadId = await repo.createLead(db, { name: p.data.name, industry: p.data.industry, city: p.data.city, website: p.data.website, email: p.data.email, phone: p.data.phone,
                language: 'de-AT', source: 'manual', lawfulBasis: 'none' });
            if (p.data.street || p.data.postal_code) await db.query('UPDATE companies SET street = $2, postal_code = $3 WHERE id = (SELECT company_id FROM leads WHERE id = $1)', [leadId, p.data.street ?? null, p.data.postal_code ?? null]);
            result.added++;
        }
        await audit(db, actor, 'csv_import', 'lead', undefined, { added: result.added, duplicates: result.duplicates, invalid: result.invalid.length });
    });
    return result;
}
