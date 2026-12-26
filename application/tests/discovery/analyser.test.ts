import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { analyseWebsite, inspectHtml, robotsAllows } from '../../src/services/website-analyser.ts';
import { isPrivateAddress, safeFetch, FetchRefused } from '../../src/lib/safe-fetch.ts';
import { scoreLead } from '../../src/services/scoring.ts';

const OLD = '<html><head></head><body><center><font>Willkommen</font></center><img src=a.jpg><img src=b.jpg><p>© 2012 Gasthof</p></body></html>';
const GOOD = '<!doctype html><html><head><title>Gasthof Alpenblick in Villach</title><meta name="viewport" content="width=device-width"><meta name="description" content="x"></head><body><h1>Hallo</h1><a href="tel:+43">Anrufen</a><a href="/t">Tisch reservieren</a><img src=a alt="Stube"></body></html>';

let server: http.Server, base = '';
beforeAll(async () => {
    server = http.createServer((req, res) => {
        if (req.url === '/robots.txt') return void res.end('User-agent: *\nDisallow: /private');
        if (req.url === '/redir') { res.writeHead(302, { location: 'http://127.0.0.1:1/' }); return void res.end(); }
        res.setHeader('content-type', 'text/html');
        res.end(req.url === '/old' ? OLD : GOOD);
    }).listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(() => void server.close());

describe('inspectHtml', () => {
    it('flags an outdated page, each with evidence', () => {
        const a = inspectHtml(OLD, 'http://alt.example/', 100, 200);
        const cats = a.findings.map((f) => f.category);
        expect(cats).toEqual(expect.arrayContaining(['security', 'mobile', 'seo', 'structure', 'accessibility', 'conversion', 'technical', 'freshness']));
        expect(a.findings.every((f) => Object.keys(f.evidence).length > 0)).toBe(true);
    });
    it('finds nothing major on a decent page', () => {
        const a = inspectHtml(GOOD, 'https://gut.example/', 200, 200);
        expect(a.findings.filter((f) => f.severity === 'major')).toEqual([]);
        expect(a.facts.booking).toMatch(/reservier/i);
    });
});

describe('safeFetch', () => {
    it('classifies private addresses', () => {
        for (const ip of ['127.0.0.1', '10.1.2.3', '192.168.0.1', '172.20.0.1', '169.254.169.254', '::1', 'fd00::1', '::ffff:10.0.0.1']) expect(isPrivateAddress(ip)).toBe(true);
        for (const ip of ['8.8.8.8', '1.1.1.1', '172.32.0.1']) expect(isPrivateAddress(ip)).toBe(false);
    });
    it('refuses loopback by default', async () => {
        await expect(safeFetch(`${base}/`)).rejects.toBeInstanceOf(FetchRefused);
    });
    it('refuses the cloud metadata address and other schemes', async () => {
        await expect(safeFetch('http://169.254.169.254/latest/meta-data')).rejects.toBeInstanceOf(FetchRefused);
        await expect(safeFetch('file:///etc/passwd')).rejects.toBeInstanceOf(FetchRefused);
    });
    it('blocks a public page that redirects to a private address', async () => {
        const hops: string[] = [];
        const fetchImpl = (async (u: URL) => {
            hops.push(String(u));
            return new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest/meta-data' } });
        }) as unknown as typeof fetch;
        await expect(safeFetch('http://public.example/', { resolve: async () => ['93.184.216.34'], fetchImpl })).rejects.toThrow(/non-public/);
        expect(hops).toEqual(['http://public.example/']); // the private hop was never requested
    });
    it('blocks a hostname that resolves to a private address (DNS rebinding style)', async () => {
        await expect(safeFetch('http://evil.example/', { resolve: async () => ['10.0.0.5'] })).rejects.toThrow(/non-public/);
    });
    it('stops after too many redirects', async () => {
        const fetchImpl = (async () => new Response(null, { status: 302, headers: { location: 'http://public.example/' } })) as unknown as typeof fetch;
        await expect(safeFetch('http://public.example/', { resolve: async () => ['93.184.216.34'], fetchImpl, maxRedirects: 2 })).rejects.toThrow(/redirects/);
    });
});

describe('analyseWebsite', () => {
    it('fetches and analyses a fixture', async () => {
        const a = await analyseWebsite(`${base}/old`, { allowPrivate: true });
        expect(a.findings.length).toBeGreaterThan(5);
    });
    it('respects robots.txt', async () => {
        expect(robotsAllows('User-agent: *\nDisallow: /private', '/private/x')).toBe(false);
        expect(robotsAllows('User-agent: *\nDisallow: /private\nAllow: /private/ok', '/private/ok')).toBe(true);
        await expect(analyseWebsite(`${base}/private`, { allowPrivate: true })).rejects.toThrow(/robots/);
    });
});

describe('scoreLead', () => {
    it('explains every point and bands the result', () => {
        const s = scoreLead({ hasWebsite: true, industry: 'Restaurant', inRegion: true, hasEmail: true, hasPhone: false,
            findings: inspectHtml(OLD, 'http://alt.example/', 100, 200).findings });
        expect(s.parts.reduce((n, p) => n + p.points, 0)).toBe(s.score);
        expect(s.band).toBe('hot');
    });
    it('gives a well-built site a low score', () => {
        const s = scoreLead({ hasWebsite: true, findings: [], industry: 'Notar', inRegion: false, hasEmail: false, hasPhone: false });
        expect(s.band).toBe('not_suitable');
    });
});

it('refuses an internal address in every spelling a URL can give it', async () => {
    for (const url of ['http://[::ffff:127.0.0.1]/', 'http://[::ffff:10.0.0.1]/', 'http://[64:ff9b::7f00:1]/', 'http://[::1]/']) {
        await expect(safeFetch(url), url).rejects.toThrow(FetchRefused);
    }
    expect(isPrivateAddress('::ffff:8.8.8.8')).toBe(false);
});
