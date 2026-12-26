import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, eur, dateAT, STAGES } from '../api.ts';
import { Skeleton, Empty, CountUp } from '../ui.tsx';
import { t, tr, dateLocale } from '../i18n.ts';

/** The chart and the headline figure play their entrance once per app load. */
let played = false;
const monthName = (key: string) => new Date(`${key}-01T12:00:00`).toLocaleDateString(dateLocale(), { month: 'short' });

export function Dashboard() {
    const [d, setD] = useState<any>(null);
    const [play] = useState(() => !played);
    useEffect(() => { if (d) played = true; }, [d]);
    const [follow, setFollow] = useState<any[]>([]);
    const [leads, setLeads] = useState<any[]>([]);
    const [blocked, setBlocked] = useState<string[] | null>(null);
    const [dismissed, setDismissed] = useState(() => localStorage.getItem('kontor-start-dismissed') === '1');
    useEffect(() => { api('/dashboard').then(setD); api('/followups').then(setFollow, () => setFollow([])); api('/leads').then(setLeads, () => setLeads([])); api('/settings').then((x) => setBlocked(x.invoicingBlockedBy ?? []), () => setBlocked(null)); }, []);
    if (!d) return <><div className="top"><div><h1>{t('Dashboard')}</h1></div></div><Skeleton rows={6} /></>;
    const k = d.kpis;

    // From the first month with money, but never fewer than six months, so one payment is not a lone bar.
    const nowKey = new Date().toISOString().slice(0, 7);
    const sixAgo = new Date(); sixAgo.setDate(1); sixAgo.setMonth(sixAgo.getMonth() - 5);
    const first = [d.revenueByMonth[0]?.month ?? nowKey, sixAgo.toISOString().slice(0, 7)].sort()[0]!;
    const months: { month: string; cents: number }[] = [];
    for (const x = new Date(`${first}-01T12:00:00`); x.toISOString().slice(0, 7) <= nowKey && months.length < 12; x.setMonth(x.getMonth() + 1)) {
        const key = x.toISOString().slice(0, 7);
        months.push({ month: key, cents: d.revenueByMonth.find((m: any) => m.month === key)?.cents ?? 0 });
    }
    const max = Math.max(1, ...months.map((m) => m.cents));
    const stages = STAGES.filter(([key]) => (d.pipeline.find((p: any) => p.stage === key)?.count ?? 0) > 0);
    const widest = Math.max(1, ...d.pipeline.map((p: any) => p.count));
    // An empty "needs you" panel is the moment to point at the next move, not to say nothing.
    const waiting: number = d.pipeline.find((p: any) => p.stage === 'discovered')?.count ?? 0;

    // Each step ticks itself from the records, so the card never claims progress the owner did not make.
    const steps: [boolean, string, string, string][] = [
        [leads.length > 0, 'Find your first leads', 'Search a town and trade for businesses without a website.', '/discover'],
        [d.pipeline.some((p: any) => p.count > 0 && !['discovered', 'analyzed'].includes(p.stage)), 'Qualify one lead', 'Move a lead past the first look once you have checked its website.', '/pipeline'],
        [blocked !== null && blocked.length === 0, 'Complete your business profile', 'Company name, address and VAT regime are printed on every invoice; invoicing stays blocked until they are set.', '/settings'],
        [d.revenueByMonth.length > 0, 'Record your first payment', 'Issue an invoice and mark it paid; the revenue chart starts here.', '/invoices/new'],
    ];
    const showStart = !dismissed && steps.some((x) => !x[0]);
    const dismissStart = () => { localStorage.setItem('kontor-start-dismissed', '1'); setDismissed(true); };

    return (
        <>
            <div className="top"><div><h1>{t('Dashboard')}</h1><p className="sub">{t('Every figure is computed from your records.')}</p></div>
                <div className="actions"><Link className="btn" to="/discover">{t('Find leads')}</Link><Link className="btn primary" to="/invoices/new">{t('New invoice')}</Link></div></div>

            {showStart && <section className="start" aria-label={t('Getting started')}>
                <div className="start-head"><h2>{t('Getting started')}</h2><span className="mono">{t('{a} of {b}', { a: steps.filter((x) => x[0]).length, b: steps.length })}</span>
                    <button type="button" className="btn ghost" onClick={dismissStart}>{t('Hide')}</button></div>
                <ol>{steps.map(([done, title, hint, to]) => <li key={title} className={done ? 'done' : ''}>
                    <i aria-hidden="true">{done ? '✓' : ''}</i>
                    <div><Link to={to}>{t(title)}</Link><span>{t(hint)}</span></div></li>)}</ol>
            </section>}

            <section className={`hero${d.revenueByMonth.length === 0 ? ' quiet' : ''}${play ? ' play' : ''}`} aria-label={t('Revenue')}>
                <div>
                    <div className="cap">{t('Revenue received')}</div>
                    <div className="big"><CountUp cents={k.revenueCents} format={eur} play={play} /></div>
                    <div className="delta">{t('{a} this month · {b} still outstanding', { a: eur(k.revenueMonthCents), b: eur(k.outstandingCents) })}</div>
                </div>
                <div>
                    {d.revenueByMonth.length === 0 ? <p className="muted">{t('No payments recorded yet. The chart starts with the first one.')}</p> : (
                        <div className="spark" role="img" aria-label={t('Revenue per month, {n} months', { n: months.length })}>
                            {months.map((m) => <div key={m.month} className={`b${m.month === nowKey ? ' now' : ''}`} title={`${m.month}: ${eur(m.cents)}`}><i style={{ height: `${Math.max(3, (m.cents / max) * 84)}%` }} />{monthName(m.month)}</div>)}
                        </div>)}
                </div>
            </section>

            <div className="today">
                <div>
                    <h2>{t('Needs you today')}</h2>
                    {follow.length === 0 ? (waiting > 0
                        ? <Empty>{t('{n} discovered leads are waiting for a first look.', { n: waiting })} <Link to="/pipeline">{t('Open the pipeline')}</Link></Empty>
                        : <Empty>{t('Nothing needs a nudge.')} <Link to="/followups">{t('Follow-ups')}</Link> {t('lists what it checks.')}</Empty>) : (<>
                        {follow.slice(0, 6).map((f, i) => <Link className="todo" to={f.href} key={i}><i className={`dot ${f.priority}`} /><b>{tr(f.title)}</b><span>{tr(f.reason)}</span></Link>)}
                        {follow.length > 6 && <p className="small" style={{ marginTop: 12 }}><Link to="/followups">{t('All {n} follow-ups', { n: follow.length })}</Link></p>}</>)}
                    <h2 style={{ margin: '32px 0 12px' }}>{t('Tasks')}</h2>
                    {d.tasks.length === 0 ? <Empty>{t('Nothing due.')}</Empty> : <table><tbody>{d.tasks.map((t: any) => <tr key={t.id}><td>{t.title}</td><td className="num">{dateAT(t.due_at)}</td></tr>)}</tbody></table>}
                </div>
                <div>
                    <h2>{t('Pipeline')}</h2>
                    {stages.length === 0 ? <Empty>{t('No leads yet.')} <Link to="/discover">{t('Search for some.')}</Link></Empty> : (
                        <div className="funnel">{stages.map(([key, label]) => {
                            const n = d.pipeline.find((p: any) => p.stage === key).count;
                            return <div className="stage-row" data-stage={key} key={key}><span>{t(label)}</span><i style={{ width: `${(n / widest) * 100}%` }} /><span className="mono">{n}</span></div>;
                        })}</div>)}
                    {leads.some((l: any) => l.stage === 'discovered') && <ul className="ledger" aria-label={t('Waiting for a first look')}>
                        {leads.filter((l: any) => l.stage === 'discovered').slice(0, 5).map((l: any) => <li key={l.id}><Link to={`/leads/${l.id}`}>{l.name}</Link><span>{t('Discovered')}</span></li>)}
                    </ul>}
                    <h2 style={{ margin: '32px 0 8px' }}>{t('Lead sources')}</h2>
                    {d.sources.length === 0 ? <Empty>{t('No leads yet.')}</Empty> : <ul className="ledger">{d.sources.map((s: any) => <li key={s.source}><span>{s.source}</span><span>{s.count}</span></li>)}</ul>}
                </div>
            </div>

            <section className="groups" aria-label={t('Figures')}>
                <div><h2>{t('Money')}</h2><ul className="ledger">
                    <li><span>{t('Outstanding')}</span><span>{eur(k.outstandingCents)}</span></li>
                    <li className={k.overdueInvoices ? 'warn' : ''}><span>{t('Overdue invoices')}</span><span>{k.overdueInvoices}</span></li>
                    <li><span>{t('Average project')}</span><span>{eur(k.avgProjectCents)}</span></li></ul></div>
                <div><h2>{t('Sales')}</h2><ul className="ledger">
                    <li><span>{t('New leads (30 days)')}</span><span>{k.newLeads30d}</span></li>
                    <li><span>{t('Qualified leads')}</span><span>{k.qualifiedLeads}</span></li>
                    <li><span>{t('Open proposals')}</span><span>{k.openProposals}</span></li>
                    <li><span>{t('Won of closed leads')}</span><span>{t('{a} of {b}', { a: k.wonLeads, b: k.closedLeads })}</span></li></ul></div>
                <div><h2>{t('Delivery')}</h2><ul className="ledger">
                    <li><span>{t('Active projects')}</span><span>{k.activeProjects}</span></li>
                    <li><span>{t('Tasks due')}</span><span>{d.tasks.length}</span></li>
                    <li><span>{t('Follow-ups')}</span><span>{follow.length}</span></li></ul></div>
            </section>
        </>
    );
}
