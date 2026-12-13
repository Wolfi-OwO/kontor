import type { Request, Response } from 'express';
import { z } from 'zod';
import * as svc from '../services/crm.service.ts';
import * as repo from '../repository/crm.repository.ts';
import { audit } from '../repository/audit.repository.ts';
import { pool } from '../database/connection.ts';

const id = (req: Request) => z.uuid().parse(req.params.id);

export const listLeads = async (req: Request, res: Response) =>
    void res.json(await repo.listLeads(z.enum(repo.STAGES).optional().parse(req.query.stage)));
export const createLead = async (req: Request, res: Response) =>
    void res.status(201).json({ id: await svc.createLead(req.body, req.user!.id) });
export const getLead = async (req: Request, res: Response) => void res.json(await svc.getLead(id(req)));
export const patchLead = async (req: Request, res: Response) => {
    await repo.updateLead(id(req), svc.leadPatch.parse(req.body));
    await audit(pool, req.user!.id, 'update', 'lead', id(req), { fields: Object.keys(req.body) });
    res.json(await svc.getLead(id(req)));
};
export const moveLead = async (req: Request, res: Response) => {
    await svc.moveLead(id(req), req.body, req.user!.id);
    res.status(204).end();
};
export const patchCompany = async (req: Request, res: Response) => {
    await repo.updateCompany(id(req), svc.companyPatch.parse(req.body));
    res.status(204).end();
};
export const addContact = async (req: Request, res: Response) =>
    void res.status(201).json(await repo.addContact(id(req), svc.contact.parse(req.body)));
export const listTasks = async (req: Request, res: Response) => void res.json(await repo.listTasks(req.query.all !== '1'));
export const createTask = async (req: Request, res: Response) =>
    void res.status(201).json(await repo.createTask(svc.task.parse(req.body)));
export const setTaskDone = async (req: Request, res: Response) =>
    void res.json(await repo.setTaskDone(id(req), z.object({ done: z.boolean() }).parse(req.body).done));

import * as intelligence from '../services/intelligence.service.ts';
export const analyseLead = async (req: Request, res: Response) =>
    void res.json(await intelligence.analyseLead(id(req), req.user!.id));

import * as discovery from '../services/discovery.service.ts';
export const industries = (_req: Request, res: Response) => void res.json(Object.entries(discovery.INDUSTRIES).map(([key, v]) => ({ key, label: v.label })));
export const discover = async (req: Request, res: Response) => void res.json(await discovery.search(req.body));
export const importLeads = async (req: Request, res: Response) =>
    void res.status(201).json(await discovery.importCandidates(discovery.importInput.parse(req.body).candidates, req.user!.id));
