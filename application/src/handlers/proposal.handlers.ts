import type { Request, Response } from 'express';
import { z } from 'zod';
import * as svc from '../services/proposal.service.ts';
import { pool } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import { audit } from '../repository/audit.repository.ts';
import { renderProposal } from '../pdf/proposal-pdf.ts';

const id = (req: Request) => z.uuid().parse(req.params.id);
export const list = async (_req: Request, res: Response) => void res.json(await svc.list());
export const get = async (req: Request, res: Response) => void res.json(await svc.get(id(req)));
export const create = async (req: Request, res: Response) =>
    void res.status(201).json({ id: await svc.createForLead(z.uuid().parse(req.params.id), z.object({ language: z.string().optional() }).parse(req.body ?? {}).language, req.user!.id) });
export const patch = async (req: Request, res: Response) => void res.json(await svc.patch(id(req), req.body, req.user!.id));
export const approve = async (req: Request, res: Response) => { await svc.approve(id(req), req.user!.id); res.status(204).end(); };
export const decline = async (req: Request, res: Response) => { await svc.decline(id(req), req.user!.id); res.status(204).end(); };
export const accept = async (req: Request, res: Response) => void res.status(201).json(await svc.accept(id(req), req.user!.id));
export const pdf = async (req: Request, res: Response) => {
    const p = await svc.get(id(req));
    const s = (await pool.query('SELECT * FROM company_settings')).rows[0];
    const buf = await renderProposal({ ...p, seller: s, vat_regime: s.vat_regime, vat_rate_bp: s.default_vat_rate_bp });
    res.type('application/pdf').set('Content-Disposition', 'inline; filename="angebot.pdf"').send(buf);
};

/** Accepted proposals feed projects and invoices, so only the others can be removed. */
export const remove = async (req: Request, res: Response) => {
    try {
        const r = await pool.query("DELETE FROM proposals WHERE id = $1 AND status <> 'accepted'", [id(req)]);
        if (!r.rowCount) throw new ApiError(409, 'Accepted proposals are kept. Delete only drafts, sent, declined or expired ones.');
    } catch (e: any) {
        if (e.code === '23503') throw new ApiError(409, 'An invoice refers to this proposal, so it is kept for your books.');
        throw e;
    }
    await audit(pool, req.user!.id, 'delete', 'proposal', id(req), {});
    res.status(204).end();
};
