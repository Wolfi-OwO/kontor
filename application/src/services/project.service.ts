import { z } from 'zod';
import { pool } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import { audit } from '../repository/audit.repository.ts';
import { createDraft } from './invoice.service.ts';

export const STATUSES = ['planned', 'in_progress', 'waiting_for_customer', 'review', 'completed', 'cancelled'] as const;

export const projectPatch = z.object({
    name: z.string().trim().min(1).max(200), description: z.string().max(5000), status: z.enum(STATUSES),
    starts_on: z.iso.date().nullable(), deadline: z.iso.date().nullable(),
}).partial().strict();

export const timeEntry = z.object({ minutes: z.number().int().min(1).max(1440), startedAt: z.iso.datetime().optional(), note: z.string().max(500).default('') }).strict();

export async function list() {
    return (await pool.query(`
      SELECT p.id, p.name, p.status, p.agreed_net_cents, p.deadline, c.name AS company_name,
             COALESCE((SELECT sum(minutes) FROM time_entries t WHERE t.project_id = p.id), 0)::int AS minutes,
             (SELECT count(*) FROM tasks k WHERE k.project_id = p.id AND k.done_at IS NULL)::int AS open_tasks,
             (SELECT count(*) FROM tasks k WHERE k.project_id = p.id)::int AS all_tasks
        FROM projects p JOIN companies c ON c.id = p.company_id ORDER BY (p.status IN ('completed','cancelled')), p.deadline NULLS LAST, p.created_at DESC`)).rows;
}

export async function get(id: string) {
    const p = (await pool.query('SELECT p.*, c.name AS company_name FROM projects p JOIN companies c ON c.id = p.company_id WHERE p.id = $1', [id])).rows[0];
    if (!p) throw new ApiError(404, 'Project not found');
    const [tasks, time, inv] = await Promise.all([
        pool.query('SELECT * FROM tasks WHERE project_id = $1 ORDER BY created_at', [id]),
        pool.query('SELECT * FROM time_entries WHERE project_id = $1 ORDER BY started_at DESC', [id]),
        pool.query("SELECT COALESCE(sum(net_cents),0)::bigint AS net, COALESCE(sum(net_cents) FILTER (WHERE status = 'paid'),0)::bigint AS paid FROM invoices WHERE project_id = $1 AND kind = 'invoice' AND status <> 'cancelled' AND status <> 'draft'", [id]),
    ]);
    const minutes = time.rows.reduce((s, t) => s + t.minutes, 0);
    // Effective hourly rate is null until hours exist, never a divide-by-zero or an invented figure.
    const effectiveRateCents = minutes > 0 ? Math.round((Number(p.agreed_net_cents) * 60) / minutes) : null;
    return { ...p, tasks: tasks.rows, time: time.rows, minutes, effectiveRateCents, invoicedNetCents: Number(inv.rows[0].net), paidNetCents: Number(inv.rows[0].paid) };
}

export async function patch(id: string, body: unknown, actor: string) {
    const p = projectPatch.parse(body);
    const keys = Object.keys(p);
    if (keys.length) {
        await pool.query(`UPDATE projects SET ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')} WHERE id = $${keys.length + 1}`, [...keys.map((k) => (p as Record<string, unknown>)[k]), id]);
        await audit(pool, actor, 'update', 'project', id, p);
    }
    return get(id);
}

export async function addTime(id: string, body: unknown, actor: string) {
    const t = timeEntry.parse(body);
    await get(id);
    const row = (await pool.query('INSERT INTO time_entries (project_id, started_at, minutes, note) VALUES ($1, COALESCE($2::timestamptz, now()), $3, $4) RETURNING *', [id, t.startedAt ?? null, t.minutes, t.note])).rows[0];
    await audit(pool, actor, 'time', 'project', id, { minutes: t.minutes });
    return row;
}

/** Time entries are not linked to invoices (a draft takes a snapshot of the hours), so removing a mistaken one never touches an invoice. */
export async function removeTime(entryId: string, actor: string) {
    const r = await pool.query('DELETE FROM time_entries WHERE id = $1 RETURNING project_id, minutes', [entryId]);
    if (!r.rowCount) throw new ApiError(404, 'Time entry not found');
    await audit(pool, actor, 'time_deleted', 'project', r.rows[0].project_id, { minutes: r.rows[0].minutes });
}

/** A draft invoice from tracked hours at a rate the owner supplies; the quantity is hours in thousandths, so 90 minutes is 1500. */
export async function invoiceFromHours(id: string, rateCents: number, actor: string) {
    z.number().int().positive().parse(rateCents);
    const p = await get(id);
    if (p.minutes === 0) throw new ApiError(422, 'No hours tracked on this project yet');
    return createDraft({ companyId: p.company_id, projectId: id, serviceFrom: new Date(p.time.at(-1).started_at).toISOString().slice(0, 10),
        serviceTo: new Date(p.time[0].started_at).toISOString().slice(0, 10),
        lines: [{ description: `${p.name}, Arbeitszeit`, quantityMilli: Math.round((p.minutes * 1000) / 60), unitNetCents: rateCents }] }, actor);
}
