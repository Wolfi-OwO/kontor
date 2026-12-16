import { z } from 'zod';
import { pool, withTransaction } from '../database/connection.ts';
import { safeFetch, FetchRefused, type SafeFetchOptions } from '../lib/safe-fetch.ts';
import { ApiError } from '../lib/types.ts';
import { audit } from '../repository/audit.repository.ts';

export interface Check { id: string; label: string; weight: number; pass: boolean; message: string; fix: string; evidence: Record<string, unknown> }

const tag = (html: string, re: RegExp) => re.exec(html)?.[1]?.trim();
const meta = (html: string, name: string) => tag(html, new RegExp(`<meta[^>]+(?:name|property)=["']${name}["'][^>]*content=["']([^"']*)["']`, 'i'))
    ?? tag(html, new RegExp(`<meta[^>]+content=["']([^"']*)["'][^>]*(?:name|property)=["']${name}["']`, 'i'));

/**
 * Pure: every check states what was measured, so a failed check is never an opinion. The weights add up
 * to the score, so the number can always be explained by the list next to it.
 */
export function runChecks(html: string, finalUrl: string, ms: number, status: number, extras: { robots: boolean; sitemap: boolean }): Check[] {
    const title = tag(html, /<title[^>]*>([\s\S]*?)<\/title>/i);
    const desc = meta(html, 'description');
    const h1 = (html.match(/<h1[\s>]/gi) ?? []).length;
    const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
    const noAlt = imgs.filter((i) => !/\balt\s*=/i.test(i)).length;
    const robotsMeta = meta(html, 'robots') ?? '';
    const c = (id: string, label: string, weight: number, pass: boolean, message: string, fix: string, evidence: Record<string, unknown>): Check => ({ id, label, weight, pass, message, fix, evidence });
    return [
        c('status', 'Page answers', 10, status < 400, `HTTP ${status}`, 'Make the start page return 200.', { status }),
        c('https', 'Served over HTTPS', 10, finalUrl.startsWith('https:'), finalUrl.startsWith('https:') ? 'Final URL uses HTTPS.' : 'Final URL is plain HTTP.', 'Install a certificate and redirect HTTP to HTTPS.', { url: finalUrl }),
        c('indexable', 'Allowed in the index', 10, !/noindex/i.test(robotsMeta), robotsMeta ? `robots meta: ${robotsMeta}` : 'No robots meta tag, so indexing is allowed.', 'Remove noindex from the robots meta tag.', { robots: robotsMeta || null }),
        c('title', 'Title of 15 to 60 characters', 10, !!title && title.length >= 15 && title.length <= 60, title ? `${title.length} characters: "${title}"` : 'No title.', 'Write a unique title with the main term and the place or brand.', { title: title ?? null, length: title?.length ?? 0 }),
        c('description', 'Meta description of 70 to 160 characters', 8, !!desc && desc.length >= 70 && desc.length <= 160, desc ? `${desc.length} characters.` : 'No meta description.', 'Add one sentence that says what the page offers and invites the click.', { length: desc?.length ?? 0 }),
        c('h1', 'Exactly one h1', 8, h1 === 1, `${h1} h1 heading${h1 === 1 ? '' : 's'}.`, 'Use one h1 that names what the page is about.', { h1 }),
        c('canonical', 'Canonical link', 6, /<link[^>]+rel=["']canonical["']/i.test(html), /<link[^>]+rel=["']canonical["']/i.test(html) ? 'Present.' : 'Missing.', 'Add <link rel="canonical"> with the preferred address.', {}),
        c('lang', 'Language declared', 4, /<html[^>]+\blang=/i.test(html), /<html[^>]+\blang=/i.test(html) ? 'Present.' : 'No lang attribute on <html>.', 'Set lang="de" (or the right language) on <html>.', {}),
        c('viewport', 'Mobile viewport', 8, !!meta(html, 'viewport'), meta(html, 'viewport') ? 'Present.' : 'Missing.', 'Add <meta name="viewport" content="width=device-width, initial-scale=1">.', {}),
        c('og', 'Share tags (og:title and og:image)', 6, !!meta(html, 'og:title') && !!meta(html, 'og:image'), `og:title ${meta(html, 'og:title') ? 'yes' : 'no'}, og:image ${meta(html, 'og:image') ? 'yes' : 'no'}.`, 'Add Open Graph tags so links look right when shared.', {}),
        c('alt', 'Images have alt text', 8, noAlt === 0, imgs.length ? `${noAlt} of ${imgs.length} images lack alt text.` : 'No images.', 'Describe each meaningful image in its alt attribute.', { images: imgs.length, withoutAlt: noAlt }),
        c('schema', 'Structured data', 4, /application\/ld\+json/i.test(html), /application\/ld\+json/i.test(html) ? 'JSON-LD found.' : 'No JSON-LD.', 'Add LocalBusiness or Organization JSON-LD.', {}),
        c('robots', 'robots.txt exists', 5, extras.robots, extras.robots ? 'Found.' : 'Not found.', 'Serve /robots.txt, even a minimal one.', {}),
        c('sitemap', 'sitemap.xml exists', 7, extras.sitemap, extras.sitemap ? 'Found.' : 'Not found.', 'Serve /sitemap.xml and list it in robots.txt.', {}),
        c('speed', 'Server answers within 1.5 s', 8, ms <= 1500, `${ms} ms for the start page.`, 'Cache the page, compress it and check the hosting.', { ms }),
    ];
}

export const scoreOf = (checks: Check[]) => Math.round((checks.filter((c) => c.pass).reduce((s, c) => s + c.weight, 0) / checks.reduce((s, c) => s + c.weight, 0)) * 100);

const Body = z.object({ url: z.string().min(3).max(300) });

/** Fetches the page plus robots.txt and sitemap.xml through the SSRF-safe fetch, then stores the audit. */
export async function runAudit(raw: unknown, actor: string, opts: SafeFetchOptions = {}) {
    const { url: input } = Body.parse(raw);
    let target: URL;
    try { target = new URL(/^https?:\/\//i.test(input) ? input : `https://${input}`); } catch { throw new ApiError(400, 'That is not a valid address'); }
    try {
        const page = await safeFetch(target.toString(), opts);
        const exists = async (path: string) => safeFetch(new URL(path, page.url).toString(), { ...opts, maxBytes: 200_000, timeoutMs: 5000 }).then((r) => r.status === 200, () => false);
        const [robots, sitemap] = await Promise.all([exists('/robots.txt'), exists('/sitemap.xml')]);
        const checks = runChecks(page.body, page.url, page.ms, page.status, { robots, sitemap });
        const score = scoreOf(checks);
        return await withTransaction(async (c) => {
            const row = (await c.query('INSERT INTO seo_audits (url, score, checks) VALUES ($1,$2,$3) RETURNING id, url, score, checks, measured_at', [page.url, score, JSON.stringify(checks)])).rows[0];
            await audit(c, actor, 'seo.audit', 'seo', row.id, { url: page.url, score });
            return row;
        });
    } catch (e) {
        if (e instanceof FetchRefused) throw new ApiError(422, e.message);
        if (e instanceof ApiError) throw e;
        throw new ApiError(502, 'The page could not be fetched');
    }
}

/** History per address, newest first, with the previous score so the page can show the trend. */
export async function history() {
    return (await pool.query(`SELECT id, url, score, measured_at, checks,
            lag(score) OVER (PARTITION BY url ORDER BY measured_at) AS previous
          FROM seo_audits ORDER BY measured_at DESC LIMIT 30`)).rows;
}
