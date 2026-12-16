import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.ts';
import { Skeleton } from '../ui.tsx';

const when = (v: string) => new Date(v).toLocaleString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });
const day = (v: string) => new Date(v).toLocaleDateString('en-GB', { weekday: 'long', day: 'numeric', month: 'long' });

/** Where an audit row's entity lives in the app, when it has a page. */
const href = (e: string, id: string | null) => !id ? null : ({ invoice: `/invoices/${id}`, lead: `/leads/${id}`, proposal: `/proposals/${id}`, project: `/projects/${id}` } as Record<string, string>)[e] ?? null;

/** Reads "invoice.issue" as a sentence; unknown actions fall back to the raw name. */
const SENTENCE: Record<string, string> = {
    'invoice.create': 'Created an invoice draft', 'invoice.issue': 'Issued an invoice', 'invoice.payment': 'Recorded a payment', 'invoice.mark_sent': 'Marked an invoice as sent', 'invoice.credit_note': 'Issued a credit note',
    'lead.create': 'Added a lead', 'lead.move': 'Moved a lead', 'lead.analyse': 'Analysed a website', 'proposal.create': 'Wrote a proposal', 'proposal.approve': 'Approved a proposal', 'proposal.accept': 'Proposal accepted',
    'automation.run': 'Automation created tasks', 'automation.update': 'Changed an automation rule', 'settings.update': 'Updated company settings', 'seo.audit': 'Ran an SEO audit', 'mail.draft': 'Saved an email draft', 'mail.send': 'Sent an approved email', 'google.connect': 'Connected Google',
};
const sentence = (a: string) => SENTENCE[a] ?? a.replace(/[._]/g, ' ').replace(/^./, (c) => c.toUpperCase());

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
            <div className="top"><div><h1>Audit log</h1><p className="sub">Every consequential action, who did it and when. The database refuses edits and deletes, so this record cannot be rewritten.</p></div></div>
            <div className="toolbar">
                <input type="search" placeholder="Search actions, ids, details" aria-label="Search the audit log" value={q} onChange={(e) => setQ(e.target.value)} />
                <div className="chips" role="group" aria-label="Filter by entity">
                    <button className={`chip${entity === '' ? ' on' : ''}`} onClick={() => setEntity('')}>All</button>
                    {entities.map((e) => <button key={e.entity} className={`chip${entity === e.entity ? ' on' : ''}`} onClick={() => setEntity(e.entity)}>{e.entity} <span>{e.n}</span></button>)}
                </div>
            </div>
            {!rows ? <Skeleton rows={6} /> : rows.length === 0 ? <p className="empty">Nothing matches.</p> : (<>
                <table className="stack"><thead><tr><th>When</th><th>Who</th><th>Action</th><th>Entity</th><th /></tr></thead><tbody>
                    {rows.map((r) => <>
                        <tr key={r.id}>
                            <td className="mono" data-label="When">{when(r.at)}</td><td data-label="Who">{r.actor_label}</td>
                            <td className="primary"><b>{r.action}</b></td>
                            <td data-label="Entity">{href(r.entity, r.entity_id) ? <Link to={href(r.entity, r.entity_id)!}>{r.entity}</Link> : r.entity}</td>
                            <td className="num"><button className="btn" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>Detail</button></td>
                        </tr>
                        {open === r.id && <tr key={`${r.id}d`} className="detailrow"><td colSpan={5}><pre className="json">{JSON.stringify(r.detail, null, 2)}</pre></td></tr>}
                    </>)}
                </tbody></table>
                {more && <p style={{ marginTop: 16 }}><button className="btn" onClick={() => void next()}>Load older entries</button></p>}</>)}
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
            <div className="top"><div><h1>Activity</h1><p className="sub">What happened in your workspace, newest first. The full technical record is in the <Link to="/audit">audit log</Link>.</p></div></div>
            {!rows ? <Skeleton rows={6} /> : rows.length === 0 ? <p className="empty">Nothing has happened yet.</p> : (<>
                {groups.map(([d, items]) => (
                    <section className="feed" key={d}><h2>{d}</h2>
                        <ul>{items.map((r) => { const h = href(r.entity, r.entity_id); return (
                            <li key={r.id}><span className="t mono">{new Date(r.at).toLocaleTimeString('de-AT', { hour: '2-digit', minute: '2-digit' })}</span>
                                <span>{h ? <Link to={h}>{sentence(r.action)}</Link> : sentence(r.action)}<span className="muted small"> · {r.actor === 'system' ? 'automatic' : r.actor_label}</span></span></li>); })}</ul>
                    </section>))}
                {more && <p><button className="btn" onClick={() => void next()}>Show earlier</button></p>}</>)}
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
    const run = async () => { const r: { created: number }[] = await api('/automations/run', { method: 'POST', body: {} }); const n = r.reduce((s, x) => s + x.created, 0); setMsg(r.length === 0 ? 'No rule is switched on.' : `Ran ${r.length} rule${r.length === 1 ? '' : 's'}, created ${n} task${n === 1 ? '' : 's'}.`); await load(); };
    if (!d) return <><div className="top"><div><h1>Automations</h1></div></div><Skeleton rows={4} /></>;
    const label: Record<string, string> = { days: 'after days', minScore: 'minimum score' };
    return (
        <>
            <div className="top"><div><h1>Automations</h1><p className="sub">Rules that watch your data and create tasks for you. They never send an email, change an amount or move a lead. All rules start off, and the engine runs every hour.</p></div>
                <div className="actions"><button className="btn primary" onClick={() => void run()}>Run now</button></div></div>
            {msg && <p className="ok" role="status" style={{ marginBottom: 16 }}>{msg}</p>}
            <ul className="rules">{d.rules.map((r: any) => (
                <li key={r.key} className={r.enabled ? 'on' : ''}>
                    <div><h2>{r.name}</h2><p className="muted">{r.description}</p>
                        <div className="rule-meta">
                            {Object.entries(r.params as Record<string, number>).map(([k, v]) => <label className="f inline" key={k}><span>{label[k] ?? k}</span><input type="number" min={0} defaultValue={v} onBlur={(e) => Number(e.target.value) !== v && void param(r.key, k, Number(e.target.value))} /></label>)}
                            <span className="muted small">{r.last_run_at ? `Last run ${when(r.last_run_at)}` : 'Never run'}</span></div></div>
                    <button className={`switch${r.enabled ? ' on' : ''}`} role="switch" aria-checked={r.enabled} aria-label={`${r.name} on or off`} onClick={() => void toggle(r.key, !r.enabled)}><i /></button>
                </li>))}</ul>
            <h2 style={{ margin: '32px 0 12px' }}>Recent runs</h2>
            {d.runs.length === 0 ? <p className="empty">No run yet.</p> : (
                <table className="stack"><thead><tr><th>When</th><th>Rule</th><th className="num">Tasks created</th></tr></thead><tbody>
                    {d.runs.map((r: any) => <tr key={r.id}><td className="mono" data-label="When">{when(r.at)}</td><td className="primary">{d.rules.find((x: any) => x.key === r.rule_key)?.name ?? r.rule_key}</td><td className="num" data-label="Created">{r.created}</td></tr>)}
                </tbody></table>)}
        </>
    );
}
