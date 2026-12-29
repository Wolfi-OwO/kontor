import type { Request, Response } from 'express';
import { z } from 'zod';
import * as svc from '../services/agent.service.ts';
import * as repo from '../repository/agent.repository.ts';
import { ApiError } from '../lib/types.ts';
import * as githubService from '../services/github.service.ts';
import * as overviewService from '../services/overview.service.ts';
import * as followups from '../services/followup.service.ts';

const actor = (req: Request) => `token:${req.agent!.name}`;

export const leads = async (_req: Request, res: Response) => void res.json(await repo.leadIndex());
export const followUps = async (_req: Request, res: Response) => void res.json(await followups.list());
export const github = async (_req: Request, res: Response) => void res.json(await githubService.snapshot());
export const addLead = async (req: Request, res: Response) => {
    const out = await svc.addLead(req.body, actor(req));
    res.status(out.duplicate ? 200 : 201).json(out);
};
export const addTask = async (req: Request, res: Response) => {
    const out = await svc.addTask(req.body, actor(req));
    res.status(out.duplicate ? 200 : 201).json(out);
};
export const addReport = async (req: Request, res: Response) => void res.status(201).json(await svc.addReport(req.body, req.agent!.scopes));
export const reports = async (req: Request, res: Response) =>
    void res.json(await repo.reportsAfter(z.coerce.number().int().min(0).default(0).parse(req.query.after)));
/** The signed-in owner only: reports summarise private mail, and the demo signs strangers in as viewers. */
export const ownerReports = async (req: Request, res: Response) => {
    if (req.user!.role !== 'owner') throw new ApiError(403, 'Owner only');
    res.json(await repo.recentReports());
};
const ownerOnly = (req: Request) => {
    if (req.user!.role !== 'owner') throw new ApiError(403, 'Owner only');
};
export const overview = async (req: Request, res: Response) => {
    ownerOnly(req);
    res.json(await overviewService.overview());
};
const mark = z.object({ key: z.string().min(1).max(600), state: z.enum(['checked', 'ignored']).nullable() }).strict();
export const setHandled = async (req: Request, res: Response) => {
    ownerOnly(req);
    const { key, state: next } = mark.parse(req.body);
    await (next ? repo.setHandled(key, next) : overviewService.restore(key));
    res.status(204).end();
};
export const state = async (_req: Request, res: Response) => void res.json({ now: new Date().toISOString(), lastRuns: await repo.lastRuns() });
