import http from 'node:http';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDatabase } from '../src/database/connection.ts';
import { runChecks, scoreOf, runAudit, history } from '../src/services/seo.service.ts';
import { resetDatabase } from './helpers.ts';

const GOOD = '<!doctype html><html lang="de"><head><title>Gasthof Alpenblick in Villach</title><meta name="viewport" content="width=device-width"><meta name="description" content="Familiengeführter Gasthof in Villach mit regionaler Küche, Zimmern und Tischreservierung online."><link rel="canonical" href="/"><meta property="og:title" content="x"><meta property="og:image" content="/a.jpg"><script type="application/ld+json">{}</script></head><body><h1>Gasthof</h1><img src="a.jpg" alt="Stube"></body></html>';
const BAD = '<html><head><meta name="robots" content="noindex"></head><body><img src=a.jpg></body></html>';
let server: http.Server, base = '';
beforeAll(async () => {
    await resetDatabase();
    server = http.createServer((req, res) => {
        if (req.url === '/robots.txt' || req.url === '/sitemap.xml') return void res.end('ok');
        res.setHeader('content-type', 'text/html'); res.end(GOOD);
    }).listen(0);
    await new Promise((r) => server.once('listening', r));
    base = `http://127.0.0.1:${(server.address() as { port: number }).port}`;
});
afterAll(async () => { server.close(); await disconnectDatabase(); });

describe('seo checks', () => {
    it('scores a complete page high and a bare noindex page low, each failure with evidence', () => {
        const good = runChecks(GOOD, 'https://a.example/', 300, 200, { robots: true, sitemap: true });
        expect(scoreOf(good)).toBe(100);
        const bad = runChecks(BAD, 'http://a.example/', 4000, 200, { robots: false, sitemap: false });
        expect(scoreOf(bad)).toBeLessThan(25);
        expect(bad.find((c) => c.id === 'indexable')).toMatchObject({ pass: false, evidence: { robots: 'noindex' } });
        expect(bad.find((c) => c.id === 'alt')?.evidence).toEqual({ images: 1, withoutAlt: 1 });
    });
});

describe('seo audit', () => {
    it('fetches, stores and reports history; refuses private addresses by default', async () => {
        const r = await runAudit({ url: base }, 'tester', { allowPrivate: true });
        expect(r.score).toBeGreaterThan(80);
        expect((await history())[0]).toMatchObject({ id: r.id });
        await expect(runAudit({ url: 'http://127.0.0.1:9/' }, 'tester')).rejects.toThrow();
    });
});
