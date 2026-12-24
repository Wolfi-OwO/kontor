import { flushSync } from 'react-dom';
import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { Skeleton, Select, Empty, ConfirmButton, toast, travel } from '../ui.tsx';
import { api, dateAT, STAGES } from '../api.ts';
import { t, tr } from '../i18n.ts';

const stageName = (k: string) => t(STAGES.find(([x]) => x === k)?.[1] ?? k);

const age = (iso?: string) => { if (!iso) return ''; const d = Math.floor((Date.now() - new Date(iso).getTime()) / 86400000); return d <= 0 ? t('today') : t('{n} d', { n: d }); };

export function Pipeline() {
    const [leads, setLeads] = useState<any[] | null>(null);
    const [moving, setMoving] = useState('');
    const [over, setOver] = useState('');
    const [dragging, setDragging] = useState(false);
    const [picking, setPicking] = useState(false);
    const [picked, setPicked] = useState<Set<string>>(new Set());
    const [params] = useSearchParams();
    const [adding, setAdding] = useState(params.get('add') === '1');
    const load = useCallback(() => api('/leads').then(setLeads), []);
    useEffect(() => { load(); }, [load]);
    const stopPicking = () => { setPicking(false); setPicked(new Set()); };
    const toggle = (id: string) => setPicked((p) => { const n = new Set(p); if (n.has(id)) n.delete(id); else n.add(id); return n; });
    /** Runs one request per lead and reports the outcome once; a failure on one lead (e.g. one with invoices) does not stop the rest. */
    const bulk = async (what: string, run: (id: string) => Promise<unknown>) => {
        const ids = [...picked]; const res = await Promise.allSettled(ids.map(run));
        const failed = res.filter((r) => r.status === 'rejected').length;
        toast(failed ? t('{what}: {done} done, {failed} failed ({reason})', { what, done: ids.length - failed, failed, reason: ((res.find((r) => r.status === 'rejected') as PromiseRejectedResult).reason as Error).message }) : t(ids.length === 1 ? '{what}: 1 lead' : '{what}: {n} leads', { what, n: ids.length }), failed ? 'error' : 'ok');
        stopPicking(); load();
    };
    /** Shows a lead in its new column at once, travelling there from the old one. */
    const shift = (id: string, stage: string, pos: number) => {
        flushSync(() => setMoving(id));
        travel(() => setLeads((all) => all && all.map((l) => (l.id === id ? { ...l, stage, stage_position: pos } : l))), () => setMoving(''));
    };
    const drop = async (stage: string, e: React.DragEvent) => {
        e.preventDefault(); setOver(''); setDragging(false);
        if (!leads) return;
        const id = e.dataTransfer.getData('text/plain');
        const pos = Math.max(0, ...leads.filter((l) => l.stage === stage).map((l) => l.stage_position)) + 1;
        shift(id, stage, pos); // optimistic, reloaded below
        await api(`/leads/${id}/move`, { method: 'POST', body: { stage, position: pos } }).then(() => toast(t('Moved to {stage}', { stage: stageName(stage) })), (x: Error) => toast(t('Could not move the lead: {message}', { message: x.message }), 'error'));
        load();
    };
    return (
        <>
            <div className="top"><div><h1>{t('Pipeline')}</h1><p className="sub"><span className="on-hover">{t('Drag a lead to another stage.')}</span><span className="on-touch">{t('Change a lead’s stage from its card.')}</span> {t('Every move is written to the audit log.')}</p></div>
                <div className="actions">
                    <button className={`btn${picking ? ' primary' : ''}`} aria-pressed={picking} onClick={() => (picking ? stopPicking() : setPicking(true))}>{picking ? t('Done selecting') : t('Select')}</button>
                    <a className="btn" href="/api/leads/export.csv" download>{t('Export CSV')}</a>
                    <label className="btn">{t('Import CSV')}<input type="file" accept=".csv,text/csv" hidden onChange={async (e) => {
                        const f = e.target.files?.[0]; e.target.value = ''; if (!f) return;
                        try {
                            const r = await api<{ added: number; duplicates: number; invalid: { row: number; problem: string }[] }>('/leads/import', { method: 'POST', body: { csv: await f.text() } });
                            toast(t('{added} added, {dups} already there', { added: r.added, dups: r.duplicates }) + (r.invalid.length ? t(', {n} skipped (row {row}: {problem})', { n: r.invalid.length, row: r.invalid[0]!.row, problem: r.invalid[0]!.problem }) : ''), r.invalid.length ? 'error' : 'ok'); load();
                        } catch (x) { toast((x as Error).message, 'error'); }
                    }} /></label>
                    <button className="btn primary" onClick={() => setAdding(!adding)}>{t('Add lead')}</button></div></div>
            {adding && <AddLead onDone={() => { setAdding(false); load(); }} />}
            {picking && (
                <div className="bulkbar" role="region" aria-label={t('Selected leads')}>
                    <b>{t('{n} selected', { n: picked.size })}</b>
                    {picked.size > 0 && <Select aria-label={t('Move selected leads to')} value="" onChange={(e) => { const st = e.target.value; if (st) void bulk(t('Moved to {stage}', { stage: stageName(st) }), (id) => api(`/leads/${id}/move`, { method: 'POST', body: { stage: st, position: 0 } })); }}>
                        <option value="">{t('Move to…')}</option>{STAGES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}</Select>}
                    {picked.size > 0 && <ConfirmButton label={t('Delete')} title={picked.size === 1 ? t('Delete 1 lead?') : t('Delete {n} leads?', { n: picked.size })} body={t('They, their notes, findings and proposals are removed for good. Leads with invoices or projects are kept for your books.')} onConfirm={() => bulk(t('Deleted'), (id) => api(`/leads/${id}`, { method: 'DELETE' }))} />}
                </div>)}
            {!leads ? <Skeleton rows={5} /> : leads.length === 0 && !adding ? <Empty>{t('No leads yet. Use')} <Link to="/discover">{t('Discover leads')}</Link> {t('or add one by hand.')}</Empty> : (
                <><nav className="stage-jump" aria-label={t('Jump to a stage')}>
                    {STAGES.filter(([key]) => leads.some((l) => l.stage === key)).map(([key, label]) => (
                        <button type="button" key={key} data-stage={key} onClick={() => document.querySelector(`.col[data-stage="${key}"]`)?.scrollIntoView({ behavior: matchMedia('(prefers-reduced-motion: reduce)').matches ? 'auto' : 'smooth' })}>{t(label)}<span className="mono">{leads.filter((l) => l.stage === key).length}</span></button>))}
                </nav>
                <div className={`board${dragging ? ' dragging' : ''}`}>
                    {STAGES.map(([key, label]) => {
                        const items = leads.filter((l) => l.stage === key);
                        return (
                            <div key={key} data-stage={key} className={`col${over === key ? ' over' : ''}${items.length === 0 ? ' rail' : ''}`} onDragOver={(e) => { e.preventDefault(); setOver(key); }} onDragLeave={() => setOver('')} onDrop={(e) => drop(key, e)}>
                                <div className="h"><span>{t(label)}</span><span className="mono">{items.length}</span></div>
                                {items.map((l) => (
                                    <Link key={l.id} to={`/leads/${l.id}`} className={`card${picked.has(l.id) ? ' picked' : ''}`} aria-pressed={picking ? picked.has(l.id) : undefined} onClick={(e) => { if (picking) { e.preventDefault(); toggle(l.id); } }} style={l.id === moving ? { viewTransitionName: 'lead-moving' } : undefined} draggable={!picking} onDragStart={(e) => { e.dataTransfer.setData('text/plain', l.id); setDragging(true); }} onDragEnd={() => setDragging(false)}>
                                        <b>{picking && <input type="checkbox" className="pick" checked={picked.has(l.id)} readOnly tabIndex={-1} aria-hidden />}{l.name}</b>
                                        <div className="small">{[l.industry, l.city].filter(Boolean).join(' · ')}</div>
                                        <div className="meta">
                                            {l.effective_score !== null ? <span className={`score ${l.effective_score >= 80 ? 'hot' : l.effective_score >= 60 ? 'high' : l.effective_score < 30 ? 'low' : ''}`} title={t('Lead score, open the lead for the reasons')}>{l.effective_score}</span> : <span>{t('not scored')}</span>}
                                            <span>{age(l.updated_at)}</span>
                                        </div>
                                        <span onClick={(e) => { e.preventDefault(); e.stopPropagation(); }}><Select className="mover" aria-label={t('Move {name} to another stage', { name: l.name })} value={l.stage}
                                            onChange={async (e) => { shift(l.id, e.target.value, 0); await api(`/leads/${l.id}/move`, { method: 'POST', body: { stage: e.target.value, position: 0 } }).then(() => toast(t('Moved to {stage}', { stage: stageName(e.target.value) })), (x: Error) => toast(t('Could not move the lead: {message}', { message: x.message }), 'error')); load(); }}>
                                            {STAGES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}
                                        </Select></span>
                                    </Link>))}
                            </div>);
                    })}
                </div></>)}
        </>
    );
}

function AddLead({ onDone }: { onDone: () => void }) {
    const [err, setErr] = useState('');
    return (
        <form className="form" style={{ marginBottom: 24 }} onSubmit={async (e) => {
            e.preventDefault();
            const f = Object.fromEntries([...new FormData(e.currentTarget)].filter(([, v]) => v !== ''));
            try { await api('/leads', { method: 'POST', body: f }); onDone(); } catch (x) { setErr((x as Error).message); }
        }}>
            <div className="row"><label className="f"><span>{t('Business name')}</span><input name="name" required /></label><label className="f"><span>{t('City')}</span><input name="city" /></label></div>
            <div className="row"><label className="f"><span>{t('Industry')}</span><input name="industry" /></label><label className="f"><span>{t('Website')}</span><input name="website" type="url" placeholder="https://" /></label></div>
            {err && <p className="err" role="alert">{err}</p>}
            <div><button className="btn primary">{t('Save lead')}</button></div>
        </form>
    );
}

export function LeadDetail() {
    const { id } = useParams();
    const nav = useNavigate();
    const [l, setL] = useState<any>(null);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const load = useCallback(() => api(`/leads/${id}`).then(setL), [id]);
    useEffect(() => { load(); }, [load]);
    if (!l) return <Skeleton rows={6} />;
    const analyse = async () => { setBusy(true); setErr(''); try { await api(`/leads/${id}/analyse`, { method: 'POST' }); await load(); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } };
    return (
        <>
            <div className="top"><div><h1>{l.name}</h1><p className="sub">{[l.industry, l.city].filter(Boolean).join(' · ')} · <Link to="/pipeline">{t('Pipeline')}</Link></p></div>
                <div className="actions">
                    <label className="f" style={{ display: 'flex', alignItems: 'center', gap: 8 }}><span>{t('Stage')}</span>
                        <Select value={l.stage} aria-label={t('Pipeline stage')} onChange={async (e) => { await api(`/leads/${id}/move`, { method: 'POST', body: { stage: e.target.value, position: 0 } }); load(); }}>
                            {STAGES.map(([k, label]) => <option key={k} value={k}>{t(label)}</option>)}</Select></label>
                    <button className="btn" disabled={busy || l.findings.length === 0 && Boolean(l.company.website)} title={l.findings.length === 0 && l.company.website ? t('Analyse the website first') : ''}
                        onClick={async () => { setErr(''); try { const r = await api(`/leads/${id}/proposals`, { method: 'POST', body: {} }); nav(`/proposals/${r.id}`); } catch (x) { setErr((x as Error).message); } }}>{t('Create proposal')}</button>
                    <a className="btn" href={`/api/leads/${id}/letter.pdf`} target="_blank" rel="noreferrer">{t('Letter (PDF)')}</a>
                    {!['contacted', 'won', 'lost'].includes(l.stage) && <ConfirmButton label={t('Mark letter posted')} confirmLabel="Mark posted" tone="neutral" title={t('Mark the letter as posted?')} body={t('The lead moves to Contacted and a follow-up task is set for two weeks from now.')} done={t('Marked as posted')}
                        onConfirm={async () => { await api(`/leads/${id}/letter-posted`, { method: 'POST' }); load(); }} />}
                    <button className="btn primary" onClick={analyse} disabled={busy || !l.company.website}>{busy ? t('Analysing') : t('Analyse website')}</button>
                    <ConfirmButton label={t('Delete')} title={t('Delete {name}?', { name: l.name })} body={t('The lead, its notes, findings and proposals are removed for good. Leads with invoices or projects are kept for your books.')} done={t('Lead deleted')} onConfirm={async () => { await api(`/leads/${id}`, { method: 'DELETE' }); nav('/pipeline'); }} /></div></div>
            {err && <p className="err" role="alert">{err}</p>}
            {!l.outreachAllowed && !['won', 'lost'].includes(l.stage) && <div className="notice">{t('Outreach basis:')} <b>{l.lawful_basis === 'none' ? t('none recorded') : l.lawful_basis}</b>. {t("A first email to this business is blocked until a legal basis is set. Phone, letter or the site's contact form remain open.")}</div>}
            <div className="detail">
                <div>
                    <h2>{t('Website findings')}</h2>
                    {l.findings.length === 0 ? <Empty>{l.company.website ? t('Not analysed yet.') : t('This business has no website on record, which is itself the opportunity.')}</Empty> :
                        <table><tbody>{[...l.findings].sort((a: any, b: any) => ['major', 'minor', 'info'].indexOf(a.severity) - ['major', 'minor', 'info'].indexOf(b.severity)).map((f: any) => (
                            <tr key={f.id}><td style={{ width: 70 }}><span className={`tag ${f.severity === 'major' ? 'bad' : f.severity === 'minor' ? 'warn' : ''}`}>{t(f.severity)}</span></td>
                                <td>{tr(f.message)}<div className="small muted mono">{JSON.stringify(f.evidence)} · {t('measured {date}', { date: dateAT(f.measured_at) })}</div></td></tr>))}</tbody></table>}
                </div>
                <div>
                    <h2>{t('Score')} {l.effective_score !== null && <span className="mono">{l.effective_score}/100</span>}</h2>
                    {l.score_explanation.length === 0 ? <p className="muted small">{t('No score yet.')}</p> :
                        <table><tbody>{l.score_explanation.map((p: any, i: number) => <tr key={i}><td>{tr(p.label)}</td><td className="num">+{p.points}</td></tr>)}</tbody></table>}
                    <h2 style={{ marginTop: 28 }}>{t('Record')}</h2>
                    <dl className="kv">
                        <dt>{t('Website')}</dt><dd>{l.company.website ? <a href={l.company.website} target="_blank" rel="noreferrer noopener">{l.company.website}</a> : '–'}</dd>
                        <dt>{t('Address')}</dt><dd>{l.company.street ? `${l.company.street}, ${l.company.postal_code ?? ''} ${l.company.city ?? ''}` : '–'}</dd>
                        <dt>{t('Email')}</dt><dd>{l.company.email ?? '–'}</dd><dt>{t('Phone')}</dt><dd>{l.company.phone ?? '–'}</dd>
                        <dt>{t('Source')}</dt><dd className="mono small">{l.source} {l.source_ref ?? ''}<br />{t('retrieved {date}', { date: dateAT(l.retrieved_at) })}</dd>
                        <dt>{t('Outreach basis')}</dt><dd>{l.lawful_basis}</dd>
                    </dl>
                    <AddressForm company={l.company} onSaved={load} />
                    <h2 style={{ marginTop: 28 }}>{t('Activity')}</h2>
                    <Timeline id={id!} stamp={l.updated_at} />
                    <h2 style={{ marginTop: 28 }}>{t('Tasks')}</h2>
                    {l.tasks.length === 0 ? <p className="muted small">{t('None.')}</p> : <table className="logrows"><tbody>{l.tasks.map((tk: any) => <tr key={tk.id}><td>{tk.title}</td><td className="num">{dateAT(tk.due_at)}</td><td className="row-actions"><ConfirmButton label={t('Delete')} title={t('Delete this task?')} body={tk.title} done={t('Task deleted')} onConfirm={async () => { await api(`/tasks/${tk.id}`, { method: 'DELETE' }); load(); }} /></td></tr>)}</tbody></table>}
                </div>
            </div>
        </>
    );
}

/** Postal address of the business, needed before a letter can be written. */
function AddressForm({ company, onSaved }: { company: any; onSaved: () => void }) {
    const [open, setOpen] = useState(false);
    const [err, setErr] = useState('');
    if (!open) return <button className="btn small" style={{ marginTop: 8 }} onClick={() => setOpen(true)}>{company.street ? t('Edit address') : t('Add address')}</button>;
    return (
        <form className="fields" style={{ marginTop: 12 }} onSubmit={async (e) => {
            e.preventDefault(); setErr('');
            const f = new FormData(e.currentTarget); const v = (k: string) => String(f.get(k) ?? '').trim() || null;
            try { await api(`/companies/${company.id}`, { method: 'PATCH', body: { street: v('street'), postal_code: v('postal_code'), city: v('city') } }); setOpen(false); toast(t('Address saved')); onSaved(); }
            catch (x) { setErr((x as Error).message); }
        }}>
            <label className="f wide"><span>{t('Street and number')}</span><input name="street" defaultValue={company.street ?? ''} autoComplete="off" /></label>
            <label className="f"><span>{t('Postcode')}</span><input name="postal_code" defaultValue={company.postal_code ?? ''} autoComplete="off" /></label>
            <label className="f"><span>{t('City')}</span><input name="city" defaultValue={company.city ?? ''} autoComplete="off" /></label>
            <div className="savebar"><button className="btn primary">{t('Save address')}</button><button type="button" className="btn" onClick={() => setOpen(false)}>{t('Cancel')}</button>{err && <p className="err" role="alert">{err}</p>}</div>
        </form>
    );
}

/** Everything that happened to this lead, newest first. */
function Timeline({ id, stamp }: { id: string; stamp: string }) {
    const [ev, setEv] = useState<{ at: string; kind: string; text: string }[] | null>(null);
    useEffect(() => { api<{ at: string; kind: string; text: string }[]>(`/leads/${id}/timeline`).then(setEv).catch(() => setEv([])); }, [id, stamp]);
    if (!ev) return <Skeleton rows={3} />;
    return (
        <ol className="timeline">
            {ev.map((e, i) => <li key={i}><span className="t mono">{new Date(e.at).toLocaleString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' })}</span><span>{tr(e.text)}</span></li>)}
        </ol>
    );
}
