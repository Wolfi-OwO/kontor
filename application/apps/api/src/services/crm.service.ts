import { z } from 'zod';
import { withTransaction } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import * as repo from '../repository/crm.repository.ts';
import { audit } from '../repository/audit.repository.ts';

const optText = z.string().trim().min(1).max(300).optional();

export const newLead = z.object({
    name: z.string().trim().min(1).max(200), industry: optText, city: optText,
    website: z.url({ protocol: /^https?$/ }).optional(), email: z.email().optional(), phone: optText,
    language: z.enum(['de', 'de-AT', 'en', 'it', 'sl']).default('de-AT'),
    source: z.enum(['manual', 'inbound', 'referral']).default('manual'),
}).strict();

export const leadPatch = z.object({
    score_override: z.number().int().min(0).max(100).nullable(),
    lawful_basis: z.enum(['none', 'consent', 'existing_customer', 'reply_to_inbound', 'postal_or_phone_only']),
    lost_reason: z.string().max(500).nullable(),
}).partial().strict();

export const move = z.object({ stage: z.enum(repo.STAGES), position: z.number().finite().default(0) }).strict();

export const task = z.object({
    title: z.string().trim().min(1).max(300), leadId: z.uuid().optional(), companyId: z.uuid().optional(),
    dueAt: z.iso.datetime().optional(), priority: z.enum(['low', 'normal', 'high']).default('normal'),
}).strict();

export const contact = z.object({ name: z.string().trim().min(1).max(200), role: optText, email: z.email().optional(), phone: optText }).strict();

export const companyPatch = z.object({
    name: z.string().trim().min(1).max(200), industry: z.string().max(200).nullable(), street: z.string().max(200).nullable(),
    postal_code: z.string().max(20).nullable(), city: z.string().max(200).nullable(), website: z.url({ protocol: /^https?$/ }).nullable(),
    email: z.email().nullable(), phone: z.string().max(60).nullable(), vat_id: z.string().max(20).nullable(),
    language: z.enum(['de', 'de-AT', 'en', 'it', 'sl']), tags: z.array(z.string().trim().min(1).max(40)).max(20),
    notes: z.string().max(20000),
}).partial().strict();

export async function createLead(body: unknown, actor: string) {
    const i = newLead.parse(body);
    return withTransaction(async (db) => {
        // Hand-entered leads have no outreach basis until the owner decides one.
        const id = await repo.createLead(db, { ...i, lawfulBasis: 'none' });
        await audit(db, actor, 'create', 'lead', id, { source: i.source });
        return id;
    });
}

/** The first outbound email to a lead is only possible with a recorded basis. */
export function outreachAllowed(basis: string): boolean {
    return basis === 'consent' || basis === 'existing_customer' || basis === 'reply_to_inbound';
}

export async function moveLead(id: string, body: unknown, actor: string) {
    const { stage, position } = move.parse(body);
    return withTransaction(async (db) => {
        const from = await repo.moveLead(db, id, stage, position);
        if (from === undefined) throw new ApiError(404, 'Lead not found');
        if (from !== stage) await audit(db, actor, 'move', 'lead', id, { from, to: stage });
    });
}

export async function getLead(id: string) {
    const lead = await repo.getLead(id);
    if (!lead) throw new ApiError(404, 'Lead not found');
    return { ...lead, outreachAllowed: outreachAllowed(lead.lawful_basis) };
}
