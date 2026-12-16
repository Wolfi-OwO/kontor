import type { Request, Response } from 'express';
import { z } from 'zod';
import * as g from '../lib/google.ts';
import { audit } from '../repository/audit.repository.ts';
import { pool } from '../database/connection.ts';
import * as market from '../services/marketing.service.ts';
import * as mail from '../services/mail.service.ts';

const id = (req: Request) => z.uuid().parse(req.params.id);

export const status = async (_req: Request, res: Response) => void res.json(await g.status());
export const authUrl = async (_req: Request, res: Response) => void res.json({ url: g.authUrl() });
export const disconnect = async (req: Request, res: Response) => { await g.disconnect(); await audit(pool, req.user!.id, 'google.disconnect', 'google'); res.status(204).end(); };
export const saveConfig = async (req: Request, res: Response) => {
    const b = z.object({ ga4PropertyId: z.string().trim().max(30).optional(), searchConsoleSite: z.string().trim().max(200).optional(), adsCustomerId: z.string().trim().max(20).optional() }).parse(req.body);
    await g.saveConfig(Object.fromEntries(Object.entries(b).filter(([, v]) => v)) as Record<string, string>);
    await audit(pool, req.user!.id, 'google.config', 'google', undefined, b);
    res.json(await g.status());
};

/** Google redirects the browser here. The state must be one we issued, and the signed-in owner must be the one returning. */
export const callback = async (req: Request, res: Response) => {
    const q = z.object({ code: z.string().optional(), state: z.string().optional(), error: z.string().optional() }).parse(req.query);
    if (q.error || !q.code || !q.state || !g.consumeState(q.state)) return void res.redirect('/marketing?google=failed');
    try { const scopes = await g.connect(q.code); await audit(pool, req.user!.id, 'google.connect', 'google', undefined, { scopes }); res.redirect('/marketing?google=connected'); }
    catch { res.redirect('/marketing?google=failed'); }
};

export const marketing = async (_req: Request, res: Response) => void res.json(await market.overview());
export const ads = async (_req: Request, res: Response) => void res.json(await market.adsOverview());

export const threads = async (_req: Request, res: Response) => void res.json(await mail.threads());
export const thread = async (req: Request, res: Response) => void res.json(await mail.thread(String(req.params.id)));
export const drafts = async (_req: Request, res: Response) => void res.json(await mail.listDrafts());
export const createDraft = async (req: Request, res: Response) => void res.status(201).json(await mail.createDraft(req.body, req.user!.id));
export const approve = async (req: Request, res: Response) => void res.json(await mail.approve(id(req), req.user!.id));
export const discard = async (req: Request, res: Response) => { await mail.discard(id(req), req.user!.id); res.status(204).end(); };
export const send = async (req: Request, res: Response) => void res.json(await mail.send(id(req), req.body, req.user!.id));
export const toGmail = async (req: Request, res: Response) => void res.json(await mail.saveToGmail(id(req), req.user!.id));
export const suppressed = async (_req: Request, res: Response) => void res.json(await mail.listSuppressed());
export const suppress = async (req: Request, res: Response) => void res.status(201).json(await mail.suppress(req.body, req.user!.id));
export const unsuppress = async (req: Request, res: Response) => { await mail.unsuppress(String(req.params.email), req.user!.id); res.status(204).end(); };
