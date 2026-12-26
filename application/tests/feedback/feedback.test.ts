import { beforeAll, describe, expect, it } from 'vitest';
import { resetDatabase } from '../common.ts';
import { pool } from '../../src/database/connection.ts';
import { list, submit } from '../../src/handlers/feedback.handlers.ts';

const post = async (body: unknown) => {
    let status = 0, err: any;
    await submit({ body } as any, { status: (s: number) => { status = s; return { json: () => {} }; } } as any).catch((e) => { err = e; });
    return { status, err };
};

beforeAll(resetDatabase);

describe('feedback', () => {
    it('stores an answer without anything that identifies the sender', async () => {
        const r = await post({ wouldUse: false, reason: 'Too many pages for one person', page: '/pipeline' });
        expect(r.err?.message).toBeUndefined();
        expect(r.status).toBe(201);
        const cols = (await pool.query("SELECT column_name FROM information_schema.columns WHERE table_name='feedback'")).rows.map((x) => x.column_name);
        expect(cols.sort()).toEqual(['created_at', 'id', 'is_demo', 'page', 'reason', 'would_use']);
    });
    it('rejects an empty reason, unknown fields and a page with a query string', async () => {
        expect((await post({ wouldUse: true, reason: '  ' })).err?.name).toBe('ZodError');
        expect((await post({ wouldUse: true, reason: 'looks fine to me', email: 'a@b.c' })).err?.name).toBe('ZodError');
        expect((await post({ wouldUse: true, reason: 'looks fine to me', page: '/x?token=1' })).err?.name).toBe('ZodError');
    });
    it('lets only the owner read the answers', async () => {
        let err: any;
        await list({ user: { role: 'viewer' } } as any, { json() {} } as any).catch((e) => { err = e; });
        expect(err?.status).toBe(403);
    });
});
