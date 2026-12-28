/** One test per finding of the 2026-12-28 audit, so none of them comes back unnoticed. */
import http from 'node:http';
import { readFileSync } from 'node:fs';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { inspectHtml } from '../../src/services/website-analyser.ts';
import { FetchRefused, isPrivateAddress, safeFetch } from '../../src/lib/safe-fetch.ts';
import { importInput } from '../../src/services/discovery.service.ts';
import { parseCsv } from '../../src/services/csv.service.ts';
import { app } from '../../src/server.ts';

const repo = (path: string) => readFileSync(new URL(`../../../${path}`, import.meta.url), 'utf8');

describe('website analyser on hostile HTML', () => {
    // Before the fix 50 KB of unclosed meta tags took 89 seconds.
    it.each(['<title>', '<meta name="description" ', '<table>', '<img ', '<script>', '<', '<a b '])('stays linear on repeated %s', (unit) => {
        const started = Date.now();
        inspectHtml(unit.repeat(Math.ceil(500_000 / unit.length)), 'https://x.test/', 1, 200);
        expect(Date.now() - started).toBeLessThan(3000);
    });
    it('reports nested tables, not two tables side by side', () => {
        const technical = (html: string) => inspectHtml(html, 'https://x.test/', 1, 200).findings.some((f) => f.category === 'technical');
        expect(technical('<table></table><table></table>')).toBe(false);
        expect(technical('<table><tr><td><table></table></td></tr></table>')).toBe(true);
    });
    it('reads meta tags in any attribute order and ignores markup inside scripts', () => {
        const a = inspectHtml('<script>"<h1>"</script><meta content="width=device-width" name="viewport"><h1>x</h1>', 'https://x.test/', 1, 200);
        expect(a.facts).toMatchObject({ viewport: 'width=device-width', h1: 1 });
    });
});

describe('outbound fetch', () => {
    let server: http.Server, port = 0, hits = 0;
    beforeAll(async () => {
        server = http.createServer((_req, res) => { hits++; res.end('internal'); }).listen(0, '127.0.0.1');
        await new Promise((r) => server.once('listening', r));
        port = (server.address() as { port: number }).port;
    });
    afterAll(() => void server.close());

    it('refuses a name whose DNS answer turns private between the check and the connection', async () => {
        let asked = 0;
        const resolve = async () => (asked++ === 0 ? ['93.184.216.34'] : ['127.0.0.1']);
        const err = await safeFetch(`http://rebind.test:${port}/`, { resolve }).catch((e: Error) => e);
        expect((err as Error).cause).toBeInstanceOf(FetchRefused);
        expect(asked).toBe(2);
        expect(hits).toBe(0);
    });
    it.each(['192.0.0.170', '198.18.0.1', '100::1', '2001::1', 'fec0::1', '64:ff9b:1::1'])('treats %s as non-public', (ip) => {
        expect(isPrivateAddress(ip)).toBe(true);
    });
});

describe('imported data', () => {
    const candidate = { source: 'osm', sourceRef: 'a', name: 'n', industry: 'i', city: 'c', email: null, phone: null, street: null, alreadyKnown: false };
    it('takes only http(s) website addresses', () => {
        expect(importInput.safeParse({ candidates: [{ ...candidate, website: 'javascript:alert(1)' }] }).success).toBe(false);
        expect(importInput.safeParse({ candidates: [{ ...candidate, website: 'https://x.test' }] }).success).toBe(true);
    });
    it('does not let a CSV header pick object properties', () => {
        expect(parseCsv('name,__proto__\nA,b')).toHaveLength(2);
        expect(({} as Record<string, unknown>).b).toBeUndefined();
    });
});

describe('API limits and caching', () => {
    it('rate limits the API and keeps its answers out of caches', async () => {
        const res = await request(app).get('/api/version');
        expect(res.headers['cache-control']).toBe('no-store');
        expect(res.headers['ratelimit-limit']).toBeDefined();
        expect((await request(app).get('/livez')).headers['ratelimit-limit']).toBeUndefined();
    });
});

describe('pipeline and containers', () => {
    it('never pastes a workflow input into a shell script', () => {
        const lines = repo('.github/workflows/deploy.yml').split('\n').filter((l) => l.includes('${{ inputs.tag'));
        // Allowed: names, concurrency and env mappings.
        for (const line of lines) expect(line).toMatch(/^\s*(name:|env:)/);
    });
    it('pins third-party actions to a commit and checks downloaded tools', () => {
        const security = repo('.github/workflows/security.yml');
        expect(security).not.toMatch(/trivy-action@v/);
        expect(security).toContain('sha256sum -c');
    });
    it.each(['docker-compose.prod.yml', 'deploy/docker-compose.prod.yml', 'deploy/staging/docker-compose.yml'])('%s runs the app without capabilities', (file) => {
        const yml = repo(`infrastructure/${file}`);
        expect(yml).toContain('cap_drop: [ALL]');
        expect(yml).toContain('no-new-privileges:true');
    });
    it('does not publish the development database to the network', () => {
        expect(repo('infrastructure/docker-compose.yml')).toContain('127.0.0.1:55440:5432');
    });
});
