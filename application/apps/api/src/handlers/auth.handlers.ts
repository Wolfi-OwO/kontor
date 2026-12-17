import type { Request, Response } from 'express';
import { z } from 'zod';
import { COOKIE } from '../middlewares/auth.ts';
import { config } from '../config/index.ts';
import { verifyPassword, hashPassword } from '../lib/password.ts';
import * as repo from '../repository/auth.repository.ts';
import { audit } from '../repository/audit.repository.ts';
import { pool } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import * as oauth from '../services/oauth.service.ts';

const login = z.object({ email: z.email(), password: z.string().min(1).max(200) });
// Hash of a throwaway string so an unknown email costs the same time as a wrong password.
const DUMMY = await hashPassword('not-a-real-password');

export async function signIn(req: Request, res: Response) {
    if (config.demoMode) throw new ApiError(404, 'Sign-in with a password is off on the demo');
    const { email, password } = login.parse(req.body);
    const user = await repo.findUserByEmail(email);
    const ok = await verifyPassword(password, user?.password_hash ?? DUMMY);
    if (!user || !ok) {
        await audit(pool, 'anonymous', 'login_failed', 'user', undefined, { email });
        throw new ApiError(401, 'Wrong email or password');
    }
    const { token, csrf } = await repo.createSession(user.id);
    res.cookie(COOKIE, token, {
        httpOnly: true, secure: config.isProduction, sameSite: 'lax', maxAge: config.sessionDays * 86_400_000, path: '/',
    });
    await audit(pool, user.id, 'login', 'user', user.id);
    res.json({ email: user.email, role: user.role, csrf });
}

export async function signOut(req: Request, res: Response) {
    const token = req.cookies?.[COOKIE];
    if (token) await repo.deleteSession(token);
    res.clearCookie(COOKIE, { path: '/' });
    res.status(204).end();
}

export async function me(req: Request, res: Response) {
    const a = await repo.latestAvatar(req.user!.id);
    // avatar is a cache-busting version number, null when no provider has sent a picture yet.
    res.json({ email: req.user!.email, role: req.user!.role, csrf: req.user!.csrf, avatar: a ? a.savedAt.getTime() : null, avatarProvider: a?.provider ?? null });
}

export async function avatar(req: Request, res: Response) {
    const a = await repo.latestAvatar(req.user!.id);
    if (!a) throw new ApiError(404, 'No picture');
    // nosniff and a locked-down CSP keep a stored image from ever being treated as a page.
    res.set({ 'content-type': a.type, 'cache-control': 'private, max-age=86400', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; sandbox" });
    res.send(a.data);
}

// ---- Sign in with Google, Microsoft or GitHub -------------------------------------------------------------------
const OAUTH_COOKIE = 'bos_oauth';
const providerOf = (req: Request): oauth.ProviderId => {
    const id = req.params.provider as oauth.ProviderId;
    if (!oauth.PROVIDER_IDS.includes(id) || !oauth.enabledProviders(config.oauth).includes(id)) throw new ApiError(404, 'Unknown sign-in provider');
    return id;
};

export function providers(_req: Request, res: Response) {
    res.json({ providers: config.demoMode ? [] : oauth.enabledProviders(config.oauth), demo: config.demoMode, demoUrl: config.demoMode ? '' : config.demoUrl });
}

/** Demo instance only: signs the visitor in as the fictional read-only viewer. The viewer role is refused by requireAuth on every write, which also keeps the demo from fetching websites or querying map servers. */
export async function demoStart(_req: Request, res: Response) {
    if (!config.demoMode) throw new ApiError(404, 'Not found');
    const user = await repo.findUserByEmail('demo@woofi.test');
    if (!user || user.role !== 'viewer') throw new ApiError(503, 'The demo is not set up');
    const { token, csrf } = await repo.createSession(user.id);
    res.cookie(COOKIE, token, { httpOnly: true, secure: config.isProduction, sameSite: 'lax', maxAge: 2 * 3_600_000, path: '/' });
    res.json({ email: user.email, role: user.role, csrf });
}

export function oauthStart(req: Request, res: Response) {
    const id = providerOf(req);
    const { url, cookie } = oauth.startAuthorization(id, config.oauth[id], config.publicUrl);
    // Lax so the cookie comes back with the redirect from the provider; short-lived and unreadable by scripts.
    res.cookie(OAUTH_COOKIE, cookie, { httpOnly: true, secure: config.isProduction, sameSite: 'lax', maxAge: 10 * 60_000, path: '/api/auth/oauth' });
    res.redirect(url);
}

export async function oauthCallback(req: Request, res: Response) {
    const id = providerOf(req);
    const cookie = req.cookies?.[OAUTH_COOKIE] as string | undefined;
    res.clearCookie(OAUTH_COOKIE, { path: '/api/auth/oauth' });
    const deny = async (reason: string, who?: oauth.Identity) => {
        await audit(pool, 'anonymous', 'oauth_denied', 'user', undefined, { provider: id, reason, email: who?.email ?? null });
        res.redirect('/?login_error=oauth');
    };
    let who: oauth.Identity;
    try {
        who = await oauth.completeAuthorization(id, config.oauth[id], config.publicUrl, { code: req.query.code, state: req.query.state }, cookie);
    } catch (e) { return deny((e as Error).message); }

    const knownUser = await repo.findOAuthUser(id, who.subject);
    const decision = oauth.decide(!!knownUser, who, config.oauthAllowedEmails);
    if (!decision.ok) return deny(decision.reason, who);
    const userId = knownUser ?? (await repo.ownerUserId());
    if (!userId) return deny('no owner account', who);
    if (decision.bind) await repo.bindOAuth(id, who.subject, who.email, userId);
    else await repo.touchOAuth(id, who.subject);
    if (who.avatar) await repo.saveAvatar(id, who.subject, who.avatar);

    const { token } = await repo.createSession(userId);
    res.cookie(COOKIE, token, { httpOnly: true, secure: config.isProduction, sameSite: 'lax', maxAge: config.sessionDays * 86_400_000, path: '/' });
    await audit(pool, userId, decision.bind ? 'oauth_bound' : 'login', 'user', userId, { provider: id });
    res.redirect('/');
}

/** Owner only: the demo viewer is one shared account, so listing or ending its sessions would affect other visitors. */
export async function sessions(req: Request, res: Response) {
    if (req.user!.role !== 'owner') throw new ApiError(403, 'Owner only');
    res.json(await repo.listSessions(req.user!.id, req.cookies[COOKIE]));
}

export async function revokeOthers(req: Request, res: Response) {
    if (req.user!.role !== 'owner') throw new ApiError(403, 'Owner only');
    const ended = await repo.deleteOtherSessions(req.user!.id, req.cookies[COOKIE]);
    await audit(pool, req.user!.id, 'sessions_revoked', 'user', req.user!.id, { ended });
    res.json({ ended });
}
