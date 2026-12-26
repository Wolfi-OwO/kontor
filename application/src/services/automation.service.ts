import { z } from 'zod';
import { pool, withTransaction } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import { audit } from '../repository/audit.repository.ts';

/**
 * Rules only create internal tasks. They never send mail, never change money and never move a lead:
 * the owner stays the one who acts. Each rule is idempotent, a task with the same title that is still
 * open is not created again, so running the engine every hour is safe.
 */
interface Rule { key: string; params: Record<string, number>; }
type Candidate = { title: string; leadId?: string | null; companyId?: string | null; priority: 'low' | 'normal' | 'high' };

const finders: Record<string, (p: Record<string, number>) => Promise<Candidate[]>> = {
    async overdue_invoice_task() {
        const r = await pool.query(`SELECT i.number, i.company_id FROM invoices i
            WHERE i.kind = 'invoice' AND i.status IN ('issued','sent','partially_paid') AND i.due_date < current_date`);
        return r.rows.map((x) => ({ title: `Chase ${x.number}`, companyId: x.company_id, priority: 'high' as const }));
    },
    async stale_proposal_task(p) {
        const r = await pool.query(`SELECT p.title, l.id AS lead_id, l.company_id FROM proposals p JOIN leads l ON l.id = p.lead_id
            WHERE p.status IN ('approved','sent') AND COALESCE(p.sent_at, p.approved_at) < now() - make_interval(days => $1)`, [p.days ?? 5]);
        return r.rows.map((x) => ({ title: `Follow up: ${x.title}`, leadId: x.lead_id, companyId: x.company_id, priority: 'normal' as const }));
    },
    async idle_lead_task(p) {
        const r = await pool.query(`SELECT l.id, l.company_id, c.name FROM leads l JOIN companies c ON c.id = l.company_id
            WHERE l.stage NOT IN ('won','lost') AND l.updated_at < now() - make_interval(days => $1)`, [p.days ?? 10]);
        return r.rows.map((x) => ({ title: `Check in with ${x.name}`, leadId: x.id, companyId: x.company_id, priority: 'low' as const }));
    },
    async hot_lead_task(p) {
        const r = await pool.query(`SELECT l.id, l.company_id, c.name, COALESCE(l.score_override, l.score) AS s FROM leads l JOIN companies c ON c.id = l.company_id
            WHERE l.stage IN ('discovered','analyzed','qualified') AND COALESCE(l.score_override, l.score) >= $1`, [p.minScore ?? 75]);
        return r.rows.map((x) => ({ title: `Hot lead: ${x.name} (score ${x.s})`, leadId: x.id, companyId: x.company_id, priority: 'high' as const }));
    },
};

export async function list() {
    const rules = (await pool.query('SELECT key, name, description, enabled, params, last_run_at FROM automation_rules ORDER BY key')).rows;
    const runs = (await pool.query('SELECT id, rule_key, at, created, detail FROM automation_runs ORDER BY id DESC LIMIT 20')).rows;
    return { rules, runs };
}

const Patch = z.object({ enabled: z.boolean().optional(), params: z.record(z.string(), z.number().int().min(0).max(1000)).optional() });

export async function patch(key: string, raw: unknown, actor: string) {
    const b = Patch.parse(raw);
    return withTransaction(async (c) => {
        const r = await c.query(`UPDATE automation_rules SET enabled = COALESCE($2, enabled), params = COALESCE($3::jsonb, params) WHERE key = $1 RETURNING key, enabled, params`,
            [key, b.enabled ?? null, b.params ? JSON.stringify(b.params) : null]);
        if (!r.rows[0]) throw new ApiError(404, 'Unknown rule');
        await audit(c, actor, 'automation.update', 'automation', key, b);
        return r.rows[0];
    });
}

/** Runs every enabled rule once and returns how many tasks each created. */
export async function run(_actor: string): Promise<{ key: string; created: number }[]> {
    const rules = (await pool.query<Rule>('SELECT key, params FROM automation_rules WHERE enabled')).rows;
    const out: { key: string; created: number }[] = [];
    for (const rule of rules) {
        const found = await finders[rule.key]!(rule.params);
        const made: string[] = [];
        await withTransaction(async (c) => {
            for (const f of found) {
                const open = await c.query('SELECT 1 FROM tasks WHERE title = $1 AND done_at IS NULL', [f.title]);
                if (open.rowCount) continue;
                await c.query(`INSERT INTO tasks (title, lead_id, company_id, priority, due_at) VALUES ($1,$2,$3,$4, now() + interval '1 day')`, [f.title, f.leadId ?? null, f.companyId ?? null, f.priority]);
                made.push(f.title);
            }
            await c.query('UPDATE automation_rules SET last_run_at = now() WHERE key = $1', [rule.key]);
            await c.query('INSERT INTO automation_runs (rule_key, created, detail) VALUES ($1,$2,$3)', [rule.key, made.length, JSON.stringify(made)]);
            if (made.length) await audit(c, 'system', 'automation.run', 'automation', rule.key, { created: made });
        });
        out.push({ key: rule.key, created: made.length });
    }
    return out;
}
