import { z } from 'zod';
import { pool } from '../database/connection.ts';
import { listAudit } from '../repository/audit.repository.ts';

const Query = z.object({ entity: z.string().max(40).optional(), notEntity: z.string().max(40).optional(), q: z.string().max(80).optional(), before: z.coerce.number().int().optional(), limit: z.coerce.number().int().min(1).max(200).default(50) });

export const list = (raw: unknown) => listAudit(pool, Query.parse(raw));
