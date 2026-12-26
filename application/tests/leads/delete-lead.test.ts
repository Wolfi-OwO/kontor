import { describe, expect, it } from 'vitest';
import { pool } from '../../src/database/connection.ts';
import { deleteLead } from '../../src/handlers/crm.handlers.ts';

const run = async (id: string) => {
    let status = 0, err: any;
    await deleteLead({ params: { id }, user: { id: (await pool.query('SELECT id FROM users LIMIT 1')).rows[0]?.id } } as any,
        { status: (s: number) => ({ end: () => { status = s; } }) } as any).catch((e) => { err = e; });
    return { status, err };
};

describe('deleteLead', () => {
    it('removes a lead and its otherwise unused company', async () => {
        await pool.query("INSERT INTO users (email, password_hash) VALUES ('del@test.local','x') ON CONFLICT DO NOTHING");
        const c = (await pool.query("INSERT INTO companies (name) VALUES ('Delete Me GmbH') RETURNING id")).rows[0].id;
        const l = (await pool.query("INSERT INTO leads (company_id, source) VALUES ($1, 'manual') RETURNING id", [c])).rows[0].id;
        const r = await run(l);
        expect(r.err).toBeUndefined();
        expect(r.status).toBe(204);
        expect((await pool.query('SELECT 1 FROM leads WHERE id=$1', [l])).rowCount).toBe(0);
        expect((await pool.query('SELECT 1 FROM companies WHERE id=$1', [c])).rowCount).toBe(0);
    });
    it('answers 404 for an unknown lead', async () => {
        const r = await run('00000000-0000-4000-8000-000000000000');
        expect(r.err?.status).toBe(404);
    });
});
