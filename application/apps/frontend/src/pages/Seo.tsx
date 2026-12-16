import { useEffect, useState } from 'react';
import { api, dateAT } from '../api.ts';
import { Skeleton } from '../ui.tsx';

export function Seo() {
    const [url, setUrl] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const [hist, setHist] = useState<any[] | null>(null);
    const [cur, setCur] = useState<any>(null);
    const load = () => api('/seo/audits').then((h) => { setHist(h); setCur((c: any) => c ?? h[0] ?? null); });
    useEffect(() => { void load(); api('/settings').then((s) => s?.website && setUrl((u) => u || s.website)).catch(() => undefined); }, []);
    const run = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true); setErr('');
        try { const r = await api('/seo/audits', { method: 'POST', body: { url } }); setCur(r); await load(); } catch (x) { setErr((x as Error).message); }
        setBusy(false);
    };
    const fails = (cur?.checks ?? []).filter((c: any) => !c.pass);
    const passes = (cur?.checks ?? []).filter((c: any) => c.pass);
    return (
        <>
            <div className="top"><div><h1>SEO assistant</h1><p className="sub">Checks one public page against fifteen measurable rules. Every result shows what was measured and how to fix it.</p></div></div>
            <form className="urlbar" onSubmit={run}>
                <input value={url} onChange={(e) => setUrl(e.target.value)} placeholder="woofi-developments.at" aria-label="Page address" inputMode="url" />
                <button className="btn primary" disabled={busy || url.trim().length < 3}>{busy ? 'Checking…' : 'Check page'}</button>
            </form>
            {err && <p className="err" role="alert">{err}</p>}
            {hist === null ? <Skeleton rows={4} /> : !cur ? <p className="empty">No audit yet. Enter an address above.</p> : (
                <div className="detail">
                    <div>
                        <h2>To fix <span className="muted">({fails.length})</span></h2>
                        {fails.length === 0 ? <p className="ok">Every check passed.</p> : <ul className="checks">{fails.map((c: any) => (
                            <li key={c.id}><span className="mark bad" aria-hidden="true" /><div><b>{c.label}</b><p>{c.message}</p><p className="fix">{c.fix}</p></div><span className="w mono">−{c.weight}</span></li>))}</ul>}
                        <h2 style={{ marginTop: 28 }}>Passing <span className="muted">({passes.length})</span></h2>
                        <ul className="checks pass">{passes.map((c: any) => <li key={c.id}><span className="mark good" aria-hidden="true" /><div><b>{c.label}</b><p>{c.message}</p></div></li>)}</ul>
                    </div>
                    <aside className="rail">
                        <div className="panel scorecard"><div className="muted small">{cur.url}</div>
                            <div className="big mono">{cur.score}<span>/100</span></div>
                            <div className="progress"><i style={{ width: `${cur.score}%` }} /></div>
                            <p className="muted small">{dateAT(cur.measured_at)}</p></div>
                        <div className="panel"><h2>History</h2>
                            <ul className="ledger">{(hist ?? []).slice(0, 8).map((h) => <li key={h.id}><span><button className="linkish" onClick={() => setCur(h)}>{h.url.replace(/^https?:\/\//, '')}</button> · {dateAT(h.measured_at)}</span><span>{h.score}{h.previous != null && h.previous !== h.score ? (h.score > h.previous ? ' ▲' : ' ▼') : ''}</span></li>)}</ul></div>
                    </aside>
                </div>)}
        </>
    );
}
