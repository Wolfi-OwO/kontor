import dns from 'node:dns/promises';
import net from 'node:net';

export class FetchRefused extends Error {}

// Node's BlockList matches an IPv4-mapped address against the IPv4 rules in every spelling. Comparing text did not:
// a URL writes ::ffff:127.0.0.1 as ::ffff:7f00:1, which passed as public.
const nonPublic = new net.BlockList();
for (const [net4, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.168.0.0', 16], ['224.0.0.0', 3]] as const) {
    nonPublic.addSubnet(net4, bits, 'ipv4');
}
// ::/96 holds ::, ::1 and the old IPv4-compatible form; 64:ff9b::/96 and 2002::/16 carry an IPv4 address inside.
for (const [net6, bits] of [['::', 96], ['64:ff9b::', 96], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) {
    nonPublic.addSubnet(net6, bits, 'ipv6');
}

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
    return nonPublic.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');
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
