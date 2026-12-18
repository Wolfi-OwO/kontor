// @vitest-environment jsdom
import { beforeAll, describe, expect, it, vi } from 'vitest';

// DEMO is decided once at import time from the address, so the location is set before the module loads.
let api: typeof import('./api.ts').api;
beforeAll(async () => {
    window.history.pushState({}, '', '/demo/pipeline');
    ({ api } = await import('./api.ts'));
});

describe('static demo', () => {
    it('answers sign-in calls without a server', async () => {
        const fetchSpy = vi.spyOn(globalThis, 'fetch');
        expect((await api('/auth/me')).role).toBe('viewer');
        expect((await api('/auth/providers')).demo).toBe(true);
        expect(fetchSpy).not.toHaveBeenCalled();
    });
    it('serves every screen from the snapshot, with the query ignored', async () => {
        for (const path of ['/dashboard', '/leads', '/invoices', '/proposals', '/projects', '/followups', '/settings', '/audit?limit=50']) {
            expect(await api(path)).toBeTruthy();
        }
        const leads = await api('/leads');
        expect(Array.isArray(leads) && leads.length > 0).toBe(true);
        expect(await api(`/leads/${leads[0].id}`)).toBeTruthy();
    });
    it('refuses writes and unknown screens instead of pretending', async () => {
        await expect(api('/leads', { method: 'POST', body: {} })).rejects.toMatchObject({ status: 403 });
        await expect(api('/nothing-here')).rejects.toMatchObject({ status: 404 });
    });
    it('keeps the snapshot free of real business data', async () => {
        const all = JSON.stringify(await Promise.all(['/settings', '/leads', '/invoices'].map((p) => api(p))));
        expect(all).not.toMatch(/Fürnitz|Kofler|61 316|AT36/);
    });
});
