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

interface Tag { name: string; closing: boolean; attrs: Record<string, string>; end: number }

/**
 * Splits a page into tags and the text between them in one pass. Regular expressions such as `<meta[^>]+name=...`
 * backtrack quadratically or worse on unclosed tags: a 50 KB page held the whole server for 89 seconds (2026-12-28),
 * and whoever runs a lead's website decides what is on it.
 */
function scan(html: string): { tags: Tag[]; text: string } {
    const tags: Tag[] = [];
    const text: string[] = [];
    const lower = html.toLowerCase();
    // A closing tag that is not there is searched for once, not once per opening tag.
    const unclosed = new Set<string>();
    let pos = 0;
    while (pos < html.length) {
        const open = html.indexOf('<', pos);
        if (open < 0) break;
        const close = html.indexOf('>', open + 1);
        if (close < 0) break;
        text.push(html.slice(pos, open));
        pos = close + 1;
        const inner = html.slice(open + 1, Math.min(close, open + 4000));
        const m = /^(\/?)([a-zA-Z][\w:-]*)/.exec(inner);
        if (!m) continue;
        const attrs: Record<string, string> = Object.create(null);
        for (const a of inner.slice(m[0].length).matchAll(/([^\s"'=/>]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'>]+)))?/g)) {
            attrs[a[1]!.toLowerCase()] ??= a[2] ?? a[3] ?? a[4] ?? '';
        }
        const tag = { name: m[2]!.toLowerCase(), closing: m[1] === '/', attrs, end: pos };
        tags.push(tag);
        if (!tag.closing && (tag.name === 'script' || tag.name === 'style') && !unclosed.has(tag.name)) {
            const stop = lower.indexOf(`</${tag.name}`, pos);
            if (stop < 0) unclosed.add(tag.name);
            else pos = stop;
        }
    }
    text.push(html.slice(pos));
    return { tags, text: text.join(' ').replace(/\s+/g, ' ').trim() };
}

function hasNestedTable(tags: Tag[]): boolean {
    let depth = 0;
    for (const t of tags) {
        if (t.name !== 'table') continue;
        if (t.closing) depth = Math.max(0, depth - 1);
        else if (depth++ > 0) return true;
    }
    return false;
}

/** Pure: turns fetched HTML into findings. Every finding carries the measured value as evidence. */
export function inspectHtml(html: string, finalUrl: string, ms: number, status: number): Analysis {
    const f: Finding[] = [];
    const facts: Record<string, unknown> = {};
    const url = new URL(finalUrl);
    const { tags, text } = scan(html);
    const opening = tags.filter((t) => !t.closing);
    const meta = (name: string) => opening.find((t) => t.name === 'meta' && t.attrs.name?.toLowerCase() === name && t.attrs.content !== undefined)?.attrs.content!.trim();

    if (status >= 400) f.push({ category: 'availability', severity: 'major', message: `The site answers with HTTP ${status}.`, evidence: { status } });
    if (url.protocol !== 'https:') f.push({ category: 'security', severity: 'major', message: 'The site is served without HTTPS.', evidence: { url: finalUrl } });

    const viewport = meta('viewport');
    facts.viewport = viewport ?? null;
    if (!viewport) f.push({ category: 'mobile', severity: 'major', message: 'No viewport meta tag, so the page is very likely not built for phones.', evidence: { viewport: null } });

    const titleOpen = opening.find((t) => t.name === 'title');
    const titleEnd = titleOpen ? html.toLowerCase().indexOf('</title', titleOpen.end) : -1;
    const title = titleEnd < 0 ? undefined : html.slice(titleOpen!.end, titleEnd).trim();
    facts.title = title ?? null;
    if (!title) f.push({ category: 'seo', severity: 'major', message: 'The page has no title.', evidence: { title: null } });
    else if (title.length < 15 || title.length > 70) f.push({ category: 'seo', severity: 'minor', message: `The title is ${title.length} characters; search results show roughly 15 to 60.`, evidence: { title, length: title.length } });

    const desc = meta('description');
    if (!desc) f.push({ category: 'seo', severity: 'minor', message: 'There is no meta description.', evidence: { description: null } });

    const h1 = opening.filter((t) => t.name === 'h1').length;
    facts.h1 = h1;
    if (h1 !== 1) f.push({ category: 'structure', severity: 'minor', message: h1 === 0 ? 'The page has no main heading (h1).' : `The page has ${h1} h1 headings.`, evidence: { h1 } });

    const imgs = opening.filter((t) => t.name === 'img');
    const noAlt = imgs.filter((i) => i.attrs.alt === undefined).length;
    if (noAlt > 0) f.push({ category: 'accessibility', severity: noAlt > 3 ? 'major' : 'minor', message: `${noAlt} of ${imgs.length} images have no alt text.`, evidence: { images: imgs.length, withoutAlt: noAlt } });

    const hasTel = /href=["']tel:/i.test(html), hasMail = /href=["']mailto:/i.test(html), hasForm = opening.some((t) => t.name === 'form');
    facts.contact = { tel: hasTel, mail: hasMail, form: hasForm };
    if (!hasTel && !hasMail && !hasForm) f.push({ category: 'conversion', severity: 'major', message: 'No tap-to-call link, email link or form on this page.', evidence: { tel: false, mail: false, form: false } });

    const booking = BOOKING.exec(text);
    facts.booking = booking?.[0] ?? null;
    if (!booking) f.push({ category: 'conversion', severity: 'info', message: 'No booking or reservation wording found on the start page.', evidence: { searchedFor: 'booking keywords', pageChars: text.length } });

    if (ms > 3000) f.push({ category: 'performance', severity: 'major', message: `Fetching the page took ${ms} ms.`, evidence: { ms } });
    const generator = meta('generator');
    facts.generator = generator ?? null;
    const copyYear = /(?:©|&copy;|copyright)\s*(?:\d{4}\s*[-–]\s*)?(\d{4})/i.exec(text)?.[1];
    if (copyYear && Number(copyYear) <= new Date().getFullYear() - 3) f.push({ category: 'freshness', severity: 'minor', message: `The footer still says ${copyYear}.`, evidence: { copyrightYear: Number(copyYear) } });
    if (hasNestedTable(tags) || opening.some((t) => t.name === 'font' || t.name === 'center')) f.push({ category: 'technical', severity: 'major', message: 'Uses obsolete layout markup (nested tables, font or center tags).', evidence: { obsoleteTags: true } });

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
