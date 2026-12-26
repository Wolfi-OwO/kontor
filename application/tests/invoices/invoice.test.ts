import { afterAll, beforeEach, describe, expect, it } from 'vitest';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { createCreditNote, createDraft, issue, issueReceipt, recordPayment } from '../../src/services/invoice.service.ts';
import { resetDatabase } from '../common.ts';

let customer = '';
const seller = (regime: string) => pool.query(
    `UPDATE company_settings SET legal_name='Woofi e.U.', street='Hauptplatz 1', postal_code='9500', city='Villach', iban='AT611904300234573201',
     vat_regime=$1, vat_id='ATU12345678', tax_number='12 345/6789'`, [regime]);

beforeEach(async () => {
    await resetDatabase();
    customer = (await pool.query("INSERT INTO companies (name, street, city, postal_code) VALUES ('Kunde GmbH','Ring 2','Klagenfurt','9020') RETURNING id")).rows[0].id;
});
afterAll(disconnectDatabase);

const draft = (unit = 10000, qty = 1000) => createDraft({ companyId: customer, serviceFrom: '2026-12-01',
    lines: [{ description: 'Webseite', quantityMilli: qty, unitNetCents: unit }] }, 'test');

describe('issue', () => {
    it('refuses while company data is incomplete', async () => {
        await expect(issue(await draft(), 't')).rejects.toThrow(/incomplete.*legal_name/);
    });
    it('issues with 20 % VAT, a frozen snapshot and a gapless number', async () => {
        await seller('standard');
        const a = await issue(await draft(), 't');
        const b = await issue(await draft(), 't');
        expect(a.number).toMatch(/^RE-\d{4}-000001$/);
        expect(b.number).toMatch(/-000002$/);
        expect([a.netCents, a.vatCents, a.grossCents]).toEqual([10000, 2000, 12000]);
    });
    it('charges no VAT and prints the exemption under the small-business regime', async () => {
        await seller('small_business');
        const id = await draft();
        const r = await issue(id, 't');
        expect(r.vatCents).toBe(0);
        const row = (await pool.query('SELECT exemption_note, seller FROM invoices WHERE id=$1', [id])).rows[0];
        expect(row.exemption_note).toMatch(/Kleinunternehmer/);
        expect(row.seller.legal_name).toBe('Woofi e.U.');
    });
    it('does not change an issued invoice when the company settings change later', async () => {
        await seller('standard');
        const id = await draft();
        await issue(id, 't');
        await pool.query("UPDATE company_settings SET legal_name='Anderer Name'");
        expect((await pool.query('SELECT seller FROM invoices WHERE id=$1', [id])).rows[0].seller.legal_name).toBe('Woofi e.U.');
    });
    it('needs the customer UID above EUR 10,000 gross', async () => {
        await seller('standard');
        await expect(issue(await draft(1_000_000), 't')).rejects.toThrow(/UID/);
    });
    it('cannot be issued twice', async () => {
        await seller('standard');
        const id = await draft();
        await issue(id, 't');
        await expect(issue(id, 't')).rejects.toThrow(/Only a draft/);
    });
    it('gives a number back when issuing fails', async () => {
        await seller('standard');
        await issue(await draft(), 't');
        await expect(issue(await draft(1_000_000), 't')).rejects.toThrow();
        expect((await issue(await draft(), 't')).number).toMatch(/-000002$/);
    });
});

describe('payments and receipts', () => {
    it('tracks partial then full payment and refuses overpayment', async () => {
        await seller('standard');
        const id = await draft();
        await issue(id, 't');
        expect((await recordPayment(id, { amountCents: 5000, paidOn: '2026-12-10' }, 't')).status).toBe('partially_paid');
        await expect(recordPayment(id, { amountCents: 9999, paidOn: '2026-12-10' }, 't')).rejects.toThrow(/exceeds/);
        const last = await recordPayment(id, { amountCents: 7000, paidOn: '2026-12-11' }, 't');
        expect(last).toMatchObject({ status: 'paid', openCents: 0 });
        await expect(recordPayment(id, { amountCents: 1, paidOn: '2026-12-12' }, 't')).rejects.toThrow(/paid document/);
    });
    it('issues exactly one receipt per payment', async () => {
        await seller('standard');
        const id = await draft();
        await issue(id, 't');
        const { paymentId } = await recordPayment(id, { amountCents: 12000, paidOn: '2026-12-10' }, 't');
        const r1 = await issueReceipt(paymentId, 't');
        const r2 = await issueReceipt(paymentId, 't');
        expect(r1.created).toBe(true);
        expect(r2).toEqual({ number: r1.number, created: false });
    });
});

describe('credit notes', () => {
    it('cancel an unpaid invoice with negated amounts and leave the original on record', async () => {
        await seller('standard');
        const id = await draft();
        await issue(id, 't');
        const cn = await createCreditNote(id, 't');
        expect(cn.number).toMatch(/^GS-/);
        const rows = (await pool.query('SELECT status, gross_cents FROM invoices ORDER BY created_at')).rows;
        expect(rows.map((r) => [r.status, Number(r.gross_cents)])).toEqual([['cancelled', 12000], ['issued', -12000]]);
    });
});

describe('revenue reflects payments', () => {
    it('shows up in the dashboard figures', async () => {
        await seller('standard');
        const id = await draft();
        await issue(id, 't');
        await recordPayment(id, { amountCents: 4000, paidOn: new Date().toISOString().slice(0, 10) }, 't');
        const { kpis } = await import('../../src/repository/dashboard.repository.ts');
        const k = await kpis();
        expect([k.revenueCents, k.outstandingCents]).toEqual([4000, 8000]);
    });
});
