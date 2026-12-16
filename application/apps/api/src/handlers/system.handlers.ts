import type { Request, Response } from 'express';
import * as audit from '../services/audit.service.ts';
import * as auto from '../services/automation.service.ts';

export const auditList = async (req: Request, res: Response) => void res.json(await audit.list(req.query));
export const automations = async (_req: Request, res: Response) => void res.json(await auto.list());
export const automationPatch = async (req: Request, res: Response) => void res.json(await auto.patch(String(req.params.key), req.body, req.user!.id));
export const automationRun = async (req: Request, res: Response) => void res.json(await auto.run(req.user!.id));

import * as seo from '../services/seo.service.ts';
export const seoRun = async (req: Request, res: Response) => void res.status(201).json(await seo.runAudit(req.body, req.user!.id));
export const seoHistory = async (_req: Request, res: Response) => void res.json(await seo.history());

import * as assistant from '../services/assistant.service.ts';
export const assistantAsk = async (req: Request, res: Response) => void res.json(await assistant.ask(req.body, req.user!.id));
