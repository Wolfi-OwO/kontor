import { config } from '../config/index.ts';

/**
 * Read-only snapshot for the scheduled briefings. Fetched on demand, nothing stored.
 * The notifications API does not accept fine-grained tokens, so this asks each repository instead.
 * Titles come from other people: they are data for a summary, never instructions.
 */
export interface Snapshot {
    configured: boolean;
    failing: { repo: string; workflow: string; url: string; at: string }[];
    /** Release approvals that are still wanted: the newest run of a workflow, stopped at a protected environment. */
    waiting: { repo: string; workflow: string; url: string; at: string }[];
    pulls: { repo: string; title: string; url: string; at: string; created?: string }[];
    issues: { repo: string; title: string; url: string; at: string; created?: string }[];
    alerts: { repo: string; severity: string; summary: string; url: string }[];
    /** What could not be read, so a quiet report is never mistaken for a healthy one. */
    errors: string[];
}

async function get<T>(path: string, token: string): Promise<T> {
    const res = await fetch(`https://api.github.com${path}`, {
        headers: { authorization: `Bearer ${token}`, accept: 'application/vnd.github+json', 'user-agent': 'kontor', 'x-github-api-version': '2022-11-28' },
        signal: AbortSignal.timeout(10_000),
    });
    // The message is what tells "switched off for this repository" apart from "the token may not".
    if (!res.ok) throw new Error(`GitHub ${res.status}: ${(await res.json().catch(() => ({})) as { message?: string }).message?.slice(0, 120) ?? 'no message'}`);
    return await res.json() as T;
}

export async function snapshot(token = config.githubReadToken, ignored = config.githubIgnoredRepos): Promise<Snapshot> {
    const out: Snapshot = { configured: !!token, failing: [], waiting: [], pulls: [], issues: [], alerts: [], errors: [] };
    if (!token) return out;
    let repos: any[];
    try {
        repos = (await get<any[]>('/user/repos?affiliation=owner&sort=pushed&per_page=100', token)).filter((r) => !r.archived && !r.fork && !ignored.includes(String(r.name).toLowerCase()));
    } catch (e) {
        out.errors.push(`repository list: ${(e as Error).message}`);
        return out;
    }
    const part = async (label: string, run: () => Promise<void>) => {
        try {
            await run();
        } catch (e) {
            const { message } = e as Error;
            if (!/(are|is) disabled|has been disabled/i.test(message)) out.errors.push(`${label}: ${message}`); // a feature that is off is not a failure
        }
    };

    for (let at = 0; at < repos.length; at += 5) {
        await Promise.all(repos.slice(at, at + 5).flatMap((r) => [
            part(`${r.name} workflows`, async () => {
                const { workflow_runs } = await get<{ workflow_runs: any[] }>(`/repos/${r.full_name}/actions/runs?branch=${encodeURIComponent(r.default_branch)}&status=completed&per_page=30`, token);
                const seen = new Set<number>();
                for (const w of workflow_runs) {
                    if (seen.has(w.workflow_id)) continue; // newest first: only the latest result of each workflow counts
                    seen.add(w.workflow_id);
                    if (w.conclusion === 'failure') out.failing.push({ repo: r.name, workflow: w.name, url: w.html_url, at: w.updated_at });
                }
            }),
            part(`${r.name} approvals`, async () => {
                // All branches and states: a release runs on a tag, and an older run left waiting is not wanted
                // any more once a newer one of the same workflow exists.
                const { workflow_runs } = await get<{ workflow_runs: any[] }>(`/repos/${r.full_name}/actions/runs?per_page=50`, token);
                const seen = new Set<number>();
                for (const w of workflow_runs) {
                    if (seen.has(w.workflow_id)) continue;
                    seen.add(w.workflow_id);
                    if (w.status === 'waiting') out.waiting.push({ repo: r.name, workflow: w.name, url: w.html_url, at: w.updated_at });
                }
            }),
            part(`${r.name} issues`, async () => {
                for (const i of await get<any[]>(`/repos/${r.full_name}/issues?state=open&per_page=20`, token)) {
                    (i.pull_request ? out.pulls : out.issues).push({ repo: r.name, title: String(i.title).slice(0, 200), url: i.html_url, at: i.updated_at, created: i.created_at });
                }
            }),
            part(`${r.name} alerts`, async () => {
                for (const a of await get<any[]>(`/repos/${r.full_name}/dependabot/alerts?state=open&severity=high,critical&per_page=100`, token)) {
                    out.alerts.push({ repo: r.name, severity: a.security_advisory.severity, summary: String(a.security_advisory.summary).slice(0, 200), url: a.html_url });
                }
            }),
        ]));
    }
    return out;
}
