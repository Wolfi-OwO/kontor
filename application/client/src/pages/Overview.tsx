import { useEffect, useState } from 'react';
import { api, DEMO } from '../api.ts';
import { Empty, Icon, Skeleton, toast } from '../ui.tsx';
import { t, getLocale } from '../i18n.ts';

interface Row { key: string; group: 'reply' | 'failing' | 'pulls' | 'issues' | 'also'; title: string; detail: string; url?: string; at: string; important: boolean; fresh: boolean; state: 'checked' | 'ignored' | null }
interface Data { rows: Row[]; counts: string; checkedAt: string | null; alerts: number; github: boolean; unread: string[] }

/** The order is the order of work: people waiting first, broken builds next, the rest after. */
const GROUPS: { id: Row['group']; title: string; icon: string; hue: string; empty?: string }[] = [
    { id: 'reply', title: 'Waiting for your answer', icon: 'mail', hue: 'communication', empty: 'No mail is waiting for you.' },
    { id: 'failing', title: 'Failing workflows', icon: 'bolt', hue: 'sales' },
    { id: 'pulls', title: 'Open pull requests', icon: 'pulse', hue: 'projects', empty: 'No pull request is open.' },
    { id: 'issues', title: 'Open issues', icon: 'target', hue: 'overview' },
    { id: 'also', title: 'Also worth a look', icon: 'spark', hue: 'finance' },
];

const when = (iso: string) => new Date(iso).toLocaleString(getLocale() === 'de' ? 'de-AT' : 'en-GB', { day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' });

export function Overview() {
    const [data, setData] = useState<Data>();
    const [error, setError] = useState(false);
    const [said, setSaid] = useState('');
    const load = () => { setError(false); api<Data>('/overview').then(setData).catch(() => setError(true)); };
    useEffect(load, []);

    if (error) return <Empty>{t('The overview could not be loaded.')} <button className="btn" onClick={load}>{t('Try again')}</button></Empty>;
    if (!data) return <Skeleton rows={6} />;

    const put = (key: string, state: Row['state']) => setData((d) => d && { ...d, rows: d.rows.map((r) => (r.key === key ? { ...r, state } : r)) });
    /** The row moves at once; a refused save puts it back. */
    const mark = (row: Row, state: Row['state']) => {
        put(row.key, state);
        api('/overview/handled', { method: 'POST', body: { key: row.key, state } }).catch((e: Error) => { put(row.key, row.state); toast(DEMO ? t(e.message) : t('That could not be saved.'), 'error'); });
    };
    /** The ticked row disappears and would take keyboard focus with it: hand focus to the row that moves up, or to the group heading. */
    const tick = (button: HTMLElement, row: Row, state: 'checked' | 'ignored') => {
        const section = button.closest('section')!;
        const at = [...section.querySelectorAll('li')].indexOf(button.closest('li')!);
        mark(row, state);
        setSaid(`${t(state === 'checked' ? 'Checked' : 'Ignored')}: ${row.title}`);
        requestAnimationFrame(() => {
            const rows = section.querySelectorAll('li');
            (rows[Math.min(at, rows.length - 1)]?.querySelector<HTMLElement>('button') ?? section.querySelector('h2'))?.focus();
        });
    };
    const handled = data.rows.filter((r) => r.state);

    return (
        <div className="over">
            <p className="sr-only" role="status">{said}</p>
            {data.checkedAt && <p className="muted small">{t('Mail last checked {when}', { when: when(data.checkedAt) })}{data.counts && `, ${data.counts}`}</p>}
            {data.unread.length > 0 && <p className="notice">{t('Not everything could be read: {what}', { what: data.unread.join(' ') })}</p>}
            {GROUPS.map((g) => {
                const open = data.rows.filter((r) => r.group === g.id && !r.state);
                if (!open.length && !g.empty) return null;
                return (
                    <section key={g.id} className="over-group">
                        <h2 tabIndex={-1}><span style={{ color: `var(--c-${g.hue})` }}><Icon name={g.icon} /></span>{t(g.title)}{open.length > 0 && <span className="muted mono">{open.length}</span>}</h2>
                        {!open.length ? <p className="muted over-none">{t(g.empty!)}</p> : (
                            <ul>{open.map((r) => (
                                <li key={r.key}>
                                    <div className="over-what">
                                        <b>{r.title}</b>
                                        {r.detail && <span className="muted">{r.detail}</span>}
                                        <span className="muted small mono">{when(r.at)}{r.fresh && <span className="tag">{t('New')}</span>}{r.important && <span className="tag warn">{t('Important')}</span>}</span>
                                    </div>
                                    <div className="over-do">
                                        {r.url && <a className={g.id === 'reply' ? 'btn primary' : 'btn'} href={r.url} target="_blank" rel="noopener noreferrer" aria-label={`${g.id === 'reply' ? t('Answer') : t('View')}: ${r.title}`}>{g.id === 'reply' ? t('Answer') : t('View')}</a>}
                                        <button type="button" className="btn" onClick={(e) => tick(e.currentTarget, r, 'checked')} aria-label={`${t('Checked')}: ${r.title}`}>{t('Checked')}</button>
                                        <button type="button" className="btn quiet" onClick={(e) => tick(e.currentTarget, r, 'ignored')} aria-label={`${t('Ignore')}: ${r.title}`}>{t('Ignore')}</button>
                                    </div>
                                </li>))}</ul>)}
                    </section>);
            })}
            {data.alerts > 0 && <p className="muted small">{t('{n} high or critical Dependabot alerts are open.', { n: data.alerts })}</p>}
            {!data.github && <p className="muted small">{t('GitHub is not connected, so pull requests and issues are missing here.')}</p>}
            {handled.length > 0 && (
                <details className="over-handled">
                    <summary>{t('Handled ({n})', { n: handled.length })}</summary>
                    <ul>{handled.map((r) => (
                        <li key={r.key}>
                            <span className="muted">{r.title} <span className="small">{r.state === 'ignored' ? t('Ignored') : t('Checked')}</span></span>
                            <button type="button" className="btn quiet" onClick={() => mark(r, null)} aria-label={`${t('Restore')}: ${r.title}`}>{t('Restore')}</button>
                        </li>))}</ul>
                </details>
            )}
        </div>
    );
}
