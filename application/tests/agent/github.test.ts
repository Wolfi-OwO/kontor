import { afterEach, describe, expect, it, vi } from 'vitest';
import { snapshot } from '../../src/services/github.service.ts';

const reply = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status });
afterEach(() => vi.unstubAllGlobals());

describe('GitHub snapshot', () => {
    it('says so and calls nothing without a token', async () => {
        const f = vi.fn();
        vi.stubGlobal('fetch', f);
        expect((await snapshot('')).configured).toBe(false);
        expect(f).not.toHaveBeenCalled();
    });

    it('stays quiet about a feature that is switched off', async () => {
        vi.stubGlobal('fetch', vi.fn(async (url: string) => {
            if (url.includes('/user/repos')) return reply([{ name: 'a', full_name: 'o/a', default_branch: 'main' }]);
            if (url.includes('/actions/runs')) return reply({ workflow_runs: [] });
            if (url.includes('/issues')) return reply({ message: 'Issues are disabled for this repo' }, 410);
            return reply({ message: 'Dependabot alerts are disabled for this repository.' }, 403);
        }));
        expect((await snapshot('token')).errors).toEqual([]);
    });

    it('keeps the latest result per workflow, splits pulls from issues and names what it could not read', async () => {
        vi.stubGlobal('fetch', vi.fn(async (url: string) => {
            if (url.includes('/user/repos')) return reply([{ name: 'a', full_name: 'o/a', default_branch: 'main' }, { name: 'old', full_name: 'o/old', archived: true }]);
            if (url.includes('/actions/runs')) return reply({ workflow_runs: [
                { workflow_id: 1, name: 'CI', conclusion: 'success', html_url: 'u', updated_at: 't' },
                { workflow_id: 1, name: 'CI', conclusion: 'failure', html_url: 'u', updated_at: 't' },
                { workflow_id: 2, name: 'Deploy', conclusion: 'failure', html_url: 'u2', updated_at: 't' },
                { workflow_id: 2, name: 'Deploy', status: 'waiting', html_url: 'stale', updated_at: 't' },
                { workflow_id: 3, name: 'Release', status: 'waiting', html_url: 'w', updated_at: 't' }] });
            if (url.includes('/issues')) return reply([{ title: 'bug', html_url: 'i', updated_at: 't' }, { title: 'change', html_url: 'p', updated_at: 't', pull_request: {} }]);
            return reply({ message: 'no' }, 403);
        }));
        const s = await snapshot('token');
        expect(s.failing.map((x) => x.workflow)).toEqual(['Deploy']);
        expect(s.waiting.map((x) => x.workflow)).toEqual(['Release']); // the older waiting Deploy is superseded
        expect([s.issues[0]!.title, s.pulls[0]!.title]).toEqual(['bug', 'change']);
        expect(s.errors).toEqual(['a alerts: GitHub 403: no']);
    });
});
