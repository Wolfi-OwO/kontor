import { afterEach, describe, expect, it, vi } from 'vitest';
import { api } from './api.ts';

describe('api writes', () => {
    afterEach(() => vi.unstubAllGlobals());

    it('sends a double-clicked write once, and again after it finished', async () => {
        const fetch = vi.fn(async () => new Response('{}', { status: 201 }));
        vi.stubGlobal('fetch', fetch);
        const save = () => api('/leads', { method: 'POST', body: { name: 'A' } });
        await Promise.all([save(), save()]);
        expect(fetch).toHaveBeenCalledTimes(1);
        await save();
        expect(fetch).toHaveBeenCalledTimes(2);
    });

    it('names the field a refused write was about', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ error: 'Invalid input', issues: [{ path: ['name'] }] }), { status: 400 })));
        await expect(api('/leads', { method: 'POST', body: {} })).rejects.toThrow('Invalid input: name');
    });
});
