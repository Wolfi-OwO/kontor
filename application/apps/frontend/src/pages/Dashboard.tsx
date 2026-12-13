import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, eur, dateAT, STAGES } from '../api.ts';

export function Dashboard() {
    const [d, setD] = useState<any>(null);
    useEffect(() => { api('/dashboard').then(setD); }, []);
    if (!d) return null;
    const k = d.kpis;
    const months = Array.from({ length: 12 }, (_, i) => { const x = new Date(); x.setDate(1); x.setMonth(x.getMonth() - 11 + i); const key = x.toISOString().slice(0, 7); return { month: key, cents: d.revenueByMonth.find((m: any) => m.month === key)?.cents ?? 0 }; });
    const max = Math.max(1, ...months.map((m) => m.cents));
    const total = Math.max(1, ...d.pipeline.map((p: any) => p.count));
    return (
        <>
            <div className="top"><div><h1>Dashboard</h1><p className="sub">Computed from the database, nothing hardcoded.</p></div>
                <div className="actions"><Link className="btn" to="/discover">Find leads</Link><Link className="btn primary" to="/invoices/new">New invoice</Link></div></div>
            <div className="kpis">
                {[['Revenue received', eur(k.revenueCents)], ['This month', eur(k.revenueMonthCents)], ['Outstanding', eur(k.outstandingCents)],
                  ['Overdue invoices', k.overdueInvoices], ['Open proposals', k.openProposals], ['New leads (30 d)', k.newLeads30d],
                  ['Qualified leads', k.qualifiedLeads], ['Active projects', k.activeProjects],
                  ['Avg project', eur(k.avgProjectCents)], ['Won of closed leads', `${k.wonLeads} of ${k.closedLeads}`]].map(([l, v]) => (
                    <div className="kpi" key={l as string}><div className="l">{l}</div><div className="v">{v}</div></div>))}
            </div>
            <div className="cols">
                <div>
                    <h2>Revenue by month</h2>
                    {d.revenueByMonth.length === 0 ? <p className="empty">No payments recorded yet.</p> : (<>
                        <div className="bars" role="img" aria-label="Revenue by month">{months.map((m) => <div key={m.month} className="bar" style={{ height: `${(m.cents / max) * 100}%` }} title={`${m.month}: ${eur(m.cents)}`} />)}</div>
                        <div className="bar-l">{months.map((m) => <span key={m.month}>{m.month.slice(5)}</span>)}</div></>)}
                    <h2 style={{ marginTop: 32 }}>Lead sources</h2>
                    {d.sources.length === 0 ? <p className="empty">No leads yet. <Link to="/discover">Search for some.</Link></p> :
                        <table><tbody>{d.sources.map((s: any) => <tr key={s.source}><td>{s.source}</td><td className="num">{s.count}</td></tr>)}</tbody></table>}
                </div>
                <div>
                    <h2>Pipeline</h2>
                    {d.pipeline.length === 0 ? <p className="empty">Empty.</p> : STAGES.map(([key, label]) => {
                        const n = d.pipeline.find((p: any) => p.stage === key)?.count ?? 0;
                        return <div className="stage-row" key={key}><span className={n ? '' : 'muted'}>{label}</span><i style={{ width: `${(n / total) * 100}%`, visibility: n ? 'visible' : 'hidden' }} /><span className="mono">{n}</span></div>;
                    })}
                    <h2 style={{ marginTop: 32 }}>Tasks</h2>
                    {d.tasks.length === 0 ? <p className="empty">Nothing due.</p> : <table><tbody>{d.tasks.map((t: any) => <tr key={t.id}><td>{t.title}</td><td className="num">{dateAT(t.due_at)}</td></tr>)}</tbody></table>}
                </div>
            </div>
        </>
    );
}
