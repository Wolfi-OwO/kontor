import dns from 'node:dns/promises';
import net from 'node:net';

export class FetchRefused extends Error {}

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
    if (net.isIPv6(ip)) {
        const v = ip.toLowerCase();
        if (v.startsWith('::ffff:')) return isPrivateAddress(v.slice(7));
        return v === '::1' || v === '::' || v.startsWith('fc') || v.startsWith('fd') || v.startsWith('fe8') || v.startsWith('fe9') || v.startsWith('fea') || v.startsWith('feb') || v.startsWith('ff');
    }
    const [a, b] = ip.split('.').map(Number) as [number, number];
    return a === 0 || a === 10 || a === 127 || (a === 100 && b >= 64 && b <= 127) || (a === 169 && b === 254)
        || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || a >= 224;
}

export interface SafeFetchOptions {
    maxBytes?: number; timeoutMs?: number; maxRedirects?: number;
    /** Tests only: a local fixture server is loopback by definition. */
    allowPrivate?: boolean;
    /** Tests only: replaces DNS and the network so each redirect hop can be driven. */
    resolve?: (host: string) => Promise<string[]>;
    fetchImpl?: typeof fetch;
}

export interface SafeResponse { url: string; status: number; contentType: string; body: string; ms: number; redirects: number; truncated: boolean }

/**
 * Fetches a public http(s) URL. The host is resolved first and every address
 * checked, redirects are followed by hand so each hop is checked again, and the
 * body is capped, so a page cannot point this server at its own network.
 */
export async function safeFetch(rawUrl: string, o: SafeFetchOptions = {}): Promise<SafeResponse> {
    const { maxBytes = 2_000_000, timeoutMs = 10_000, maxRedirects = 3 } = o;
    let url = new URL(rawUrl);
    const started = Date.now();
    for (let hop = 0; ; hop++) {
        if (url.protocol !== 'http:' && url.protocol !== 'https:') throw new FetchRefused(`Scheme ${url.protocol} is not allowed`);
        if (!o.allowPrivate) {
            const host = url.hostname.replace(/^\[|\]$/g, '');
            const addrs = net.isIP(host) ? [host] : (o.resolve ? await o.resolve(host) : (await dns.lookup(host, { all: true })).map((a) => a.address));
            if (!addrs.length || addrs.some(isPrivateAddress)) throw new FetchRefused(`${host} resolves to a non-public address`);
        }
        const res = await (o.fetchImpl ?? fetch)(url, {
            redirect: 'manual', signal: AbortSignal.timeout(timeoutMs),
            headers: { 'user-agent': 'WoofiBusinessBot/0.1 (+website review; respects robots.txt)', accept: 'text/html,*/*;q=0.5' },
        });
        if (res.status >= 300 && res.status < 400 && res.headers.get('location')) {
            if (hop >= maxRedirects) throw new FetchRefused('Too many redirects');
            url = new URL(res.headers.get('location')!, url);
            continue;
        }
        const chunks: Buffer[] = [];
        let size = 0;
        let truncated = false;
        for await (const chunk of res.body ?? []) {
            size += chunk.length;
            if (size > maxBytes) { truncated = true; break; }
            chunks.push(Buffer.from(chunk));
        }
        return {
            url: url.toString(), status: res.status, contentType: res.headers.get('content-type') ?? '',
            body: Buffer.concat(chunks).toString('utf8'), ms: Date.now() - started, redirects: hop, truncated,
        };
    }
}
