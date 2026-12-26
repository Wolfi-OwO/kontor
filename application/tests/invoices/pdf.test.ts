import { writeFileSync, mkdirSync } from 'node:fs';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { app } from '../../src/server.ts';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { hashPassword } from '../../src/lib/password.ts';
import { createUser } from '../../src/repository/auth.repository.ts';
import { resetDatabase } from '../common.ts';

const agent = request.agent(app);
let csrf = '';
const w = (r: request.Test) => r.set('x-csrf-token', csrf);

beforeAll(async () => {
    await resetDatabase();
    await createUser('o@example.test', await hashPassword('correct horse battery'));
    csrf = (await agent.post('/api/auth/login').send({ email: 'o@example.test', password: 'correct horse battery' })).body.csrf;
    await pool.query(`UPDATE company_settings SET legal_name='Woofi Developments e.U.', trade_name='Woofi', street='Beispielgasse 1', postal_code='9500', city='Villach',
      iban='AT611904300234573201', bic='GIBAATWWXXX', vat_regime='standard', vat_id='ATU12345678', email='office@example.test', website='woofi-developments.at'`);
});
afterAll(disconnectDatabase);

describe('full money flow over HTTP', () => {
    it('draft → issue → pdf → payment → receipt pdf', async () => {
        const c = (await pool.query("INSERT INTO companies (name, street, postal_code, city) VALUES ('Gasthof Alpenblick GmbH','Dorfstraße 4','9560','Feldkirchen') RETURNING id")).rows[0].id;
        const d = await w(agent.post('/api/invoices')).send({ companyId: c, serviceFrom: '2026-11-01', serviceTo: '2026-12-01',
            lines: [{ description: 'Responsive Webseite mit Tischreservierung', quantityMilli: 1000, unitNetCents: 240000 }, { description: 'Hosting und Betrieb, 12 Monate', quantityMilli: 12000, unitNetCents: 1500 }] });
        expect(d.status).toBe(201);
        expect((await agent.get(`/api/invoices/${d.body.id}/pdf`)).status).toBe(409);
        const issued = await w(agent.post(`/api/invoices/${d.body.id}/issue`)).send();
        expect(issued.body.grossCents).toBe(Math.round((240000 + 18000) * 1.2));
        const p = await agent.get(`/api/invoices/${d.body.id}/pdf`).buffer().parse((r, cb) => { const b: Buffer[] = []; r.on('data', (x) => b.push(x)); r.on('end', () => cb(null, Buffer.concat(b))); });
        expect(p.headers['content-type']).toBe('application/pdf');
        expect((p.body as Buffer).subarray(0, 5).toString()).toBe('%PDF-');
        mkdirSync('/tmp/claude-1000/s/584179399388/scratchpad', { recursive: true });
        writeFileSync('/tmp/claude-1000/s/584179399388/scratchpad/invoice.pdf', p.body as Buffer);
        const pay = await w(agent.post(`/api/invoices/${d.body.id}/payments`)).send({ amountCents: issued.body.grossCents, paidOn: '2026-12-13' });
        expect(pay.body.status).toBe('paid');
        expect((await w(agent.post(`/api/payments/${pay.body.paymentId}/receipt`)).send()).status).toBe(201);
        const r = await agent.get(`/api/payments/${pay.body.paymentId}/receipt.pdf`).buffer().parse((q, cb) => { const b: Buffer[] = []; q.on('data', (x) => b.push(x)); q.on('end', () => cb(null, Buffer.concat(b))); });
        expect(r.status).toBe(200);
        writeFileSync('/tmp/claude-1000/s/584179399388/scratchpad/receipt.pdf', r.body as Buffer);
    });
});
