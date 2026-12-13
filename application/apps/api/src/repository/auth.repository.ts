import { createHash, randomBytes } from 'node:crypto';
import { config } from '../config/index.ts';
import { pool } from '../database/connection.ts';

const hash = (token: string) => createHash('sha256').update(token).digest('hex');

export async function findUserByEmail(email: string) {
    const r = await pool.query<{ id: string; email: string; password_hash: string; role: string }>(
        'SELECT id, email, password_hash, role FROM users WHERE lower(email) = lower($1)', [email]);
    return r.rows[0];
}

export async function createUser(email: string, passwordHash: string) {
    const r = await pool.query<{ id: string }>(
        "INSERT INTO users (email, password_hash) VALUES ($1,$2) RETURNING id", [email, passwordHash]);
    return r.rows[0]!.id;
}

export async function userCount(): Promise<number> {
    return Number((await pool.query('SELECT count(*) FROM users')).rows[0].count);
}

/** The cookie holds a random token; only its hash is stored, so a database leak cannot be replayed. */
export async function createSession(userId: string) {
    const token = randomBytes(32).toString('base64url');
    const csrf = randomBytes(24).toString('base64url');
    await pool.query(
        "INSERT INTO sessions (id, user_id, csrf_token, expires_at) VALUES ($1,$2,$3, now() + make_interval(days => $4))",
        [hash(token), userId, csrf, config.sessionDays]);
    return { token, csrf };
}

export async function findSession(token: string) {
    const r = await pool.query<{ user_id: string; csrf_token: string; email: string; role: string }>(
        `SELECT s.user_id, s.csrf_token, u.email, u.role FROM sessions s JOIN users u ON u.id = s.user_id
         WHERE s.id = $1 AND s.expires_at > now()`, [hash(token)]);
    return r.rows[0];
}

export async function deleteSession(token: string) {
    await pool.query('DELETE FROM sessions WHERE id = $1', [hash(token)]);
}
