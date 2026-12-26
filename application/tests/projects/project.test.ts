import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { addTime, get, invoiceFromHours, patch } from '../../src/services/project.service.ts';
import { resetDatabase } from '../common.ts';

let id = '';
beforeAll(async () => {
    await resetDatabase();
    const c = (await pool.query("INSERT INTO companies (name) VALUES ('Kunde') RETURNING id")).rows[0].id;
    id = (await pool.query("INSERT INTO projects (company_id, name, agreed_net_cents) VALUES ($1,'Webseite',240000) RETURNING id", [c])).rows[0].id;
});
afterAll(disconnectDatabase);

describe('projects', () => {
    it('has no effective rate before any hours exist', async () => {
        expect((await get(id)).effectiveRateCents).toBeNull();
    });
    it('sums time and derives the effective hourly rate', async () => {
        await addTime(id, { minutes: 90, startedAt: '2026-12-01T09:00:00Z' }, 't');
        await addTime(id, { minutes: 150, startedAt: '2026-12-02T09:00:00Z', note: 'Umsetzung' }, 't');
        const p = await get(id);
        expect(p.minutes).toBe(240);
        expect(p.effectiveRateCents).toBe(60000); // 2400 EUR for 4 h
    });
    it('rejects bad time and status values', async () => {
        await expect(addTime(id, { minutes: 0 }, 't')).rejects.toThrow();
        await expect(patch(id, { status: 'done' }, 't')).rejects.toThrow();
    });
    it('changes status', async () => {
        expect((await patch(id, { status: 'in_progress' }, 't')).status).toBe('in_progress');
    });
    it('creates a draft invoice from hours: 4 h at 80 EUR', async () => {
        const inv = await invoiceFromHours(id, 8000, 't');
        const line = (await pool.query('SELECT quantity_milli, unit_net_cents, net_cents FROM invoice_lines WHERE invoice_id = $1', [inv])).rows[0];
        expect([Number(line.quantity_milli), Number(line.unit_net_cents), Number(line.net_cents)]).toEqual([4000, 8000, 32000]);
    });
    it('refuses an hours invoice with no hours', async () => {
        const c = (await pool.query('SELECT company_id FROM projects WHERE id = $1', [id])).rows[0].company_id;
        const empty = (await pool.query("INSERT INTO projects (company_id, name) VALUES ($1,'Leer') RETURNING id", [c])).rows[0].id;
        await expect(invoiceFromHours(empty, 8000, 't')).rejects.toThrow(/No hours/);
    });
});
