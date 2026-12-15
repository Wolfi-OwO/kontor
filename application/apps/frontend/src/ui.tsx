import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';

/** 16px outline icons, one stroke weight, so the sidebar reads as one set. */
const PATHS: Record<string, string> = {
    home: 'M3 8.5 8 4l5 4.5V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
    spark: 'M8 2v4M8 10v4M2 8h4M10 8h4',
    pulse: 'M2 8h3l2-4 2 8 2-4h3',
    search: 'M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM11 11l3 3',
    board: 'M3 3h3v10H3zM7 3h3v6H7zM11 3h2v8h-2z',
    doc: 'M4 2h6l3 3v9H4zM10 2v3h3M6 8h5M6 11h5',
    folder: 'M2 4.5A1.5 1.5 0 0 1 3.5 3H6l1.5 1.5h5A1.5 1.5 0 0 1 14 6v6a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1z',
    invoice: 'M4 2h8v12l-2-1.2L8 14l-2-1.2L4 14zM6 5.5h4M6 8h4',
    coin: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 5v6M6.2 6.5c.3-.9 3.5-.9 3.6.3 0 1.4-3.6.6-3.6 2.2 0 1 3 1 3.6.2',
    chart: 'M3 13V3M3 13h10M6 10V7M9 10V5M12 10V8',
    target: 'M8 14A6 6 0 1 0 8 2a6 6 0 0 0 0 12zM8 10.5a2.5 2.5 0 1 0 0-5 2.5 2.5 0 0 0 0 5z',
    mail: 'M2 4h12v8H2zM2 4.5l6 4.5 6-4.5',
    bell: 'M4 11V7a4 4 0 0 1 8 0v4l1 1.5H3zM6.5 14h3',
    bolt: 'M9 2 4 9h4l-1 5 5-7H8z',
    gear: 'M8 10a2 2 0 1 0 0-4 2 2 0 0 0 0 4zM8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4',
    shield: 'M8 2 3 4v4c0 3 2 5 5 6 3-1 5-3 5-6V4z',
    plus: 'M8 3v10M3 8h10',
    out: 'M6 3H3v10h3M10 5l3 3-3 3M13 8H6',
    sun: 'M8 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8 1v1.5M8 13.5V15M1 8h1.5M13.5 8H15M3 3l1 1M12 12l1 1M13 3l-1 1M4 12l-1 1',
    menu: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11',
    close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
};

export function Icon({ name }: { name: string }) {
    return <svg className="ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name] ?? PATHS.spark} /></svg>;
}

/** The mark is a ledger line: a baseline with a tick, the same shape the dotted leaders use in the app. */
export function Mark() {
    return <svg width="22" height="22" viewBox="0 0 22 22" aria-hidden="true"><rect width="22" height="22" rx="5" fill="var(--accent)" /><path d="M5 8h12M5 12h12M5 16h6" stroke="var(--on-accent)" strokeWidth="1.6" strokeLinecap="round" /></svg>;
}

/** Placeholder with the shape of the content, shown instead of a blank page while data loads. */
export function Skeleton({ rows = 4 }: { rows?: number }) {
    return <div className="skel" aria-busy="true" aria-label="Loading">{Array.from({ length: rows }, (_, i) => <i key={i} style={{ width: `${92 - i * 11}%` }} />)}</div>;
}

export interface Command { label: string; hint?: string; to: string; icon: string }

/** Ctrl/Cmd-K: jump anywhere or start a common action without the mouse. */
export function Palette({ commands }: { commands: Command[] }) {
    const nav = useNavigate();
    const [open, setOpen] = useState(false);
    const [q, setQ] = useState('');
    const [at, setAt] = useState(0);
    const input = useRef<HTMLInputElement>(null);
    useEffect(() => {
        const key = (e: KeyboardEvent) => {
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') { e.preventDefault(); setOpen((o) => !o); setQ(''); setAt(0); }
            if (e.key === 'Escape') setOpen(false);
        };
        const ext = () => { setOpen(true); setQ(''); setAt(0); };
        addEventListener('keydown', key); addEventListener('open-palette', ext);
        return () => { removeEventListener('keydown', key); removeEventListener('open-palette', ext); };
    }, []);
    useEffect(() => { if (open) input.current?.focus(); }, [open]);
    const shown = useMemo(() => commands.filter((c) => c.label.toLowerCase().includes(q.toLowerCase().trim())), [commands, q]);
    if (!open) return null;
    const go = (c: Command | undefined) => { if (c) { setOpen(false); nav(c.to); } };
    return (
        <div className="scrim" onMouseDown={() => setOpen(false)}>
            <div className="palette" role="dialog" aria-modal="true" aria-label="Command palette" onMouseDown={(e) => e.stopPropagation()}>
                <input ref={input} value={q} placeholder="Go to or do…" aria-label="Search commands" onChange={(e) => { setQ(e.target.value); setAt(0); }}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, shown.length - 1)); }
                        if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)); }
                        if (e.key === 'Enter') go(shown[at]);
                    }} />
                <ul role="listbox">
                    {shown.length === 0 && <li className="none">Nothing matches "{q}".</li>}
                    {shown.map((c, i) => (
                        <li key={c.to + c.label} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onMouseEnter={() => setAt(i)} onClick={() => go(c)}>
                            <Icon name={c.icon} /><span>{c.label}</span>{c.hint && <em>{c.hint}</em>}</li>))}
                </ul>
            </div>
        </div>
    );
}

/** Where a document is on its way: the current step is filled, earlier steps are done, later ones wait. */
export function Steps({ steps, current, label }: { steps: [string, string][]; current: string; label: string }) {
    const at = Math.max(0, steps.findIndex(([k]) => k === current));
    return (
        <ol className="steps" aria-label={label}>
            {steps.map(([k, name], i) => <li key={k} className={i < at ? 'done' : i === at ? 'now' : ''} aria-current={i === at ? 'step' : undefined}><i />{name}</li>)}
        </ol>
    );
}

/** Filter chips with live counts; the active chip is a real pressed button. */
export function Chips({ options, value, onChange }: { options: [string, string, number][]; value: string; onChange: (v: string) => void }) {
    return (
        <div className="chips" role="group" aria-label="Filter">
            {options.map(([k, label, n]) => <button key={k} aria-pressed={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{label}<span className="mono">{n}</span></button>)}
        </div>
    );
}
