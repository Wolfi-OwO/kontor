import type { Queryable } from '../lib/types.ts';
import { pool } from '../database/connection.ts';

export const STAGES = ['discovered', 'analyzed', 'qualified', 'contact_research', 'ready_for_outreach', 'contacted',
    'response_received', 'meeting_scheduled', 'proposal_sent', 'negotiation', 'won', 'lost'] as const;

const LEAD_SELECT = `
  SELECT l.id, l.stage, l.stage_position, l.score, l.score_override,
         COALESCE(l.score_override, l.score) AS effective_score, l.score_explanation,
         l.source, l.source_ref, l.retrieved_at, l.lawful_basis, l.lost_reason, l.created_at, l.updated_at,
         c.id AS company_id, c.name, c.industry, c.city, c.website, c.email, c.phone, c.language, c.tags
    FROM leads l JOIN companies c ON c.id = l.company_id`;

export async function listLeads(stage?: string) {
    const r = await pool.query(`${LEAD_SELECT} ${stage ? 'WHERE l.stage = $1' : ''} ORDER BY l.stage, l.stage_position, l.created_at`, stage ? [stage] : []);
    return r.rows;
}

export async function getLead(id: string) {
    const lead = (await pool.query(`${LEAD_SELECT} WHERE l.id = $1`, [id])).rows[0];
    if (!lead) return undefined;
    const [contacts, findings, tasks, company] = await Promise.all([
        pool.query('SELECT * FROM contacts WHERE company_id = $1 ORDER BY created_at', [lead.company_id]),
        pool.query('SELECT * FROM website_findings WHERE lead_id = $1 ORDER BY measured_at DESC', [id]),
        pool.query('SELECT * FROM tasks WHERE lead_id = $1 ORDER BY done_at NULLS FIRST, due_at NULLS LAST', [id]),
        pool.query('SELECT * FROM companies WHERE id = $1', [lead.company_id]),
    ]);
    return { ...lead, company: company.rows[0], contacts: contacts.rows, findings: findings.rows, tasks: tasks.rows };
}

export async function createLead(db: Queryable, input: {
    name: string; industry?: string; city?: string; website?: string; email?: string; phone?: string;
    language: string; source: string; sourceRef?: string; lawfulBasis: string;
}) {
    const company = (await db.query<{ id: string }>(
        `INSERT INTO companies (name, industry, city, website, email, phone, language) VALUES ($1,$2,$3,$4,$5,$6,$7) RETURNING id`,
        [input.name, input.industry ?? null, input.city ?? null, input.website ?? null, input.email ?? null, input.phone ?? null, input.language])).rows[0]!;
    const lead = (await db.query<{ id: string }>(
        `INSERT INTO leads (company_id, source, source_ref, lawful_basis, stage_position)
         VALUES ($1,$2,$3,$4, (SELECT COALESCE(max(stage_position),0)+1 FROM leads WHERE stage='discovered')) RETURNING id`,
        [company.id, input.source, input.sourceRef ?? null, input.lawfulBasis])).rows[0]!;
    return lead.id;
}

export async function updateLead(id: string, patch: { score_override?: number | null; lawful_basis?: string; lost_reason?: string | null }) {
    const keys = Object.keys(patch) as (keyof typeof patch)[];
    if (!keys.length) return;
    await pool.query(`UPDATE leads SET ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')}, updated_at = now() WHERE id = $${keys.length + 1}`,
        [...keys.map((k) => patch[k]), id]);
}

export async function moveLead(db: Queryable, id: string, stage: string, position: number) {
    const r = await db.query<{ stage: string }>(
        `UPDATE leads SET stage = $2, stage_position = $3, updated_at = now() WHERE id = $1 RETURNING (SELECT stage FROM leads WHERE id = $1) AS stage`,
        [id, stage, position]);
    return r.rows[0]?.stage; // previous stage; undefined when the lead does not exist
}

export async function updateCompany(id: string, patch: Record<string, unknown>) {
    const keys = Object.keys(patch);
    if (!keys.length) return;
    await pool.query(`UPDATE companies SET ${keys.map((k, i) => `${k} = $${i + 1}`).join(', ')}, updated_at = now() WHERE id = $${keys.length + 1}`,
        [...keys.map((k) => patch[k]), id]);
}

export async function addContact(companyId: string, c: { name: string; role?: string; email?: string; phone?: string }) {
    return (await pool.query('INSERT INTO contacts (company_id, name, role, email, phone) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [companyId, c.name, c.role ?? null, c.email ?? null, c.phone ?? null])).rows[0];
}

export async function createTask(t: { title: string; leadId?: string; companyId?: string; dueAt?: string; priority: string }) {
    return (await pool.query('INSERT INTO tasks (title, lead_id, company_id, due_at, priority) VALUES ($1,$2,$3,$4,$5) RETURNING *',
        [t.title, t.leadId ?? null, t.companyId ?? null, t.dueAt ?? null, t.priority])).rows[0];
}

export async function setTaskDone(id: string, done: boolean) {
    return (await pool.query(`UPDATE tasks SET done_at = ${done ? 'now()' : 'NULL'} WHERE id = $1 RETURNING *`, [id])).rows[0];
}

export async function listTasks(open: boolean) {
    return (await pool.query(`SELECT t.*, c.name AS company_name FROM tasks t LEFT JOIN companies c ON c.id = t.company_id
        WHERE ${open ? 't.done_at IS NULL' : 'true'} ORDER BY t.done_at NULLS FIRST, t.due_at NULLS LAST LIMIT 200`)).rows;
}

export interface TimelineEvent { at: string; kind: string; text: string }

/** One chronological list from what is already recorded; nothing is stored twice. */
export async function leadTimeline(id: string): Promise<TimelineEvent[]> {
    const q = async (sql: string) => (await pool.query(sql, [id])).rows as TimelineEvent[];
    const [audit, findings, tasks, proposals, created] = await Promise.all([
        q(`SELECT at, 'audit' AS kind,
                  CASE action WHEN 'move' THEN 'Moved from ' || (detail->>'from') || ' to ' || (detail->>'to')
                              WHEN 'letter_posted' THEN 'Letter marked as posted'
                              WHEN 'update' THEN 'Lead details changed'
                              ELSE action END AS text
           FROM audit_log WHERE entity = 'lead' AND entity_id = $1`),
        q(`SELECT measured_at AS at, 'analysis' AS kind, 'Website analysed' AS text FROM website_findings WHERE lead_id = $1`),
        q(`SELECT created_at AS at, 'task' AS kind, 'Task added: ' || title AS text FROM tasks WHERE lead_id = $1
           UNION ALL SELECT done_at, 'task', 'Task done: ' || title FROM tasks WHERE lead_id = $1 AND done_at IS NOT NULL`),
        q(`SELECT created_at AS at, 'proposal' AS kind, 'Proposal drafted: ' || title AS text FROM proposals WHERE lead_id = $1`),
        q(`SELECT created_at AS at, 'created' AS kind, 'Lead created' AS text FROM leads WHERE id = $1`),
    ]);
    // Several findings rows come from one analysis run; collapse those within a minute.
    const all = [...audit, ...findings, ...tasks, ...proposals, ...created].map((e) => ({ ...e, at: new Date(e.at).toISOString() }));
    const seen = new Set<string>();
    return all.filter((e) => { const k = `${e.kind}|${e.text}|${e.at.slice(0, 16)}`; return seen.has(k) ? false : (seen.add(k), true); })
        .sort((a, b) => b.at.localeCompare(a.at));
}

/** Pushes a task's due date to `days` from today, so a reminder you cannot act on yet comes back later. */
export async function snoozeTask(id: string, days: number) {
    return (await pool.query("UPDATE tasks SET due_at = (current_date + make_interval(days => $2)) + time '09:00' WHERE id = $1 AND done_at IS NULL RETURNING *", [id, days])).rows[0];
}

export async function deleteTask(id: string) {
    return ((await pool.query('DELETE FROM tasks WHERE id = $1', [id])).rowCount ?? 0) > 0;
}
