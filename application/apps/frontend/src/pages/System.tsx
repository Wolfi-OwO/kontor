import { Fragment, useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.ts';
import { Skeleton, Empty } from '../ui.tsx';
import { t, tr, dateLocale } from '../i18n.ts';

const when = (v: string) => new Date(v).toLocaleString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const day = (v: string) => new Date(v).toLocaleDateString(dateLocale(), { weekday: 'long', day: 'numeric', month: 'long' });

/** Where an audit row's entity lives in the app, when it has a page. */
const href = (e: string, id: string | null) => !id ? null : ({ invoice: `/invoices/${id}`, lead: `/leads/${id}`, proposal: `/proposals/${id}`, project: `/projects/${id}` } as Record<string, string>)[e] ?? null;

/** Reads "invoice.issue" as a sentence; unknown actions fall back to the raw name. */
const SENTENCE: Record<string, string> = {
    'invoice.create': 'Created an invoice draft', 'invoice.issue': 'Issued an invoice', 'invoice.payment': 'Recorded a payment', 'invoice.mark_sent': 'Marked an invoice as sent', 'invoice.credit_note': 'Issued a credit note',
    'lead.create': 'Added a lead', 'lead.move': 'Moved a lead', 'lead.analyse': 'Analysed a website', 'proposal.create': 'Wrote a proposal', 'proposal.approve': 'Approved a proposal', 'proposal.accept': 'Proposal accepted',
    'automation.run': 'Automation created tasks', 'automation.update': 'Changed an automation rule', 'settings.update': 'Updated company settings',
};
const sentence = (a: string) => t(SENTENCE[a] ?? a.replace(/[._]/g, ' ').replace(/^./, (c) => c.toUpperCase()));

function useAudit(entity: string, q: string, notEntity = '') {
    const [rows, setRows] = useState<any[] | null>(null);
    const [entities, setEntities] = useState<{ entity: string; n: number }[]>([]);
    const [more, setMore] = useState(false);
    const load = useCallback((before?: number) => {
        const p = new URLSearchParams({ limit: '50' });
        if (entity) p.set('entity', entity); if (notEntity) p.set('notEntity', notEntity); if (q) p.set('q', q); if (before) p.set('before', String(before));
        return api(`/audit?${p}`).then((d) => { setEntities(d.entities); setMore(d.rows.length === 50); setRows((old) => before && old ? [...old, ...d.rows] : d.rows); });
    }, [entity, q, notEntity]);
    useEffect(() => { setRows(null); const t = setTimeout(() => void load(), q ? 250 : 0); return () => clearTimeout(t); }, [load, q]);
    return { rows, entities, more, next: () => rows && load(rows[rows.length - 1].id) };
}

export function AuditLog() {
    const [entity, setEntity] = useState('');
    const [q, setQ] = useState('');
    const [open, setOpen] = useState<number | null>(null);
    const { rows, entities, more, next } = useAudit(entity, q);
    return (
        <>
            <div className="top"><div><h1>{t('Audit log')}</h1><p className="sub">{t('Every consequential action, who did it and when. The database refuses edits and deletes, so this record cannot be rewritten.')}</p></div></div>
            <div className="toolbar">
                <input type="search" placeholder={t('Search actions, ids, details')} aria-label={t('Search the audit log')} value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="chips" role="group" aria-label={t('Filter by entity')}>
                    <button className={`chip${entity === '' ? ' on' : ''}`} onClick={() => setEntity('')}>{t('All')}</button>
                    {entities.map((e) => <button key={e.entity} className={`chip${entity === e.entity ? ' on' : ''}`} onClick={() => setEntity(e.entity)}>{e.entity} <span>{e.n}</span></button>)}
                </div>
            </div>
            {!rows ? <Skeleton rows={6} /> : rows.length === 0 ? <Empty>{t('Nothing matches.')}</Empty> : (<>
                <table className="stack"><thead><tr><th>{t('When')}</th><th>{t('Who')}</th><th>{t('Action')}</th><th>{t('Entity')}</th><th><span className="sr-only">{t('Details')}</span></th></tr></thead><tbody>
                    {rows.map((r) => <Fragment key={r.id}>
                        <tr>
                            <td className="mono" data-label={t('When')}>{when(r.at)}</td><td data-label={t('Who')}>{r.actor_label}</td>
                            <td className="primary"><b>{r.action}</b></td>
                            <td data-label={t('Entity')}>{href(r.entity, r.entity_id) ? <Link to={href(r.entity, r.entity_id)!}>{r.entity}</Link> : r.entity}</td>
                            <td className="num"><button className="btn" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>{t('Detail')}</button></td>
                        </tr>
                        {open === r.id && <tr className="detailrow"><td colSpan={5}><pre className="json">{JSON.stringify(r.detail, null, 2)}</pre></td></tr>}
                    </Fragment>)}
                </tbody></table>
                {more && <p style={{ marginTop: 16 }}><button className="btn" onClick={() => void next()}>{t('Load older entries')}</button></p>}</>)}
        </>
    );
}

export function Activity() {
    // Sign-ins are noise in a feed; the audit log keeps them.
    const { rows, more, next } = useAudit('', '', 'user');
    const groups: [string, any[]][] = [];
    for (const r of rows ?? []) { const d = day(r.at); const g = groups[groups.length - 1]; if (g && g[0] === d) g[1].push(r); else groups.push([d, [r]]); }
    return (
        <>
            <div className="top"><div><h1>{t('Activity')}</h1><p className="sub">{t('What happened in your workspace, newest first. The full technical record is in the')} <Link to="/audit">{t('audit log')}</Link>.</p></div></div>
            {!rows ? <Skeleton rows={6} /> : rows.length === 0 ? <Empty>{t('Nothing has happened yet.')}</Empty> : (<>
                {groups.map(([d, items]) => (
                    <section className="feed" key={d}><h2>{d}</h2>
                        <ul>{items.map((r) => { const h = href(r.entity, r.entity_id); return (
                            <li key={r.id}><span className="t mono">{new Date(r.at).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })}</span>
                                <span>{h ? <Link to={h}>{sentence(r.action)}</Link> : sentence(r.action)}<span className="muted small"> · {r.actor === 'system' ? t('automatic') : r.actor_label}</span></span></li>); })}</ul>
                    </section>))}
                {more && <p><button className="btn" onClick={() => void next()}>{t('Show earlier')}</button></p>}</>)}
        </>
    );
}

export function Automations() {
    const [d, setD] = useState<any>(null);
    const [msg, setMsg] = useState('');
    const load = () => api('/automations').then(setD);
    useEffect(() => { void load(); }, []);
    const toggle = async (key: string, enabled: boolean) => { await api(`/automations/${key}`, { method: 'PATCH', body: { enabled } }); await load(); };
    const param = async (key: string, name: string, value: number) => { await api(`/automations/${key}`, { method: 'PATCH', body: { params: { [name]: value } } }); await load(); };
    const run = async () => { const r: { created: number }[] = await api('/automations/run', { method: 'POST', body: {} }); const n = r.reduce((s, x) => s + x.created, 0); setMsg(r.length === 0 ? t('No rule is switched on.') : t('Ran {rules}, created {tasks}.', { rules: r.length === 1 ? t('1 rule') : t('{n} rules', { n: r.length }), tasks: n === 1 ? t('1 task') : t('{n} tasks', { n }) })); await load(); };
    if (!d) return <><div className="top"><div><h1>{t('Automations')}</h1></div></div><Skeleton rows={4} /></>;
    const label: Record<string, string> = { days: 'after days', minScore: 'minimum score' };
    return (
        <>
            <div className="top"><div><h1>{t('Automations')}</h1><p className="sub">{t('Rules that watch your data and create tasks for you. They never send an email, change an amount or move a lead. All rules start off, and the engine runs every hour.')}</p></div>
                <div className="actions"><button className="btn primary" onClick={() => void run()}>{t('Run now')}</button></div></div>
            {msg && <p className="ok" role="status" style={{ marginBottom: 16 }}>{msg}</p>}
            <ul className="rules">{d.rules.map((r: any) => (
                <li key={r.key} className={r.enabled ? 'on' : ''}>
                    <div><h2>{tr(r.name)}</h2><p className="muted">{tr(r.description)}</p>
                        <div className="rule-meta">
                            {Object.entries(r.params as Record<string, number>).map(([k, v]) => <label className="f inline" key={k}><span>{t(label[k] ?? k)}</span><input type="number" min={0} defaultValue={v} onBlur={(e) => Number(e.target.value) !== v && void param(r.key, k, Number(e.target.value))} /></label>)}
                            <span className="muted small">{r.last_run_at ? t('Last run {when}', { when: when(r.last_run_at) }) : t('Never run')}</span></div></div>
                    <button className={`switch${r.enabled ? ' on' : ''}`} role="switch" aria-checked={r.enabled} aria-label={t('{name} on or off', { name: tr(r.name) })} onClick={() => void toggle(r.key, !r.enabled)}><i /></button>
                </li>))}</ul>
            <h2 style={{ margin: '32px 0 12px' }}>{t('Recent runs')}</h2>
            {d.runs.length === 0 ? <Empty>{t('No run yet.')}</Empty> : (
                <table className="stack"><thead><tr><th>{t('When')}</th><th>{t('Rule')}</th><th className="num">{t('Tasks created')}</th></tr></thead><tbody>
                    {d.runs.map((r: any) => <tr key={r.id}><td className="mono" data-label={t('When')}>{when(r.at)}</td><td className="primary">{tr(d.rules.find((x: any) => x.key === r.rule_key)?.name ?? r.rule_key)}</td><td className="num" data-label={t('Created')}>{r.created}</td></tr>)}
                </tbody></table>)}
        </>
    );
}
