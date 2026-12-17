import type { Request, Response } from 'express';
import { z } from 'zod';
import * as svc from '../services/project.service.ts';

const id = (req: Request) => z.uuid().parse(req.params.id);
export const list = async (_req: Request, res: Response) => void res.json(await svc.list());
export const get = async (req: Request, res: Response) => void res.json(await svc.get(id(req)));
export const patch = async (req: Request, res: Response) => void res.json(await svc.patch(id(req), req.body, req.user!.id));
export const addTime = async (req: Request, res: Response) => void res.status(201).json(await svc.addTime(id(req), req.body, req.user!.id));
export const invoice = async (req: Request, res: Response) =>
    void res.status(201).json({ id: await svc.invoiceFromHours(id(req), z.object({ rateCents: z.number().int().positive() }).parse(req.body).rateCents, req.user!.id) });

export const removeTime = async (req: Request, res: Response) => { await svc.removeTime(z.uuid().parse(req.params.id), req.user!.id); res.status(204).end(); };
