import { createHash, randomBytes } from 'node:crypto';
import { pool } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import { audit } from '../repository/audit.repository.ts';

/** Drafts are still being written; everything from approval on may be shown to the customer. */
const SHAREABLE = ['approved', 'sent', 'accepted'];
export const TOKEN = /^[A-Za-z0-9_-]{43}$/;
const hash = (t: string) => createHash('sha256').update(t).digest('hex');

/** Creates (or replaces) the link. The token is returned once and cannot be read back later. */
export async function createLink(proposalId: string, actor: string) {
    const token = randomBytes(32).toString('base64url');
    const r = await pool.query(
        `UPDATE proposals SET share_token_hash = $2, share_created_at = now() WHERE id = $1 AND status = ANY($3) RETURNING id`,
        [proposalId, hash(token), SHAREABLE],
    );
    if (!r.rowCount) {
        const exists = (await pool.query('SELECT 1 FROM proposals WHERE id = $1', [proposalId])).rowCount;
        throw new ApiError(exists ? 409 : 404, exists ? 'Approve the proposal before sharing it.' : 'Proposal not found');
    }
    await audit(pool, actor, 'share', 'proposal', proposalId, {});
    return token;
}

export async function revokeLink(proposalId: string, actor: string) {
    const r = await pool.query('UPDATE proposals SET share_token_hash = NULL, share_created_at = NULL WHERE id = $1 RETURNING id', [proposalId]);
    if (!r.rowCount) throw new ApiError(404, 'Proposal not found');
    await audit(pool, actor, 'unshare', 'proposal', proposalId, {});
}

/** Everything a customer may see, and nothing else: no lead record, findings, scores, notes or internal ids. */
export async function findShared(token: string) {
    if (!TOKEN.test(token)) return null;
    const r = (await pool.query(
        `SELECT p.title, p.status, p.language, p.valid_until, p.created_at, p.body, c.name AS company_name
           FROM proposals p JOIN leads l ON l.id = p.lead_id JOIN companies c ON c.id = l.company_id
          WHERE p.share_token_hash = $1 AND p.status = ANY($2)`, [hash(token), SHAREABLE])).rows[0];
    if (!r) return null;
    const s = (await pool.query('SELECT * FROM company_settings')).rows[0];
    return { proposal: r, seller: s, vat_regime: s.vat_regime as string, vat_rate_bp: s.default_vat_rate_bp as number };
}
