import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, eur, dateAT, STAGES } from '../api.ts';
import { Skeleton, Empty, CountUp } from '../ui.tsx';

const monthName = (key: string) => new Date(`${key}-01T12:00:00`).toLocaleDateString('en-GB', { month: 'short' });

export function Dashboard() {
    const [d, setD] = useState<any>(null);
    const [follow, setFollow] = useState<any[]>([]);
    useEffect(() => { api('/dashboard').then(setD); api('/followups').then(setFollow, () => setFollow([])); }, []);
    if (!d) return <><div className="top"><div><h1>Dashboard</h1></div></div><Skeleton rows={6} /></>;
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

    return (
        <>
            <div className="top"><div><h1>Dashboard</h1><p className="sub">Every figure is computed from your records.</p></div>
                <div className="actions"><Link className="btn" to="/discover">Find leads</Link><Link className="btn primary" to="/invoices/new">New invoice</Link></div></div>

            <section className="hero" aria-label="Revenue">
                <div>
                    <div className="cap">Revenue received</div>
                    <div className="big"><CountUp cents={k.revenueCents} format={eur} /></div>
                    <div className="delta">{eur(k.revenueMonthCents)} this month · {eur(k.outstandingCents)} still outstanding</div>
                </div>
                <div>
                    {d.revenueByMonth.length === 0 ? <p className="muted">No payments recorded yet. The chart starts with the first one.</p> : (
                        <div className="spark" role="img" aria-label={`Revenue per month, ${months.length} months`}>
                            {months.map((m) => <div key={m.month} className={`b${m.month === nowKey ? ' now' : ''}`} title={`${m.month}: ${eur(m.cents)}`}><i style={{ height: `${Math.max(3, (m.cents / max) * 84)}%` }} />{monthName(m.month)}</div>)}
                        </div>)}
                </div>
            </section>

            <section className="groups" aria-label="Figures">
                <div><h2>Money</h2><ul className="ledger">
                    <li><span>Outstanding</span><span>{eur(k.outstandingCents)}</span></li>
                    <li className={k.overdueInvoices ? 'warn' : ''}><span>Overdue invoices</span><span>{k.overdueInvoices}</span></li>
                    <li><span>Average project</span><span>{eur(k.avgProjectCents)}</span></li></ul></div>
                <div><h2>Sales</h2><ul className="ledger">
                    <li><span>New leads (30 days)</span><span>{k.newLeads30d}</span></li>
                    <li><span>Qualified leads</span><span>{k.qualifiedLeads}</span></li>
                    <li><span>Open proposals</span><span>{k.openProposals}</span></li>
                    <li><span>Won of closed leads</span><span>{k.wonLeads} of {k.closedLeads}</span></li></ul></div>
                <div><h2>Delivery</h2><ul className="ledger">
                    <li><span>Active projects</span><span>{k.activeProjects}</span></li>
                    <li><span>Tasks due</span><span>{d.tasks.length}</span></li>
                    <li><span>Follow-ups</span><span>{follow.length}</span></li></ul></div>
            </section>

            <div className="today">
                <div>
                    <h2>Needs you today</h2>
                    {follow.length === 0 ? <Empty>Nothing needs a nudge. <Link to="/followups">Follow-ups</Link> lists what it checks.</Empty> : (<>
                        {follow.slice(0, 6).map((f, i) => <Link className="todo" to={f.href} key={i}><i className={`dot ${f.priority}`} /><b>{f.title}</b><span>{f.reason}</span></Link>)}
                        {follow.length > 6 && <p className="small" style={{ marginTop: 12 }}><Link to="/followups">All {follow.length} follow-ups</Link></p>}</>)}
                    <h2 style={{ margin: '32px 0 12px' }}>Tasks</h2>
                    {d.tasks.length === 0 ? <Empty>Nothing due.</Empty> : <table><tbody>{d.tasks.map((t: any) => <tr key={t.id}><td>{t.title}</td><td className="num">{dateAT(t.due_at)}</td></tr>)}</tbody></table>}
                </div>
                <div>
                    <h2>Pipeline</h2>
                    {stages.length === 0 ? <Empty>No leads yet. <Link to="/discover">Search for some.</Link></Empty> : (
                        <div className="funnel">{stages.map(([key, label]) => {
                            const n = d.pipeline.find((p: any) => p.stage === key).count;
                            return <div className="stage-row" data-stage={key} key={key}><span>{label}</span><i style={{ width: `${(n / widest) * 100}%` }} /><span className="mono">{n}</span></div>;
                        })}</div>)}
                    <h2 style={{ margin: '32px 0 8px' }}>Lead sources</h2>
                    {d.sources.length === 0 ? <Empty>No leads yet.</Empty> : <ul className="ledger">{d.sources.map((s: any) => <li key={s.source}><span>{s.source}</span><span>{s.count}</span></li>)}</ul>}
                </div>
            </div>
        </>
    );
}
