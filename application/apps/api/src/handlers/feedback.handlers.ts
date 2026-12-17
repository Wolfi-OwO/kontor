import type { Request, Response } from 'express';
import { z } from 'zod';
import { config } from '../config/index.ts';
import { pool } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';

const input = z.object({
    wouldUse: z.boolean(),
    reason: z.string().trim().min(5).max(1000),
    // Only the route the visitor was on, never a full URL with query strings.
    page: z.string().max(80).regex(/^\/[a-z0-9/_-]*$/i).optional(),
}).strict();

/** Public on purpose: testers have no account. Stores nothing that identifies the sender. */
export async function submit(req: Request, res: Response) {
    const i = input.parse(req.body);
    await pool.query('INSERT INTO feedback (would_use, reason, page, is_demo) VALUES ($1, $2, $3, $4)', [i.wouldUse, i.reason, i.page ?? null, config.demoMode]);
    res.status(201).json({ ok: true });
}

/** Owner only: a read-only demo viewer must not read what other testers wrote. */
export async function list(req: Request, res: Response) {
    if (req.user!.role !== 'owner') throw new ApiError(403, 'Owner only');
    const { rows } = await pool.query('SELECT id, created_at, would_use, reason, page, is_demo FROM feedback ORDER BY created_at DESC LIMIT 500');
    res.json(rows);
}
