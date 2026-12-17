import type { Request, Response } from 'express';
import { z } from 'zod';
import * as repo from '../repository/finance.repository.ts';
import * as svc from '../services/invoice.service.ts';
import { audit } from '../repository/audit.repository.ts';
import { pool } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import { renderInvoice } from '../pdf/invoice-pdf.ts';
import { renderReceipt } from '../pdf/receipt-pdf.ts';

const id = (req: Request) => z.uuid().parse(req.params.id);
const pdf = (res: Response, name: string, buf: Buffer) => void res.type('application/pdf').set('Content-Disposition', `inline; filename="${name}.pdf"`).send(buf);

export const list = async (req: Request, res: Response) => void res.json(await repo.listInvoices(z.string().optional().parse(req.query.status)));
export const get = async (req: Request, res: Response) => {
    const inv = await repo.getInvoice(id(req));
    if (!inv) throw new ApiError(404, 'Invoice not found');
    res.json(inv);
};
export const createDraft = async (req: Request, res: Response) => void res.status(201).json({ id: await svc.createDraft(req.body, req.user!.id) });
export const issue = async (req: Request, res: Response) => void res.json(await svc.issue(id(req), req.user!.id));
export const payment = async (req: Request, res: Response) => void res.status(201).json(await svc.recordPayment(id(req), req.body, req.user!.id));
export const creditNote = async (req: Request, res: Response) => void res.status(201).json(await svc.createCreditNote(id(req), req.user!.id));
export const receipt = async (req: Request, res: Response) => void res.status(201).json(await svc.issueReceipt(id(req), req.user!.id));
export const markSent = async (req: Request, res: Response) => {
    if (!(await repo.markSent(id(req)))) throw new ApiError(409, 'Only an issued invoice can be marked as sent');
    await audit(pool, req.user!.id, 'mark_sent', 'invoice', id(req));
    res.status(204).end();
};
export const payments = async (_req: Request, res: Response) => void res.json(await repo.listPayments());

export const invoicePdf = async (req: Request, res: Response) => {
    const inv = await repo.getInvoice(id(req));
    if (!inv) throw new ApiError(404, 'Invoice not found');
    if (inv.status === 'draft') throw new ApiError(409, 'Issue the invoice first; drafts have no number');
    pdf(res, inv.number, await renderInvoice(inv));
};
export const receiptPdf = async (req: Request, res: Response) => {
    const d = await repo.getReceiptData(id(req));
    if (!d) throw new ApiError(404, 'No receipt for this payment yet');
    pdf(res, d.number, await renderReceipt(d));
};

/** Only drafts: they have no number yet, so no gap appears in the sequence. Issued invoices are cancelled with a credit note instead. */
export const removeDraft = async (req: Request, res: Response) => {
    const r = await pool.query("DELETE FROM invoices WHERE id = $1 AND status = 'draft' AND kind = 'invoice' RETURNING id", [id(req)]);
    if (!r.rowCount) throw new ApiError(409, 'Only a draft invoice can be deleted. Issued invoices are cancelled with a credit note');
    await audit(pool, req.user!.id, 'delete', 'invoice', id(req), { draft: true });
    res.status(204).end();
};
