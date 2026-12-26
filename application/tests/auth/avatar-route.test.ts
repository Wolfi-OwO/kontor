import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../src/server.ts';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { hashPassword } from '../../src/lib/password.ts';
import { bindOAuth, createUser, saveAvatar } from '../../src/repository/auth.repository.ts';
import { resetDatabase } from '../common.ts';

const agent = request.agent(app);
const png = Buffer.from([0x89, 0x50, 0x4e, 0x47, 1, 2, 3]);
let userId = '';

beforeAll(async () => {
    await resetDatabase();
    userId = await createUser('owner@example.test', await hashPassword('correct horse battery'));
    await agent.post('/api/auth/login').send({ email: 'owner@example.test', password: 'correct horse battery' });
});
afterAll(disconnectDatabase);

describe('profile picture route', () => {
    it('answers 404 and reports no picture until a provider has sent one', async () => {
        expect((await agent.get('/api/auth/avatar')).status).toBe(404);
        expect((await agent.get('/api/auth/me')).body.avatar).toBeNull();
    });
    it('serves the saved bytes with headers that keep an image from being treated as a page', async () => {
        await bindOAuth('github', 'gh-1', 'owner@example.test', userId);
        await saveAvatar('github', 'gh-1', { type: 'image/png', data: png });
        const r = await agent.get('/api/auth/avatar').buffer(true).parse((res, cb) => { const c: Buffer[] = []; res.on('data', (d: Buffer) => c.push(d)); res.on('end', () => cb(null, Buffer.concat(c))); });
        expect(r.status).toBe(200);
        expect(r.headers['content-type']).toBe('image/png');
        expect(r.headers['x-content-type-options']).toBe('nosniff');
        expect(r.headers['content-security-policy']).toContain("default-src 'none'");
        expect(Buffer.compare(r.body as Buffer, png)).toBe(0);
        expect(typeof (await agent.get('/api/auth/me')).body.avatar).toBe('number');
    });
    it('shows the picture of the most recent sign-in when several providers are linked', async () => {
        await bindOAuth('google', 'g-1', 'owner@example.test', userId);
        await saveAvatar('google', 'g-1', { type: 'image/jpeg', data: Buffer.from([0xff, 0xd8, 1]) });
        await pool.query("UPDATE oauth_identities SET last_login_at = now() + interval '1 minute' WHERE provider = 'google'");
        expect((await agent.get('/api/auth/avatar')).headers['content-type']).toBe('image/jpeg');
    });
    it('is not served without a session', async () => {
        expect((await request(app).get('/api/auth/avatar')).status).toBe(401);
    });
});
