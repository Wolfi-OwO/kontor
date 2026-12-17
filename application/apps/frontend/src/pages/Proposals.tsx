import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, dateAT, eur } from '../api.ts';
import { Chips, Skeleton, Steps, Empty, ConfirmButton } from '../ui.tsx';

const STEPS: [string, string][] = [['draft', 'Draft'], ['approved', 'Approved'], ['sent', 'Sent'], ['accepted', 'Accepted']];

const tone = (s: string) => (s === 'accepted' ? 'good' : s === 'declined' || s === 'expired' ? 'bad' : s === 'draft' ? '' : 'warn');

export function Proposals() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [f, setF] = useState('all');
    useEffect(() => { api('/proposals').then(setRows); }, []);
    const n = (...s: string[]) => (rows ?? []).filter((r) => s.includes(r.status)).length;
    const open = (rows ?? []).filter((r) => ['approved', 'sent'].includes(r.status)).reduce((s, r) => s + Number(r.total_net_cents), 0);
    const shown = (rows ?? []).filter((r) => f === 'all' || (f === 'open' ? ['approved', 'sent'].includes(r.status) : r.status === f));
    return (
        <>
            <div className="top"><div><h1>Proposals</h1><p className="sub">Created from a lead's analysis. Nothing leaves the system until you approve it.</p></div></div>
            {!rows ? <Skeleton rows={4} /> : rows.length === 0 ? <Empty>No proposals yet. Open an analysed lead in the <Link to="/pipeline">pipeline</Link> and create one.</Empty> : (<>
                <div className="summary"><div><div className="l">Waiting for an answer</div><div className="v">{eur(open)}</div></div><div><div className="l">Accepted</div><div className="v">{n('accepted')}</div></div><div><div className="l">Drafts</div><div className="v">{n('draft')}</div></div></div>
                <Chips value={f} onChange={setF} options={[['all', 'All', rows.length], ['draft', 'Draft', n('draft')], ['open', 'Open', n('approved', 'sent')], ['accepted', 'Accepted', n('accepted')], ['declined', 'Declined', n('declined')]]} />
                {shown.length === 0 ? <Empty>Nothing in this filter.</Empty> : (
                    <table className="stack"><thead><tr><th>Proposal</th><th>Customer</th><th>Status</th><th>Valid until</th><th className="num">Net</th></tr></thead><tbody>
                        {shown.map((r) => <tr key={r.id}><td className="primary"><Link to={`/proposals/${r.id}`}>{r.title}</Link></td><td data-label="Customer">{r.company_name}</td>
                            <td data-label="Status"><span className={`tag ${tone(r.status)}`}>{r.status}</span></td><td className="mono small" data-label="Valid until">{dateAT(r.valid_until)}</td><td className="num" data-label="Net">{Number(r.total_net_cents) ? eur(Number(r.total_net_cents)) : <span className="muted">no price yet</span>}</td></tr>)}
                    </tbody></table>)}</>)}
        </>
    );
}

interface Item { description: string; quantityMilli: number; unitNetCents: number; optional: boolean }
interface Section { key: string; title: string; text: string }

export function ProposalDetail() {
    const { id } = useParams();
    const nav = useNavigate();
    const [p, setP] = useState<any>(null);
    const [title, setTitle] = useState('');
    const [valid, setValid] = useState('');
    const [sections, setSections] = useState<Section[]>([]);
    const [items, setItems] = useState<Item[]>([]);
    const [terms, setTerms] = useState('');
    const [err, setErr] = useState(''); const [ok, setOk] = useState('');
    const apply = (r: any) => { setP(r); setTitle(r.title); setValid(r.valid_until ? String(r.valid_until).slice(0, 10) : ''); setSections(r.body.sections ?? []); setItems(r.body.items ?? []); setTerms(r.body.terms ?? ''); };
    const load = useCallback(() => api(`/proposals/${id}`).then(apply), [id]);
    useEffect(() => { load(); }, [load]);
    if (!p) return <Skeleton rows={6} />;
    const draft = p.status === 'draft';
    const run = async (fn: () => Promise<unknown>, done = '') => { setErr(''); setOk(''); try { await fn(); await load(); setOk(done); } catch (x) { setErr((x as Error).message); } };
    const save = () => run(() => api(`/proposals/${id}`, { method: 'PATCH', body: { title, valid_until: valid || null, sections, items, terms } }), 'Saved.');
    const net = items.filter((i) => !i.optional).reduce((s, i) => s + Math.round((i.quantityMilli * i.unitNetCents) / 1000), 0);
    return (
        <>
            <div className="top"><div><h1>{p.title}</h1><p className="sub">{p.company_name} · <span className={`tag ${tone(p.status)}`}>{p.status}</span> · written by {p.body.provider} · <Link to="/proposals">All proposals</Link></p></div>
                <div className="actions">
                    <a className="btn" href={`/api/proposals/${id}/pdf`} target="_blank" rel="noreferrer">Open PDF</a>
                    <ConfirmButton label="Delete" done="Proposal deleted" title="Delete this proposal?" body="It is removed for good. Accepted proposals, and ones an invoice refers to, are kept." onConfirm={async () => { await api(`/proposals/${id}`, { method: 'DELETE' }); nav('/proposals'); }} />
                    {draft && <button className="btn" onClick={save}>Save</button>}
                    {draft && <button className="btn primary" onClick={() => run(async () => { await save(); await api(`/proposals/${id}/approve`, { method: 'POST' }); }, 'Approved. It is now frozen.')}>Approve</button>}
                    {(p.status === 'approved' || p.status === 'sent') && <>
                        <button className="btn primary" onClick={() => run(async () => { const r = await api(`/proposals/${id}/accept`, { method: 'POST' }); nav(`/projects/${r.projectId}`); })}>Mark accepted</button>
                        <button className="btn danger" onClick={() => run(() => api(`/proposals/${id}/decline`, { method: 'POST' }))}>Mark declined</button></>}
                </div></div>
            {!['declined', 'expired'].includes(p.status) && <Steps label="Proposal progress" steps={STEPS} current={p.status} />}
            {err && <p className="err" role="alert">{err}</p>}{ok && <p className="ok">{ok}</p>}
            {draft ? <div className="notice">Draft. Every sentence here is built from the lead's measured findings. Read it, change it, add your prices, then approve. Prices are never suggested.</div>
                : <div className="notice">Approved proposals are frozen. {p.status === 'approved' && 'Sending by email needs Gmail, which is not connected yet; download the PDF to send it yourself.'}</div>}
            <div className="detail">
                <div>
                    <label className="f"><span>Title</span><input value={title} disabled={!draft} onChange={(e) => setTitle(e.target.value)} /></label>
                    {sections.map((s, i) => (
                        <label className="f" key={s.key + i} style={{ marginTop: 16 }}><span>{s.title}</span>
                            <textarea rows={Math.max(3, Math.min(10, s.text.split('\n').length + 1))} value={s.text} disabled={!draft}
                                onChange={(e) => setSections(sections.map((x, j) => (j === i ? { ...x, text: e.target.value } : x)))} /></label>))}
                    <label className="f" style={{ marginTop: 16 }}><span>Terms (payment, validity, anything else)</span><textarea rows={3} value={terms} disabled={!draft} onChange={(e) => setTerms(e.target.value)} /></label>
                </div>
                <aside className="rail panel">
                    <h2>Prices</h2>
                    <p className="muted small" style={{ marginBottom: 8 }}>Net, in EUR. Optional lines are shown but not added to the total.</p>
                    {items.map((it, i) => (
                        <div key={i} style={{ display: 'grid', gap: 6, padding: '10px 0', borderTop: '1px solid var(--line)' }}>
                            <input value={it.description} disabled={!draft} placeholder="Description" aria-label="Item description" onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} />
                            <div className="row" style={{ alignItems: 'center' }}>
                                <input defaultValue={it.quantityMilli / 1000} disabled={!draft} inputMode="decimal" aria-label="Quantity" onBlur={(e) => setItems(items.map((x, j) => (j === i ? { ...x, quantityMilli: Math.max(1, Math.round(Number(e.target.value.replace(',', '.')) * 1000)) } : x)))} />
                                <input defaultValue={(it.unitNetCents / 100).toFixed(2)} disabled={!draft} inputMode="decimal" aria-label="Unit price" onBlur={(e) => setItems(items.map((x, j) => (j === i ? { ...x, unitNetCents: Math.round(Number(e.target.value.replace(',', '.')) * 100) } : x)))} />
                                <label className="small" style={{ flex: '0 0 auto', display: 'flex', gap: 6, alignItems: 'center' }}><input type="checkbox" style={{ width: 16, height: 16 }} checked={it.optional} disabled={!draft} onChange={(e) => setItems(items.map((x, j) => (j === i ? { ...x, optional: e.target.checked } : x)))} />optional</label>
                                {draft && <button className="btn" onClick={() => setItems(items.filter((_, j) => j !== i))} aria-label="Remove line">Remove</button>}
                            </div>
                        </div>))}
                    {draft && <button className="btn" onClick={() => setItems([...items, { description: '', quantityMilli: 1000, unitNetCents: 0, optional: false }])}>Add price line</button>}
                    <dl className="kv" style={{ marginTop: 20 }}><dt>Total net</dt><dd className="mono"><b>{eur(net)}</b></dd><dt>Valid until</dt>
                        <dd><input type="date" value={valid} disabled={!draft} onChange={(e) => setValid(e.target.value)} style={{ maxWidth: 170 }} /></dd></dl>
                </aside>
            </div>
        </>
    );
}
