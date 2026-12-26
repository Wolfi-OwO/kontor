import type { Request, Response } from 'express';
import * as svc from '../services/followup.service.ts';

export const list = async (_req: Request, res: Response) => void res.json(await svc.list());
