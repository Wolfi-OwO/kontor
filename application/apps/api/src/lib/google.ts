import { randomBytes } from 'node:crypto';
import { config } from '../config/index.ts';
import { pool } from '../database/connection.ts';
import { ApiError } from './types.ts';
import { decrypt, encrypt } from './crypto.ts';

const G = 'https://www.googleapis.com/auth/';
/** Read-only wherever possible; the mail scope allows drafts and sending, which only the approve-and-send path uses. */
export const SCOPES = [`${G}gmail.readonly`, `${G}gmail.compose`, `${G}webmasters.readonly`, `${G}analytics.readonly`, `${G}adwords`];
export type Fetcher = typeof fetch;

export const configured = () => !!(config.googleClientId && config.googleClientSecret && /^[0-9a-f]{64}$/i.test(config.encryptionKey));
export const redirectUri = () => `${config.publicUrl}/api/google/callback`;

/** One owner, one browser: states live in memory for ten minutes, which is enough to stop a forged callback. */
const states = new Map<string, number>();
export function authUrl(): string {
    if (!configured()) throw new ApiError(503, 'Google is not configured: set GOOGLE_OAUTH_CLIENT_ID, GOOGLE_OAUTH_CLIENT_SECRET and APP_ENCRYPTION_KEY');
    const state = randomBytes(16).toString('hex');
    states.set(state, Date.now() + 600_000);
    const q = new URLSearchParams({ client_id: config.googleClientId, redirect_uri: redirectUri(), response_type: 'code', scope: SCOPES.join(' '), access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state });
    return `https://accounts.google.com/o/oauth2/v2/auth?${q}`;
}
export function consumeState(s: string): boolean {
    const exp = states.get(s); states.delete(s);
    return !!exp && exp > Date.now();
}

interface TokenReply { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error_description?: string; error?: string }
async function tokenCall(body: Record<string, string>, f: Fetcher): Promise<TokenReply & { access_token: string }> {
    const r = await f('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
        body: new URLSearchParams({ client_id: config.googleClientId, client_secret: config.googleClientSecret, ...body }), signal: AbortSignal.timeout(15_000) });
    const j = (await r.json().catch(() => ({}))) as TokenReply;
    if (!r.ok || !j.access_token) throw new ApiError(502, `Google refused the token request: ${j.error_description ?? j.error ?? r.status}`);
    return j as TokenReply & { access_token: string };
}

let cache: { token: string; exp: number } | null = null;

/** Trades the one-time code for a refresh token and stores it encrypted. */
export async function connect(code: string, f: Fetcher = fetch) {
    const j = await tokenCall({ code, grant_type: 'authorization_code', redirect_uri: redirectUri() }, f);
    if (!j.refresh_token) throw new ApiError(502, 'Google returned no refresh token; remove the app from your Google account permissions and connect again');
    const scopes = (j.scope ?? '').split(' ').filter(Boolean);
    await pool.query(`INSERT INTO integrations (provider, status, token_encrypted, scopes, last_error, updated_at) VALUES ('google','connected',$1,$2,NULL,now())
        ON CONFLICT (provider) DO UPDATE SET status='connected', token_encrypted=$1, scopes=$2, last_error=NULL, updated_at=now()`, [encrypt(j.refresh_token), scopes]);
    cache = null;
    return scopes;
}

export async function disconnect() {
    await pool.query("UPDATE integrations SET status='disconnected', token_encrypted=NULL, scopes='{}', updated_at=now() WHERE provider='google'");
    cache = null;
}

export interface GoogleStatus { configured: boolean; connected: boolean; error: string | null; scopes: string[]; config: Record<string, string>; redirectUri: string; adsReady: boolean }
export async function status(): Promise<GoogleStatus> {
    const r = (await pool.query("SELECT status, scopes, config, last_error FROM integrations WHERE provider='google'")).rows[0];
    return { configured: configured(), connected: r?.status === 'connected', error: r?.status === 'error' ? r.last_error : null, scopes: r?.scopes ?? [], config: r?.config ?? {}, redirectUri: redirectUri(), adsReady: !!config.googleAdsDeveloperToken };
}
export async function saveConfig(c: Record<string, string>) {
    await pool.query(`INSERT INTO integrations (provider, config) VALUES ('google',$1) ON CONFLICT (provider) DO UPDATE SET config = $1, updated_at = now()`, [JSON.stringify(c)]);
}

/** A short-lived access token from the stored refresh token. A revoked grant flips the integration to error so the UI can say so. */
export async function accessToken(f: Fetcher = fetch): Promise<string> {
    if (cache && cache.exp > Date.now() + 60_000) return cache.token;
    const row = (await pool.query("SELECT token_encrypted FROM integrations WHERE provider='google' AND status='connected'")).rows[0];
    if (!row?.token_encrypted) throw new ApiError(409, 'Google is not connected');
    try {
        const j = await tokenCall({ grant_type: 'refresh_token', refresh_token: decrypt(row.token_encrypted) }, f);
        cache = { token: j.access_token, exp: Date.now() + (j.expires_in ?? 3600) * 1000 };
        return cache.token;
    } catch (e) {
        await pool.query("UPDATE integrations SET status='error', last_error=$1 WHERE provider='google'", [(e as Error).message]);
        throw e;
    }
}

/** Authenticated JSON call; an API error becomes a plain message, never a stack trace. */
export async function gfetch<T>(url: string, init: { method?: string; body?: unknown; headers?: Record<string, string> } = {}, f: Fetcher = fetch): Promise<T> {
    const r = await f(url, { method: init.method ?? 'GET', signal: AbortSignal.timeout(20_000),
        headers: { authorization: `Bearer ${await accessToken(f)}`, ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}), ...init.headers },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined });
    const text = await r.text();
    if (!r.ok) {
        let msg = `Google answered ${r.status}`;
        try { msg += `: ${(JSON.parse(text) as { error?: { message?: string } }).error?.message ?? ''}`; } catch { /* keep the status only */ }
        throw new ApiError(r.status === 403 || r.status === 401 ? 403 : 502, msg.trim());
    }
    return (text ? JSON.parse(text) : {}) as T;
}
