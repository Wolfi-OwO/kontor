import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, dateAT, eur } from '../api.ts';
import { Skeleton, Select, Empty, ConfirmButton } from '../ui.tsx';
import { t } from '../i18n.ts';

const STATUS: [string, string][] = [['planned', 'Planned'], ['in_progress', 'In progress'], ['waiting_for_customer', 'Waiting for customer'], ['review', 'Review'], ['completed', 'Completed'], ['cancelled', 'Cancelled']];
const hours = (min: number) => `${Math.floor(min / 60)}:${String(min % 60).padStart(2, '0')} h`;

export function Projects() {
    const [rows, setRows] = useState<any[] | null>(null);
    useEffect(() => { api('/projects').then(setRows); }, []);
    const live = (rows ?? []).filter((r) => !['completed', 'cancelled'].includes(r.status));
    return (
        <>
            <div className="top"><div><h1>{t('Projects & time')}</h1><p className="sub">{t('A project appears when you mark a proposal as accepted.')}</p></div></div>
            {!rows ? <Skeleton rows={4} /> : rows.length === 0 ? <Empty>{t('No projects yet. Accept a')} <Link to="/proposals">{t('proposal')}</Link> {t('to start one.')}</Empty> : (<>
                <div className="summary"><div><div className="l">{t('Active')}</div><div className="v">{live.length}</div></div><div><div className="l">{t('Agreed net, active')}</div><div className="v">{eur(live.reduce((s, r) => s + Number(r.agreed_net_cents), 0))}</div></div>
                    <div><div className="l">{t('Hours tracked')}</div><div className="v">{hours(rows.reduce((s, r) => s + r.minutes, 0))}</div></div></div>
                <table className="stack wide"><thead><tr><th>{t('Project')}</th><th>{t('Customer')}</th><th>{t('Status')}</th><th>{t('Deadline')}</th><th>{t('Tasks')}</th><th className="num">{t('Hours')}</th><th className="num">{t('Agreed net')}</th></tr></thead><tbody>
                    {rows.map((r) => <tr key={r.id}><td className="primary"><Link to={`/projects/${r.id}`}>{r.name}</Link></td><td data-label={t('Customer')}>{r.company_name}</td>
                        <td data-label={t('Status')}><span className={`tag ${r.status === 'completed' ? 'good' : r.status === 'cancelled' ? 'bad' : r.status === 'in_progress' ? 'info' : ''}`}>{t(STATUS.find(([k]) => k === r.status)?.[1] ?? r.status.replace(/_/g, ' '))}</span></td>
                        <td className="mono small" data-label={t('Deadline')}>{dateAT(r.deadline)}</td>
                        <td data-label={t('Tasks')}><div className="progress" role="img" aria-label={t('{done} of {all} tasks done', { done: r.all_tasks - r.open_tasks, all: r.all_tasks })}><i style={{ width: `${r.all_tasks ? ((r.all_tasks - r.open_tasks) / r.all_tasks) * 100 : 0}%` }} /></div></td>
                        <td className="num" data-label={t('Hours')}>{hours(r.minutes)}</td><td className="num" data-label={t('Agreed net')}>{eur(Number(r.agreed_net_cents))}</td></tr>)}
                </tbody></table></>)}
        </>
    );
}

export function ProjectDetail() {
    const { id } = useParams();
    const nav = useNavigate();
    const [p, setP] = useState<any>(null);
    const [err, setErr] = useState('');
    const [min, setMin] = useState(''); const [note, setNote] = useState(''); const [rate, setRate] = useState('');
    const load = useCallback(() => api(`/projects/${id}`).then(setP), [id]);
    useEffect(() => { load(); }, [load]);
    if (!p) return <Skeleton rows={6} />;
    const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); await load(); } catch (x) { setErr((x as Error).message); } };
    const doneTasks = p.tasks.filter((tk: any) => tk.done_at).length;
    const pct = p.tasks.length ? Math.round((doneTasks / p.tasks.length) * 100) : 0;
    return (
        <>
            <div className="top"><div><h1>{p.name}</h1><p className="sub">{p.company_name} · <Link to="/projects">{t('All projects')}</Link></p></div>
                <div className="actions"><label className="f" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span>{t('Status')}</span>
                    <Select value={p.status} onChange={(e) => run(() => api(`/projects/${id}`, { method: 'PATCH', body: { status: e.target.value } }))}>{STATUS.map(([k, l]) => <option key={k} value={k}>{t(l)}</option>)}</Select></label></div></div>
            {err && <p className="err" role="alert">{err}</p>}
            <div className="kpis">
                {[[t('Agreed net'), eur(Number(p.agreed_net_cents))], [t('Hours tracked'), hours(p.minutes)], [t('Effective rate'), p.effectiveRateCents === null ? t('no hours yet') : `${eur(p.effectiveRateCents)}/h`],
                  [t('Invoiced net'), eur(p.invoicedNetCents)], [t('Paid net'), eur(p.paidNetCents)]].map(([l, v]) => <div className="kpi" key={l}><div className="l">{l}</div><div className="v" style={{ fontSize: 20 }}>{v}</div></div>)}
            </div>
            <div className="detail">
                <div>
                    <h2>{t('Tasks')} <span className="muted small mono">{doneTasks}/{p.tasks.length} · {pct} %</span></h2>
                    <table><tbody>{p.tasks.map((tk: any) => <tr key={tk.id}>
                        <td style={{ width: 32 }}><input type="checkbox" style={{ width: 18, height: 18 }} checked={Boolean(tk.done_at)} aria-label={t('Done: {title}', { title: tk.title })} onChange={(e) => run(() => api(`/tasks/${tk.id}`, { method: 'PATCH', body: { done: e.target.checked } }))} /></td>
                        <td className={tk.done_at ? 'muted' : ''} style={tk.done_at ? { textDecoration: 'line-through' } : undefined}>{tk.title}</td></tr>)}</tbody></table>
                    <h2 style={{ marginTop: 32 }}>{t('Invoice from hours')}</h2>
                    <form className="row" style={{ alignItems: 'end', maxWidth: 460 }} onSubmit={(e) => { e.preventDefault(); run(async () => { const r = await api(`/projects/${id}/invoice-draft`, { method: 'POST', body: { rateCents: Math.round(Number(rate.replace(',', '.')) * 100) } }); nav(`/invoices/${r.id}`); }); }}>
                        <label className="f"><span>{t('Hourly rate, net, EUR')}</span><input value={rate} onChange={(e) => setRate(e.target.value)} inputMode="decimal" required /></label>
                        <button className="btn" style={{ flex: '0 0 auto' }} disabled={p.minutes === 0}>{t('Create draft')}</button></form>
                    {p.minutes === 0 && <p className="muted small" style={{ marginTop: 6 }}>{t('Track some time first.')}</p>}
                </div>
                <aside className="rail panel">
                    <h2>{t('Time')}</h2>
                    <form className="row" style={{ alignItems: 'end', marginBottom: 16 }} onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`/projects/${id}/time`, { method: 'POST', body: { minutes: Number(min), note } }); setMin(''); setNote(''); }); }}>
                        <label className="f" style={{ flex: '0 0 90px' }}><span>{t('Minutes')}</span><input value={min} onChange={(e) => setMin(e.target.value)} inputMode="numeric" required /></label>
                        <label className="f"><span>{t('Note')}</span><input value={note} onChange={(e) => setNote(e.target.value)} /></label>
                        <button className="btn primary" style={{ flex: '0 0 auto' }}>{t('Add')}</button></form>
                    {p.time.length === 0 ? <Empty>{t('No time tracked.')}</Empty> : <table className="logrows"><tbody>{p.time.map((tk: any) => <tr key={tk.id}><td className="mono small">{dateAT(tk.started_at)}</td><td>{tk.note || <span className="muted">–</span>}</td><td className="num">{hours(tk.minutes)}</td><td className="row-actions"><ConfirmButton label={t('Delete')} title={t('Delete this time entry?')} body={t('It is removed from the project total. Invoices already drafted keep their own figures.')} done={t('Time entry deleted')} onConfirm={() => run(() => api(`/time-entries/${tk.id}`, { method: 'DELETE' }))} /></td></tr>)}</tbody></table>}
                </aside>
            </div>
        </>
    );
}
