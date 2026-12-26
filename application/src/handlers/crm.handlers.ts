import type { Request, Response } from 'express';
import { z } from 'zod';
import * as svc from '../services/crm.service.ts';
import * as repo from '../repository/crm.repository.ts';
import { audit } from '../repository/audit.repository.ts';
import { pool } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import { renderLetter } from '../pdf/letter-pdf.ts';
import { getCompany } from '../repository/settings.repository.ts';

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

/** Deletes a lead with its notes, proposals and findings. The company goes too when nothing else uses it.
 *  Invoices and projects are bookkeeping records and block the delete: the owner marks such a lead Lost instead. */
export const deleteLead = async (req: Request, res: Response) => {
    const leadId = id(req);
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const { rows } = await client.query('SELECT company_id FROM leads WHERE id = $1 FOR UPDATE', [leadId]);
        if (!rows[0]) throw new ApiError(404, 'Lead not found.');
        await client.query('DELETE FROM leads WHERE id = $1', [leadId]);
        await client.query(
            `DELETE FROM companies c WHERE c.id = $1 AND NOT EXISTS (SELECT 1 FROM leads l WHERE l.company_id = c.id)
               AND NOT EXISTS (SELECT 1 FROM invoices i WHERE i.company_id = c.id) AND NOT EXISTS (SELECT 1 FROM projects p WHERE p.company_id = c.id)`, [rows[0].company_id]);
        await audit(client, req.user!.id, 'delete', 'lead', leadId, {});
        await client.query('COMMIT');
        res.status(204).end();
    } catch (e: any) {
        await client.query('ROLLBACK');
        if (e.code === '23503') throw new ApiError(409, 'This lead has invoices or projects, which must be kept for your books. Mark it Lost instead.');
        throw e;
    } finally { client.release(); }
};

/** The first-touch letter as PDF. Needs the recipient's postal address; leads found without one cannot be written to yet. */
export const letterPdf = async (req: Request, res: Response) => {
    const lead = await svc.getLead(id(req));
    const c = lead.company;
    if (!c.street || !c.postal_code || !c.city) throw new ApiError(422, 'Add street, postcode and city to this lead before writing to it');
    const seller = await getCompany();
    const buf = await renderLetter({ seller, recipient: { name: c.name, street: c.street, postal_code: c.postal_code, city: c.city }, industry: c.industry, date: new Date().toISOString() });
    res.type('application/pdf').set('Content-Disposition', 'inline; filename="brief.pdf"').send(buf);
};

/** Records that the letter went out: moves the lead to Contacted and plans the follow-up two weeks later. */
export const letterPosted = async (req: Request, res: Response) => {
    const lead = await svc.getLead(id(req));
    await svc.moveLead(lead.id, { stage: 'contacted', position: 0 }, req.user!.id);
    const due = new Date(Date.now() + 14 * 86400000).toISOString();
    await repo.createTask({ title: `Follow up on the letter to ${lead.company.name}`, leadId: lead.id, dueAt: due, priority: 'normal' });
    await audit(pool, req.user!.id, 'letter_posted', 'lead', lead.id, {});
    res.status(204).end();
};

export const timeline = async (req: Request, res: Response) => {
    await svc.getLead(id(req)); // 404 for an unknown lead
    res.json(await repo.leadTimeline(id(req)));
};

export const snoozeTask = async (req: Request, res: Response) => {
    const t = await repo.snoozeTask(id(req), z.object({ days: z.number().int().min(1).max(90) }).strict().parse(req.body).days);
    if (!t) throw new ApiError(404, 'Open task not found');
    res.json(t);
};

import * as csv from '../services/csv.service.ts';
export const exportLeads = async (_req: Request, res: Response) => {
    res.type('text/csv; charset=utf-8').set('Content-Disposition', 'attachment; filename="leads.csv"').send('\uFEFF' + await csv.exportCsv());
};
export const importCsvLeads = async (req: Request, res: Response) => void res.json(await csv.importCsv(req.body, req.user!.id));

export const deleteTask = async (req: Request, res: Response) => {
    if (!await repo.deleteTask(id(req))) throw new ApiError(404, 'Task not found');
    await audit(pool, req.user!.id, 'delete', 'task', id(req), {});
    res.status(204).end();
};
