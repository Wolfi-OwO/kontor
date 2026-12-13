import type { Queryable } from '../lib/types.ts';

/** Every consequential action goes through here; the table is append-only in the database. */
export async function audit(db: Queryable, actor: string, action: string, entity: string, entityId?: string, detail: object = {}) {
    await db.query('INSERT INTO audit_log (actor, action, entity, entity_id, detail) VALUES ($1,$2,$3,$4,$5)', [
        actor, action, entity, entityId ?? null, JSON.stringify(detail),
    ]);
}
