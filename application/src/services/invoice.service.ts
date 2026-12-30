import { z } from 'zod';
import { computeTotals, divRound, formatDocumentNumber } from '@kontor/shared';
import { withTransaction } from '../database/connection.ts';
import { ApiError, type Queryable } from '../lib/types.ts';
import { audit } from '../repository/audit.repository.ts';
import { missingForInvoicing } from './settings.service.ts';

const SMALL_BUSINESS_NOTE = 'Umsatzsteuerbefreit aufgrund der Kleinunternehmerregelung (§ 6 Abs. 1 Z 27 UStG).';
/** UStG § 11: above this gross amount the recipient's UID must be on the invoice. */
const UID_REQUIRED_ABOVE_CENTS = 1_000_000;

export const draftInput = z.object({
    companyId: z.uuid(), projectId: z.uuid().optional(),
    serviceFrom: z.iso.date(), serviceTo: z.iso.date().optional(), notes: z.string().max(2000).default(''),
    lines: z.array(z.object({
        description: z.string().trim().min(1).max(500),
        quantityMilli: z.number().int().positive(), unitNetCents: z.number().int(),
        vatRateBp: z.number().int().min(0).max(10000).optional(),
    })).min(1).max(100),
}).strict();

export async function createDraft(body: unknown, actor: string) {
    const i = draftInput.parse(body);
    return withTransaction(async (db) => {
        const s = (await db.query('SELECT default_vat_rate_bp FROM company_settings')).rows[0];
        const inv = (await db.query<{ id: string }>(
            `INSERT INTO invoices (company_id, project_id, service_from, service_to, notes) VALUES ($1,$2,$3,$4,$5) RETURNING id`,
            [i.companyId, i.projectId ?? null, i.serviceFrom, i.serviceTo ?? i.serviceFrom, i.notes])).rows[0]!;
        await writeLines(db, inv.id, i.lines.map((l) => ({ ...l, vatRateBp: l.vatRateBp ?? s.default_vat_rate_bp })));
        await audit(db, actor, 'create_draft', 'invoice', inv.id);
        return inv.id;
    });
}

async function writeLines(db: Queryable, invoiceId: string,
    lines: { description: string; quantityMilli: number; unitNetCents: number; vatRateBp: number }[]) {
    const t = computeTotals(lines);
    for (const [idx, l] of lines.entries()) {
        const net = t.lines[idx]!.netCents;
        await db.query(
            `INSERT INTO invoice_lines (invoice_id, position, description, quantity_milli, unit_net_cents, vat_rate_bp, net_cents, vat_cents)
             VALUES ($1,$2,$3,$4,$5,$6,$7,$8)`,
            [invoiceId, idx + 1, l.description, l.quantityMilli, l.unitNetCents, l.vatRateBp, net, Number(divRound(BigInt(net) * BigInt(l.vatRateBp), 10000n))]);
    }
}

/** Allocates the next gapless number inside the caller's transaction (a rollback gives the number back). */
async function nextNumber(db: Queryable, kind: 'invoice' | 'credit_note' | 'receipt', year: number) {
    const r = await db.query<{ last: number }>(
        `INSERT INTO document_counters (kind, year, last) VALUES ($1,$2,1)
         ON CONFLICT (kind, year) DO UPDATE SET last = document_counters.last + 1 RETURNING last`, [kind, year]);
    const prefix = { invoice: 'RE-', credit_note: 'GS-', receipt: 'QU-' }[kind];
    return formatDocumentNumber(prefix, year, r.rows[0]!.last);
}

/** Freezes a draft: validates the seller, snapshots both parties, computes totals, assigns the number. */
export async function issue(id: string, actor: string) {
    return withTransaction(async (db) => {
        const inv = (await db.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [id])).rows[0];
        if (!inv) throw new ApiError(404, 'Invoice not found');
        if (inv.status !== 'draft') throw new ApiError(409, 'Only a draft can be issued');

        const seller = (await db.query('SELECT * FROM company_settings')).rows[0];
        const missing = missingForInvoicing(seller);
        if (missing.length) throw new ApiError(422, `Company settings are incomplete: ${missing.join(', ')}`);

        const lines = (await db.query('SELECT * FROM invoice_lines WHERE invoice_id = $1 ORDER BY position', [id])).rows;
        const small = seller.vat_regime === 'small_business';
        const totals = computeTotals(lines.map((l) => ({ quantityMilli: Number(l.quantity_milli), unitNetCents: Number(l.unit_net_cents), vatRateBp: l.vat_rate_bp })), !small);
        const customer = (await db.query('SELECT * FROM companies WHERE id = $1', [inv.company_id])).rows[0];
        if (!customer.street || !customer.city) throw new ApiError(422, 'The customer needs a street and city before an invoice can be issued');
        if (totals.grossCents > UID_REQUIRED_ABOVE_CENTS && !customer.vat_id) throw new ApiError(422, 'Invoices over EUR 10,000 need the customer UID');

        if (small) await db.query('UPDATE invoice_lines SET vat_rate_bp = 0, vat_cents = 0 WHERE invoice_id = $1', [id]).catch(() => undefined);
        const today = new Date();
        const number = await nextNumber(db, 'invoice', today.getFullYear());
        const due = new Date(today.getTime() + seller.payment_terms_days * 86_400_000);
        await db.query(
            `UPDATE invoices SET status='issued', number=$2, issue_date=$3, due_date=$4, vat_regime=$5, exemption_note=$6,
               recipient=$7, seller=$8, net_cents=$9, vat_cents=$10, gross_cents=$11, issued_at=now() WHERE id=$1`,
            [id, number, today.toISOString().slice(0, 10), due.toISOString().slice(0, 10), seller.vat_regime, small ? SMALL_BUSINESS_NOTE : null,
                JSON.stringify(pick(customer, ['name', 'street', 'postal_code', 'city', 'country', 'vat_id'])),
                JSON.stringify(pick(seller, ['legal_name', 'trade_name', 'street', 'postal_code', 'city', 'country', 'email', 'phone', 'website', 'tax_number', 'vat_id', 'register_number', 'iban', 'bic', 'invoice_footer'])),
                totals.netCents, totals.vatCents, totals.grossCents]);
        await audit(db, actor, 'issue', 'invoice', id, { number, grossCents: totals.grossCents });
        return { number, ...totals };
    });
}

const pick = (o: Record<string, unknown>, keys: string[]) => Object.fromEntries(keys.map((k) => [k, o[k]]));

export const paymentInput = z.object({
    amountCents: z.number().int().positive(), paidOn: z.iso.date(),
    method: z.enum(['bank_transfer', 'cash', 'card', 'other']).default('bank_transfer'), reference: z.string().max(200).optional(),
}).strict();

/** Records money received. Refuses to overpay; flips the status to partially_paid or paid. */
export async function recordPayment(invoiceId: string, body: unknown, actor: string) {
    const p = paymentInput.parse(body);
    return withTransaction(async (db) => {
        const inv = (await db.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [invoiceId])).rows[0];
        if (!inv) throw new ApiError(404, 'Invoice not found');
        if (inv.kind !== 'invoice' || !['issued', 'sent', 'partially_paid'].includes(inv.status)) throw new ApiError(409, `A ${inv.status} document cannot receive a payment`);
        const paid = Number((await db.query('SELECT COALESCE(sum(amount_cents),0) AS s FROM payments WHERE invoice_id = $1', [invoiceId])).rows[0].s);
        const open = Number(inv.gross_cents) - paid;
        if (p.amountCents > open) throw new ApiError(422, `The payment exceeds the open amount of ${new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' }).format(open / 100)}`);
        const payment = (await db.query('INSERT INTO payments (invoice_id, amount_cents, paid_on, method, reference) VALUES ($1,$2,$3,$4,$5) RETURNING id',
            [invoiceId, p.amountCents, p.paidOn, p.method, p.reference ?? null])).rows[0];
        const status = p.amountCents === open ? 'paid' : 'partially_paid';
        await db.query('UPDATE invoices SET status = $2 WHERE id = $1', [invoiceId, status]);
        await audit(db, actor, 'payment', 'invoice', invoiceId, { amountCents: p.amountCents, status });
        return { paymentId: payment.id as string, status, openCents: open - p.amountCents };
    });
}

/** A receipt documents one real payment; there is exactly one per payment. */
export async function issueReceipt(paymentId: string, actor: string) {
    return withTransaction(async (db) => {
        const existing = (await db.query('SELECT number FROM receipts WHERE payment_id = $1', [paymentId])).rows[0];
        if (existing) return { number: existing.number as string, created: false };
        if (!(await db.query('SELECT 1 FROM payments WHERE id = $1', [paymentId])).rowCount) throw new ApiError(404, 'Payment not found');
        const number = await nextNumber(db, 'receipt', new Date().getFullYear());
        await db.query('INSERT INTO receipts (payment_id, number) VALUES ($1,$2)', [paymentId, number]);
        await audit(db, actor, 'issue', 'receipt', paymentId, { number });
        return { number, created: true };
    });
}

/** Cancels an issued invoice the only legal way: a credit note with negated lines, then the original is marked cancelled. */
export async function createCreditNote(invoiceId: string, actor: string) {
    return withTransaction(async (db) => {
        const inv = (await db.query('SELECT * FROM invoices WHERE id = $1 FOR UPDATE', [invoiceId])).rows[0];
        if (!inv) throw new ApiError(404, 'Invoice not found');
        if (inv.kind !== 'invoice' || inv.status === 'draft' || inv.status === 'cancelled') throw new ApiError(409, 'Nothing to credit');
        if ((await db.query('SELECT 1 FROM payments WHERE invoice_id = $1', [invoiceId])).rowCount) throw new ApiError(409, 'Invoices with payments must be refunded and reviewed by hand');
        const number = await nextNumber(db, 'credit_note', new Date().getFullYear());
        const cn = (await db.query<{ id: string }>(
            `INSERT INTO invoices (company_id, project_id, kind, corrects_id, status, number, issue_date, service_from, service_to, due_date,
               vat_regime, exemption_note, recipient, seller, notes, net_cents, vat_cents, gross_cents, issued_at)
             SELECT company_id, project_id, 'credit_note', id, 'draft', NULL, NULL, service_from, service_to, NULL,
               vat_regime, exemption_note, recipient, seller, 'Gutschrift zu ' || number, -net_cents, -vat_cents, -gross_cents, NULL FROM invoices WHERE id = $1 RETURNING id`, [invoiceId])).rows[0]!;
        await db.query(
            `INSERT INTO invoice_lines (invoice_id, position, description, quantity_milli, unit_net_cents, vat_rate_bp, net_cents, vat_cents)
             SELECT $2, position, description, quantity_milli, -unit_net_cents, vat_rate_bp, -net_cents, -vat_cents FROM invoice_lines WHERE invoice_id = $1`, [invoiceId, cn.id]);
        await db.query(`UPDATE invoices SET status='issued', number=$2, issue_date=current_date, issued_at=now() WHERE id=$1`, [cn.id, number]);
        await db.query("UPDATE invoices SET status='cancelled' WHERE id=$1", [invoiceId]);
        await audit(db, actor, 'credit_note', 'invoice', invoiceId, { creditNote: number });
        return { id: cn.id, number };
    });
}
