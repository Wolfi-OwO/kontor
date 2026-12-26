import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { createLead } from '../../src/repository/crm.repository.ts';
import { createLink, findShared, revokeLink } from '../../src/services/share.service.ts';
import { app } from '../../src/server.ts';
import { resetDatabase } from '../common.ts';

let draftId = '', liveId = '';
const body = { sections: [{ key: 'a', title: 'Ausgangslage', text: 'Ihre Seite hat <b>kein</b> Impressum.' }], items: [{ description: 'Neue Website', quantityMilli: 1000, unitNetCents: 150000 }], terms: 'Zahlbar in 14 Tagen.' };

beforeAll(async () => {
    await resetDatabase();
    const lead = await createLead(pool, { name: 'Gasthof Alt', industry: 'Restaurant', city: 'Villach', website: undefined, language: 'de-AT', source: 'manual', lawfulBasis: 'none' });
    await pool.query("UPDATE company_settings SET legal_name='Woofi Developments', vat_regime='standard'");
    await pool.query("INSERT INTO lead_notes (lead_id, body) VALUES ($1, 'INTERNAL-NOTE-SECRET')", [lead]).catch(() => undefined);
    const mk = async (status: string) => (await pool.query(`INSERT INTO proposals (lead_id, status, language, title, body) VALUES ($1,$2,'de','Angebot Website',$3) RETURNING id`, [lead, status, body])).rows[0].id as string;
    draftId = await mk('draft'); liveId = await mk('approved');
});
afterAll(disconnectDatabase);

describe('proposal share link', () => {
    it('refuses to share a draft', async () => {
        await expect(createLink(draftId, 'u')).rejects.toMatchObject({ status: 409 });
    });
    it('stores only a hash and serves a noindex page with the customer-facing content', async () => {
        const token = await createLink(liveId, 'owner-1');
        const stored = (await pool.query('SELECT share_token_hash FROM proposals WHERE id=$1', [liveId])).rows[0].share_token_hash as string;
        expect(stored).not.toContain(token);
        const r = await request(app).get(`/p/${token}`);
        expect(r.status).toBe(200);
        expect(r.headers['x-robots-tag']).toContain('noindex');
        expect(r.headers['cache-control']).toBe('no-store');
        expect(r.headers['referrer-policy']).toBe('no-referrer');
        expect(r.text).toContain('Angebot Website');
        expect(r.text).toContain('&lt;b&gt;kein&lt;/b&gt;'); // customer text is escaped, never injected
        expect(r.text).not.toMatch(/INTERNAL-NOTE|share_token|company_id|lead_id/);
        const pdf = await request(app).get(`/p/${token}.pdf`);
        expect(pdf.status).toBe(200);
        expect(pdf.headers['content-type']).toContain('application/pdf');
    });
    it('answers 404 for unknown, malformed or revoked tokens', async () => {
        expect((await request(app).get('/p/not-a-token')).status).toBe(404);
        expect((await request(app).get(`/p/${'A'.repeat(43)}`)).status).toBe(404);
        const token = await createLink(liveId, 'owner-1');
        await revokeLink(liveId, 'owner-1');
        expect(await findShared(token)).toBeNull();
        expect((await request(app).get(`/p/${token}`)).status).toBe(404);
    });
    it('a new link replaces the old one', async () => {
        const a = await createLink(liveId, 'owner-1');
        const b = await createLink(liveId, 'owner-1');
        expect(await findShared(a)).toBeNull();
        expect(await findShared(b)).not.toBeNull();
    });
    it('needs a session to create or revoke', async () => {
        expect((await request(app).post(`/api/proposals/${liveId}/share`)).status).toBe(401);
        expect((await request(app).delete(`/api/proposals/${liveId}/share`)).status).toBe(401);
    });
});
