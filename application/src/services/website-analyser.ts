import { safeFetch, type SafeFetchOptions } from '../lib/safe-fetch.ts';

export interface Finding {
    category: string; severity: 'info' | 'minor' | 'major'; message: string; evidence: Record<string, unknown>;
}

export interface Analysis { url: string; fetchedAt: string; findings: Finding[]; facts: Record<string, unknown> }

const BOOKING = /(reservier|tisch\s*reservieren|online\s*buchen|jetzt\s*buchen|termin\s*buchen|book\s*(a\s*)?(table|now|online)|reserve|prenota|rezerv)/i;

/** Minimal robots.txt check for our user agent / `*`; absent or unreadable robots means allowed. */
export function robotsAllows(robots: string, path: string): boolean {
    let applies = false;
    const rules: { allow: boolean; prefix: string }[] = [];
    for (const raw of robots.split(/\r?\n/)) {
        const line = raw.split('#')[0]!.trim();
        const [k, ...rest] = line.split(':');
        const v = rest.join(':').trim();
        if (/^user-agent$/i.test(k ?? '')) applies = v === '*' || /woofi/i.test(v);
        else if (applies && /^(dis)?allow$/i.test(k ?? '') && v) rules.push({ allow: /^allow$/i.test(k!), prefix: v });
    }
    const hit = rules.filter((r) => path.startsWith(r.prefix)).sort((a, b) => b.prefix.length - a.prefix.length)[0];
    return hit ? hit.allow : true;
}

/** Pure: turns fetched HTML into findings. Every finding carries the measured value as evidence. */
export function inspectHtml(html: string, finalUrl: string, ms: number, status: number): Analysis {
    const f: Finding[] = [];
    const facts: Record<string, unknown> = {};
    const url = new URL(finalUrl);
    const text = html.replace(/<(script|style)[\s\S]*?<\/\1>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
    const tag = (re: RegExp) => re.exec(html)?.[1]?.trim();

    if (status >= 400) f.push({ category: 'availability', severity: 'major', message: `The site answers with HTTP ${status}.`, evidence: { status } });
    if (url.protocol !== 'https:') f.push({ category: 'security', severity: 'major', message: 'The site is served without HTTPS.', evidence: { url: finalUrl } });

    const viewport = tag(/<meta[^>]+name=["']viewport["'][^>]*content=["']([^"']*)["']/i);
    facts.viewport = viewport ?? null;
    if (!viewport) f.push({ category: 'mobile', severity: 'major', message: 'No viewport meta tag, so the page is very likely not built for phones.', evidence: { viewport: null } });

    const title = tag(/<title[^>]*>([\s\S]*?)<\/title>/i);
    facts.title = title ?? null;
    if (!title) f.push({ category: 'seo', severity: 'major', message: 'The page has no title.', evidence: { title: null } });
    else if (title.length < 15 || title.length > 70) f.push({ category: 'seo', severity: 'minor', message: `The title is ${title.length} characters; search results show roughly 15 to 60.`, evidence: { title, length: title.length } });

    const desc = tag(/<meta[^>]+name=["']description["'][^>]*content=["']([^"']*)["']/i);
    if (!desc) f.push({ category: 'seo', severity: 'minor', message: 'There is no meta description.', evidence: { description: null } });

    const h1 = (html.match(/<h1[\s>]/gi) ?? []).length;
    facts.h1 = h1;
    if (h1 !== 1) f.push({ category: 'structure', severity: 'minor', message: h1 === 0 ? 'The page has no main heading (h1).' : `The page has ${h1} h1 headings.`, evidence: { h1 } });

    const imgs = html.match(/<img\b[^>]*>/gi) ?? [];
    const noAlt = imgs.filter((i) => !/\balt\s*=/i.test(i)).length;
    if (noAlt > 0) f.push({ category: 'accessibility', severity: noAlt > 3 ? 'major' : 'minor', message: `${noAlt} of ${imgs.length} images have no alt text.`, evidence: { images: imgs.length, withoutAlt: noAlt } });

    const hasTel = /href=["']tel:/i.test(html), hasMail = /href=["']mailto:/i.test(html), hasForm = /<form\b/i.test(html);
    facts.contact = { tel: hasTel, mail: hasMail, form: hasForm };
    if (!hasTel && !hasMail && !hasForm) f.push({ category: 'conversion', severity: 'major', message: 'No tap-to-call link, email link or form on this page.', evidence: { tel: false, mail: false, form: false } });

    const booking = BOOKING.exec(text);
    facts.booking = booking?.[0] ?? null;
    if (!booking) f.push({ category: 'conversion', severity: 'info', message: 'No booking or reservation wording found on the start page.', evidence: { searchedFor: 'booking keywords', pageChars: text.length } });

    if (ms > 3000) f.push({ category: 'performance', severity: 'major', message: `Fetching the page took ${ms} ms.`, evidence: { ms } });
    const generator = tag(/<meta[^>]+name=["']generator["'][^>]*content=["']([^"']*)["']/i);
    facts.generator = generator ?? null;
    const copyYear = /(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/i.exec(text)?.[1];
    if (copyYear && Number(copyYear) <= new Date().getFullYear() - 3) f.push({ category: 'freshness', severity: 'minor', message: `The footer still says ${copyYear}.`, evidence: { copyrightYear: Number(copyYear) } });
    if (/<table[^>]*>[\s\S]*?<table/i.test(html) || /<font\b|<center\b/i.test(html)) f.push({ category: 'technical', severity: 'major', message: 'Uses obsolete layout markup (nested tables, font or center tags).', evidence: { obsoleteTags: true } });

    return { url: finalUrl, fetchedAt: new Date().toISOString(), findings: f, facts };
}

/** Fetches the start page (respecting robots.txt) and inspects it. */
export async function analyseWebsite(rawUrl: string, opts: SafeFetchOptions = {}): Promise<Analysis> {
    const target = new URL(rawUrl);
    try {
        const robots = await safeFetch(new URL('/robots.txt', target).toString(), { ...opts, maxBytes: 100_000, timeoutMs: 5000 });
        if (robots.status === 200 && !robotsAllows(robots.body, target.pathname || '/')) throw new Error('robots.txt disallows this page');
    } catch (e) {
        if (e instanceof Error && e.message.startsWith('robots.txt')) throw e;
        // robots.txt unreachable: proceed, the page fetch below enforces the same safety checks
    }
    const res = await safeFetch(rawUrl, opts);
    return inspectHtml(res.body, res.url, res.ms, res.status);
}
