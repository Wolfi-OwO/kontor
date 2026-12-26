import * as repo from '../repository/agent.repository.ts';
import * as github from './github.service.ts';

export type State = 'checked' | 'ignored';
export interface Row {
    key: string;
    group: 'reply' | 'pulls' | 'issues' | 'failing' | 'also';
    title: string;
    detail: string;
    url?: string;
    at: string;
    important: boolean;
    fresh: boolean;
    state: State | null;
}
interface Report { kind: string; status: string; note: string; items: { section: string; title: string; summary?: string; priority?: string; url?: string; externalId?: string }[]; created_at: Date | string }
interface Mark { key: string; state: State; handled_at: Date | string }

const DAY = 86_400_000;
const time = (v: Date | string) => new Date(v).getTime();

/** Reports come newest first, so the first sighting of a key is the current one. */
export function rows(reports: Report[], marks: Mark[], git: github.Snapshot, now = Date.now()): Row[] {
    const marked = new Map(marks.map((m) => [m.key, m]));
    const out = new Map<string, Row>();
    const answered = new Set<string>();
    const add = (row: Omit<Row, 'state' | 'fresh'>, born: string, reopens: boolean) => {
        if (out.has(row.key) || answered.has(row.key)) return;
        const mark = marked.get(row.key);
        // A pull request or workflow that moved after it was ticked off is news again.
        const state = mark && !(reopens && time(row.at) > time(mark.handled_at)) ? mark.state : null;
        out.set(row.key, { ...row, state, fresh: now - time(born) < DAY });
    };
    // Suggestions age fast: only the newest mail run and the newest research run speak for them.
    const current = new Set([reports.find((r) => r.kind !== 'research'), reports.find((r) => r.kind === 'research')]);
    for (const r of reports) {
        const at = new Date(r.created_at).toISOString();
        for (const i of r.items) {
            const base = { title: i.title, detail: i.summary ?? '', url: i.url, at, important: i.priority === 'high' };
            if (i.section === 'email') {
                // The link comes first: every run has it, only some send the message id.
                const key = `mail:${i.url ?? i.externalId ?? i.title}`;
                const found = /^(NEEDS YOU|DRAFT) · (.+)$/.exec(i.title);
                if (found) add({ ...base, title: found[2]!, key, group: 'reply' }, at, false);
                else if (i.title.startsWith('ANSWERED · ') && !out.has(key)) answered.add(key);
            } else if (i.section !== 'problem' && i.section !== 'github' && current.has(r)) {
                add({ ...base, key: `${i.section}:${i.title}`, group: 'also' }, at, false);
            }
        }
    }
    for (const group of ['pulls', 'issues'] as const) {
        for (const p of git[group]) add({ key: p.url, group, title: p.title, detail: p.repo, url: p.url, at: p.at, important: false }, p.created ?? p.at, true);
    }
    for (const f of git.failing) add({ key: `run:${f.repo}/${f.workflow}`, group: 'failing', title: f.workflow, detail: f.repo, url: f.url, at: f.at, important: true }, f.at, true);
    return [...out.values()];
}

/** One page view costs GitHub three requests per repository, so an answer is kept for five minutes. */
let cached: { at: number; value: Promise<github.Snapshot> } | undefined;
function snapshot() {
    if (!cached || Date.now() - cached.at > 5 * 60_000) cached = { at: Date.now(), value: github.snapshot() };
    return cached.value;
}

export async function overview() {
    const [reports, marks, git] = await Promise.all([repo.weekReports(), repo.handled(), snapshot()]);
    const latest = (reports as Report[]).find((r) => r.kind !== 'research');
    const counts = latest?.items.find((i) => i.title.startsWith('MAIL · '));
    // What could not be read is named, so an empty list is never mistaken for a quiet day.
    const unread = [...(latest && latest.status !== 'ok' && latest.note ? [latest.note] : []), ...(git.errors.length ? [`GitHub: ${git.errors.length} requests failed`] : [])];
    return {
        rows: rows(reports, marks, git),
        counts: counts ? counts.title.slice('MAIL · '.length) : '',
        checkedAt: latest ? new Date(latest.created_at).toISOString() : null,
        alerts: git.alerts.length,
        github: git.configured,
        unread,
    };
}
