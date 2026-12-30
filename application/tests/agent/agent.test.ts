import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../src/server.ts';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { createToken, purge, revokeToken } from '../../src/repository/agent.repository.ts';
import { createUser } from '../../src/repository/auth.repository.ts';
import { hashPassword } from '../../src/lib/password.ts';
import { resetDatabase } from '../common.ts';
import { rows } from '../../src/services/overview.service.ts';
import { withoutRepeats } from '../../src/services/mail-identity.ts';

const tokens = { briefing: '', research: '', laptop: '' };
const get = (path: string, token: string) => request(app).get(path).set('authorization', `Bearer ${token}`);
const post = (path: string, token: string, body: object) => request(app).post(path).set('authorization', `Bearer ${token}`).send(body);
const item = (externalId: string) => ({ section: 'email', title: 'Offer request', certainty: 'fact', externalId, url: 'https://example.test/1' });

beforeAll(async () => {
    await resetDatabase();
    tokens.briefing = await createToken('briefing', ['leads:read', 'tasks:write', 'reports:write']);
    tokens.research = await createToken('research', ['leads:read', 'leads:write', 'tasks:write', 'reports:research']);
    tokens.laptop = await createToken('laptop', ['reports:read']);
});
afterAll(disconnectDatabase);

describe('service tokens', () => {
    it('refuses no token, a wrong token and a missing scope', async () => {
        expect((await request(app).get('/api/agent/leads')).status).toBe(401);
        expect((await get('/api/agent/leads', 'kt_' + 'x'.repeat(43))).status).toBe(401);
        expect((await get('/api/agent/leads', tokens.laptop)).status).toBe(403);
        expect((await post('/api/agent/leads', tokens.briefing, { name: 'A', city: 'B' })).status).toBe(403);
    });
    it('opens nothing outside /api/agent', async () => {
        for (const path of ['/api/leads', '/api/invoices', '/api/settings', '/api/export.json']) {
            expect((await get(path, tokens.research)).status).toBe(401);
        }
    });
    it('stops working once revoked', async () => {
        const t = await createToken('temp', ['reports:read']);
        expect((await get('/api/agent/reports', t)).status).toBe(200);
        await revokeToken('temp');
        expect((await get('/api/agent/reports', t)).status).toBe(401);
    });
});

describe('leads and tasks', () => {
    it('adds a lead once, matching by website host or by name and city', async () => {
        const first = await post('/api/agent/leads', tokens.research, { name: 'Gasthof Alpenblick', city: 'Villach', website: 'https://www.alpenblick.example/start', street: 'Weg 1', postalCode: '9500' });
        expect(first.status).toBe(201);
        const byHost = await post('/api/agent/leads', tokens.research, { name: 'Alpenblick GmbH', city: 'Villach', website: 'HTTP://Alpenblick.example' });
        const byName = await post('/api/agent/leads', tokens.research, { name: 'gasthof alpenblick', city: 'VILLACH' });
        for (const r of [byHost, byName]) expect(r.body).toEqual({ id: first.body.id, duplicate: true });
        const list = await get('/api/agent/leads', tokens.briefing);
        expect(list.body).toHaveLength(1);
        expect(list.body[0].lawful_basis).toBe('none');
    });
    it('stops at five new leads a night', async () => {
        for (const n of [2, 3, 4, 5]) expect((await post('/api/agent/leads', tokens.research, { name: `Firm ${n}`, city: 'Villach' })).status).toBe(201);
        expect((await post('/api/agent/leads', tokens.research, { name: 'Firm 6', city: 'Villach' })).status).toBe(429);
    });
    it('does not repeat an open task', async () => {
        expect((await post('/api/agent/tasks', tokens.briefing, { title: 'Answer offer request' })).status).toBe(201);
        expect((await post('/api/agent/tasks', tokens.briefing, { title: 'Answer offer request' })).body.duplicate).toBe(true);
    });
});

describe('reports', () => {
    it('keeps each external item once and hands it to the laptop', async () => {
        const a = await post('/api/agent/reports', tokens.briefing, { kind: 'morning', items: [item('m1')] });
        const b = await post('/api/agent/reports', tokens.briefing, { kind: 'midday', items: [item('m1'), item('m2')] });
        expect(a.body.stored).toBe(1);
        expect(b.body).toMatchObject({ stored: 1, skipped: 1 });
        const all = await get('/api/agent/reports', tokens.laptop);
        expect(all.body.map((r: { kind: string }) => r.kind)).toEqual(['morning', 'midday']);
        expect((await get(`/api/agent/reports?after=${a.body.id}`, tokens.laptop)).body).toHaveLength(1);
    });
    it('lets each token write only its own kinds', async () => {
        expect((await post('/api/agent/reports', tokens.research, { kind: 'morning' })).status).toBe(403);
        expect((await post('/api/agent/reports', tokens.briefing, { kind: 'research' })).status).toBe(403);
        expect((await post('/api/agent/reports', tokens.research, { kind: 'research' })).status).toBe(201);
    });
    it('rejects long text, non-https links and unknown fields', async () => {
        for (const bad of [{ summary: 'x'.repeat(401) }, { url: 'javascript:alert(1)' }, { body: 'full text' }]) {
            expect((await post('/api/agent/reports', tokens.briefing, { kind: 'morning', items: [{ ...item('z'), ...bad }] })).status).toBe(400);
        }
    });
    it('purges after 90 days', async () => {
        await pool.query(`UPDATE agent_reports SET created_at = now() - interval '91 days'`);
        await purge();
        expect((await get('/api/agent/reports', tokens.laptop)).body).toEqual([]);
    });
});

describe('one row per mail', () => {
    const item = (url: string, externalId?: string, title = 'NEEDS YOU · Google (Gmail) · Security alert') =>
        ({ section: 'email', title, url, ...(externalId ? { externalId } : {}) });
    const run = (items: ReturnType<typeof item>[], created_at = '2026-12-28T06:00:00Z') => ({ kind: 'evening', status: 'ok', note: '', items, created_at });
    const git = { configured: false, pulls: [], issues: [], failing: [], waiting: [], alerts: [], errors: [] };
    const now = Date.parse('2026-12-29T18:00:00Z');
    const later = run([item('https://x.example/new', undefined, 'NEEDS YOU · Google · Security alert')], '2026-12-29T18:00:00Z');
    const earlier = run([item('https://x.example/old')]);

    it('shows one mail once even when every run links it differently, and keeps an old tick', () => {
        const marks = [{ key: 'mail:https://x.example/old', state: 'checked' as const, handled_at: '2026-12-28T10:00:00Z' }];
        const out = rows([later, earlier], marks, git, now);
        expect(out).toHaveLength(1);
        expect(out[0]!.state).toBe('checked');
    });

    it('lists a release approval only while GitHub is still waiting for it', () => {
        const mails = run([item('https://x.example/r', undefined, 'NEEDS YOU · GitHub · Deployment review in o/burrow')]);
        const live = { ...git, configured: true };
        expect(rows([mails], [], live, now)).toEqual([]);
        expect(rows([mails], [], { ...live, waiting: [{ repo: 'burrow', workflow: 'Release', url: 'https://x.example', at: '2026-12-29T00:00:00Z' }] }, now)).toHaveLength(1);
        expect(rows([mails], [], { ...live, errors: ['burrow approvals: 500'] }, now)).toHaveLength(1);
    });

    it('drops a repeat from a new report but keeps a newer mail and the answer to it', () => {
        const first = run([item('https://x.example/a', 'gmail:t1@2026-12-28T05:00:00Z')]);
        const again = item('https://x.example/b', 'gmail:t1@2026-12-28T05:00:00Z');
        const newer = item('https://x.example/c', 'gmail:t1@2026-12-29T09:00:00Z');
        const answered = item('https://x.example/d', 'gmail:t1@2026-12-28T05:00:00Z', 'ANSWERED · Google · Security alert');
        expect(withoutRepeats([again, again], [first], [])).toEqual([]);
        expect(withoutRepeats([newer, newer], [first], [])).toEqual([newer]);
        expect(withoutRepeats([answered], [first], [])).toEqual([answered]);
        expect(rows([run([newer], '2026-12-29T18:00:00Z'), first], [{ key: 'mail:google security alert', state: 'checked', handled_at: '2026-12-28T10:00:00Z' }], git, now)[0]!.state).toBeNull();
    });
});

describe('owner page and objections', () => {
    it('shows reports to the signed-in owner only', async () => {
        const password = 'correct horse battery';
        await createUser('o@example.test', await hashPassword(password));
        const owner = request.agent(app);
        await owner.post('/api/auth/login').send({ email: 'o@example.test', password });
        await post('/api/agent/reports', tokens.briefing, { kind: 'morning', items: [item('own-1')] });
        expect((await owner.get('/api/reports')).body[0].kind).toBe('morning');
        await pool.query(`UPDATE users SET role = 'viewer'`);
        expect((await owner.get('/api/reports')).status).toBe(403);
        expect((await request(app).get('/api/reports')).status).toBe(401);
        expect((await get('/api/reports', tokens.laptop)).status).toBe(401);
    });
    it('refuses an address on the suppression list', async () => {
        await pool.query(`DELETE FROM leads WHERE source = 'web_search'`);
        await pool.query(`INSERT INTO suppression_list (email, reason) VALUES ('no@example.test', 'objected')`);
        expect((await post('/api/agent/leads', tokens.research, { name: 'Quiet', city: 'Villach', email: 'NO@example.test' })).status).toBe(409);
    });
});
