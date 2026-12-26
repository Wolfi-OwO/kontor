import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { resetDatabase } from '../common.ts';

let invoiceId = '';

beforeAll(async () => {
    await resetDatabase();
    const c = (await pool.query("INSERT INTO companies (name) VALUES ('Kunde GmbH') RETURNING id")).rows[0].id;
    invoiceId = (await pool.query(
        "INSERT INTO invoices (company_id, status, number, net_cents, vat_cents, gross_cents) VALUES ($1,'issued','RE-2026-000001',1000,200,1200) RETURNING id", [c])).rows[0].id;
});
afterAll(disconnectDatabase);

describe('issued invoices are immutable', () => {
    it('refuses to change an amount', async () => {
        await expect(pool.query('UPDATE invoices SET gross_cents = 1 WHERE id = $1', [invoiceId])).rejects.toThrow(/immutable/);
    });
    it('refuses to delete', async () => {
        await expect(pool.query('DELETE FROM invoices WHERE id = $1', [invoiceId])).rejects.toThrow(/credit note/);
    });
    it('still allows the status to advance', async () => {
        await pool.query("UPDATE invoices SET status = 'sent' WHERE id = $1", [invoiceId]);
    });
    it('refuses to add lines', async () => {
        await expect(pool.query(
            "INSERT INTO invoice_lines (invoice_id, position, description, quantity_milli, unit_net_cents, vat_rate_bp, net_cents, vat_cents) VALUES ($1,1,'x',1000,1,2000,1,0)",
            [invoiceId])).rejects.toThrow(/immutable/);
    });
});

describe('audit log is append-only', () => {
    it('refuses update and delete', async () => {
        await pool.query("INSERT INTO audit_log (actor, action, entity) VALUES ('t','a','e')");
        await expect(pool.query("UPDATE audit_log SET action = 'x'")).rejects.toThrow(/append-only/);
        await expect(pool.query('DELETE FROM audit_log')).rejects.toThrow(/append-only/);
    });
});
