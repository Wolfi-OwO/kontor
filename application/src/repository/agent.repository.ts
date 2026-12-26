import { createHash, randomBytes } from 'node:crypto';
import { pool } from '../database/connection.ts';
import type { Queryable } from '../lib/types.ts';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function createToken(name: string, scopes: string[]) {
    const token = `kt_${randomBytes(32).toString('base64url')}`;
    await pool.query('INSERT INTO service_tokens (name, token_hash, scopes) VALUES ($1,$2,$3)', [name, hash(token), scopes]);
    return token;
}

export async function revokeToken(name: string) {
    return (await pool.query('UPDATE service_tokens SET revoked_at = now() WHERE name = $1 AND revoked_at IS NULL', [name])).rowCount ?? 0;
}

export async function useToken(token: string) {
    return (await pool.query<{ name: string; scopes: string[] }>(
        'UPDATE service_tokens SET last_used_at = now() WHERE token_hash = $1 AND revoked_at IS NULL RETURNING name, scopes', [hash(token)])).rows[0];
}

export async function leadIndex() {
    return (await pool.query(`SELECT l.id, c.name, c.city, c.industry, c.website, l.stage, COALESCE(l.score_override, l.score) AS score,
            l.lawful_basis, l.updated_at, left(c.notes, 500) AS notes
          FROM leads l JOIN companies c ON c.id = l.company_id ORDER BY l.updated_at DESC LIMIT 500`)).rows;
}

/** Same business = same website host, or same name in the same city. Checked against every company, not only leads. */
export async function findDuplicate(db: Queryable, name: string, city: string, host: string | null) {
    return (await db.query<{ lead_id: string | null }>(
        `SELECT l.id AS lead_id FROM companies c LEFT JOIN leads l ON l.company_id = c.id
          WHERE (lower(btrim(c.name)) = lower($1) AND lower(btrim(COALESCE(c.city, ''))) = lower($2))
             OR ($3::text IS NOT NULL AND regexp_replace(lower(c.website), '^https?://(www\\.)?([^/:?#]+).*$', '\\2') = $3)
          LIMIT 1`, [name, city, host])).rows[0];
}

export async function isSuppressed(db: Queryable, email: string) {
    return !!(await db.query('SELECT 1 FROM suppression_list WHERE lower(email) = lower($1)', [email])).rowCount;
}

export async function createdByRunsToday(db: Queryable) {
    return (await db.query<{ n: number }>(`SELECT count(*)::int AS n FROM leads WHERE source = 'web_search' AND created_at > now() - interval '20 hours'`)).rows[0]!.n;
}

export async function setAddress(db: Queryable, leadId: string, a: { street: string | null; postalCode: string | null; notes: string }) {
    await db.query('UPDATE companies SET street = $2, postal_code = $3, notes = $4 WHERE id = (SELECT company_id FROM leads WHERE id = $1)',
        [leadId, a.street, a.postalCode, a.notes]);
}

export async function createTask(db: Queryable, t: { title: string; leadId: string | null; dueAt: string | null; priority: string }) {
    return (await db.query<{ id: string }>(
        `INSERT INTO tasks (title, lead_id, company_id, due_at, priority)
         VALUES ($1, $2, (SELECT company_id FROM leads WHERE id = $2), $3, $4) RETURNING id`, [t.title, t.leadId, t.dueAt, t.priority])).rows[0]!.id;
}

export async function openTask(db: Queryable, title: string) {
    return (await db.query<{ id: string }>('SELECT id FROM tasks WHERE title = $1 AND done_at IS NULL LIMIT 1', [title])).rows[0];
}

/** True when this is new. */
export async function markSeen(db: Queryable, section: string, externalId: string) {
    return ((await db.query('INSERT INTO agent_seen (section, external_id) VALUES ($1,$2) ON CONFLICT DO NOTHING', [section, externalId])).rowCount ?? 0) > 0;
}

export async function insertReport(db: Queryable, r: { kind: string; status: string; note: string; items: unknown[] }) {
    return (await db.query<{ id: string }>('INSERT INTO agent_reports (kind, status, note, items) VALUES ($1,$2,$3,$4) RETURNING id',
        [r.kind, r.status, r.note, JSON.stringify(r.items)])).rows[0]!.id;
}

export async function reportsAfter(after: number) {
    return (await pool.query(`SELECT * FROM (SELECT id::int, kind, status, note, items, created_at FROM agent_reports
        WHERE id > $1 ORDER BY id DESC LIMIT 20) r ORDER BY id`, [after])).rows;
}

/** Newest first, for the owner's page. */
export async function weekReports() {
    return (await pool.query(`SELECT kind, status, note, items, created_at FROM agent_reports
        WHERE created_at > now() - interval '7 days' ORDER BY id DESC`)).rows;
}

export async function handled() {
    return (await pool.query('SELECT key, state, handled_at FROM agent_handled')).rows;
}

export async function setHandled(key: string, state: string | null) {
    if (!state) await pool.query('DELETE FROM agent_handled WHERE key = $1', [key]);
    else await pool.query(`INSERT INTO agent_handled (key, state) VALUES ($1, $2)
        ON CONFLICT (key) DO UPDATE SET state = excluded.state, handled_at = now()`, [key, state]);
}

export async function recentReports() {
    return (await pool.query('SELECT id::int, kind, status, note, items, created_at FROM agent_reports ORDER BY id DESC LIMIT 60')).rows;
}

export async function lastRuns() {
    return (await pool.query('SELECT kind, max(created_at) AS at FROM agent_reports GROUP BY kind')).rows;
}

/** Retention chosen by the owner: 90 days. Database backups keep older rows until they expire themselves. */
export async function purge() {
    await pool.query(`DELETE FROM agent_reports WHERE created_at < now() - interval '90 days'`);
    await pool.query(`DELETE FROM agent_handled WHERE handled_at < now() - interval '90 days'`);
    await pool.query(`DELETE FROM agent_seen WHERE first_seen < now() - interval '90 days'`);
}
