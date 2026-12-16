import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export type ProviderId = 'google' | 'microsoft' | 'github';
export const PROVIDER_IDS: ProviderId[] = ['google', 'microsoft', 'github'];
type Fetcher = typeof fetch;

export interface Identity { subject: string; email: string | null; emailVerified: boolean }
export interface ClientConfig { id: string; secret: string }

interface Provider {
    authUrl: string; tokenUrl: string; scope: string; pkce: boolean;
    identity(accessToken: string, f: Fetcher): Promise<Identity>;
}

const json = async (r: Response, what: string) => {
    if (!r.ok) throw new Error(`${what} answered HTTP ${r.status}`);
    return (await r.json()) as Record<string, unknown>;
};

const PROVIDERS: Record<ProviderId, Provider> = {
    google: {
        authUrl: 'https://accounts.google.com/o/oauth2/v2/auth', tokenUrl: 'https://oauth2.googleapis.com/token', scope: 'openid email', pkce: true,
        async identity(token, f) {
            const u = await json(await f('https://openidconnect.googleapis.com/v1/userinfo', { headers: { authorization: `Bearer ${token}` } }), 'Google userinfo');
            return { subject: String(u.sub ?? ''), email: typeof u.email === 'string' ? u.email : null, emailVerified: u.email_verified === true };
        },
    },
    // The "consumers" endpoint only signs in personal Microsoft accounts, whose addresses Microsoft itself verified;
    // an organisation tenant can put any address into its own directory, so those are refused by design.
    microsoft: {
        authUrl: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/authorize', tokenUrl: 'https://login.microsoftonline.com/consumers/oauth2/v2.0/token', scope: 'openid email profile', pkce: true,
        async identity(token, f) {
            const u = await json(await f('https://graph.microsoft.com/oidc/userinfo', { headers: { authorization: `Bearer ${token}` } }), 'Microsoft userinfo');
            const email = typeof u.email === 'string' ? u.email : null;
            return { subject: String(u.sub ?? ''), email, emailVerified: email !== null };
        },
    },
    github: {
        authUrl: 'https://github.com/login/oauth/authorize', tokenUrl: 'https://github.com/login/oauth/access_token', scope: 'read:user user:email', pkce: false,
        async identity(token, f) {
            const h = { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'woofi-business-os' };
            const u = await json(await f('https://api.github.com/user', { headers: h }), 'GitHub user');
            const res = await f('https://api.github.com/user/emails', { headers: h });
            const list = (res.ok ? await res.json() : []) as { email: string; primary: boolean; verified: boolean }[];
            const primary = Array.isArray(list) ? list.find((e) => e.primary && e.verified) : undefined;
            return { subject: String(u.id ?? ''), email: primary?.email ?? null, emailVerified: !!primary };
        },
    },
};

export function enabledProviders(oauth: Record<ProviderId, ClientConfig>): ProviderId[] {
    return PROVIDER_IDS.filter((p) => oauth[p].id && oauth[p].secret);
}

export const redirectUri = (publicUrl: string, id: ProviderId) => `${publicUrl}/api/auth/oauth/${id}/callback`;

/** Returns the address to send the browser to and the value of the short-lived cookie that holds state and verifier. */
export function startAuthorization(id: ProviderId, client: ClientConfig, publicUrl: string) {
    const p = PROVIDERS[id];
    const state = randomBytes(24).toString('base64url');
    const verifier = randomBytes(48).toString('base64url');
    const q = new URLSearchParams({ client_id: client.id, redirect_uri: redirectUri(publicUrl, id), response_type: 'code', scope: p.scope, state });
    if (p.pkce) { q.set('code_challenge', createHash('sha256').update(verifier).digest('base64url')); q.set('code_challenge_method', 'S256'); }
    if (id === 'google') q.set('prompt', 'select_account');
    return { url: `${p.authUrl}?${q}`, cookie: JSON.stringify({ id, state, verifier }) };
}

const same = (a: string, b: string) => a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));

/** Checks state, swaps the code for a token and reads who signed in. Throws on anything unexpected. */
export async function completeAuthorization(
    id: ProviderId, client: ClientConfig, publicUrl: string,
    query: { code?: unknown; state?: unknown }, cookie: string | undefined, f: Fetcher = fetch,
): Promise<Identity> {
    let saved: { id?: string; state?: string; verifier?: string };
    try { saved = JSON.parse(cookie ?? ''); } catch { throw new Error('missing login state'); }
    if (saved.id !== id || typeof saved.state !== 'string' || typeof query.state !== 'string' || !same(saved.state, query.state)) throw new Error('state mismatch');
    if (typeof query.code !== 'string' || !query.code) throw new Error('no code');
    const p = PROVIDERS[id];
    const body = new URLSearchParams({ client_id: client.id, client_secret: client.secret, code: query.code, redirect_uri: redirectUri(publicUrl, id), grant_type: 'authorization_code' });
    if (p.pkce) body.set('code_verifier', saved.verifier ?? '');
    const tok = await json(await f(p.tokenUrl, { method: 'POST', body, headers: { accept: 'application/json' }, signal: AbortSignal.timeout(15_000) }), 'token endpoint');
    if (typeof tok.access_token !== 'string') throw new Error('no access token');
    const who = await p.identity(tok.access_token, f);
    if (!who.subject) throw new Error('no subject');
    return who;
}

export type Decision = { ok: true; bind: boolean } | { ok: false; reason: string };

/** A known identity signs in; an unknown one may bind only with a verified address on the allowlist. */
export function decide(known: boolean, who: Identity, allowed: string[]): Decision {
    if (known) return { ok: true, bind: false };
    if (!who.emailVerified || !who.email) return { ok: false, reason: 'no verified email' };
    if (!allowed.includes(who.email.toLowerCase())) return { ok: false, reason: 'email not allowed' };
    return { ok: true, bind: true };
}
