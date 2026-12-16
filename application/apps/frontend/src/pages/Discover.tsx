import { useEffect, useState } from 'react';
import { api } from '../api.ts';
import { Skeleton, Select } from '../ui.tsx';

export function Discover() {
    const [inds, setInds] = useState<{ key: string; label: string }[]>([]);
    const [res, setRes] = useState<any[] | null>(null);
    const [sel, setSel] = useState<Set<string>>(new Set());
    const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    const [q, setQ] = useState({ city: 'Villach', industry: 'restaurant', onlyWithoutWebsite: false, source: 'osm' });
    useEffect(() => { api('/discovery/industries').then(setInds); }, []);
    const search = async (e: React.FormEvent) => {
        e.preventDefault(); setBusy(true); setErr(''); setMsg(''); setRes(null);
        try { const r = await api('/discovery/search', { method: 'POST', body: q }); setRes(r); setSel(new Set(r.filter((c: any) => !c.alreadyKnown).map((c: any) => c.sourceRef))); }
        catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
    };
    const imp = async () => {
        const r = await api('/discovery/import', { method: 'POST', body: { candidates: res!.filter((c) => sel.has(c.sourceRef)) } });
        setMsg(`${r.created} imported, ${r.skipped} skipped. They are in the pipeline as "Discovered".`);
        search(new Event('submit') as unknown as React.FormEvent);
    };
    return (
        <>
            <div className="top"><div><h1>Discover leads</h1><p className="sub">OpenStreetMap is free. Results carry their source and retrieval date. Nothing is contacted from here.</p></div></div>
            <form className="row" style={{ alignItems: 'end', marginBottom: 24 }} onSubmit={search}>
                <label className="f"><span>City</span><input value={q.city} onChange={(e) => setQ({ ...q, city: e.target.value })} required /></label>
                <label className="f"><span>Industry</span><Select value={q.industry} onChange={(e) => setQ({ ...q, industry: e.target.value })}>{inds.map((i) => <option key={i.key} value={i.key}>{i.label}</option>)}</Select></label>
                <label className="f"><span>Source</span><Select value={q.source} onChange={(e) => setQ({ ...q, source: e.target.value })}><option value="osm">OpenStreetMap (free)</option><option value="google_places">Google Places (paid, needs key)</option></Select></label>
                <label className="f" style={{ flex: '0 0 auto' }}><span>Only without website</span><input type="checkbox" checked={q.onlyWithoutWebsite} onChange={(e) => setQ({ ...q, onlyWithoutWebsite: e.target.checked })} style={{ width: 18, height: 18 }} /></label>
                <button className="btn primary" disabled={busy} style={{ flex: '0 0 auto' }}>{busy ? 'Searching' : 'Search'}</button>
            </form>
            {busy && <Skeleton rows={5} />}
            {err && <p className="err" role="alert">{err}</p>}{msg && <p className="ok">{msg}</p>}
            {!busy && res && (res.length === 0 ? <p className="empty">Nothing found. OpenStreetMap only knows what volunteers entered; try another industry or city.</p> : (<>
                <div className="top"><p className="muted small">{res.length} results · {sel.size} selected</p><button className="btn primary" disabled={!sel.size} onClick={imp}>Import selected</button></div>
                <table className="stack"><thead><tr><th /><th>Name</th><th>Address</th><th>Website</th><th>Phone</th><th>Source</th></tr></thead><tbody>
                    {res.map((c) => <tr key={c.sourceRef}>
                        <td><input type="checkbox" disabled={c.alreadyKnown} checked={sel.has(c.sourceRef)} style={{ width: 16, height: 16 }} onChange={() => { const n = new Set(sel); n.has(c.sourceRef) ? n.delete(c.sourceRef) : n.add(c.sourceRef); setSel(n); }} aria-label={`Select ${c.name}`} /></td>
                        <td className="primary">{c.name} {c.alreadyKnown && <span className="tag">known</span>}</td><td className="muted" data-label="Address">{c.street ?? ''} {c.city}</td>
                        <td data-label="Website">{c.website ? <a href={c.website} target="_blank" rel="noreferrer noopener">{c.website.replace(/^https?:\/\//, '')}</a> : <span className="tag warn">none listed</span>}</td>
                        <td className="mono small" data-label="Phone">{c.phone ?? ''}</td><td className="mono small muted" data-label="Source">{c.sourceRef}</td></tr>)}
                </tbody></table></>))}
        </>
    );
}
