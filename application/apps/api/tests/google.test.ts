import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { config } from '../src/config/index.ts';
import { disconnectDatabase, pool } from '../src/database/connection.ts';
import { decrypt, encrypt } from '../src/lib/crypto.ts';
import * as g from '../src/lib/google.ts';
import * as mail from '../src/services/mail.service.ts';
import * as market from '../src/services/marketing.service.ts';
import { resetDatabase } from './helpers.ts';

// config is a plain object at runtime, so a test can set the keys without touching the environment.
const mutable = config as unknown as Record<string, string>;
beforeAll(async () => {
    mutable.encryptionKey = 'a'.repeat(64); mutable.googleClientId = 'cid'; mutable.googleClientSecret = 'sec'; mutable.googleAdsDeveloperToken = 'dev';
    await resetDatabase();
});
afterAll(disconnectDatabase);

/** A fake Google: token endpoint plus whatever the test routes by URL. Records every call. */
function fakeGoogle(routes: Record<string, unknown> = {}) {
    const calls: { url: string; body?: string; auth?: string }[] = [];
    const f = (async (url: string, init?: RequestInit) => {
        const headers = (init?.headers ?? {}) as Record<string, string>;
        calls.push({ url, body: typeof init?.body === 'string' ? init.body : init?.body?.toString(), auth: headers.authorization });
        if (url.includes('oauth2.googleapis.com/token')) return new Response(JSON.stringify({ access_token: 'AT', refresh_token: 'RT', expires_in: 3600, scope: 'a b' }), { status: 200 });
        const hit = Object.entries(routes).find(([k]) => url.includes(k));
        return hit ? new Response(JSON.stringify(hit[1]), { status: 200 }) : new Response(JSON.stringify({ error: { message: 'no route' } }), { status: 404 });
    }) as unknown as typeof fetch;
    return { f, calls };
}

describe('token storage', () => {
    it('round-trips, and refuses a tampered blob', () => {
        const blob = encrypt('refresh-token');
        expect(blob.toString('utf8')).not.toContain('refresh-token');
        expect(decrypt(blob)).toBe('refresh-token');
        blob.writeUInt8(blob.readUInt8(blob.length - 1) ^ 1, blob.length - 1);
        expect(() => decrypt(blob)).toThrow();
    });
    it('builds an auth URL with offline access and a state that works exactly once', () => {
        const u = new URL(g.authUrl());
        expect(u.searchParams.get('access_type')).toBe('offline');
        expect(u.searchParams.get('redirect_uri')).toBe(`${config.publicUrl}/api/google/callback`);
        const s = u.searchParams.get('state')!;
        expect(g.consumeState(s)).toBe(true);
        expect(g.consumeState(s)).toBe(false);
        expect(g.consumeState('forged')).toBe(false);
    });
    it('stores the refresh token encrypted after connect and uses it for access tokens', async () => {
        const { f } = fakeGoogle();
        await g.connect('code', f);
        const row = (await pool.query("SELECT status, token_encrypted FROM integrations WHERE provider='google'")).rows[0];
        expect(row.status).toBe('connected');
        expect(decrypt(row.token_encrypted)).toBe('RT');
        expect(await g.accessToken(f)).toBe('AT');
    });
});

describe('marketing data', () => {
    it('maps GA4 and Search Console responses', async () => {
        const { f } = fakeGoogle({
            'analyticsdata.googleapis.com': { rows: [{ dimensionValues: [{ value: '20261201' }], metricValues: [{ value: '10' }, { value: '7' }, { value: '2' }] }] },
            'searchAnalytics/query': { rows: [{ keys: ['2026-12-01'], clicks: 4, impressions: 100, ctr: 0.04, position: 8 }] },
        });
        const a = await market.ga4('123', f);
        expect(a.totals).toEqual({ sessions: 10, users: 7, keyEvents: 2 });
        const s = await market.searchConsole('sc-domain:woofi.example', f);
        expect(s.totals).toMatchObject({ clicks: 4, impressions: 100, ctr: 0.04 });
    });
    it('turns Ads micros into euros and a cost per conversion', async () => {
        const { f, calls } = fakeGoogle({ googleAds: [{ results: [{ campaign: { name: 'Web', status: 'ENABLED' }, metrics: { impressions: '1000', clicks: '50', costMicros: '25000000', conversions: 5 } }] }] });
        const a = await market.ads('123-456-7890', f);
        expect(a.campaigns[0]).toMatchObject({ cost: 25, cpc: 0.5, cpa: 5 });
        expect(calls.some((c) => c.url.includes('/customers/1234567890/'))).toBe(true);
    });
});

describe('outreach gate and approved send', () => {
    const company = { legal_name: 'Woofi e.U.', street: 'Gasse 1', email: 'office@woofi.example' };
    const ok = { to_email: 'chef@gasthof.example', body: 'Hallo\n\nKeine Nachrichten mehr? Abmelden.', status: 'approved' };

    it('lists every reason at once', () => {
        const r = mail.outreachGate({ to_email: 'nope', body: 'Hi', status: 'draft' }, { lawful_basis: 'none' }, true, { legal_name: null, street: null, email: null });
        expect(r).toHaveLength(6);
        expect(mail.outreachGate(ok, { lawful_basis: 'consent' }, false, company)).toEqual([]);
        expect(mail.outreachGate(ok, { lawful_basis: 'postal_or_phone_only' }, false, company)[0]).toContain('Cold email');
    });
    it('appends the opt-out line to a draft that lacks one', async () => {
        const d = await mail.createDraft({ to: 'A@B.example', subject: 'Hallo', body: 'Ein Angebot' }, 'tester');
        expect(d.body).toContain('Abmelden');
        expect(d.to_email).toBe('a@b.example');
    });
    it('blocks a send to a lead without a lawful basis and never calls Gmail', async () => {
        await pool.query("UPDATE company_settings SET legal_name='Woofi e.U.', street='Gasse 1', email='office@woofi.example'");
        const c = (await pool.query("INSERT INTO companies (name) VALUES ('Gasthof') RETURNING id")).rows[0].id;
        const lead = (await pool.query("INSERT INTO leads (company_id, source) VALUES ($1,'manual') RETURNING id", [c])).rows[0].id;
        const d = await mail.createDraft({ leadId: lead, to: 'chef@gasthof.example', subject: 'Webseite', body: 'Hallo' }, 'tester');
        await mail.approve(d.id, 'tester');
        const { f, calls } = fakeGoogle();
        await expect(mail.send(d.id, { confirm: true }, 'tester', f)).rejects.toThrow('No lawful basis');
        expect(calls.some((x) => x.url.includes('messages/send'))).toBe(false);
        expect((await pool.query('SELECT status FROM email_drafts WHERE id=$1', [d.id])).rows[0].status).toBe('blocked');
    });
    it('needs the confirm flag, then sends exactly once when the gate is clean', async () => {
        const lead = (await pool.query("UPDATE leads SET lawful_basis='consent' RETURNING id")).rows[0].id;
        const d = await mail.createDraft({ leadId: lead, to: 'neu@gasthof.example', subject: 'Webseite', body: 'Hallo' }, 'tester');
        await mail.approve(d.id, 'tester');
        const { f, calls } = fakeGoogle({ 'messages/send': { id: 'm1' } });
        await expect(mail.send(d.id, {}, 'tester', f)).rejects.toThrow('explicit confirmation');
        await mail.send(d.id, { confirm: true }, 'tester', f);
        const sent = calls.filter((x) => x.url.includes('messages/send'));
        expect(sent).toHaveLength(1);
        expect(sent[0]!.auth).toBe('Bearer AT');
        expect(Buffer.from(JSON.parse(sent[0]!.body!).raw, 'base64url').toString()).toContain('To: neu@gasthof.example');
        await expect(mail.send(d.id, { confirm: true }, 'tester', f)).rejects.toThrow('Already sent');
        expect((await pool.query("SELECT count(*)::int AS n FROM audit_log WHERE action='mail.send'")).rows[0].n).toBe(1);
    });
    it('refuses an address on the suppression list even when approved', async () => {
        await mail.suppress({ email: 'Stop@Gasthof.example' }, 'tester');
        const lead = (await pool.query('SELECT id FROM leads LIMIT 1')).rows[0].id;
        const d = await mail.createDraft({ leadId: lead, to: 'stop@gasthof.example', subject: 'x', body: 'y' }, 'tester');
        await mail.approve(d.id, 'tester');
        await expect(mail.send(d.id, { confirm: true }, 'tester', fakeGoogle().f)).rejects.toThrow('suppression list');
    });
});
