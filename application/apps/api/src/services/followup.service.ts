import { pool } from '../database/connection.ts';

export interface FollowUp {
    kind: 'invoice_overdue' | 'proposal_stale' | 'proposal_expiring' | 'task_due' | 'lead_idle';
    priority: 'high' | 'medium' | 'low';
    title: string;
    reason: string;   // the measured fact behind the flag, shown next to it
    href: string;
    since: string | null;
    taskId?: string;   // set for task reminders so they can be finished or snoozed
}

const RANK = { high: 0, medium: 1, low: 2 } as const;
const days = (d: number) => `${d} day${d === 1 ? '' : 's'}`;

/**
 * Everything that needs a human nudge today, derived from rows only. Each entry carries the
 * measured reason; the owner can ignore any flag, nothing here is sent or changed automatically.
 */
export async function list(): Promise<FollowUp[]> {
    const out: FollowUp[] = [];
    const [inv, stale, exp, tasks, idle] = await Promise.all([
        pool.query(`SELECT i.id, i.number, c.name, i.due_date, (current_date - i.due_date)::int AS late
                      FROM invoices i JOIN companies c ON c.id = i.company_id
                     WHERE i.kind = 'invoice' AND i.status IN ('issued','sent','partially_paid') AND i.due_date < current_date`),
        pool.query(`SELECT p.id, p.title, c.name, (current_date - COALESCE(p.sent_at, p.approved_at)::date)::int AS quiet
                      FROM proposals p JOIN leads l ON l.id = p.lead_id JOIN companies c ON c.id = l.company_id
                     WHERE p.status IN ('approved','sent') AND COALESCE(p.sent_at, p.approved_at) < now() - interval '5 days'`),
        pool.query(`SELECT p.id, p.title, (p.valid_until - current_date)::int AS left_days
                      FROM proposals p WHERE p.status IN ('approved','sent') AND p.valid_until BETWEEN current_date AND current_date + 7`),
        pool.query(`SELECT t.id, t.title, t.lead_id, t.due_at, (current_date - t.due_at::date)::int AS late
                      FROM tasks t WHERE t.done_at IS NULL AND t.due_at IS NOT NULL AND t.due_at::date <= current_date`),
        pool.query(`SELECT l.id, c.name, l.stage, (current_date - l.updated_at::date)::int AS quiet
                      FROM leads l JOIN companies c ON c.id = l.company_id
                     WHERE l.stage IN ('contacted','response_received','meeting_scheduled','negotiation') AND l.updated_at < now() - interval '10 days'`),
    ]);
    for (const r of inv.rows) out.push({ kind: 'invoice_overdue', priority: r.late > 14 ? 'high' : 'medium', title: `${r.number} · ${r.name}`, reason: `Payment was due ${days(r.late)} ago.`, href: `/invoices/${r.id}`, since: r.due_date });
    for (const r of stale.rows) out.push({ kind: 'proposal_stale', priority: r.quiet > 10 ? 'high' : 'medium', title: `${r.title}`, reason: `${r.name} has not answered in ${days(r.quiet)}.`, href: `/proposals/${r.id}`, since: null });
    for (const r of exp.rows) out.push({ kind: 'proposal_expiring', priority: r.left_days <= 2 ? 'high' : 'medium', title: r.title, reason: r.left_days === 0 ? 'Offer expires today.' : `Offer expires in ${days(r.left_days)}.`, href: `/proposals/${r.id}`, since: null });
    for (const r of tasks.rows) out.push({ kind: 'task_due', priority: r.late > 0 ? 'medium' : 'low', title: r.title, reason: r.late > 0 ? `Task is ${days(r.late)} late.` : 'Task is due today.', href: r.lead_id ? `/leads/${r.lead_id}` : '/pipeline', since: r.due_at, taskId: r.id });
    for (const r of idle.rows) out.push({ kind: 'lead_idle', priority: 'low', title: r.name, reason: `Stage "${String(r.stage).replace(/_/g, ' ')}" unchanged for ${days(r.quiet)}.`, href: `/leads/${r.id}`, since: null });
    return out.sort((a, b) => RANK[a.priority] - RANK[b.priority]);
}
