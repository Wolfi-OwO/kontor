import { describe, expect, it } from 'vitest';
import { completeAuthorization, decide, enabledProviders, redirectUri, startAuthorization } from '../../src/services/oauth.service.ts';

const client = { id: 'cid', secret: 'sec' };
const PUBLIC = 'https://os.example.test';

/** A fetch that answers the token endpoint and the provider's identity endpoints from a table. */
const fakeFetch = (routes: Record<string, unknown>, seen: { url: string; body?: string }[] = []) =>
    (async (input: RequestInfo | URL, init?: RequestInit) => {
        const url = String(input);
        seen.push({ url, body: init?.body ? String(init.body) : undefined });
        const hit = Object.entries(routes).find(([k]) => url.startsWith(k));
        if (!hit) return new Response('no route', { status: 404 });
        return new Response(JSON.stringify(hit[1]), { status: 200, headers: { 'content-type': 'application/json' } });
    }) as typeof fetch;

describe('start of the authorization', () => {
    it('sends state and a PKCE challenge for Google and Microsoft, and no challenge for GitHub', () => {
        const g = startAuthorization('google', client, PUBLIC);
        const u = new URL(g.url);
        expect(u.origin + u.pathname).toBe('https://accounts.google.com/o/oauth2/v2/auth');
        expect(u.searchParams.get('redirect_uri')).toBe(`${PUBLIC}/api/auth/oauth/google/callback`);
        expect(u.searchParams.get('code_challenge_method')).toBe('S256');
        expect(u.searchParams.get('state')).toBe(JSON.parse(g.cookie).state);
        expect(new URL(startAuthorization('microsoft', client, PUBLIC).url).pathname).toContain('/consumers/');
        expect(new URL(startAuthorization('github', client, PUBLIC).url).searchParams.has('code_challenge')).toBe(false);
    });
    it('lists only providers that have both an id and a secret', () => {
        const none = { id: '', secret: '' };
        expect(enabledProviders({ google: client, microsoft: { id: 'x', secret: '' }, github: none })).toEqual(['google']);
    });
});

describe('completing the authorization', () => {
    const start = (id: 'google' | 'microsoft' | 'github') => { const s = startAuthorization(id, client, PUBLIC); return { cookie: s.cookie, state: JSON.parse(s.cookie).state as string }; };

    it('reads a verified Google identity and sends the PKCE verifier', async () => {
        const seen: { url: string; body?: string }[] = [];
        const f = fakeFetch({ 'https://oauth2.googleapis.com/token': { access_token: 't' }, 'https://openidconnect.googleapis.com/': { sub: '123', email: 'Me@Example.com', email_verified: true } }, seen);
        const s = start('google');
        const who = await completeAuthorization('google', client, PUBLIC, { code: 'abc', state: s.state }, s.cookie, f);
        expect(who).toEqual({ subject: '123', email: 'Me@Example.com', emailVerified: true });
        const body = new URLSearchParams(seen[0]!.body);
        expect(body.get('code_verifier')).toBe(JSON.parse(s.cookie).verifier);
        expect(body.get('redirect_uri')).toBe(redirectUri(PUBLIC, 'google'));
    });
    it('treats a Microsoft personal account address as verified and a missing one as unverified', async () => {
        const s = start('microsoft');
        const ok = await completeAuthorization('microsoft', client, PUBLIC, { code: 'c', state: s.state }, s.cookie,
            fakeFetch({ 'https://login.microsoftonline.com/': { access_token: 't' }, 'https://graph.microsoft.com/': { sub: 'm1', email: 'a@outlook.test' } }));
        expect(ok.emailVerified).toBe(true);
        const none = await completeAuthorization('microsoft', client, PUBLIC, { code: 'c', state: s.state }, s.cookie,
            fakeFetch({ 'https://login.microsoftonline.com/': { access_token: 't' }, 'https://graph.microsoft.com/': { sub: 'm2' } }));
        expect(none.emailVerified).toBe(false);
    });
    it('uses only the primary verified GitHub address', async () => {
        const s = start('github');
        const f = fakeFetch({
            'https://github.com/login/oauth/access_token': { access_token: 't' }, 'https://api.github.com/user/emails': [
                { email: 'other@x.test', primary: false, verified: true }, { email: 'main@x.test', primary: true, verified: true }, { email: 'bad@x.test', primary: false, verified: false }],
            'https://api.github.com/user': { id: 42 },
        });
        expect(await completeAuthorization('github', client, PUBLIC, { code: 'c', state: s.state }, s.cookie, f)).toEqual({ subject: '42', email: 'main@x.test', emailVerified: true });
    });
    it('refuses a wrong state, a missing cookie, a cookie for another provider and a missing code', async () => {
        const s = start('google');
        const f = fakeFetch({});
        await expect(completeAuthorization('google', client, PUBLIC, { code: 'c', state: 'forged' }, s.cookie, f)).rejects.toThrow('state mismatch');
        await expect(completeAuthorization('google', client, PUBLIC, { code: 'c', state: s.state }, undefined, f)).rejects.toThrow('missing login state');
        await expect(completeAuthorization('github', client, PUBLIC, { code: 'c', state: s.state }, s.cookie, f)).rejects.toThrow('state mismatch');
        await expect(completeAuthorization('google', client, PUBLIC, { state: s.state }, s.cookie, f)).rejects.toThrow('no code');
    });
});

describe('who may sign in', () => {
    const who = (email: string | null, verified: boolean) => ({ subject: 's', email, emailVerified: verified });
    it('lets a known identity in regardless of its current address', () => {
        expect(decide(true, who('changed@x.test', true), [])).toEqual({ ok: true, bind: false });
    });
    it('binds an unknown identity only with a verified address on the list, ignoring case', () => {
        expect(decide(false, who('Me@X.test', true), ['me@x.test'])).toEqual({ ok: true, bind: true });
        expect(decide(false, who('me@x.test', false), ['me@x.test'])).toEqual({ ok: false, reason: 'no verified email' });
        expect(decide(false, who('else@x.test', true), ['me@x.test'])).toEqual({ ok: false, reason: 'email not allowed' });
        expect(decide(false, who(null, true), ['me@x.test'])).toEqual({ ok: false, reason: 'no verified email' });
    });
    it('denies everyone while the allowlist is empty', () => {
        expect(decide(false, who('me@x.test', true), []).ok).toBe(false);
    });
});
