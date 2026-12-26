import type { Request, Response } from 'express';
import { z } from 'zod';
import * as svc from '../services/agent.service.ts';
import * as repo from '../repository/agent.repository.ts';
import * as followups from '../services/followup.service.ts';

const actor = (req: Request) => `token:${req.agent!.name}`;

export const leads = async (_req: Request, res: Response) => void res.json(await repo.leadIndex());
export const followUps = async (_req: Request, res: Response) => void res.json(await followups.list());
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
export const state = async (_req: Request, res: Response) => void res.json({ now: new Date().toISOString(), lastRuns: await repo.lastRuns() });
