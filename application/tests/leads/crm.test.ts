import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { app } from '../../src/server.ts';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { hashPassword } from '../../src/lib/password.ts';
import { createUser } from '../../src/repository/auth.repository.ts';
import { resetDatabase } from '../common.ts';

const agent = request.agent(app);
let csrf = '';
const w = (r: request.Test) => r.set('x-csrf-token', csrf);
let leadId = '';

beforeAll(async () => {
    await resetDatabase();
    await createUser('o@example.test', await hashPassword('correct horse battery'));
    csrf = (await agent.post('/api/auth/login').send({ email: 'o@example.test', password: 'correct horse battery' })).body.csrf;
});
afterAll(disconnectDatabase);

describe('leads', () => {
    it('creates a lead with no outreach basis', async () => {
        const r = await w(agent.post('/api/leads')).send({ name: 'Gasthof Alpenblick', city: 'Villach', website: 'https://example.test', industry: 'restaurant' });
        expect(r.status).toBe(201);
        leadId = r.body.id;
        const d = await agent.get(`/api/leads/${leadId}`);
        expect(d.body.stage).toBe('discovered');
        expect(d.body.lawful_basis).toBe('none');
        expect(d.body.outreachAllowed).toBe(false);
    });
    it('rejects an unknown stage and a bad website', async () => {
        expect((await w(agent.post(`/api/leads/${leadId}/move`)).send({ stage: 'nonsense' })).status).toBe(400);
        expect((await w(agent.post('/api/leads')).send({ name: 'x', website: 'javascript:alert(1)' })).status).toBe(400);
    });
    it('moves through the pipeline and audits the move', async () => {
        expect((await w(agent.post(`/api/leads/${leadId}/move`)).send({ stage: 'qualified', position: 1 })).status).toBe(204);
        expect((await agent.get(`/api/leads?stage=qualified`)).body).toHaveLength(1);
        const log = await pool.query("SELECT detail FROM audit_log WHERE action='move'");
        expect(log.rows[0].detail).toEqual({ from: 'discovered', to: 'qualified' });
    });
    it('returns 404 moving a missing lead', async () => {
        expect((await w(agent.post('/api/leads/00000000-0000-4000-8000-000000000000/move')).send({ stage: 'won' })).status).toBe(404);
    });
    it('lets the manual score override win', async () => {
        await w(agent.patch(`/api/leads/${leadId}`)).send({ score_override: 88 });
        expect((await agent.get(`/api/leads/${leadId}`)).body.effective_score).toBe(88);
    });
    it('allows outreach only once a basis is recorded', async () => {
        await w(agent.patch(`/api/leads/${leadId}`)).send({ lawful_basis: 'consent' });
        expect((await agent.get(`/api/leads/${leadId}`)).body.outreachAllowed).toBe(true);
    });
});

describe('tasks and contacts', () => {
    it('creates, lists and completes a task', async () => {
        const t = await w(agent.post('/api/tasks')).send({ title: 'Analyse website', leadId, priority: 'high' });
        expect(t.status).toBe(201);
        expect((await agent.get('/api/tasks')).body).toHaveLength(1);
        await w(agent.patch(`/api/tasks/${t.body.id}`)).send({ done: true });
        expect((await agent.get('/api/tasks')).body).toHaveLength(0);
    });
    it('adds a contact to the company', async () => {
        const lead = (await agent.get(`/api/leads/${leadId}`)).body;
        const r = await w(agent.post(`/api/companies/${lead.company_id}/contacts`)).send({ name: 'Maria Huber', role: 'Inhaberin' });
        expect(r.status).toBe(201);
        expect((await agent.get(`/api/leads/${leadId}`)).body.contacts).toHaveLength(1);
    });
});
