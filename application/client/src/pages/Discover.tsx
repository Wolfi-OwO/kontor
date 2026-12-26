import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.ts';
import { Select, Empty } from '../ui.tsx';
import { t, tr } from '../i18n.ts';

const STEPS = ['Asking the map service', 'Reading the listings', 'Matching against your pipeline'];

/** Shown while the search runs. The steps advance on a timer, so they show activity rather than a measured percentage; the outcome card afterwards carries the real numbers. */
function Searching({ city, industry }: { city: string; industry: string }) {
    const [step, setStep] = useState(0);
    const [slow, setSlow] = useState(false);
    useEffect(() => { const t = setTimeout(() => setSlow(true), 10000); return () => clearTimeout(t); }, []);
    useEffect(() => { const t = setInterval(() => setStep((s) => Math.min(s + 1, STEPS.length - 1)), 1100); return () => clearInterval(t); }, []);
    return (
        <div className="searching" role="status" aria-live="polite">
            <div className="radar" aria-hidden="true"><i /><i /><i /><b /></div>
            <div>
                <h2>{t('Looking for {industry} in {city}', { industry, city })}</h2>
                <ol>{STEPS.map((s, i) => <li key={s} className={i < step ? 'done' : i === step ? 'now' : ''}><span className="dot" />{t(s)}</li>)}</ol>
                {slow && <p className="muted small slow">{t('Taking longer than usual. The free map servers are sometimes busy; the search stops by itself after about a minute.')}</p>}
            </div>
        </div>
    );
}

export function Discover() {
    const [inds, setInds] = useState<{ key: string; label: string }[]>([]);
    const [res, setRes] = useState<any[] | null>(null);
    const [sel, setSel] = useState<Set<string>>(new Set());
    const [msg, setMsg] = useState(''); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
    const [qq, setQ] = useState({ city: 'Villach', industry: 'restaurant', onlyWithoutWebsite: false, source: 'osm' });
    const q = qq;
    useEffect(() => { api('/discovery/industries').then(setInds); }, []);
    const search = async (e: React.FormEvent, over?: Partial<typeof q>) => {
        e.preventDefault(); const q = { ...qq, ...over }; if (over) setQ(q); setBusy(true); setErr(''); setMsg(''); setRes(null);
        try { const give = new Promise<never>((_, no) => setTimeout(() => no(new Error(t('The map service did not answer in time. Nothing was imported. Try again in a minute, or pick another industry.'))), 75000));
            const [r] = await Promise.all([Promise.race([api('/discovery/search', { method: 'POST', body: q }), give]), new Promise((ok) => setTimeout(ok, 2200))]);  setRes(r); setSel(new Set(r.filter((c: any) => !c.alreadyKnown).map((c: any) => c.sourceRef))); }
        catch (x) { setErr((x as Error).message); } finally { setBusy(false); }
    };
    const imp = async () => {
        const r = await api('/discovery/import', { method: 'POST', body: { candidates: res!.filter((c) => sel.has(c.sourceRef)) } });
        setMsg(t('{created} imported, {skipped} skipped. They are in the pipeline as "Discovered".', { created: r.created, skipped: r.skipped }));
        search(new Event('submit') as unknown as React.FormEvent);
    };
    return (
        <>
            <div className="top"><div><h1>{t('Discover leads')}</h1><p className="sub">{t('OpenStreetMap is free. Results carry their source and retrieval date. Nothing is contacted from here.')}</p></div></div>
            <form className="row finder" style={{ alignItems: 'end', marginBottom: 24 }} onSubmit={search}>
                <label className="f"><span>{t('City')}</span><input value={q.city} onChange={(e) => setQ({ ...q, city: e.target.value })} required /></label>
                <label className="f"><span>{t('Industry')}</span><Select value={q.industry} onChange={(e) => setQ({ ...q, industry: e.target.value })}>{inds.map((i) => <option key={i.key} value={i.key}>{tr(i.label)}</option>)}</Select></label>
                <label className="f"><span>{t('Source')}</span><Select value={q.source} onChange={(e) => setQ({ ...q, source: e.target.value })}><option value="osm">{t('OpenStreetMap (free)')}</option><option value="google_places">{t('Google Places (paid, needs key)')}</option></Select></label>
                <label className="check"><input type="checkbox" checked={q.onlyWithoutWebsite} onChange={(e) => setQ({ ...q, onlyWithoutWebsite: e.target.checked })} /><span>{t('Only without website')}</span></label>
                <button className="btn primary" disabled={busy} style={{ flex: '0 0 auto' }}>{busy ? t('Searching') : t('Search')}</button>
            </form>
            {!busy && !res && !err && (
                <>
                    <h2 className="pick-h">{t('Start with a trade in {city}', { city: q.city || t('your town') })}</h2>
                    <div className="trades">{inds.map((i, n) => (
                        <button type="button" key={i.key} className={`trade h${n % 6}`} onClick={(e) => void search(e as unknown as React.FormEvent, { industry: i.key })} disabled={!q.city.trim()}>
                            <span className="trade-ico">{tr(i.label).trim().charAt(0)}</span><b>{tr(i.label)}</b><small>{t('Search {city}', { city: q.city })}</small>
                        </button>))}
                    </div>
                    <ol className="how">
                        <li><i>1</i><b>{t('Search a town')}</b><span>{t('Public map data, each result with its source and date.')}</span></li>
                        <li><i>2</i><b>{t('See what is missing')}</b><span>{t('Businesses without a website are flagged first.')}</span></li>
                        <li><i>3</i><b>{t('Keep the good ones')}</b><span>{t('Add a result to the pipeline. Nothing is contacted from here.')}</span></li>
                    </ol>
                </>)}
            {busy && <Searching city={q.city} industry={tr(inds.find((i) => i.key === q.industry)?.label ?? q.industry)} />}
            {err && <p className="err" role="alert">{err}</p>}{msg && <p className="ok">{msg}</p>}
            {!busy && res && (res.length === 0 ? <Empty>{t('Nothing found. OpenStreetMap only knows what volunteers entered; try another industry or city.')}</Empty> : (<>
                <Outcome res={res} sel={sel.size} onImport={imp} />
                <table className="stack"><thead><tr><th /><th>{t('Name')}</th><th>{t('Address')}</th><th>{t('Website')}</th><th>{t('Phone')}</th><th>{t('Source')}</th></tr></thead><tbody>
                    {res.map((c) => <tr key={c.sourceRef}>
                        <td><input type="checkbox" disabled={c.alreadyKnown} checked={sel.has(c.sourceRef)} style={{ width: 16, height: 16 }} onChange={() => { const n = new Set(sel); if (n.has(c.sourceRef)) n.delete(c.sourceRef); else n.add(c.sourceRef); setSel(n); }} aria-label={t('Select {name}', { name: c.name })} /></td>
                        <td className="primary">{c.name} {c.alreadyKnown && <span className="tag">{t('known')}</span>}</td><td className="muted" data-label={t('Address')}>{c.street ?? ''} {c.city}</td>
                        <td data-label={t('Website')}>{c.website ? <a href={c.website} target="_blank" rel="noreferrer noopener">{c.website.replace(/^https?:\/\//, '')}</a> : <span className="tag warn">{t('none listed')}</span>}</td>
                        <td className="mono small" data-label={t('Phone')}>{c.phone ?? ''}</td><td className="mono small muted" data-label={t('Source')}>{c.sourceRef}</td></tr>)}
                </tbody></table></>))}
        </>
    );
}

/** The resolution: what the search found, what is new, what already sits in the pipeline, and the one next step. */
function Outcome({ res, sel, onImport }: { res: any[]; sel: number; onImport: () => void }) {
    const fresh = res.filter((c) => !c.alreadyKnown);
    const noSite = fresh.filter((c) => !c.website).length;
    const stats: [number, string][] = [[res.length, 'found'], [fresh.length, 'new to you'], [noSite, 'without a website'], [res.length - fresh.length, 'already in your pipeline']];
    return (
        <section className="outcome" aria-label={t('Search result')}>
            <div className="stats">{stats.map(([n, l], i) => <div key={l} style={{ animationDelay: `${i * 70}ms` }}><b>{n}</b><span>{t(l)}</span></div>)}</div>
            <div className="outcome-act">
                <p className="muted small">{sel ? t('{n} selected. They enter the pipeline as Discovered, nothing is contacted.', { n: sel }) : fresh.length ? t('Select the businesses worth a closer look.') : <>{t('Everything here is already in your')} <Link to="/pipeline">{t('pipeline')}</Link>.</>}</p>
                <button className="btn primary" disabled={!sel} onClick={onImport}>{t('Import {n} selected', { n: sel || '' })}</button>
            </div>
        </section>
    );
}
