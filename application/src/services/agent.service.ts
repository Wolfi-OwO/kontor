import { z } from 'zod';
import { withTransaction } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import * as repo from '../repository/agent.repository.ts';
import * as crm from '../repository/crm.repository.ts';
import { audit } from '../repository/audit.repository.ts';
import { mail, withoutRepeats } from './mail-identity.ts';

/** No scope for delete, invoices, proposals or settings exists, so a token can never reach them. */
export const SCOPES = ['leads:read', 'leads:write', 'tasks:write', 'reports:write', 'reports:research', 'reports:read'] as const;
export type Scope = (typeof SCOPES)[number];

/** A research run reads untrusted websites; this caps what a manipulated one can add. */
export const NEW_LEADS_PER_NIGHT = 5;

const text = (max: number) => z.string().trim().min(1).max(max);

export const agentLead = z.object({
    name: text(200), city: text(100), industry: text(100).optional(), website: z.url({ protocol: /^https?$/ }).max(500).optional(),
    email: z.email().max(200).optional(), phone: text(60).optional(), street: text(200).optional(), postalCode: text(20).optional(),
    notes: z.string().trim().max(2000).default(''),
}).strict();

export const agentTask = z.object({
    title: text(200), leadId: z.uuid().optional(), dueAt: z.iso.datetime().optional(), priority: z.enum(['low', 'normal', 'high']).default('normal'),
}).strict();

const item = z.object({
    section: z.enum(['email', 'calendar', 'github', 'kontor', 'business', 'problem']),
    title: text(200), summary: z.string().trim().max(400).default(''),
    certainty: z.enum(['fact', 'inference', 'recommendation']),
    priority: z.enum(['low', 'normal', 'high']).default('normal'),
    url: z.url({ protocol: /^https$/ }).max(500).optional(),
    externalId: text(200).optional(),
}).strict();

export const report = z.object({
    kind: z.enum(['morning', 'midday', 'evening', 'research']),
    status: z.enum(['ok', 'partial', 'failed']).default('ok'),
    note: z.string().trim().max(1000).default(''),
    items: z.array(item).max(100).default([]),
}).strict();

const hostOf = (url?: string) => (url ? new URL(url).hostname.toLowerCase().replace(/^www\./, '') : null);

export async function addLead(body: unknown, actor: string) {
    const i = agentLead.parse(body);
    return withTransaction(async (db) => {
        // Two runs at once must not both pass the duplicate check or the nightly cap.
        await db.query(`SELECT pg_advisory_xact_lock(hashtext('agent-lead'))`);
        const host = hostOf(i.website);
        const dup = await repo.findDuplicate(db, i.name, i.city, host);
        if (dup) return { id: dup.lead_id, duplicate: true };
        if (i.email && (await repo.isSuppressed(db, i.email))) throw new ApiError(409, 'This address objected to being contacted');
        if ((await repo.createdByRunsToday(db)) >= NEW_LEADS_PER_NIGHT) throw new ApiError(429, 'Nightly lead limit reached');
        const id = await crm.createLead(db, {
            name: i.name, city: i.city, industry: i.industry, website: i.website, email: i.email, phone: i.phone,
            language: 'de-AT', source: 'web_search', sourceRef: host ?? `${i.name}|${i.city}`.toLowerCase(), lawfulBasis: 'none',
        });
        await repo.setAddress(db, id, { street: i.street ?? null, postalCode: i.postalCode ?? null, notes: i.notes });
        await audit(db, actor, 'create', 'lead', id, { source: 'web_search' });
        return { id, duplicate: false };
    });
}

export async function addTask(body: unknown, actor: string) {
    const t = agentTask.parse(body);
    return withTransaction(async (db) => {
        await db.query(`SELECT pg_advisory_xact_lock(hashtext('agent-task'))`);
        const open = await repo.openTask(db, t.title);
        if (open) return { id: open.id, duplicate: true };
        const id = await repo.createTask(db, { title: t.title, leadId: t.leadId ?? null, dueAt: t.dueAt ?? null, priority: t.priority });
        await audit(db, actor, 'create', 'task', id, {});
        return { id, duplicate: false };
    });
}

export async function addReport(body: unknown, scopes: string[]) {
    const r = report.parse(body);
    const needed: Scope = r.kind === 'research' ? 'reports:research' : 'reports:write';
    if (!scopes.includes(needed)) throw new ApiError(403, `This token may not write ${r.kind} reports`);
    const [earlier, marks] = await Promise.all([repo.weekReports(), repo.handled()]);
    const out = await withTransaction(async (db) => {
        const items = [];
        for (const it of withoutRepeats(r.items, earlier, marks)) {
            // A mail's id stays the same when the owner answers it, so "answered" must not count as seen.
            if (mail(it) || !it.externalId || (await repo.markSeen(db, it.section, it.externalId))) items.push(it);
        }
        const id = await repo.insertReport(db, { kind: r.kind, status: r.status, note: r.note, items });
        return { id: Number(id), stored: items.length, skipped: r.items.length - items.length };
    });
    await repo.purge();
    return out;
}
