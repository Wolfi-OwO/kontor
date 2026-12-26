import { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { api, dateAT, eur } from '../api.ts';
import { Chips, Skeleton, Steps, Select, Empty, ConfirmButton } from '../ui.tsx';
import { t } from '../i18n.ts';

const tone = (s: string, overdue?: boolean) => (overdue ? 'bad' : s === 'paid' ? 'good' : s === 'draft' || s === 'cancelled' ? '' : 'warn');
const STEPS: [string, string][] = [['draft', 'Draft'], ['issued', 'Issued'], ['sent', 'Sent'], ['paid', 'Paid']];
const stepOf = (s: string) => (s === 'partially_paid' ? 'sent' : s === 'cancelled' ? 'draft' : s);

const methodName = (m: string) => ({ bank_transfer: t('Bank transfer'), cash: t('Cash'), card: t('Card'), other: t('Other') })[m] ?? m;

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
            <div className="top"><div><h1>{t('Invoices')}</h1><p className="sub">{t('Issued invoices are locked by the database; corrections are credit notes.')}</p></div>
                <div className="actions"><Link className="btn primary" to="/invoices/new">{t('New invoice')}</Link></div></div>
            {!rows ? <Skeleton rows={5} /> : (<>
                <div className="summary"><div><div className="l">{t('Open')}</div><div className="v">{eur(sums.open)}</div></div>
                    <div><div className="l">{t('Overdue')}</div><div className={`v${sums.late ? ' bad' : ''}`}>{eur(sums.late)}</div></div><div><div className="l">{t('Paid so far')}</div><div className="v">{eur(sums.paid)}</div></div></div>
                <Chips value={f} onChange={setF} options={[['all', t('All'), rows.length], ['draft', t('Draft'), count((r) => r.status === 'draft')],
                    ['open', t('Open'), count((r) => ['issued', 'sent', 'partially_paid'].includes(r.status) && !r.overdue)], ['overdue', t('Overdue'), count((r) => r.overdue)], ['paid', t('Paid'), count((r) => r.status === 'paid')]]} />
                {shown.length === 0 ? <Empty>{rows.length === 0 ? <>{t('No invoices yet.')} <Link to="/invoices/new">{t('Write the first one.')}</Link></> : t('Nothing in this filter.')}</Empty> : (
                    <table className="stack"><thead><tr><th>{t('Number')}</th><th>{t('Customer')}</th><th>{t('Status')}</th><th>{t('Due')}</th><th className="num">{t('Gross')}</th><th className="num">{t('Paid')}</th></tr></thead><tbody>
                        {shown.map((r) => <tr key={r.id} className="link" onClick={() => nav(`/invoices/${r.id}`)}>
                            <td className="mono primary"><Link to={`/invoices/${r.id}`} onClick={(e) => e.stopPropagation()}>{r.number ?? t('Draft')}</Link>{r.kind === 'credit_note' && <span className="tag"> {t('credit')}</span>}</td><td data-label={t('Customer')}>{r.company_name}</td>
                            <td data-label={t('Status')}><span className={`tag ${tone(r.status, r.overdue)}`}>{r.overdue ? t('overdue') : t(r.status.replace('_', ' '))}</span></td><td className="mono small" data-label={t('Due')}>{dateAT(r.due_date)}</td>
                            <td className="num" data-label={t('Gross')}>{eur(Number(r.gross_cents))}</td><td className="num" data-label={t('Paid')}>{eur(Number(r.paid_cents))}</td></tr>)}</tbody></table>)}</>)}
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
            <div className="top"><div><h1>{t('New invoice')}</h1><p className="sub">{t('Saved as a draft. Amounts are calculated on the server in whole cents.')}</p></div></div>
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
                    <label className="f"><span>{t('Customer (from your leads)')}</span><Select name="company" required>{companies.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</Select></label>
                    <div className="row"><label className="f"><span>{t('Service from')}</span><input name="from" type="date" required /></label><label className="f"><span>{t('Service to')}</span><input name="to" type="date" /></label></div>
                    <h2 style={{ marginTop: 12 }}>{t('Lines')}</h2>
                    {lines.map((l, i) => (
                        <div className="row" key={i} style={{ alignItems: 'end' }}>
                            <label className="f" style={{ flex: 3, minWidth: 200 }}><span>{t('Description')}</span><input value={l.description} required onChange={(e) => set(i, { description: e.target.value })} /></label>
                            <label className="f"><span>{t('Quantity')}</span><input value={l.hours} inputMode="decimal" required onChange={(e) => set(i, { hours: e.target.value })} /></label>
                            <label className="f"><span>{t('Unit net, EUR')}</span><input value={l.rate} inputMode="decimal" required onChange={(e) => set(i, { rate: e.target.value })} /></label>
                            {lines.length > 1 && <button type="button" className="btn" style={{ flex: '0 0 auto' }} aria-label={t('Remove line {n}', { n: i + 1 })} onClick={() => setLines(lines.filter((_, j) => j !== i))}>{t('Remove')}</button>}
                        </div>))}
                    <div><button type="button" className="btn" onClick={() => setLines([...lines, { description: '', hours: '1', rate: '' }])}>{t('Add line')}</button></div>
                    {err && <p className="err" role="alert">{err}</p>}
                </div>
                <aside className="rail"><div className="panel"><h2>{t('Preview')}</h2>
                    <ul className="ledger" style={{ marginTop: 8 }}><li className="strong"><span>{t('Net')}</span><span>{eur(net)}</span></li><li><span>{t('VAT')}</span><span>{t('on issue')}</span></li></ul>
                    <p className="small muted" style={{ margin: '8px 0 16px' }}>{t('VAT follows your company settings and is added by the server. Nothing is numbered until you issue the draft.')}</p>
                    <button className="btn primary" style={{ width: '100%', justifyContent: 'center' }}>{t('Save draft')}</button></div></aside>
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
    const [fresh, setFresh] = useState(false); // money just arrived or the invoice was just issued
    const load = useCallback(() => api(`/invoices/${id}`).then(setInv), [id]);
    useEffect(() => { load(); }, [load]);
    if (!inv) return <Skeleton rows={6} />;
    const run = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); await load(); } catch (x) { setErr((x as Error).message); } };
    const paid = inv.payments.reduce((s: number, p: any) => s + Number(p.amount_cents), 0);
    const open = Number(inv.gross_cents) - paid;
    const live = ['issued', 'sent', 'partially_paid'].includes(inv.status) && inv.kind === 'invoice';
    return (
        <>
            <div className="top"><div><h1 className="mono">{inv.number ?? t('Draft')}</h1><p className="sub">{inv.company_name} · <span key={inv.status} className={`tag ${tone(inv.status)}${fresh ? ' stamped' : ''}`}>{t(inv.status.replace('_', ' '))}</span> · <Link to="/invoices">{t('All invoices')}</Link></p></div>
                <div className="actions">
                    {inv.status === 'draft' && <button className="btn primary" onClick={() => run(async () => { await api(`/invoices/${id}/issue`, { method: 'POST' }); setFresh(true); })}>{t('Issue invoice')}</button>}
                    {inv.status !== 'draft' && <a className="btn" href={`/api/invoices/${id}/pdf`} target="_blank" rel="noreferrer">{t('Open PDF')}</a>}
                    {inv.status === 'issued' && <button className="btn" onClick={() => run(() => api(`/invoices/${id}/mark-sent`, { method: 'POST' }))}>{t('Mark as sent')}</button>}
                    {live && inv.payments.length === 0 && <ConfirmButton label={t('Credit note')} confirmLabel="Create credit note" title={t('Cancel with a credit note?')} body={t('The invoice stays on record and a credit note for the full amount is created.')}
                        onConfirm={async () => { const r = await api(`/invoices/${id}/credit-note`, { method: 'POST' }); location.assign(`/invoices/${r.id}`); }} />}
                    {inv.status === 'draft' && inv.kind === 'invoice' && <ConfirmButton label={t('Delete draft')} title={t('Delete this draft?')} body={t('Drafts have no number yet, so nothing is missing from your sequence.')} done={t('Draft deleted')}
                        onConfirm={async () => { await api(`/invoices/${id}`, { method: 'DELETE' }); nav('/invoices'); }} />}
                </div></div>
            {inv.kind === 'invoice' && <Steps label={t('Invoice progress')} steps={STEPS.map(([k, n]) => [k, t(n)] as [string, string])} current={stepOf(inv.status)} />}
            {err && <p className="err" role="alert">{err}</p>}
            {inv.status === 'draft' && <div className="notice">{t('Draft. Issuing assigns the number, freezes seller and customer details and cannot be undone. It is refused while your company data in Settings is incomplete.')}</div>}
            <div className="detail">
                <div>
                    <table className="stack"><thead><tr><th>{t('Description')}</th><th className="num">{t('Qty')}</th><th className="num">{t('Unit')}</th><th className="num">{t('VAT')}</th><th className="num">{t('Net')}</th></tr></thead><tbody>
                        {inv.lines.map((l: any) => <tr key={l.id}><td className="primary">{l.description}</td><td className="num" data-label={t('Qty')}>{Number(l.quantity_milli) / 1000}</td><td className="num" data-label={t('Unit')}>{eur(Number(l.unit_net_cents))}</td><td className="num" data-label={t('VAT')}>{l.vat_rate_bp / 100} %</td><td className="num" data-label={t('Net')}>{eur(Number(l.net_cents))}</td></tr>)}</tbody></table>
                    {inv.status !== 'draft' && <ul className="ledger" style={{ marginTop: 20, maxWidth: 380, marginLeft: 'auto' }}>
                        <li><span>{t('Net')}</span><span>{eur(Number(inv.net_cents))}</span></li><li><span>{t('VAT')}</span><span>{eur(Number(inv.vat_cents))}</span></li>
                        <li className="strong"><span>{t('Gross')}</span><span><b>{eur(Number(inv.gross_cents))}</b></span></li><li className={open > 0 ? 'warn' : ''}><span>{t('Still open')}</span><span>{eur(open)}</span></li></ul>}
                    {inv.exemption_note && <p className="muted small" style={{ marginTop: 12 }}>{inv.exemption_note}</p>}
                </div>
                <aside className="rail">
                    <div className="panel"><h2>{t('Payments')}</h2>
                        {inv.payments.length === 0 ? <p className="muted small">{t('None recorded.')}</p> : <ul className="ledger" style={{ margin: '8px 0' }}>{inv.payments.map((p: any, i: number) => <li key={p.id} className={fresh && i === inv.payments.length - 1 ? 'fresh' : undefined}><span>{dateAT(p.paid_on)} · {methodName(p.method)}</span><span>{eur(Number(p.amount_cents))}</span></li>)}</ul>}
                        {inv.payments.filter((p: any) => !p.receipt_number).map((p: any) => <button key={p.id} className="btn" style={{ marginBottom: 6 }} onClick={() => run(() => api(`/payments/${p.id}/receipt`, { method: 'POST' }))}>{t('Create receipt for {date}', { date: dateAT(p.paid_on) })}</button>)}
                        {inv.payments.filter((p: any) => p.receipt_number).map((p: any) => <p className="small" key={p.id}><a href={`/api/payments/${p.id}/receipt.pdf`} target="_blank" rel="noreferrer">{t('Receipt {number}', { number: p.receipt_number })}</a></p>)}
                        {live && open > 0 && <form style={{ display: 'grid', gap: 8, marginTop: 12 }} onSubmit={(e) => { e.preventDefault(); run(async () => { await api(`/invoices/${id}/payments`, { method: 'POST', body: { amountCents: Math.round(Number(pay.replace(',', '.')) * 100), paidOn: new Date().toISOString().slice(0, 10) } }); setPay(''); setFresh(true); }); }}>
                            <label className="f"><span>{t('Payment received today, EUR')}</span><input value={pay} onChange={(e) => setPay(e.target.value)} inputMode="decimal" placeholder={(open / 100).toFixed(2)} required /></label><button className="btn primary">{t('Record payment')}</button></form>}
                    </div>
                    <div className="panel"><h2>{t('Dates')}</h2><dl className="kv" style={{ gridTemplateColumns: '90px 1fr', marginTop: 8 }}>
                        <dt>{t('Issued')}</dt><dd className="mono small">{dateAT(inv.issue_date)}</dd><dt>{t('Due')}</dt><dd className="mono small">{dateAT(inv.due_date)}</dd><dt>{t('Service')}</dt><dd className="mono small">{dateAT(inv.service_from)}{inv.service_to ? ` – ${dateAT(inv.service_to)}` : ''}</dd></dl></div>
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
            <div className="top"><div><h1>{t('Payments & receipts')}</h1><p className="sub">{t('One receipt per payment received.')}</p></div></div>
            {!rows ? <Skeleton rows={4} /> : rows.length === 0 ? <Empty>{t('No payments recorded yet. Open an issued invoice and record the money when it arrives.')}</Empty> : (<>
                <div className="summary"><div><div className="l">{t('Received')}</div><div className="v">{eur(total)}</div></div><div><div className="l">{t('Payments')}</div><div className="v">{rows.length}</div></div><div><div className="l">{t('Without receipt')}</div><div className="v">{rows.filter((p) => !p.receipt_number).length}</div></div></div>
                <table className="stack"><thead><tr><th>{t('Date')}</th><th>{t('Customer')}</th><th>{t('Invoice')}</th><th className="num">{t('Amount')}</th><th className="num">{t('Receipt')}</th></tr></thead><tbody>
                    {rows.map((p) => <tr key={p.id}><td className="mono small primary">{dateAT(p.paid_on)}</td><td data-label={t('Customer')}>{p.company_name}</td><td className="mono small" data-label={t('Invoice')}>{p.invoice_number}</td><td className="num" data-label={t('Amount')}>{eur(Number(p.amount_cents))}</td>
                        <td className="num" data-label={t('Receipt')}>{p.receipt_number ? <a href={`/api/payments/${p.id}/receipt.pdf`} target="_blank" rel="noreferrer">{p.receipt_number}</a> : '–'}</td></tr>)}</tbody></table></>)}
        </>
    );
}
