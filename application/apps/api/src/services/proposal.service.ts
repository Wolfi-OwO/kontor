import { z } from 'zod';
import { computeTotals } from '@kontor/shared';
import { pool, withTransaction } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import { audit } from '../repository/audit.repository.ts';
import * as crm from '../repository/crm.repository.ts';
import { writeSections, type Section } from './proposal-writer.ts';

const LANGS = ['de', 'de-AT', 'en', 'it', 'sl'] as const;
type Lang = (typeof LANGS)[number];

export const itemSchema = z.object({
    description: z.string().trim().min(1).max(500), quantityMilli: z.number().int().positive(),
    unitNetCents: z.number().int().min(0), optional: z.boolean().default(false),
});
export const proposalPatch = z.object({
    title: z.string().trim().min(1).max(200), valid_until: z.iso.date().nullable(), terms: z.string().max(3000),
    sections: z.array(z.object({ key: z.string().max(40), title: z.string().trim().min(1).max(120), text: z.string().max(6000) })).max(20),
    items: z.array(itemSchema).max(60),
}).partial().strict();

/** Language from the stored company language; a lead whose site is on .it or .si is suggested that language. */
export function guessLanguage(stored: string | null, website: string | null): Lang {
    const host = website ? new URL(website).hostname : '';
    if (/\.it$/.test(host)) return 'it';
    if (/\.si$/.test(host)) return 'sl';
    return (LANGS as readonly string[]).includes(stored ?? '') ? (stored as Lang) : 'de-AT';
}

const totalOf = (items: z.infer<typeof itemSchema>[]) => computeTotals(items.filter((i) => !i.optional).map((i) => ({ quantityMilli: i.quantityMilli, unitNetCents: i.unitNetCents, vatRateBp: 0 }))).netCents;

/** The owner's standing conditions, put into every new draft so they are reviewed rather than retyped. Prices stay empty on purpose. */
const TERMS = {
    de: 'Zahlung: 50 Prozent Anzahlung bei Beauftragung, der Rest bei Übergabe. Nach dem Start gibt es 14 Tage für Änderungswünsche, die im Preis enthalten sind. Zusätzliche Arbeit außerhalb des Umfangs wird mit 30 Euro pro Stunde abgerechnet.',
    en: 'Payment: 50 percent deposit on order, the rest on handover. After launch there are 14 days for change requests, included in the price. Work outside the scope is billed at 30 euros per hour.',
} as const;

export async function createForLead(leadId: string, language: string | undefined, actor: string, doFetch?: typeof fetch) {
    const lead = await crm.getLead(leadId);
    if (!lead) throw new ApiError(404, 'Lead not found');
    if (lead.findings.length === 0 && lead.company.website) throw new ApiError(409, 'Analyse the website first; a proposal must rest on measured findings');
    const lang = language ? z.enum(LANGS).parse(language) : guessLanguage(lead.company.language, lead.company.website);
    const { sections, provider } = await writeSections({ language: lang, company: { name: lead.name, industry: lead.industry, city: lead.city, website: lead.company.website },
        findings: lead.findings.map((f: any) => ({ category: f.category, severity: f.severity, message: f.message, evidence: f.evidence })) }, doFetch);
    const title = lang === 'en' ? `Website proposal for ${lead.name}` : `Angebot Website für ${lead.name}`;
    const body = { sections, items: [], terms: lang === 'en' ? TERMS.en : lang === 'de' || lang === 'de-AT' ? TERMS.de : TERMS.en, provider };
    const valid = new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10);
    return withTransaction(async (db) => {
        const id = (await db.query<{ id: string }>('INSERT INTO proposals (lead_id, language, title, body, valid_until) VALUES ($1,$2,$3,$4,$5) RETURNING id', [leadId, lang, title, JSON.stringify(body), valid])).rows[0]!.id;
        await audit(db, actor, 'create_draft', 'proposal', id, { provider, language: lang });
        return id;
    });
}

export async function get(id: string) {
    const r = (await pool.query(`SELECT p.*, c.name AS company_name, l.company_id FROM proposals p JOIN leads l ON l.id = p.lead_id JOIN companies c ON c.id = l.company_id WHERE p.id = $1`, [id])).rows[0];
    if (!r) throw new ApiError(404, 'Proposal not found');
    // The token hash never leaves the server; the owner only learns whether a link exists.
    const { share_token_hash, ...rest } = r;
    return { ...rest, shared: Boolean(share_token_hash) };
}

export async function list() {
    return (await pool.query(`SELECT p.id, p.title, p.status, p.language, p.total_net_cents, p.valid_until, p.created_at, c.name AS company_name
        FROM proposals p JOIN leads l ON l.id = p.lead_id JOIN companies c ON c.id = l.company_id ORDER BY p.created_at DESC LIMIT 200`)).rows;
}

export async function patch(id: string, body: unknown, actor: string) {
    const p = proposalPatch.parse(body);
    const cur = await get(id);
    if (cur.status !== 'draft') throw new ApiError(409, 'Only a draft can be edited');
    const next = { ...cur.body, ...(p.sections ? { sections: p.sections } : {}), ...(p.items ? { items: p.items } : {}), ...(p.terms !== undefined ? { terms: p.terms } : {}) };
    await pool.query('UPDATE proposals SET title = COALESCE($2, title), valid_until = CASE WHEN $3::boolean THEN $4 ELSE valid_until END, body = $5, total_net_cents = $6, updated_at = now() WHERE id = $1',
        [id, p.title ?? null, 'valid_until' in p, p.valid_until ?? null, JSON.stringify(next), totalOf(next.items as z.infer<typeof itemSchema>[])]);
    await audit(pool, actor, 'edit', 'proposal', id, { fields: Object.keys(p) });
    return get(id);
}

/** Approval is the only gate to sending: it needs prices and text, and freezes both. */
export async function approve(id: string, actor: string) {
    const cur = await get(id);
    if (cur.status !== 'draft') throw new ApiError(409, 'Only a draft can be approved');
    if (!cur.body.items?.length) throw new ApiError(422, 'Add at least one price line first. Prices are yours to set; none are suggested.');
    if (!cur.body.sections?.some((s: Section) => s.text.trim())) throw new ApiError(422, 'The proposal has no text');
    await pool.query("UPDATE proposals SET status = 'approved', approved_at = now() WHERE id = $1", [id]);
    await audit(pool, actor, 'approve', 'proposal', id);
}

export async function decline(id: string, actor: string) {
    const cur = await get(id);
    if (!['approved', 'sent'].includes(cur.status)) throw new ApiError(409, 'Only an approved or sent proposal can be declined');
    await withTransaction(async (db) => {
        await db.query("UPDATE proposals SET status = 'declined' WHERE id = $1", [id]);
        await crm.moveLead(db, cur.lead_id, 'lost', 0);
        await audit(db, actor, 'decline', 'proposal', id);
    });
}

/** Accepting turns the offer into a project with the agreed price and a starter task list, and marks the lead won. */
export async function accept(id: string, actor: string) {
    const cur = await get(id);
    if (!['approved', 'sent'].includes(cur.status)) throw new ApiError(409, 'Only an approved or sent proposal can be accepted');
    return withTransaction(async (db) => {
        await db.query("UPDATE proposals SET status = 'accepted' WHERE id = $1", [id]);
        await crm.moveLead(db, cur.lead_id, 'won', 0);
        const project = (await db.query<{ id: string }>(
            `INSERT INTO projects (company_id, proposal_id, name, description, agreed_net_cents) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
            [cur.company_id, id, cur.title, (cur.body.sections ?? []).find((s: Section) => s.key === 'solution')?.text ?? '', cur.total_net_cents])).rows[0]!;
        for (const t of ['Kick-off und Zugangsdaten klären', 'Inhalte und Bilder einsammeln', 'Umsetzung', 'Abnahme mit dem Kunden', 'Schlussrechnung stellen'])
            await db.query('INSERT INTO tasks (title, project_id, company_id) VALUES ($1,$2,$3)', [t, project.id, cur.company_id]);
        await audit(db, actor, 'accept', 'proposal', id, { projectId: project.id });
        return { projectId: project.id };
    });
}
