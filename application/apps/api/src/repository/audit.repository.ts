import type { Queryable } from '../lib/types.ts';

/** Every consequential action goes through here; the table is append-only in the database. */
export async function audit(db: Queryable, actor: string, action: string, entity: string, entityId?: string, detail: object = {}) {
    await db.query('INSERT INTO audit_log (actor, action, entity, entity_id, detail) VALUES ($1,$2,$3,$4,$5)', [
        actor, action, entity, entityId ?? null, JSON.stringify(detail),
    ]);
}

export interface AuditFilter { entity?: string; notEntity?: string; q?: string; before?: number; limit: number }

/** Newest first, keyset-paged on the id so a long log stays cheap. */
export async function listAudit(db: Queryable, f: AuditFilter) {
    const where: string[] = [];
    const v: unknown[] = [];
    if (f.entity) { v.push(f.entity); where.push(`a.entity = $${v.length}`); }
    if (f.notEntity) { v.push(f.notEntity); where.push(`a.entity <> $${v.length}`); }
    if (f.q) { v.push(`%${f.q}%`); where.push(`(a.action ILIKE $${v.length} OR a.entity_id ILIKE $${v.length} OR a.detail::text ILIKE $${v.length})`); }
    if (f.before) { v.push(f.before); where.push(`a.id < $${v.length}`); }
    v.push(f.limit);
    const rows = (await db.query(`SELECT a.id, a.at, a.actor, COALESCE(u.email, a.actor) AS actor_label, a.action, a.entity, a.entity_id, a.detail
                                    FROM audit_log a LEFT JOIN users u ON u.id::text = a.actor
                                   ${where.length ? 'WHERE ' + where.join(' AND ') : ''} ORDER BY a.id DESC LIMIT $${v.length}`, v)).rows;
    const entities = (await db.query('SELECT entity, count(*)::int AS n FROM audit_log GROUP BY entity ORDER BY n DESC')).rows;
    return { rows, entities };
}
