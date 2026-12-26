import type { Request, Response } from 'express';
import * as dashboard from '../services/dashboard.service.ts';
import * as settings from '../services/settings.service.ts';
import { audit } from '../repository/audit.repository.ts';
import { ApiError } from '../lib/types.ts';
import { pool } from '../database/connection.ts';

export async function getDashboard(_req: Request, res: Response) {
    res.json(await dashboard.overview());
}
export async function getSettings(_req: Request, res: Response) {
    res.json(await settings.getSettings());
}
export async function putSettings(req: Request, res: Response) {
    const result = await settings.saveSettings(req.body);
    await audit(pool, req.user!.id, 'update', 'company_settings', undefined, { fields: Object.keys(req.body) });
    res.json(result);
}

/** Owner only: one JSON file with all business data, for backups and for leaving. */
export async function exportData(req: Request, res: Response) {
    if (req.user!.role !== 'owner') throw new ApiError(403, 'Owner only');
    res.set('Content-Disposition', `attachment; filename="kontor-export-${new Date().toISOString().slice(0, 10)}.json"`).json(await settings.exportAll());
}
