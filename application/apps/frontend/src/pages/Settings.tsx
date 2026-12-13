import { useEffect, useState } from 'react';
import { api } from '../api.ts';

const FIELDS: [string, string][] = [['legal_name', 'Legal name'], ['trade_name', 'Trade name'], ['street', 'Street and number'], ['postal_code', 'Postal code'], ['city', 'City'],
    ['email', 'Email'], ['phone', 'Phone'], ['website', 'Website'], ['tax_number', 'Tax number'], ['vat_id', 'UID (ATU…)'], ['register_number', 'Register number'], ['iban', 'IBAN'], ['bic', 'BIC'], ['invoice_footer', 'Invoice footer']];

export function SettingsPage() {
    const [s, setS] = useState<any>(null);
    const [err, setErr] = useState(''); const [saved, setSaved] = useState(false);
    useEffect(() => { api('/settings').then(setS); }, []);
    if (!s) return null;
    const c = s.company;
    return (
        <>
            <div className="top"><div><h1>Settings</h1><p className="sub">Company data printed on every invoice. Nothing is pre-filled or guessed.</p></div></div>
            {s.invoicingBlockedBy.length > 0 && <div className="notice">Invoicing is blocked. Missing: <b>{s.invoicingBlockedBy.join(', ')}</b>.</div>}
            <form className="form" onSubmit={async (e) => {
                e.preventDefault(); setErr(''); setSaved(false);
                const f = new FormData(e.currentTarget); const body: Record<string, unknown> = {};
                FIELDS.forEach(([k]) => { const v = String(f.get(k) ?? '').trim(); body[k] = v === '' ? null : v; });
                body.vat_regime = f.get('vat_regime'); body.payment_terms_days = Number(f.get('payment_terms_days')); body.default_vat_rate_bp = Number(f.get('default_vat_rate_bp'));
                try { setS(await api('/settings', { method: 'PUT', body })); setSaved(true); } catch (x: any) { setErr(x.issues ? x.issues.map((i: any) => `${i.path.join('.')}: ${i.message}`).join('; ') : x.message); }
            }}>
                {FIELDS.map(([k, l]) => <label className="f" key={k}><span>{l}</span><input name={k} defaultValue={c[k] ?? ''} /></label>)}
                <label className="f"><span>VAT regime</span><select name="vat_regime" defaultValue={c.vat_regime}><option value="unset">Not decided</option><option value="standard">Standard (charges VAT)</option><option value="small_business">Small business exemption</option></select></label>
                <div className="row"><label className="f"><span>Default VAT, basis points (2000 = 20 %)</span><input name="default_vat_rate_bp" type="number" defaultValue={c.default_vat_rate_bp} /></label>
                    <label className="f"><span>Payment terms, days</span><input name="payment_terms_days" type="number" defaultValue={c.payment_terms_days} /></label></div>
                {err && <p className="err" role="alert">{err}</p>}{saved && <p className="ok">Saved.</p>}
                <div><button className="btn primary">Save settings</button></div>
            </form>
        </>
    );
}
