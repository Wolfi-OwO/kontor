import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, dateAT, eur } from '../api.ts';
import { Chips, Skeleton, Steps, Select, Empty, ConfirmButton } from '../ui.tsx';

const tone = (s: string, overdue?: boolean) => (overdue ? 'bad' : s === 'paid' ? 'good' : s === 'draft' || s === 'cancelled' ? '' : 'warn');
const STEPS: [string, string][] = [['draft', 'Draft'], ['issued', 'Issued'], ['sent', 'Sent'], ['paid', 'Paid']];
const stepOf = (s: string) => (s === 'partially_paid' ? 'sent' : s === 'cancelled' ? 'draft' : s);

export function Invoices() {
    const nav = useNavigate();
    const [rows, setRows] = useState<any[] | null>(null);
    const [f, setF] = useState('all');
    useEffect(() => { api('/invoices').then(setRows); }, []);
    const inv = useMemo(() => (rows ?? []).filter((r) => r.kind === 'invoice'), [rows]);
    const sums = useMemo(() => {
        const live = inv.filter((r) => !['draft', 'cancelled'].includes(r.status));
        const open = live.reduce((s, r) => s + Number(r.gross_cents) - Number(r.paid_cents), 0);
        const late = live.filter((r) => r.overdue).reduce((s, r) => s + Number(r.gross_cents) - Number(r.paid_cents), 0);
        const paid = live.reduce((s, r) => s + Number(r.paid_cents), 0);
        return { open, late, paid };
    }, [inv]);
    const count = (fn: (r: any) => boolean) => (rows ?? []).filter(fn).length;
    const shown = (rows ?? []).filter((r) => f === 'all' || (f === 'draft' && r.status === 'draft') || (f === 'open' && ['issued', 'sent', 'partially_paid'].includes(r.status) && !r.overdue)
        || (f === 'overdue' && r.overdue) || (f === 'paid' && r.status === 'paid'));
    return (
        <>
            <div className="top"><div><h1>Invoices</h1><p className="sub">Issued invoices are locked by the database; corrections are credit notes.</p></div>
                <div className="actions"><Link className="btn primary" to="/invoices/new">New invoice</Link></div></div>
            {!rows ? <Skeleton rows={5} /> : (<>
                <div className="summary"><div><div className="l">Open</div><div className="v">{eur(sums.open)}</div></div>
                    <div><div className="l">Overdue</div><div className={`v${sums.late ? ' bad' : ''}`}>{eur(sums.late)}</div></div><div><div className="l">Paid so far</div><div className="v">{eur(sums.paid)}</div></div></div>
                <Chips value={f} onChange={setF} options={[['all', 'All', rows.length], ['draft', 'Draft', count((r) => r.status === 'draft')],
                    ['open', 'Open', count((r) => ['issued', 'sent', 'partially_paid'].includes(r.status) && !r.overdue)], ['overdue', 'Overdue', count((r) => r.overdue)], ['paid', 'Paid', count((r) => r.status === 'paid')]]} />
                {shown.length === 0 ? <Empty>{rows.length === 0 ? <>No invoices yet. <Link to="/invoices/new">Write the first one.</Link></> : 'Nothing in this filter.'}</Empty> : (
                    <table className="stack"><thead><tr><th>Number</th><th>Customer</th><th>Status</th><th>Due</th><th className="num">Gross</th><th className="num">Paid</th></tr></thead><tbody>
                        {shown.map((r) => <tr key={r.id} className="link" onClick={() => nav(`/invoices/${r.id}`)}>
                            <td className="mono primary"><Link to={`/invoices/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.number ?? 'Draft'}</Link>{r.kind === 'credit_note' && <span className="tag"> credit</span>}</td><td data-label="Customer">{r.company_name}</td>
                            <td data-label="Status"><span className={`tag ${tone(r.status, r.overdue)}`}>{r.overdue ? 'overdue' : r.status.replace('_', ' ')}</span></td><td className="mono small" data-label="Due">{dateAT(r.due_date)}</td>
                            <td className="num" data-label="Gross">{eur(Number(r.gross_cents))}</td><td className="num" data-label="Paid">{eur(Number(r.paid_cents))}</td></tr>)}</tbody></table>)}</>)}
        </>
    );
}

export function NewInvoice() {
    const nav = useNavigate();
    const [companies, setCompanies] = useState<any[]>([]);
    const [lines, setLines] = useState([{ description: '', hours: '1', rate: '' }]);
    const [err, setErr] = useState('');
    useEffect(() => { api('/leads').then((ls) => { const m = new Map(); ls.forEach((l: any) => m.set(l.company_id, l.name)); setCompanies([...m].map(([id, name]) => ({ id, name }))); }); }, []);
    const num = (v: string) => Number(v.replace(',', '.')) || 0;
    // A preview of the net only; the server owns the real totals and the VAT.
    const net = lines.reduce((s, l) => s + Math.round(num(l.hours) * 1000 * Math.round(num(l.rate) * 100) / 1000), 0);
    const set = (i: number, patch: object) => setLines(lines.map((x, j) => (j === i ? { ...x, ...patch } : x)));
    return (
        <>
            <div className="top"><div><h1>New invoice</h1><p className="sub">Saved as a draft. Amounts are calculated on the server in whole cents.</p></div></div>
            <form className="detail" onSubmit={async (e) => {
                e.preventDefault(); setErr('');
                const f = new FormData(e.currentTarget);
                try {
                    const r = await api('/invoices', { method: 'POST', body: { companyId: f.get('company'), serviceFrom: f.get('from'), serviceTo: f.get('to') || undefined,
                        lines: lines.map((l) => ({ description: l.description, quantityMilli: Math.round(num(l.hours) * 1000), unitNetCents: Math.round(num(l.rate) * 100) })) } });
                    nav(`/invoices/${r.id}`);
                } catch (x) { setErr((x as Error).message); }
            }}>
                <div className="form" style={{ maxWidth: 'none' }}>
                    <label className="f"><span>Customer (from your leads)</span><Select name="company" required>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></label>
                    <div className="row"><label className="f"><span>Service from</span><input name="from" type="date" required /></label><label className="f"><span>Service to</span><input name="to" type="date" /></label></div>
                    <h2 style={{ marginTop: 12 }}>Lines</h2>
                    {lines.map((l, i) => (
                        <div className="row" key={i} style={{ alignItems: 'end' }}>
                            <label className="f" style={{ flex: 3, minWidth: 200 }}><span>Description</span><input value={l.description} required onChange={(e) => set(i, { description: e.target.value })} /></label>
                            <label className="f"><span>Quantity</span><input value={l.hours} inputMode="decimal" required onChange={(e) => set(i, { hours: e.target.value })} /></label>
                            <label className="f"><span>Unit net, EUR</span><input value={l.rate} inputMode="decimal" required onChange={(e) => set(i, { rate: e.target.value })} /></label>
                            {lines.length > 1 && <button type="button" className="btn" style={{ flex: '0 0 auto' }} aria-label={`Remove line ${i + 1}`} onClick={() => setLines(lines.filter((_, j) => j !== i))}>Remove</button>}
                        </div>))}
                    <div><button type="button" className="btn" onClick={() => setLines([...lines, { description: '', hours: '1', rate: '' }])}>Add line</button></div>
                    {err && <p className="err" role="alert">{err}</p>}
                </div>
                <aside className="rail"><div className="panel"><h2>Preview</h2>
                    <ul className="ledger" style={{ marginTop: 8 }}><li className="strong"><span>Net</span><span>{eur(net)}</span></li><li><span>VAT</span><span>on issue</span></li></ul>
                    <p className="small muted" style={{ margin: '8px 0 16px' }}>VAT follows your company settings and is added by the server. Nothing is numbered until you issue the draft.</p>
                    <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }}>Save draft</button></div></aside>
            </form>
        </>
    );
}

export function InvoiceDetail() {
    const { id } = useParams();
    const nav = useNavigate();
    const [inv, setInv] = useState<any>(null);
    const [err, setErr] = useState('');
    const [pay, setPay] = useState('');
    const load = useCallback(() => api(`/invoices/${id}`).then(setInv), [id]);
    useEffect(() => { load(); }, [load]);
    if (!inv) return <Skeleton rows={6} />;
    const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); await load(); } catch (x) { setErr((x as Error).message); } };
    const paid = inv.payments.reduce((s: number, p: any) => s + Number(p.amount_cents), 0);
    const open = Number(inv.gross_cents) - paid;
    const live = ['issued', 'sent', 'partially_paid'].includes(inv.status) && inv.kind === 'invoice';
    return (
        <>
            <div className="top"><div><h1 className="mono">{inv.number ?? 'Draft'}</h1><p className="sub">{inv.company_name} · <span className={`tag ${tone(inv.status)}`}>{inv.status.replace('_', ' ')}</span> · <Link to="/invoices">All invoices</Link></p></div>
                <div className="actions">
                    {inv.status === 'draft' && <button className="btn primary" onClick={() => run(() => api(`/invoices/${id}/issue`, { method: 'POST' }))}>Issue invoice</button>}
                    {inv.status !== 'draft' && <a className="btn" href={`/api/invoices/${id}/pdf`} target="_blank" rel="noreferrer">Open PDF</a>}
                    {inv.status === 'issued' && <button className="btn" onClick={() => run(() => api(`/invoices/${id}/mark-sent`, { method: 'POST' }))}>Mark as sent</button>}
                    {live && inv.payments.length === 0 && <ConfirmButton label="Credit note" confirmLabel="Create credit note" title="Cancel with a credit note?" body="The invoice stays on record and a credit note for the full amount is created."
                        onConfirm={async () => { const r = await api(`/invoices/${id}/credit-note`, { method: 'POST' }); location.assign(`/invoices/${r.id}`); }} />}
                    {inv.status === 'draft' && inv.kind === 'invoice' && <ConfirmButton label="Delete draft" title="Delete this draft?" body="Drafts have no number yet, so nothing is missing from your sequence." done="Draft deleted"
                        onConfirm={async () => { await api(`/invoices/${id}`, { method: 'DELETE' }); nav('/invoices'); }} />}
                </div></div>
            {inv.kind === 'invoice' && <Steps label="Invoice progress" steps={STEPS} current={stepOf(inv.status)} />}
            {err && <p className="err" role="alert">{err}</p>}
            {inv.status === 'draft' && <div className="notice">Draft. Issuing assigns the number, freezes seller and customer details and cannot be undone. It is refused while your company data in Settings is incomplete.</div>}
            <div className="detail">
                <div>
                    <table className="stack"><thead><tr><th>Description</th><th className="num">Qty</th><th className="num">Unit</th><th className="num">VAT</th><th className="num">Net</th></tr></thead><tbody>
                        {inv.lines.map((l: any) => <tr key={l.id}><td className="primary">{l.description}</td><td className="num" data-label="Qty">{Number(l.quantity_milli) / 1000}</td><td className="num" data-label="Unit">{eur(Number(l.unit_net_cents))}</td><td className="num" data-label="VAT">{l.vat_rate_bp / 100} %</td><td className="num" data-label="Net">{eur(Number(l.net_cents))}</td></tr>)}</tbody></table>
                    {inv.status !== 'draft' && <ul className="ledger" style={{ marginTop: 20, maxWidth: 380, marginLeft: 'auto' }}>
                        <li><span>Net</span><span>{eur(Number(inv.net_cents))}</span></li><li><span>VAT</span><span>{eur(Number(inv.vat_cents))}</span></li>
                        <li className="strong"><span>Gross</span><span><b>{eur(Number(inv.gross_cents))}</b></span></li><li className={open > 0 ? 'warn' : ''}><span>Still open</span><span>{eur(open)}</span></li></ul>}
                    {inv.exemption_note && <p className="muted small" style={{ marginTop: 12 }}>{inv.exemption_note}</p>}
                </div>
                <aside className="rail">
                    <div className="panel"><h2>Payments</h2>
                        {inv.payments.length === 0 ? <p className="muted small">None recorded.</p> : <ul className="ledger" style={{ margin: '8px 0' }}>{inv.payments.map((p: any) => <li key={p.id}><span>{dateAT(p.paid_on)} · {p.method}</span><span>{eur(Number(p.amount_cents))}</span></li>)}</ul>}
                        {inv.payments.filter((p: any) => !p.receipt_number).map((p: any) => <button key={p.id} className="btn" style={{ marginBottom: 6 }} onClick={() => run(() => api(`/payments/${p.id}/receipt`, { method: 'POST' }))}>Create receipt for {dateAT(p.paid_on)}</button>)}
                        {inv.payments.filter((p: any) => p.receipt_number).map((p: any) => <p className="small" key={p.id}><a href={`/api/payments/${p.id}/receipt.pdf`} target="_blank" rel="noreferrer">Receipt {p.receipt_number}</a></p>)}
                        {live && open > 0 && <form style={{ display: 'grid', gap: 8, marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`/invoices/${id}/payments`, { method: 'POST', body: { amountCents: Math.round(Number(pay.replace(',', '.')) * 100), paidOn: new Date().toISOString().slice(0, 10) } }); setPay(''); }); }}>
                            <label className="f"><span>Payment received today, EUR</span><input value={pay} onChange={(e) => setPay(e.target.value)} inputMode="decimal" placeholder={(open / 100).toFixed(2)} required /></label><button className="btn primary">Record payment</button></form>}
                    </div>
                    <div className="panel"><h2>Dates</h2><dl className="kv" style={{ gridTemplateColumns: '90px 1fr', marginTop: 8 }}>
                        <dt>Issued</dt><dd className="mono small">{dateAT(inv.issue_date)}</dd><dt>Due</dt><dd className="mono small">{dateAT(inv.due_date)}</dd><dt>Service</dt><dd className="mono small">{dateAT(inv.service_from)}{inv.service_to ? ` – ${dateAT(inv.service_to)}` : ''}</dd></dl></div>
                </aside>
            </div>
        </>
    );
}

export function Payments() {
    const [rows, setRows] = useState<any[] | null>(null);
    useEffect(() => { api('/payments').then(setRows); }, []);
    const total = (rows ?? []).reduce((s, p) => s + Number(p.amount_cents), 0);
    return (
        <>
            <div className="top"><div><h1>Payments & receipts</h1><p className="sub">One receipt per payment received.</p></div></div>
            {!rows ? <Skeleton rows={4} /> : rows.length === 0 ? <Empty>No payments recorded yet. Open an issued invoice and record the money when it arrives.</Empty> : (<>
                <div className="summary"><div><div className="l">Received</div><div className="v">{eur(total)}</div></div><div><div className="l">Payments</div><div className="v">{rows.length}</div></div><div><div className="l">Without receipt</div><div className="v">{rows.filter((p) => !p.receipt_number).length}</div></div></div>
                <table className="stack"><thead><tr><th>Date</th><th>Customer</th><th>Invoice</th><th className="num">Amount</th><th className="num">Receipt</th></tr></thead><tbody>
                    {rows.map((p) => <tr key={p.id}><td className="mono small primary">{dateAT(p.paid_on)}</td><td data-label="Customer">{p.company_name}</td><td className="mono small" data-label="Invoice">{p.invoice_number}</td><td className="num" data-label="Amount">{eur(Number(p.amount_cents))}</td>
                        <td className="num" data-label="Receipt">{p.receipt_number ? <a href={`/api/payments/${p.id}/receipt.pdf`} target="_blank" rel="noreferrer">{p.receipt_number}</a> : '–'}</td></tr>)}</tbody></table></>)}
        </>
    );
}
