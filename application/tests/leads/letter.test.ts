import { beforeAll, describe, expect, it } from 'vitest';
import { resetDatabase } from '../common.ts';
import { pool } from '../../src/database/connection.ts';
import { letterPdf, letterPosted } from '../../src/handlers/crm.handlers.ts';

beforeAll(resetDatabase);

const call = async (fn: typeof letterPdf, id: string, user = 'x') => {
    const out: { status?: number; body?: Buffer; err?: any } = {};
    const res: any = { type: () => res, set: () => res, send: (b: Buffer) => { out.body = b; }, status: (s: number) => ({ end: () => { out.status = s; } }), end: () => { out.status = 204; } };
    await fn({ params: { id }, user: { id: user } } as any, res).catch((e) => { out.err = e; });
    return out;
};

describe('first-touch letter', () => {
    it('refuses a lead without a postal address', async () => {
        const c = (await pool.query("INSERT INTO companies (name) VALUES ('No Address') RETURNING id")).rows[0].id;
        const l = (await pool.query("INSERT INTO leads (company_id, source) VALUES ($1,'manual') RETURNING id", [c])).rows[0].id;
        expect((await call(letterPdf, l)).err?.status).toBe(422);
    });
    it('renders a PDF and marking it posted moves the lead and plans a follow-up', async () => {
        const u = (await pool.query("INSERT INTO users (email, password_hash) VALUES ('letter@test.local','x') RETURNING id")).rows[0].id;
        const c = (await pool.query("INSERT INTO companies (name, street, postal_code, city) VALUES ('Has Address','Hauptplatz 5','9500','Villach') RETURNING id")).rows[0].id;
        const l = (await pool.query("INSERT INTO leads (company_id, source) VALUES ($1,'manual') RETURNING id", [c])).rows[0].id;
        const pdf = await call(letterPdf, l);
        expect(pdf.err).toBeUndefined();
        expect(pdf.body!.subarray(0, 4).toString()).toBe('%PDF');
        expect((await call(letterPosted, l, u)).status).toBe(204);
        expect((await pool.query('SELECT stage FROM leads WHERE id=$1', [l])).rows[0].stage).toBe('contacted');
        expect((await pool.query("SELECT 1 FROM tasks WHERE lead_id=$1 AND due_at > now() + interval '13 days'", [l])).rowCount).toBe(1);
    });
});
