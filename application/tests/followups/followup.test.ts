import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { list } from '../../src/services/followup.service.ts';
import { resetDatabase } from '../common.ts';

beforeAll(resetDatabase);
afterAll(disconnectDatabase);

describe('follow-ups', () => {
    it('is empty on an empty database', async () => {
        expect(await list()).toEqual([]);
    });
    it('flags a stale approved proposal with its measured reason, and ignores accepted ones', async () => {
        const c = (await pool.query("INSERT INTO companies (name) VALUES ('Kunde') RETURNING id")).rows[0].id;
        const l = (await pool.query("INSERT INTO leads (company_id, source) VALUES ($1, 'manual') RETURNING id", [c])).rows[0].id;
        await pool.query("INSERT INTO proposals (lead_id, language, status, title, approved_at) VALUES ($1,'de','approved','Alt', now() - interval '12 days')", [l]);
        await pool.query("INSERT INTO proposals (lead_id, language, status, title, approved_at) VALUES ($1,'de','accepted','Fertig', now() - interval '30 days')", [l]);
        const r = await list();
        expect(r).toHaveLength(1);
        expect(r[0]).toMatchObject({ kind: 'proposal_stale', priority: 'high' });
        expect(r[0]!.reason).toContain('12 days');
    });
    it('puts high before low', async () => {
        const l = (await pool.query('SELECT id FROM leads LIMIT 1')).rows[0].id;
        await pool.query("INSERT INTO tasks (title, lead_id, due_at) VALUES ('Heute', $1, now())", [l]);
        const r = await list();
        expect(r.map((x) => x.priority)).toEqual(['high', 'low']);
    });
});
