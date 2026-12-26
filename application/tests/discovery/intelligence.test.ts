import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { analyseLead } from '../../src/services/intelligence.service.ts';
import { createLead, getLead } from '../../src/repository/crm.repository.ts';
import { resetDatabase } from '../common.ts';

let server: http.Server, base = '', leadId = '';
beforeAll(async () => {
    await resetDatabase();
    server = http.createServer((_q, r) => { r.setHeader('content-type', 'text/html'); r.end('<html><body><center>Alt</center><p>© 2011</p></body></html>'); }).listen(0);
    await new Promise((ok) => server.once('listening', ok));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
    leadId = await createLead(pool, { name: 'Alt GmbH', industry: 'Restaurant', city: 'Villach', website: base, language: 'de-AT', source: 'manual', lawfulBasis: 'none' });
});
afterAll(async () => { server.close(); await disconnectDatabase(); });

describe('analyseLead', () => {
    it('stores evidence-backed findings, a score with reasons, and advances the stage', async () => {
        const r = await analyseLead(leadId, 'test', { allowPrivate: true });
        const lead = await getLead(leadId);
        expect(lead!.stage).toBe('analyzed');
        expect(lead!.score).toBe(r.score);
        expect(lead!.findings.length).toBe(r.findings.length);
        expect(lead!.findings.every((f: { evidence: object }) => Object.keys(f.evidence).length)).toBe(true);
        expect(lead!.score_explanation.reduce((n: number, p: { points: number }) => n + p.points, 0)).toBe(r.score);
    });
    it('replaces rather than piles up findings on a re-run', async () => {
        const before = (await getLead(leadId))!.findings.length;
        await analyseLead(leadId, 'test', { allowPrivate: true });
        expect((await getLead(leadId))!.findings.length).toBe(before);
    });
    it('refuses to analyse a private address when called the real way', async () => {
        await expect(analyseLead(leadId, 'test')).rejects.toThrow(/non-public/);
    });
});
