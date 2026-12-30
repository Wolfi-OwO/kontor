import * as repo from '../repository/agent.repository.ts';
import * as github from './github.service.ts';
import { mail } from './mail-identity.ts';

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
    /** Every key this row was ever marked under. Not sent to the page. */
    aliases?: string[];
}
interface Report { kind: string; status: string; note: string; items: { section: string; title: string; summary?: string; priority?: string; url?: string; externalId?: string }[]; created_at: Date | string }
interface Mark { key: string; state: State; handled_at: Date | string }

const DAY = 86_400_000;
const time = (v: Date | string) => new Date(v).getTime();

interface Matter { row: Omit<Row, 'state' | 'fresh'>; names: Set<string>; aliases: Set<string>; answered: boolean; received: number; first: number }

/** Reports come newest first, so the first sighting of a mail is the current one. */
function mailRows(reports: Report[]) {
    const byName = new Map<string, Matter>();
    const matters: Matter[] = [];
    for (const r of reports) {
        for (const i of r.items) {
            const m = mail(i);
            if (!m) continue;
            let matter = m.names.map((n) => byName.get(n)).find(Boolean);
            if (!matter) {
                const at = new Date(r.created_at).toISOString();
                matter = { row: { key: m.names[0]!, group: 'reply', title: m.subject, detail: i.summary ?? '', url: i.url, at, important: i.priority === 'high' }, names: new Set(), aliases: new Set(), answered: m.answered, received: 0, first: time(at) };
                matters.push(matter);
            }
            for (const n of m.names) { matter.names.add(n); byName.set(n, matter); }
            for (const a of m.aliases) matter.aliases.add(a);
            matter.received = Math.max(matter.received, m.received);
            matter.first = Math.min(matter.first, time(r.created_at));
        }
    }
    return matters.filter((m) => !m.answered);
}

export function rows(reports: Report[], marks: Mark[], git: github.Snapshot, now = Date.now()): Row[] {
    const marked = new Map(marks.map((m) => [m.key, m]));
    const out = new Map<string, Row>();
    const add = (row: Omit<Row, 'state' | 'fresh'>, born: number, movedAt: number, aliases = [row.key]) => {
        if (out.has(row.key)) return;
        const mark = aliases.map((a) => marked.get(a)).filter((m) => m !== undefined).sort((a, b) => time(b.handled_at) - time(a.handled_at))[0];
        // Something that moved after it was ticked off (a new mail, a pushed pull request) is news again.
        const state = mark && !(movedAt > time(mark.handled_at)) ? mark.state : null;
        out.set(row.key, { ...row, aliases, state, fresh: now - born < DAY });
    };
    // A mail asking to approve a release stays in the inbox long after the release went out.
    const settled = (title: string) => /deployment review/i.test(title) && git.configured && !git.errors.length
        && !git.waiting.some((w) => title.toLowerCase().includes(w.repo.toLowerCase()));
    for (const m of mailRows(reports)) {
        if (settled(m.row.title)) continue;
        const born = m.received || m.first;
        add({ ...m.row, at: new Date(born).toISOString() }, born, m.received, [...m.aliases]);
    }
    // Suggestions age fast: only the newest mail run and the newest research run speak for them.
    const current = new Set([reports.find((r) => r.kind !== 'research'), reports.find((r) => r.kind === 'research')]);
    for (const r of reports) {
        if (!current.has(r)) continue;
        const at = new Date(r.created_at).toISOString();
        for (const i of r.items) {
            if (i.section === 'email' || i.section === 'problem' || i.section === 'github') continue;
            add({ title: i.title, detail: i.summary ?? '', url: i.url, at, important: i.priority === 'high', key: `${i.section}:${i.title}`, group: 'also' }, time(at), 0);
        }
    }
    for (const group of ['pulls', 'issues'] as const) {
        for (const p of git[group]) add({ key: p.url, group, title: p.title, detail: p.repo, url: p.url, at: p.at, important: false }, time(p.created ?? p.at), time(p.at));
    }
    for (const f of git.failing) add({ key: `run:${f.repo}/${f.workflow}`, group: 'failing', title: f.workflow, detail: f.repo, url: f.url, at: f.at, important: true }, time(f.at), time(f.at));
    return [...out.values()];
}

/** One page view costs GitHub four requests per repository, so an answer is kept for five minutes. */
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
        rows: rows(reports, marks, git).map(({ aliases: _aliases, ...row }) => row),
        counts: counts ? counts.title.slice('MAIL · '.length) : '',
        checkedAt: latest ? new Date(latest.created_at).toISOString() : null,
        alerts: git.alerts.length,
        github: git.configured,
        unread,
    };
}

/** Restoring a row has to drop the mark under every key it was saved with, or it stays ticked off. */
export async function restore(key: string) {
    const [reports, marks, git] = await Promise.all([repo.weekReports(), repo.handled(), snapshot()]);
    const row = rows(reports, marks, git).find((r) => r.key === key);
    for (const k of new Set([key, ...(row?.aliases ?? [])])) await repo.setHandled(k, null);
}
