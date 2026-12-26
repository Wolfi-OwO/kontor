import { beforeAll, describe, expect, it } from 'vitest';
import { resetDatabase } from '../common.ts';
import { pool } from '../../src/database/connection.ts';
import { deleteTask } from '../../src/handlers/crm.handlers.ts';
import { removeDraft } from '../../src/handlers/finance.handlers.ts';
import { removeTime } from '../../src/services/project.service.ts';

beforeAll(resetDatabase);
const call = async (fn: any, id: string, user: string) => {
    const out: { status?: number; err?: any } = {};
    await fn({ params: { id }, user: { id: user } }, { status: (s: number) => ({ end: () => { out.status = s; } }) }).catch((e: any) => { out.err = e; });
    return out;
};

describe('deleting records', () => {
    it('deletes a task and answers 404 for an unknown one', async () => {
        const u = (await pool.query("INSERT INTO users (email, password_hash) VALUES ('d@t.local','x') RETURNING id")).rows[0].id;
        const t = (await pool.query("INSERT INTO tasks (title) VALUES ('gone') RETURNING id")).rows[0].id;
        expect((await call(deleteTask, t, u)).status).toBe(204);
        expect((await call(deleteTask, t, u)).err?.status).toBe(404);
    });
    it('deletes only draft invoices', async () => {
        const u = (await pool.query("SELECT id FROM users LIMIT 1")).rows[0].id;
        const c = (await pool.query("INSERT INTO companies (name) VALUES ('Inv Co') RETURNING id")).rows[0].id;
        const mk = async (status: string, number: string | null) => (await pool.query(
            "INSERT INTO invoices (company_id, status, number, issue_date, due_date, recipient, seller) VALUES ($1,$2,$3, CASE WHEN $2='draft' THEN NULL ELSE current_date END, CASE WHEN $2='draft' THEN NULL ELSE current_date END, '{}', '{}') RETURNING id", [c, status, number])).rows[0].id;
        const d = await mk('draft', null), i = await mk('issued', 'RE-TEST-1');
        expect((await call(removeDraft, d, u)).status).toBe(204);
        expect((await call(removeDraft, i, u)).err?.status).toBe(409);
        expect((await pool.query('SELECT 1 FROM invoices WHERE id = $1', [i])).rowCount).toBe(1);
    });
    it('removes a time entry and records it in the audit log', async () => {
        const c = (await pool.query("SELECT id FROM companies LIMIT 1")).rows[0].id;
        const p = (await pool.query("INSERT INTO projects (company_id, name) VALUES ($1,'P') RETURNING id", [c])).rows[0].id;
        const e = (await pool.query("INSERT INTO time_entries (project_id, started_at, minutes) VALUES ($1, now(), 30) RETURNING id", [p])).rows[0].id;
        await removeTime(e, 'x');
        expect((await pool.query('SELECT 1 FROM time_entries WHERE id = $1', [e])).rowCount).toBe(0);
        expect((await pool.query("SELECT 1 FROM audit_log WHERE action = 'time_deleted' AND entity_id = $1", [p])).rowCount).toBe(1);
    });
});
