import dns from 'node:dns/promises';
import net from 'node:net';
import { Agent, fetch as undiciFetch, type Dispatcher } from 'undici';

export class FetchRefused extends Error {}

// Node's BlockList matches an IPv4-mapped address against the IPv4 rules in every spelling. Comparing text did not:
// a URL writes ::ffff:127.0.0.1 as ::ffff:7f00:1, which passed as public.
const nonPublic = new net.BlockList();
for (const [net4, bits] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['224.0.0.0', 3]] as const) {
    nonPublic.addSubnet(net4, bits, 'ipv4');
}
// ::/96 holds ::, ::1 and the old IPv4-compatible form; 64:ff9b::/96 and 2002::/16 carry an IPv4 address inside.
for (const [net6, bits] of [['::', 96], ['64:ff9b::', 96], ['64:ff9b:1::', 48], ['100::', 64], ['2001::', 32], ['fec0::', 10], ['2002::', 16], ['fc00::', 7], ['fe80::', 10], ['ff00::', 8]] as const) {
    nonPublic.addSubnet(net6, bits, 'ipv6');
}

/** True for loopback, private, link-local, CGNAT, multicast and other non-public addresses. */
export function isPrivateAddress(ip: string): boolean {
    return nonPublic.check(ip, net.isIPv6(ip) ? 'ipv6' : 'ipv4');
}

const systemResolve = async (host: string) => (await dns.lookup(host, { all: true })).map((a) => a.address);

/**
 * The address check has to happen on the lookup the socket actually uses. Checking first and letting fetch resolve
 * again let a DNS answer change in between (DNS rebinding) and reach a loopback or private address.
 */
function publicOnlyAgent(resolve: (host: string) => Promise<string[]>) {
    return new Agent({
        connect: {
            lookup: (host, options, callback) => {
                resolve(host).then((addrs) => {
                    if (!addrs.length || addrs.some(isPrivateAddress)) throw new FetchRefused(`${host} resolves to a non-public address`);
                    const all = addrs.map((address) => ({ address, family: net.isIPv6(address) ? 6 : 4 }));
                    if (options.all) callback(null, all);
                    else callback(null, all[0]!.address, all[0]!.family);
                }).catch((e: NodeJS.ErrnoException) => callback(e, '', 4));
            },
        },
    });
}
const pinned = publicOnlyAgent(systemResolve);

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
            const addrs = net.isIP(host) ? [host] : await (o.resolve ?? systemResolve)(host);
            if (!addrs.length || addrs.some(isPrivateAddress)) throw new FetchRefused(`${host} resolves to a non-public address`);
        }
        const dispatcher: Dispatcher | undefined = o.allowPrivate ? undefined : o.resolve ? publicOnlyAgent(o.resolve) : pinned;
        const res = await (o.fetchImpl ?? (undiciFetch as unknown as typeof fetch))(url, {
            ...(dispatcher ? { dispatcher } : {}),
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
