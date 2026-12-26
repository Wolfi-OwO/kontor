import { describe, expect, it } from 'vitest';
import { fetchAvatar } from '../../src/services/oauth.service.js';

const png = Buffer.from([0x89, 0x50, 0x4e, 0x47]);
const reply = (body: Buffer, type = 'image/png', ok = true) => (async () => new Response(new Uint8Array(body), { status: ok ? 200 : 404, headers: { 'content-type': type } })) as unknown as typeof fetch;

describe('provider picture download', () => {
    it('keeps an image from a known provider host', async () => {
        const a = await fetchAvatar('https://avatars.githubusercontent.com/u/1?s=256', undefined, reply(png));
        expect(a?.type).toBe('image/png');
        expect(a?.data.length).toBe(4);
    });
    it('sends the bearer token only when one is given', async () => {
        let seen: unknown;
        const f = (async (_u: unknown, init: RequestInit) => { seen = init.headers; return new Response(new Uint8Array(png), { headers: { 'content-type': 'image/jpeg' } }); }) as unknown as typeof fetch;
        await fetchAvatar('https://graph.microsoft.com/v1.0/me/photo/$value', 'tok', f);
        expect(seen).toEqual({ authorization: 'Bearer tok' });
    });
    it('refuses hosts that are not the providers (no server-side request to an address from a profile)', async () => {
        expect(await fetchAvatar('https://evil.example/a.png', undefined, reply(png))).toBeUndefined();
        expect(await fetchAvatar('http://lh3.googleusercontent.com/a', undefined, reply(png))).toBeUndefined();
        expect(await fetchAvatar('https://googleusercontent.com.evil.example/a', undefined, reply(png))).toBeUndefined();
    });
    it('refuses non-images, oversized files and error answers, and never throws', async () => {
        expect(await fetchAvatar('https://lh3.googleusercontent.com/a', undefined, reply(png, 'text/html'))).toBeUndefined();
        expect(await fetchAvatar('https://lh3.googleusercontent.com/a', undefined, reply(Buffer.alloc(1_000_001)))).toBeUndefined();
        expect(await fetchAvatar('https://graph.microsoft.com/x', 't', reply(png, 'image/png', false))).toBeUndefined();
        expect(await fetchAvatar('https://lh3.googleusercontent.com/a', undefined, (async () => { throw new Error('boom'); }) as unknown as typeof fetch)).toBeUndefined();
        expect(await fetchAvatar(undefined, undefined)).toBeUndefined();
    });
});
