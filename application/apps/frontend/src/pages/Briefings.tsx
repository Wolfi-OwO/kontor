import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import { Overview } from './Overview.tsx';
import { api } from '../api.ts';
import { Empty, Select, Skeleton } from '../ui.tsx';
import { t, getLocale } from '../i18n.ts';

interface Item { section: string; title: string; summary?: string; certainty: 'fact' | 'inference' | 'recommendation'; priority?: 'low' | 'normal' | 'high'; url?: string }
interface Report { id: number; kind: string; status: 'ok' | 'partial' | 'failed'; note: string; items: Item[]; created_at: string }

const KINDS: Record<string, string> = { morning: 'Morning', midday: 'Midday', evening: 'Evening', research: 'Lead research' };
const SECTIONS: [string, string][] = [['email', 'E-mail'], ['calendar', 'Calendar'], ['business', 'Business'], ['kontor', 'Kontor'], ['github', 'GitHub']];
const CERTAINTY = { fact: 'Fact', inference: 'Assumption', recommendation: 'Suggestion' };

const when = (iso: string) => new Date(iso).toLocaleString(getLocale() === 'de' ? 'de-AT' : 'en-GB', { weekday: 'short', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });
const count = (n: number) => (n === 1 ? t('1 entry') : t('{n} entries', { n }));

/** Suggestions first: they are the next move. Everything else follows by where it came from. */
function groups(items: Item[]): [string, Item[]][] {
    const shown = items.filter((i) => i.section !== 'problem' && !i.title.startsWith('IGNORED'));
    const next = shown.filter((i) => i.certainty === 'recommendation');
    const rest = shown.filter((i) => i.certainty !== 'recommendation');
    const bySection = SECTIONS.map(([key, label]): [string, Item[]] => [label, rest.filter((i) => i.section === key)]);
    return ([['Suggested next', next], ...bySection] as [string, Item[]][]).filter(([, list]) => list.length > 0);
}

const Status = ({ status }: { status: Report['status'] }) =>
    status === 'ok' ? null : <span className={`tag ${status === 'failed' ? 'bad' : 'warn'}`}>{status === 'failed' ? t('Failed') : t('Incomplete')}</span>;

export function Briefings() {
    const [params] = useSearchParams();
    const runs = params.has('id') || params.get('view') === 'runs';
    return (
        <>
            <div className="top">
                <div><h1>{t('Briefings')}</h1><p className="sub">{runs ? t('What each scheduled run reported. Kept for 90 days.') : t('What still needs you, from your mail, GitHub and Kontor.')}</p></div>
                <Link className="btn" to={runs ? '/briefings' : '/briefings?view=runs'}>{runs ? t('Back to overview') : t('Past runs')}</Link>
            </div>
            {runs ? <Runs /> : <Overview />}
        </>
    );
}

function Runs() {
    const [reports, setReports] = useState<Report[]>();
    const [error, setError] = useState(false);
    const [params, setParams] = useSearchParams();
    const load = () => { setError(false); api<Report[]>('/reports').then(setReports).catch(() => setError(true)); };
    useEffect(load, []);
    const open = reports?.find((r) => r.id === Number(params.get('id'))) ?? reports?.[0];
    const pick = (id: string | number) => setParams({ id: String(id) }, { replace: true });
    const label = (r: Report) => `${t(KINDS[r.kind] ?? r.kind)}, ${when(r.created_at)}`;

    return (
        <>
            {error ? <Empty>{t('The briefings could not be loaded.')} <button className="btn" onClick={load}>{t('Try again')}</button></Empty>
                : !reports ? <Skeleton rows={6} />
                : !open ? <Empty>{t('No briefing yet. The first one arrives after the next scheduled run.')}</Empty>
                : (
                    <div className="briefs">
                        <nav className="brief-runs" aria-label={t('Runs')}>
                            <ul>{reports.map((r) => (
                                <li key={r.id}><button type="button" aria-current={r.id === open.id} onClick={() => pick(r.id)}>
                                    <b>{t(KINDS[r.kind] ?? r.kind)}</b> <Status status={r.status} />
                                    <span className="muted small mono">{when(r.created_at)}</span>
                                    <span className="muted small">{count(r.items.length)}</span>
                                </button></li>))}</ul>
                        </nav>
                        <div className="brief-pick">
                            <Select aria-label={t('Runs')} value={String(open.id)} onChange={(e) => pick(e.target.value)}>
                                {reports.map((r) => <option key={r.id} value={r.id}>{label(r)}</option>)}
                            </Select>
                        </div>
                        <div className="brief">
                            <p className="muted small">{label(open)} <Status status={open.status} /></p>
                            {open.note && <p className="notice">{open.note}</p>}
                            {open.items.length === 0 && <Empty>{t('Nothing new in this run.')}</Empty>}
                            {groups(open.items).map(([title, list]) => (
                                <section className={title === 'Suggested next' ? 'feed next' : 'feed'} key={title}><h2>{t(title)}</h2>
                                    <ul>{list.map((i, n) => (
                                        <li key={n}>
                                            <span>{i.url ? <a href={i.url} target="_blank" rel="noopener noreferrer">{i.title}</a> : <b>{i.title}</b>}
                                                {i.summary && <span className="muted">{i.summary}</span>}</span>
                                            <span className="small muted">{i.priority === 'high' && <span className="tag warn">{t('Important')}</span>} {t(CERTAINTY[i.certainty])}</span>
                                        </li>))}</ul>
                                </section>))}
                        </div>
                    </div>
                )}
        </>
    );
}
