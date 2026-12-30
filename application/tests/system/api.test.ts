import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../src/server.ts';
import { disconnectDatabase } from '../../src/database/connection.ts';
import { hashPassword } from '../../src/lib/password.ts';
import { createUser } from '../../src/repository/auth.repository.ts';
import { resetDatabase } from '../common.ts';

const agent = request.agent(app);
let csrf = '';

beforeAll(async () => {
    await resetDatabase();
    await createUser('owner@example.test', await hashPassword('correct horse battery'));
});
afterAll(disconnectDatabase);

describe('auth', () => {
    it('refuses unauthenticated requests', async () => {
        expect((await request(app).get('/api/dashboard')).status).toBe(401);
    });
    it('rejects a wrong password with the same message as an unknown user', async () => {
        const a = await request(app).post('/api/auth/login').send({ email: 'owner@example.test', password: 'nope' });
        const b = await request(app).post('/api/auth/login').send({ email: 'ghost@example.test', password: 'nope' });
        expect(a.status).toBe(401);
        expect(a.body).toEqual(b.body);
    });
    it('signs in with an httpOnly cookie', async () => {
        const r = await agent.post('/api/auth/login').send({ email: 'owner@example.test', password: 'correct horse battery' });
        expect(r.status).toBe(200);
        expect(r.headers['set-cookie']?.[0]).toMatch(/HttpOnly/);
        csrf = r.body.csrf;
    });
    it('requires the CSRF header on writes', async () => {
        expect((await agent.put('/api/settings').send({ city: 'Villach' })).status).toBe(403);
    });
});

describe('dashboard', () => {
    it('is all zeros on an empty database, with no conversion rate invented', async () => {
        const r = await agent.get('/api/dashboard');
        expect(r.status).toBe(200);
        expect(r.body.kpis.revenueCents).toBe(0);
        expect(r.body.kpis.conversionRate).toBeNull();
        expect(r.body.pipeline).toEqual([]);
    });
});

describe('settings', () => {
    it('blocks invoicing until legal fields exist', async () => {
        const r = await agent.get('/api/settings');
        expect(r.body.invoicingBlockedBy).toEqual(expect.arrayContaining(['legal_name', 'iban', 'vat_regime']));
    });
    it('validates input', async () => {
        const r = await agent.put('/api/settings').set('x-csrf-token', csrf).send({ iban: 'garbage' });
        expect(r.status).toBe(400);
    });
    it('rejects unknown fields instead of ignoring them', async () => {
        const r = await agent.put('/api/settings').set('x-csrf-token', csrf).send({ evil: 'x' });
        expect(r.status).toBe(400);
    });
    it('answers a NUL byte with 400, not a crash', async () => {
        expect((await agent.put('/api/settings').set('x-csrf-token', csrf).send({ city: 'a\u0000b' })).status).toBe(400);
    });

    it('saves and clears the blockers', async () => {
        const r = await agent.put('/api/settings').set('x-csrf-token', csrf).send({
            legal_name: 'Test e.U.', street: 'Hauptplatz 1', postal_code: '9500', city: 'Villach',
            iban: 'AT611904300234573201', vat_regime: 'small_business',
        });
        expect(r.status).toBe(200);
        expect(r.body.invoicingBlockedBy).toEqual([]);
    });
});
