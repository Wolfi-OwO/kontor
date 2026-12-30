import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../src/server.ts';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { insertReport } from '../../src/repository/agent.repository.ts';
import { createUser } from '../../src/repository/auth.repository.ts';
import { hashPassword } from '../../src/lib/password.ts';
import { rows } from '../../src/services/overview.service.ts';
import { resetDatabase } from '../common.ts';

const now = Date.parse('2026-12-27T12:00:00Z');
const quiet = { configured: true, failing: [], waiting: [], pulls: [], issues: [], alerts: [], errors: [] };
const email = (title: string, url = 'https://mail.example.test/1') => ({ section: 'email', title, summary: '', url });
const run = (created_at: string, items: unknown[], kind = 'morning') => ({ kind, status: 'ok', note: '', items: items as never, created_at });

describe('overview rows', () => {
    it('lists only mail that waits for the owner, once, newest wording', () => {
        const got = rows([
            run('2026-12-27T06:30:00Z', [email('NEEDS YOU · Ann · Offer'), email('ANSWERED · Bob · Hi', 'https://mail.example.test/2'), email('MAIL · 9 received')]),
            run('2026-12-26T18:00:00Z', [email('NEEDS YOU · Ann · Offer (older)')], 'evening'),
        ], [], quiet, now);
        expect(got.map((r) => [r.group, r.title])).toEqual([['reply', 'Ann · Offer']]);
    });

    it('drops a mail that a newer run reports as answered', () => {
        const got = rows([
            run('2026-12-27T06:30:00Z', [email('ANSWERED · Ann · Offer')]),
            run('2026-12-26T18:00:00Z', [{ ...email('NEEDS YOU · Ann · Offer'), externalId: 'm-1' }], 'evening'),
        ], [], quiet, now);
        expect(got).toEqual([]);
    });

    it('takes suggestions from the newest run only and drops problems', () => {
        const got = rows([
            run('2026-12-27T06:30:00Z', [{ section: 'business', title: 'Now' }, { section: 'problem', title: 'Gmail failed' }]),
            run('2026-12-26T18:00:00Z', [{ section: 'business', title: 'Stale' }], 'evening'),
        ], [], quiet, now);
        expect(got.map((r) => r.title)).toEqual(['Now']);
    });

    it('brings a ticked pull request back once it moves again', () => {
        const pull = (at: string) => ({ ...quiet, pulls: [{ repo: 'a', title: 'Fix', url: 'https://gh.test/1', at, created: '2026-12-27T10:00:00Z' }] });
        const mark = [{ key: 'https://gh.test/1', state: 'checked' as const, handled_at: '2026-12-27T11:00:00Z' }];
        expect(rows([], mark, pull('2026-12-27T10:30:00Z'), now)[0]).toMatchObject({ state: 'checked', fresh: true });
        expect(rows([], mark, pull('2026-12-27T11:30:00Z'), now)[0]!.state).toBeNull();
    });
});

describe('overview routes', () => {
    beforeAll(resetDatabase);
    afterAll(disconnectDatabase);

    it('is for the signed-in owner, and ticking a row needs the CSRF token', async () => {
        const password = 'correct horse battery';
        await createUser('o@example.test', await hashPassword(password));
        const owner = request.agent(app);
        const login = await owner.post('/api/auth/login').send({ email: 'o@example.test', password });
        await insertReport(pool, { kind: 'morning', status: 'ok', note: '', items: [email('DRAFT · Ann · Offer')] });

        expect((await request(app).get('/api/overview')).status).toBe(401);
        const [row] = (await owner.get('/api/overview')).body.rows;
        expect(row).toMatchObject({ group: 'reply', state: null });

        const tick = { key: row.key, state: 'ignored' };
        expect((await owner.post('/api/overview/handled').send(tick)).status).toBe(403);
        expect((await owner.post('/api/overview/handled').set('x-csrf-token', login.body.csrf).send(tick)).status).toBe(204);
        expect((await owner.get('/api/overview')).body.rows[0].state).toBe('ignored');
        await owner.post('/api/overview/handled').set('x-csrf-token', login.body.csrf).send({ key: row.key, state: null });
        expect((await owner.get('/api/overview')).body.rows[0].state).toBeNull();

        await pool.query(`UPDATE users SET role = 'viewer'`);
        expect((await owner.get('/api/overview')).status).toBe(403);
    });
});
