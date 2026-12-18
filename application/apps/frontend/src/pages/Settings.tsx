import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { Skeleton, Select, ConfirmButton } from '../ui.tsx';
import { t } from '../i18n.ts';

type Field = [string, string, boolean?];
const SECTIONS: { title: string; note: string; fields: Field[] }[] = [
    { title: 'Company', note: 'Printed in the header and footer of every document.', fields: [['legal_name', 'Legal name', true], ['trade_name', 'Trade name'], ['street', 'Street and number'], ['postal_code', 'Postal code'], ['city', 'City'], ['email', 'Email'], ['phone', 'Phone'], ['website', 'Website']] },
    { title: 'Registration', note: 'Required before the first invoice can be issued. Check the exact wording with your accountant.', fields: [['tax_number', 'Tax number'], ['vat_id', 'UID (ATU…)'], ['register_number', 'Register number']] },
    { title: 'Bank', note: 'Shown as the payment target on invoices.', fields: [['iban', 'IBAN'], ['bic', 'BIC']] },
    { title: 'Invoice text', note: 'Free text above the page number, for example a thank-you line.', fields: [['invoice_footer', 'Invoice footer', true]] },
];
const FIELDS: [string, string][] = SECTIONS.flatMap((x) => x.fields.map(([k, l]) => [k, l] as [string, string]));

export function SettingsPage({ readOnly = false }: { readOnly?: boolean }) {
    const [s, setS] = useState<any>(null);
    const [err, setErr] = useState(''); const [saved, setSaved] = useState(false);
    useEffect(() => { api('/settings').then(setS); }, []);
    if (!s) return <Skeleton rows={6} />;
    const c = s.company;
    return (
        <>
            <div className="top"><div><h1>{t('Settings')}</h1><p className="sub">{t('Company data printed on every invoice. Nothing is pre-filled or guessed.')}</p></div></div>
            {s.invoicingBlockedBy.length > 0 && <div className="notice">{t('Invoicing is blocked. Missing:')} <b>{s.invoicingBlockedBy.map((m: string) => t(m)).join(', ')}</b>.</div>}
            <form onSubmit={async (e) => {
                e.preventDefault(); setErr(''); setSaved(false);
                const f = new FormData(e.currentTarget); const body: Record<string, unknown> = {};
                FIELDS.forEach(([k]) => { const v = String(f.get(k) ?? '').trim(); body[k] = v === '' ? null : v; });
                body.vat_regime = f.get('vat_regime'); body.payment_terms_days = Number(f.get('payment_terms_days')); body.default_vat_rate_bp = Number(f.get('default_vat_rate_bp'));
                try { setS(await api('/settings', { method: 'PUT', body })); setSaved(true); } catch (x: any) { setErr(x.issues ? x.issues.map((i: any) => `${i.path.join('.')}: ${i.message}`).join('; ') : x.message); }
            }}>
                {SECTIONS.map((sec) => (
                    <fieldset className="fieldset" key={sec.title}>
                        <legend><div className="cap"><h2>{t(sec.title)}</h2><p>{t(sec.note)}</p></div></legend>
                        <div className="fields">{sec.fields.map(([k, l, wide]) => <label className={`f${wide ? ' wide' : ''}`} key={k}><span>{t(l)}</span><input name={k} defaultValue={c[k] ?? ''} /></label>)}</div>
                    </fieldset>))}
                <fieldset className="fieldset">
                    <legend><div className="cap"><h2>{t('Tax and terms')}</h2><p>{t('Decides whether VAT is charged and which legal note is printed.')}</p></div></legend>
                    <div className="fields">
                        <label className="f wide"><span>{t('VAT regime')}</span><Select name="vat_regime" defaultValue={c.vat_regime}><option value="unset">{t('Not decided')}</option><option value="standard">{t('Standard (charges VAT)')}</option><option value="small_business">{t('Small business exemption')}</option></Select></label>
                        <label className="f"><span>{t('Default VAT, basis points (2000 = 20 %)')}</span><input name="default_vat_rate_bp" type="number" defaultValue={c.default_vat_rate_bp} /></label>
                        <label className="f"><span>{t('Payment terms, days')}</span><input name="payment_terms_days" type="number" defaultValue={c.payment_terms_days} /></label>
                    </div>
                </fieldset>
                <div className="savebar"><button className="btn primary">{t('Save settings')}</button>{err && <p className="err" role="alert">{err}</p>}{saved && <p className="ok" role="status">{t('Saved.')}</p>}</div>
            </form>
            <fieldset className="fieldset">
                <legend><div className="cap"><h2>{t('Document numbers')}</h2><p>{t('Numbers run without gaps and restart every year. The prefixes are fixed so every number stays unique and legal.')}</p></div></legend>
                <div className="fields">
                    <ul className="sess">
                        {(s.numbering ?? []).map((n: any) => <li key={n.kind}><span>{t(({ invoice: 'Invoices', credit_note: 'Credit notes', receipt: 'Receipts' } as Record<string, string>)[n.kind] ?? n.kind)}</span><small>{n.last ? t('last {last}, next {next}', { last: n.last, next: n.next }) : t('none yet in {year}, first will be {next}', { year: n.year, next: n.next })}</small></li>)}
                    </ul>
                </div>
            </fieldset>
            <fieldset className="fieldset">
                <legend><div className="cap"><h2>{t('Your data')}</h2><p>{t('One JSON file with leads, projects, invoices and settings. Sign-in data and keys are left out.')}</p></div></legend>
                <div className="fields">{readOnly ? <p className="muted">{t('The demo holds fictional data only, so there is nothing to download.')}</p> : <a className="btn export-btn" href="/api/export.json" download>{t('Download all data')}</a>}</div>
            </fieldset>
            {/* The session list is owner-only; asking for it as the demo viewer only produced a 403. */}
            {!readOnly && <SessionsCard />}
        </>
    );
}

interface Sess { createdAt: string; expiresAt: string; current: boolean }

/** Where this account is signed in, and one button to end all the others. */
export function SessionsCard() {
    const [list, setList] = useState<Sess[] | null>(null);
    const load = () => api<Sess[]>('/auth/sessions').then(setList).catch(() => setList(null));
    useEffect(() => { void load(); }, []);
    if (!list) return null;
    const others = list.filter((s) => !s.current).length;
    return (
        <fieldset className="fieldset">
            <legend><div className="cap"><h2>{t('Sign-in sessions')}</h2><p>{t('Browsers and devices that are signed in to this account right now.')}</p></div></legend>
            <div className="fields">
                <ul className="sess">
                    {list.map((s, i) => <li key={i}><span>{s.current ? t('This browser') : t('Another browser or device')}</span><small>{t('since {when}', { when: new Date(s.createdAt).toLocaleString('de-AT', { dateStyle: 'medium', timeStyle: 'short' }) })}</small></li>)}
                </ul>
                {others > 0 && (
                    <ConfirmButton label={others === 1 ? t('Sign out 1 other session') : t('Sign out {n} other sessions', { n: others })} confirmLabel="Sign out" title={t('Sign out all other sessions?')}
                        body={t('Every other browser and device has to sign in again. This one stays signed in.')} done={t('Other sessions signed out')}
                        onConfirm={async () => { await api('/auth/sessions/revoke-others', { method: 'POST' }); await load(); }} />
                )}
            </div>
        </fieldset>
    );
}
