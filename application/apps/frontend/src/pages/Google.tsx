import { useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, dateAT, eur } from '../api.ts';
import { Skeleton } from '../ui.tsx';

export interface GStatus { configured: boolean; connected: boolean; error: string | null; scopes: string[]; config: Record<string, string>; redirectUri: string; adsReady: boolean }
const num = (n: number, d = 0) => n.toLocaleString('de-AT', { maximumFractionDigits: d });

export function useGoogle() {
    const [s, setS] = useState<GStatus | null>(null);
    const load = () => api<GStatus>('/google/status').then(setS);
    useEffect(() => { void load(); }, []);
    return { s, reload: load, set: setS };
}

/** Honest empty state: says what is missing and what to do, instead of showing made-up numbers. */
export function ConnectCard({ s }: { s: GStatus }) {
    const [err, setErr] = useState('');
    const go = async () => { try { window.location.href = (await api<{ url: string }>('/google/auth-url')).url; } catch (e) { setErr((e as Error).message); } };
    return (
        <section className="panel connect">
            <h2>{s.error ? 'Google connection needs attention' : 'Connect Google'}</h2>
            {s.error && <p className="err" role="alert">{s.error}</p>}
            {!s.configured ? (<>
                <p className="muted">This needs a Google OAuth client. Create one in the Google Cloud console, then set these in the API environment and restart it:</p>
                <ol className="steps-list">
                    <li>Cloud console, APIs and services: enable Gmail API, Search Console API, Analytics Data API and, for ads, the Google Ads API.</li>
                    <li>Credentials: create an OAuth client of type “Web application”.</li>
                    <li>Add this redirect URI exactly: <code>{s.redirectUri}</code></li>
                    <li>Set <code>GOOGLE_OAUTH_CLIENT_ID</code>, <code>GOOGLE_OAUTH_CLIENT_SECRET</code> and <code>APP_ENCRYPTION_KEY</code> (<code>openssl rand -hex 32</code>).</li>
                </ol></>) : (<>
                <p className="muted">Sign in with the Google account of your business. You approve each permission on Google’s own page. Tokens are stored encrypted, and you can disconnect at any time.</p>
                <p><button className="btn primary" onClick={() => void go()}>Connect Google account</button></p></>)}
            {err && <p className="err" role="alert">{err}</p>}
        </section>
    );
}

export function GoogleBanner() {
    const [q] = useSearchParams();
    const g = q.get('google');
    if (!g) return null;
    return g === 'connected' ? <p className="ok" role="status" style={{ marginBottom: 16 }}>Google is connected.</p> : <p className="err" role="alert" style={{ marginBottom: 16 }}>Google did not connect. Try again, and accept every requested permission.</p>;
}

function ConfigForm({ s, fields, onSaved }: { s: GStatus; fields: [string, string, string][]; onSaved: (s: GStatus) => void }) {
    const [v, setV] = useState<Record<string, string>>(s.config);
    const [busy, setBusy] = useState(false);
    const save = async (e: React.FormEvent) => { e.preventDefault(); setBusy(true); onSaved(await api('/google/config', { method: 'PUT', body: { ...s.config, ...v } })); setBusy(false); };
    return (
        <form className="panel cfg" onSubmit={save}>
            {fields.map(([k, label, ph]) => <label className="f" key={k}><span>{label}</span><input value={v[k] ?? ''} placeholder={ph} onChange={(e) => setV({ ...v, [k]: e.target.value })} /></label>)}
            <button className="btn" disabled={busy}>Save</button>
        </form>
    );
}

function Bars({ values, label }: { values: number[]; label: string }) {
    const max = Math.max(1, ...values);
    return <div className="mini" role="img" aria-label={label}>{values.map((v, i) => <i key={i} style={{ height: `${Math.max(4, (v / max) * 100)}%` }} />)}</div>;
}

const Fail = ({ msg }: { msg: string }) => <p className="err" role="alert">{msg}</p>;

export function Marketing() {
    const { s, set } = useGoogle();
    const [d, setD] = useState<any>(null);
    const load = () => api('/marketing').then(setD);
    useEffect(() => { void load(); }, []);
    if (!d || !s) return <><div className="top"><div><h1>Marketing dashboard</h1></div></div><Skeleton rows={5} /></>;
    const ga = d.ga4?.ok ? d.ga4.data : null, sc = d.search?.ok ? d.search.data : null;
    return (
        <>
            <div className="top"><div><h1>Marketing dashboard</h1><p className="sub">Where your visitors and leads come from. Figures come from Google or from your own records, nothing is estimated.</p></div>
                {s.connected && <div className="actions"><button className="btn" onClick={() => void api('/google/disconnect', { method: 'POST', body: {} }).then(() => { api<GStatus>('/google/status').then(set); void load(); })}>Disconnect Google</button></div>}</div>
            <GoogleBanner />
            <div className="grid2">
                <section className="panel"><h2>Lead sources</h2>
                    {d.local.sources.length === 0 ? <p className="muted">No leads yet.</p> : <ul className="ledger">{d.local.sources.map((x: any) => <li key={x.source}><span>{x.source}</span><span>{x.n}</span></li>)}</ul>}</section>
                <section className="panel"><h2>SEO score of your sites</h2>
                    {d.local.seo.length === 0 ? <p className="muted">Run a check in the SEO assistant and the trend appears here.</p> : (<>
                        <Bars values={d.local.seo.map((x: any) => x.score)} label="SEO score per audit" />
                        <p className="muted small">Latest {d.local.seo[d.local.seo.length - 1].score}/100 · {d.local.seo[d.local.seo.length - 1].url.replace(/^https?:\/\//, '')}</p></>)}</section>
            </div>

            {!s.connected ? <ConnectCard s={s} /> : (<>
                <ConfigForm s={s} onSaved={(x) => { set(x); void load(); }} fields={[['ga4PropertyId', 'Google Analytics 4 property id', '123456789'], ['searchConsoleSite', 'Search Console property', 'sc-domain:woofi-developments.at']]} />
                <div className="grid2">
                    <section className="panel"><h2>Analytics, last 28 days</h2>
                        {!d.ga4 ? <p className="muted">Enter the GA4 property id above.</p> : !d.ga4.ok ? <Fail msg={d.ga4.error} /> : (<>
                            <div className="summary three"><div><div className="l">Sessions</div><div className="v">{num(ga.totals.sessions)}</div></div><div><div className="l">Users</div><div className="v">{num(ga.totals.users)}</div></div><div><div className="l">Key events</div><div className="v">{num(ga.totals.keyEvents)}</div></div></div>
                            <Bars values={ga.series.map((x: any) => x.sessions)} label="Sessions per day" />
                            <h3>Top pages</h3><ul className="ledger">{ga.pages.map((p: any) => <li key={p.path}><span>{p.path}</span><span>{num(p.views)}</span></li>)}</ul>
                            <h3>Channels</h3><ul className="ledger">{ga.channels.map((p: any) => <li key={p.channel}><span>{p.channel}</span><span>{num(p.sessions)}</span></li>)}</ul></>)}</section>
                    <section className="panel"><h2>Search Console, last 28 days</h2>
                        {!d.search ? <p className="muted">Enter the Search Console property above.</p> : !d.search.ok ? <Fail msg={d.search.error} /> : (<>
                            <div className="summary three"><div><div className="l">Clicks</div><div className="v">{num(sc.totals.clicks)}</div></div><div><div className="l">Impressions</div><div className="v">{num(sc.totals.impressions)}</div></div><div><div className="l">Avg. position</div><div className="v">{num(sc.totals.position, 1)}</div></div></div>
                            <Bars values={sc.series.map((x: any) => x.clicks)} label="Clicks per day" />
                            <h3>Top queries</h3><ul className="ledger">{sc.queries.map((p: any) => <li key={p.query}><span>{p.query}</span><span>{p.clicks} · pos {num(p.position, 1)}</span></li>)}</ul></>)}</section>
                </div></>)}
        </>
    );
}

export function GoogleAds() {
    const { s, set } = useGoogle();
    const [d, setD] = useState<any>(null);
    const load = () => api('/ads').then(setD);
    useEffect(() => { void load(); }, []);
    if (!d || !s) return <><div className="top"><div><h1>Google Ads</h1></div></div><Skeleton rows={4} /></>;
    const a = d.ads?.ok ? d.ads.data : null;
    return (
        <>
            <div className="top"><div><h1>Google Ads</h1><p className="sub">Read-only view of the last 30 days. This app never creates, edits or pauses a campaign.</p></div></div>
            <GoogleBanner />
            {!s.connected ? <ConnectCard s={s} /> : (<>
                {!s.adsReady && <p className="notice">The Ads API also needs <code>GOOGLE_ADS_DEVELOPER_TOKEN</code> in the API environment. Google issues it in your Ads manager account under API Center, and it needs their approval.</p>}
                <ConfigForm s={s} onSaved={(x) => { set(x); void load(); }} fields={[['adsCustomerId', 'Ads customer id', '123-456-7890']]} />
                {!d.ads ? <p className="empty">Enter the customer id above.</p> : !d.ads.ok ? <Fail msg={d.ads.error} /> : a.campaigns.length === 0 ? <p className="empty">No campaign had activity in the last 30 days.</p> : (<>
                    <div className="summary three"><div><div className="l">Spend</div><div className="v">{eur(Math.round(a.totals.cost * 100))}</div></div><div><div className="l">Clicks</div><div className="v">{num(a.totals.clicks)}</div></div><div><div className="l">Conversions</div><div className="v">{num(a.totals.conversions, 1)}</div></div></div>
                    <table className="stack"><thead><tr><th>Campaign</th><th>Status</th><th className="num">Impr.</th><th className="num">Clicks</th><th className="num">Cost</th><th className="num">CPC</th><th className="num">Cost / conv.</th></tr></thead><tbody>
                        {a.campaigns.map((c: any) => <tr key={c.name}><td className="primary">{c.name}</td><td data-label="Status"><span className="tag">{c.status.toLowerCase()}</span></td><td className="num" data-label="Impr.">{num(c.impressions)}</td><td className="num" data-label="Clicks">{num(c.clicks)}</td><td className="num" data-label="Cost">{eur(Math.round(c.cost * 100))}</td><td className="num" data-label="CPC">{eur(Math.round(c.cpc * 100))}</td><td className="num" data-label="Cost / conv.">{c.cpa == null ? '–' : eur(Math.round(c.cpa * 100))}</td></tr>)}
                    </tbody></table></>)}</>)}
        </>
    );
}

type Tab = 'inbox' | 'drafts' | 'suppression';

export function Inbox() {
    const { s } = useGoogle();
    const [tab, setTab] = useState<Tab>('drafts');
    return (
        <>
            <div className="top"><div><h1>Inbox</h1><p className="sub">Read replies, prepare drafts and keep the do-not-contact list. Nothing leaves without your approval and a passing outreach check.</p></div></div>
            <GoogleBanner />
            <div className="chips" role="tablist" aria-label="Inbox sections">
                {([['drafts', 'Drafts'], ['inbox', 'Gmail inbox'], ['suppression', 'Do not contact']] as [Tab, string][]).map(([k, l]) => <button key={k} role="tab" aria-selected={tab === k} className={tab === k ? 'on' : ''} onClick={() => setTab(k)}>{l}</button>)}
            </div>
            {tab === 'drafts' && <Drafts connected={!!s?.connected} />}
            {tab === 'inbox' && (!s ? <Skeleton rows={4} /> : s.connected ? <Threads /> : <ConnectCard s={s} />)}
            {tab === 'suppression' && <Suppression />}
        </>
    );
}

function Threads() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [err, setErr] = useState('');
    const [open, setOpen] = useState<any>(null);
    useEffect(() => { api('/mail/threads').then(setRows, (e) => setErr(e.message)); }, []);
    if (err) return <p className="err" role="alert">{err}</p>;
    if (!rows) return <Skeleton rows={5} />;
    if (open) return (
        <section className="panel"><button className="btn" onClick={() => setOpen(null)}>Back to inbox</button>
            {open.msgs.map((m: any, i: number) => <article className="msg" key={i}><div className="muted small">{m.from} · {new Date(m.at).toLocaleString('de-AT')}</div><h3>{m.subject}</h3><pre>{m.text || '(no plain text)'}</pre></article>)}</section>
    );
    return rows.length === 0 ? <p className="empty">The inbox is empty.</p> : (
        <ul className="threads">{rows.map((t) => <li key={t.id}><button onClick={async () => setOpen({ msgs: await api(`/mail/threads/${t.id}`) })}><b>{t.from.replace(/<.*>/, '').trim() || t.from}</b><span>{t.subject}<span className="muted"> · {t.snippet}</span></span><time className="muted small">{dateAT(t.at)}</time></button></li>)}</ul>
    );
}

function Drafts({ connected }: { connected: boolean }) {
    const [rows, setRows] = useState<any[] | null>(null);
    const [leads, setLeads] = useState<any[]>([]);
    const [f, setF] = useState({ leadId: '', to: '', subject: '', body: '' });
    const [err, setErr] = useState('');
    const [confirming, setConfirming] = useState<string | null>(null);
    const load = () => api('/mail/drafts').then(setRows);
    useEffect(() => { void load(); api('/leads').then(setLeads, () => undefined); }, []);
    const act = async (fn: () => Promise<unknown>) => { setErr(''); try { await fn(); } catch (e) { setErr((e as Error).message); } await load(); setConfirming(null); };
    const create = (e: React.FormEvent) => { e.preventDefault(); void act(async () => { await api('/mail/drafts', { method: 'POST', body: { ...f, leadId: f.leadId || null } }); setF({ leadId: '', to: '', subject: '', body: '' }); }); };
    return (
        <div className="grid2 mail">
            <form className="panel" onSubmit={create}>
                <h2>New draft</h2>
                <label className="f"><span>Lead</span><select value={f.leadId} onChange={(e) => setF({ ...f, leadId: e.target.value })}><option value="">No lead (cannot be sent)</option>{leads.map((l) => <option key={l.id} value={l.id}>{l.company_name ?? l.name}</option>)}</select></label>
                <label className="f"><span>To</span><input type="email" required value={f.to} onChange={(e) => setF({ ...f, to: e.target.value })} /></label>
                <label className="f"><span>Subject</span><input required value={f.subject} onChange={(e) => setF({ ...f, subject: e.target.value })} /></label>
                <label className="f"><span>Message</span><textarea required value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></label>
                <p className="muted small">An opt-out line is added automatically.</p>
                <button className="btn primary">Save draft</button>
            </form>
            <section>
                <h2 style={{ marginBottom: 12 }}>Drafts</h2>
                {err && <p className="err" role="alert" style={{ marginBottom: 12 }}>{err}</p>}
                {!rows ? <Skeleton rows={3} /> : rows.length === 0 ? <p className="empty">No drafts yet.</p> : <ul className="drafts">{rows.map((d) => (
                    <li key={d.id}>
                        <div className="row-top"><b>{d.subject}</b><span className={`tag ${d.status === 'sent' ? 'good' : d.status === 'blocked' ? 'bad' : d.status === 'approved' ? 'warn' : ''}`}>{d.status}</span></div>
                        <div className="muted small">To {d.to_email}{d.company_name ? ` · ${d.company_name}` : ''}</div>
                        <pre>{d.body}</pre>
                        {d.block_reason && <p className="err small">{d.block_reason}</p>}
                        {d.status !== 'sent' && (
                            <div className="acts">
                                {(d.status === 'draft' || d.status === 'blocked') && <button className="btn" onClick={() => void act(() => api(`/mail/drafts/${d.id}/approve`, { method: 'POST', body: {} }))}>Approve</button>}
                                {connected && <button className="btn" onClick={() => void act(() => api(`/mail/drafts/${d.id}/gmail`, { method: 'POST', body: {} }))}>Save to Gmail drafts</button>}
                                {d.status === 'approved' && (confirming === d.id
                                    ? <><button className="btn primary" onClick={() => void act(() => api(`/mail/drafts/${d.id}/send`, { method: 'POST', body: { confirm: true } }))}>Yes, send to {d.to_email}</button><button className="btn" onClick={() => setConfirming(null)}>Cancel</button></>
                                    : <button className="btn primary" disabled={!connected} title={connected ? '' : 'Connect Google first'} onClick={() => setConfirming(d.id)}>Send…</button>)}
                                <button className="btn danger" onClick={() => void act(() => api(`/mail/drafts/${d.id}`, { method: 'DELETE' }))}>Discard</button>
                            </div>)}
                    </li>))}</ul>}
            </section>
        </div>
    );
}

function Suppression() {
    const [rows, setRows] = useState<any[] | null>(null);
    const [email, setEmail] = useState('');
    const [reason, setReason] = useState('');
    const load = () => api('/suppression').then(setRows);
    useEffect(() => { void load(); }, []);
    const add = async (e: React.FormEvent) => { e.preventDefault(); await api('/suppression', { method: 'POST', body: { email, ...(reason ? { reason } : {}) } }); setEmail(''); setReason(''); await load(); };
    return (
        <>
            <form className="urlbar" onSubmit={add}><input type="email" required placeholder="address@company.example" aria-label="Email address" value={email} onChange={(e) => setEmail(e.target.value)} /><input placeholder="Reason (optional)" aria-label="Reason" value={reason} onChange={(e) => setReason(e.target.value)} /><button className="btn primary">Add</button></form>
            {!rows ? <Skeleton rows={3} /> : rows.length === 0 ? <p className="empty">Nobody is on the list. Add an address when someone asks not to be contacted; no message to it will ever be sent.</p> : (
                <table className="stack"><thead><tr><th>Address</th><th>Reason</th><th>Added</th><th /></tr></thead><tbody>
                    {rows.map((r) => <tr key={r.email}><td className="primary">{r.email}</td><td data-label="Reason">{r.reason}</td><td data-label="Added">{dateAT(r.created_at)}</td><td className="num"><button className="btn" onClick={() => void api(`/suppression/${encodeURIComponent(r.email)}`, { method: 'DELETE' }).then(load)}>Remove</button></td></tr>)}
                </tbody></table>)}
        </>
    );
}

