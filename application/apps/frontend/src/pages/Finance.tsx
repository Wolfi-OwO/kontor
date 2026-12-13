import { useCallback, useEffect, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, dateAT, eur } from '../api.ts';

const tone = (s: string, overdue?: boolean) => (overdue ? 'bad' : s === 'paid' ? 'good' : s === 'draft' || s === 'cancelled' ? '' : 'warn');

export function Invoices() {
    const nav = useNavigate();
    const [rows, setRows] = useState<any[] | null>(null);
    useEffect(() => { api('/invoices').then(setRows); }, []);
    return (
        <>
            <div className="top"><div><h1>Invoices</h1><p className="sub">Issued invoices are locked by the database; corrections are credit notes.</p></div>
                <div className="actions"><Link className="btn primary" to="/invoices/new">New invoice</Link></div></div>
            {rows && (rows.length === 0 ? <p className="empty">No invoices yet.</p> : (
                <table><thead><tr><th>Number</th><th>Customer</th><th>Status</th><th>Due</th><th className="num">Gross</th><th className="num">Paid</th></tr></thead><tbody>
                    {rows.map((r) => <tr key={r.id} className="link" onClick={() => nav(`/invoices/${r.id}`)}>
                        <td className="mono"><Link to={`/invoices/${r.id}`}>{r.number ?? 'draft'}</Link>{r.kind === 'credit_note' && <span className="tag"> credit</span>}</td><td>{r.company_name}</td>
                        <td><span className={`tag ${tone(r.status, r.overdue)}`}>{r.overdue ? 'overdue' : r.status}</span></td><td className="mono small">{dateAT(r.due_date)}</td>
                        <td className="num">{eur(Number(r.gross_cents))}</td><td className="num">{eur(Number(r.paid_cents))}</td></tr>)}</tbody></table>))}
        </>
    );
}

export function NewInvoice() {
    const nav = useNavigate();
    const [companies, setCompanies] = useState<any[]>([]);
    const [lines, setLines] = useState([{ description: '', hours: '1', rate: '' }]);
    const [err, setErr] = useState('');
    useEffect(() => { api('/leads').then((ls) => { const m = new Map(); ls.forEach((l: any) => m.set(l.company_id, l.name)); setCompanies([...m].map(([id, name]) => ({ id, name }))); }); }, []);
    return (
        <>
            <div className="top"><div><h1>New invoice</h1><p className="sub">Saved as a draft. Amounts are calculated on the server in whole cents.</p></div></div>
            <form className="form" style={{ maxWidth: 720 }} onSubmit={async (e) => {
                e.preventDefault(); setErr('');
                const f = new FormData(e.currentTarget);
                try {
                    const r = await api('/invoices', { method: 'POST', body: { companyId: f.get('company'), serviceFrom: f.get('from'), serviceTo: f.get('to') || undefined,
                        lines: lines.map((l) => ({ description: l.description, quantityMilli: Math.round(Number(l.hours.replace(',', '.')) * 1000), unitNetCents: Math.round(Number(l.rate.replace(',', '.')) * 100) })) } });
                    nav(`/invoices/${r.id}`);
                } catch (x) { setErr((x as Error).message); }
            }}>
                <label className="f"><span>Customer (from your leads)</span><select name="company" required>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></label>
                <div className="row"><label className="f"><span>Service from</span><input name="from" type="date" required /></label><label className="f"><span>Service to</span><input name="to" type="date" /></label></div>
                {lines.map((l, i) => (
                    <div className="row" key={i} style={{ alignItems: 'end' }}>
                        <label className="f" style={{ flex: 3 }}><span>Description</span><input value={l.description} required onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, description: e.target.value } : x)))} /></label>
                        <label className="f"><span>Quantity</span><input value={l.hours} inputMode="decimal" required onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, hours: e.target.value } : x)))} /></label>
                        <label className="f"><span>Unit net, EUR</span><input value={l.rate} inputMode="decimal" required onChange={(e) => setLines(lines.map((x, j) => (j === i ? { ...x, rate: e.target.value } : x)))} /></label>
                    </div>))}
                <div><button type="button" className="btn" onClick={() => setLines([...lines, { description: '', hours: '1', rate: '' }])}>Add line</button></div>
                {err && <p className="err" role="alert">{err}</p>}
                <div><button className="btn primary">Save draft</button></div>
            </form>
        </>
    );
}

export function InvoiceDetail() {
    const { id } = useParams();
    const [inv, setInv] = useState<any>(null);
    const [err, setErr] = useState('');
    const [pay, setPay] = useState('');
    const load = useCallback(() => api(`/invoices/${id}`).then(setInv), [id]);
    useEffect(() => { load(); }, [load]);
    if (!inv) return null;
    const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); await load(); } catch (x) { setErr((x as Error).message); } };
    const paid = inv.payments.reduce((s: number, p: any) => s + Number(p.amount_cents), 0);
    const open = Number(inv.gross_cents) - paid;
    const live = ['issued', 'sent', 'partially_paid'].includes(inv.status) && inv.kind === 'invoice';
    return (
        <>
            <div className="top"><div><h1 className="mono">{inv.number ?? 'Draft'}</h1><p className="sub">{inv.company_name} · <span className={`tag ${tone(inv.status)}`}>{inv.status}</span> · <Link to="/invoices">All invoices</Link></p></div>
                <div className="actions">
                    {inv.status === 'draft' && <button className="btn primary" onClick={() => run(() => api(`/invoices/${id}/issue`, { method: 'POST' }))}>Issue invoice</button>}
                    {inv.status !== 'draft' && <a className="btn" href={`/api/invoices/${id}/pdf`} target="_blank" rel="noreferrer">Open PDF</a>}
                    {inv.status === 'issued' && <button className="btn" onClick={() => run(() => api(`/invoices/${id}/mark-sent`, { method: 'POST' }))}>Mark as sent</button>}
                    {live && inv.payments.length === 0 && <button className="btn danger" onClick={() => confirm('Cancel with a credit note? The invoice stays on record.') && run(async () => { const r = await api(`/invoices/${id}/credit-note`, { method: 'POST' }); location.assign(`/invoices/${r.id}`); })}>Credit note</button>}
                </div></div>
            {err && <p className="err" role="alert">{err}</p>}
            {inv.status === 'draft' && <div className="notice">Draft. Issuing assigns the number, freezes seller and customer details and cannot be undone. It is refused while your company data in Settings is incomplete.</div>}
            <table><thead><tr><th>#</th><th>Description</th><th className="num">Qty</th><th className="num">Unit</th><th className="num">VAT</th><th className="num">Net</th></tr></thead><tbody>
                {inv.lines.map((l: any) => <tr key={l.id}><td className="mono muted">{l.position}</td><td>{l.description}</td><td className="num">{Number(l.quantity_milli) / 1000}</td><td className="num">{eur(Number(l.unit_net_cents))}</td><td className="num">{l.vat_rate_bp / 100} %</td><td className="num">{eur(Number(l.net_cents))}</td></tr>)}</tbody></table>
            {inv.status !== 'draft' && <dl className="kv" style={{ marginTop: 20, maxWidth: 360, marginLeft: 'auto' }}><dt>Net</dt><dd className="mono">{eur(Number(inv.net_cents))}</dd><dt>VAT</dt><dd className="mono">{eur(Number(inv.vat_cents))}</dd><dt><b>Gross</b></dt><dd className="mono"><b>{eur(Number(inv.gross_cents))}</b></dd><dt>Open</dt><dd className="mono">{eur(open)}</dd></dl>}
            {inv.exemption_note && <p className="muted small" style={{ marginTop: 12 }}>{inv.exemption_note}</p>}
            {inv.payments.length > 0 && <><h2 style={{ marginTop: 28, marginBottom: 8 }}>Payments</h2><table><tbody>{inv.payments.map((p: any) => <tr key={p.id}><td className="mono small">{dateAT(p.paid_on)}</td><td>{p.method}</td><td className="num">{eur(Number(p.amount_cents))}</td>
                <td className="num">{p.receipt_number ? <a href={`/api/payments/${p.id}/receipt.pdf`} target="_blank" rel="noreferrer">{p.receipt_number}</a> : <button className="btn" onClick={() => run(() => api(`/payments/${p.id}/receipt`, { method: 'POST' }))}>Create receipt</button>}</td></tr>)}</tbody></table></>}
            {live && open > 0 && <form className="row" style={{ marginTop: 24, maxWidth: 480, alignItems: 'end' }} onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`/invoices/${id}/payments`, { method: 'POST', body: { amountCents: Math.round(Number(pay.replace(',', '.')) * 100), paidOn: new Date().toISOString().slice(0, 10) } }); setPay(''); }); }}>
                <label className="f"><span>Record payment received today, EUR</span><input value={pay} onChange={(e) => setPay(e.target.value)} inputMode="decimal" placeholder={(open / 100).toFixed(2)} required /></label><button className="btn primary" style={{ flex: '0 0 auto' }}>Record</button></form>}
        </>
    );
}

export function Payments() {
    const [rows, setRows] = useState<any[] | null>(null);
    useEffect(() => { api('/payments').then(setRows); }, []);
    return (
        <>
            <div className="top"><div><h1>Payments & receipts</h1><p className="sub">One receipt per payment received.</p></div></div>
            {rows && (rows.length === 0 ? <p className="empty">No payments recorded yet.</p> : <table><thead><tr><th>Date</th><th>Customer</th><th>Invoice</th><th className="num">Amount</th><th className="num">Receipt</th></tr></thead><tbody>
                {rows.map((p) => <tr key={p.id}><td className="mono small">{dateAT(p.paid_on)}</td><td>{p.company_name}</td><td className="mono small">{p.invoice_number}</td><td className="num">{eur(Number(p.amount_cents))}</td>
                    <td className="num">{p.receipt_number ? <a href={`/api/payments/${p.id}/receipt.pdf`} target="_blank" rel="noreferrer">{p.receipt_number}</a> : '–'}</td></tr>)}</tbody></table>)}
        </>
    );
}
