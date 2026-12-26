import { flushSync } from 'react-dom';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import * as RSelect from '@radix-ui/react-select';
import * as Alert from '@radix-ui/react-alert-dialog';
import { Children, isValidElement, type ReactElement, type ReactNode } from 'react';
import { t } from './i18n.ts';

/** 16px outline icons, one stroke weight, so the sidebar reads as one set. */
const PATHS: Record<string, string> = {
    home: 'M3 8.5 8 4l5 4.5V13a1 1 0 0 1-1 1H4a1 1 0 0 1-1-1z',
    spark: 'M8 2v4M8 10v4M2 8h4M10 8h4',
    pulse: 'M2 8h3l2-4 2 8 2-4h3',
    search: 'M7 12a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM11 11l3 3',
    board: 'M3 3h3v10H3zM7 3h3v6H7zM11 3h2v8h-2z',
    brief: 'M2.5 4h11M2.5 8h11M2.5 12h7',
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
    moon: 'M13 9.5A5.5 5.5 0 0 1 6.5 3a5.5 5.5 0 1 0 6.5 6.5z',
    monitor: 'M2 3h12v8H2zM6 14h4M8 11v3',
    user: 'M8 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2.5 14c.5-3 2.7-4.5 5.5-4.5s5 1.5 5.5 4.5',
    menu: 'M2.5 4.5h11M2.5 8h11M2.5 11.5h11',
    close: 'M3.5 3.5l9 9M12.5 3.5l-9 9',
};

export function Icon({ name }: { name: string }) {
    return <svg className="ico" width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={PATHS[name] ?? PATHS.spark} /></svg>;
}

/** A K cut from one stem and one folded stroke, like a ledger tab: the arm turns back on itself instead of branching. */
export function Mark() {
    return <svg className="logo-mark" width="24" height="24" viewBox="0 0 24 24" aria-hidden="true"><rect className="logo-bg" width="24" height="24" rx="7" fill="var(--warm)" /><path d="M8.5 6v12" stroke="var(--on-warm)" strokeWidth="2.2" strokeLinecap="round" /><path d="M16.5 6.5 11 12l5.5 5.5" stroke="var(--on-warm)" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" /></svg>;
}

/** Placeholder with the shape of the content, shown instead of a blank page while data loads. */
export function Skeleton({ rows = 4 }: { rows?: number }) {
    return <div className="skel" aria-busy="true" aria-label={t('Loading')}>{Array.from({ length: rows }, (_, i) => <i key={i} style={{ width: `${92 - i * 11}%` }} />)}</div>;
}

const stillPlease = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** Runs a DOM change as a view transition, so an element named for it travels to its new place. */
export function travel(update: () => void, done: () => void) {
    if (!document.startViewTransition || stillPlease()) { update(); done(); return; }
    void document.startViewTransition(() => flushSync(update)).finished.finally(done);
}
/** Counts a euro amount up once, when `play` is set. Every later visit shows the figure at once: money that reads wrong for a second is worse than no motion. */
export function CountUp({ cents, format, play }: { cents: number; format: (c: number) => string; play: boolean }) {
    const [v, setV] = useState(() => (!play || stillPlease() ? cents : 0));
    useEffect(() => {
        if (!play || stillPlease()) { setV(cents); return; }
        const t0 = performance.now(), ms = 700; let raf = 0;
        const step = (t: number) => { const k = Math.min(1, (t - t0) / ms); setV(Math.round(cents * (1 - Math.pow(1 - k, 2)))); if (k < 1) raf = requestAnimationFrame(step); };
        raf = requestAnimationFrame(step);
        return () => cancelAnimationFrame(raf);
    }, [cents, play]);
    return <span aria-label={format(cents)}>{format(v)}</span>;
}

/** Either a route to open (`to`) or something to do (`run`). */
export interface Command { label: string; hint?: string; to?: string; run?: () => void; icon: string }

/** Every word the query has must start a word or appear inside the label, in any order: "theme dark" finds "Toggle light or dark theme". */
const matches = (label: string, q: string) => { const l = label.toLowerCase(); return q.toLowerCase().split(/\s+/).filter(Boolean).every((w) => l.includes(w)); };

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
    const shown = useMemo(() => commands.filter((c) => matches(c.label + ' ' + (c.hint ?? ''), q)), [commands, q]);
    if (!open) return null;
    const go = (c: Command | undefined) => { if (!c) return; setOpen(false); if (c.run) c.run(); else if (c.to) nav(c.to); };
    return (
        <div className="scrim" onMouseDown={() => setOpen(false)}>
            <div className="palette" role="dialog" aria-modal="true" aria-label={t('Command palette')} onMouseDown={(e) => e.stopPropagation()}>
                <input ref={input} value={q} placeholder={t('Go to or do…')} aria-label={t('Search commands')} onChange={(e) => { setQ(e.target.value); setAt(0); }}
                    onKeyDown={(e) => {
                        if (e.key === 'ArrowDown') { e.preventDefault(); setAt(Math.min(at + 1, shown.length - 1)); }
                        if (e.key === 'ArrowUp') { e.preventDefault(); setAt(Math.max(at - 1, 0)); }
                        if (e.key === 'Enter') go(shown[at]);
                    }} />
                <ul role="listbox">
                    {shown.length === 0 && <li className="none">{t('Nothing matches "{q}".', { q })}</li>}
                    {shown.map((c, i) => (
                        <li key={(c.to ?? 'run') + c.label} role="option" aria-selected={i === at} className={i === at ? 'on' : ''} onMouseEnter={() => setAt(i)} onClick={() => go(c)}>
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
        <div className="chips" role="group" aria-label={t('Filter')}>
            {options.map(([k, label, n]) => <button key={k} aria-pressed={value === k} className={value === k ? 'on' : ''} onClick={() => onChange(k)}>{label}<span className="mono">{n}</span></button>)}
        </div>
    );
}


/** Radix Select behind the old <select> call shape: <option> children, a `name` for forms, and onChange({ target: { value } }). */
type SelectProps = { value?: string; defaultValue?: string; name?: string; required?: boolean; className?: string; children: ReactNode;
    onChange?: (e: { target: { value: string } }) => void; 'aria-label'?: string; id?: string };
const EMPTY = '__empty__'; // Radix forbids an empty item value
export function Select({ value, defaultValue, name, required, className, children, onChange, ...rest }: SelectProps) {
    const items = Children.toArray(children).filter(isValidElement).map((c) => {
        const o = c as ReactElement<{ value?: string; children?: ReactNode; disabled?: boolean }>;
        return { value: String(o.props.value ?? o.props.children ?? ''), label: o.props.children, disabled: o.props.disabled };
    });
    const enc = (v?: string) => (v === '' ? EMPTY : v);
    return (
        <RSelect.Root value={enc(value)} defaultValue={enc(defaultValue)} name={name} required={required}
            onValueChange={(v) => onChange?.({ target: { value: v === EMPTY ? '' : v } })}>
            <RSelect.Trigger className={`select-trigger ${className ?? ''}`} aria-label={rest['aria-label']} id={rest.id}>
                <RSelect.Value />
                <RSelect.Icon className="select-chevron"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg></RSelect.Icon>
            </RSelect.Trigger>
            <RSelect.Portal>
                <RSelect.Content className="select-content" position="popper" sideOffset={6} collisionPadding={12}>
                    <RSelect.Viewport className="select-viewport">
                        {items.map((i) => (
                            <RSelect.Item key={i.value} value={enc(i.value)!} disabled={i.disabled} className="select-item">
                                <RSelect.ItemText>{i.label}</RSelect.ItemText>
                                <RSelect.ItemIndicator className="select-check"><svg width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="m2.5 6.2 2.4 2.4 4.6-5" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" /></svg></RSelect.ItemIndicator>
                            </RSelect.Item>
                        ))}
                    </RSelect.Viewport>
                </RSelect.Content>
            </RSelect.Portal>
        </RSelect.Root>
    );
}

/** Official brand marks, inline so the sign-in page makes no extra request. */
export function ProviderIcon({ id }: { id: string }) {
    if (id === 'google') return (<svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.5 5.4 2.6 13.2l7.9 6.1C12.4 13.7 17.7 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.6 5.9c4.4-4.1 7-10.1 7-17.6z"/><path fill="#FBBC05" d="M10.5 28.7a14.5 14.5 0 0 1 0-9.4l-7.9-6.1a24 24 0 0 0 0 21.6l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.6-5.9c-2.1 1.4-4.9 2.3-8.3 2.3-6.3 0-11.6-4.2-13.5-9.9l-7.9 6.1C6.5 42.6 14.6 48 24 48z"/></svg>);
    if (id === 'microsoft') return (<svg width="18" height="18" viewBox="0 0 23 23" aria-hidden="true"><path fill="#F25022" d="M1 1h10v10H1z"/><path fill="#7FBA00" d="M12 1h10v10H12z"/><path fill="#00A4EF" d="M1 12h10v10H1z"/><path fill="#FFB900" d="M12 12h10v10H12z"/></svg>);
    return (<svg width="18" height="18" viewBox="0 0 16 16" aria-hidden="true" fill="currentColor"><path d="M8 0C3.58 0 0 3.58 0 8c0 3.54 2.29 6.53 5.47 7.59.4.07.55-.17.55-.38 0-.19-.01-.82-.01-1.49-2.01.37-2.53-.49-2.69-.94-.09-.23-.48-.94-.82-1.13-.28-.15-.68-.52-.01-.53.63-.01 1.08.58 1.23.82.72 1.21 1.87.87 2.33.66.07-.52.28-.87.51-1.07-1.78-.2-3.64-.89-3.64-3.95 0-.87.31-1.59.82-2.15-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82a7.5 7.5 0 0 1 4 0c1.53-1.04 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.15 0 3.07-1.87 3.75-3.65 3.95.29.25.54.73.54 1.48 0 1.07-.01 1.93-.01 2.2 0 .21.15.46.55.38A8.01 8.01 0 0 0 16 8c0-4.42-3.58-8-8-8z"/></svg>);
}

/** Empty state: a floating isometric stack (three tiles in the accent) above a short message with its next step. */
export function Empty({ children }: { children: ReactNode }) {
    return (
        <div className="empty-state" role="status">
            <svg className="art" viewBox="0 0 112 96" aria-hidden="true">
                <g><path className="t1" d="M56 50 104 66 56 90 8 66Z" /><path className="edge" d="M8 66 56 90 104 66" /></g>
                <g><path className="t2" d="M56 32 104 48 56 72 8 48Z" /><path className="edge" d="M8 48 56 72 104 48" /></g>
                <g><path className="t3" d="M56 12 104 28 56 52 8 28Z" /><path className="edge" d="M8 28 56 52 104 28" /></g>
            </svg>
            <p>{children}</p>
        </div>
    );
}

/** Destructive action behind a themed confirmation dialog (no native confirm box). Errors from onConfirm show inside the dialog. */
export function ConfirmButton({ label, title, body, confirmLabel = 'Delete', tone = 'danger', done, onConfirm }: { label: string; tone?: 'danger' | 'neutral'; title: string; body: string; confirmLabel?: string; done?: string; onConfirm: () => Promise<void> }) {
    const [open, setOpen] = useState(false);
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    return (
        <Alert.Root open={open} onOpenChange={(o) => { setOpen(o); if (!o) setErr(''); }}>
            <Alert.Trigger asChild><button className={`btn ${tone === 'danger' ? 'danger' : ''}`} type="button">{label}</button></Alert.Trigger>
            <Alert.Portal>
                <Alert.Overlay className="dlg-overlay" />
                <Alert.Content className="dlg">
                    <Alert.Title className="dlg-title">{title}</Alert.Title>
                    <Alert.Description className="dlg-body">{body}</Alert.Description>
                    {err && <p className="err" role="alert">{err}</p>}
                    <div className="dlg-actions">
                        <Alert.Cancel asChild><button className="btn" type="button">{t('Cancel')}</button></Alert.Cancel>
                        <button className={`btn primary ${tone === 'danger' ? 'danger-solid' : ''}`} type="button" disabled={busy}
                            onClick={async () => { setBusy(true); setErr(''); try { await onConfirm(); setOpen(false); if (done) toast(done); } catch (x) { setErr((x as Error).message); } finally { setBusy(false); } }}>{busy ? t('Deleting') : t(confirmLabel)}</button>
                    </div>
                </Alert.Content>
            </Alert.Portal>
        </Alert.Root>
    );
}

/** Small confirmation or error message that fades out by itself. Call toast() from anywhere. */
export const toast = (message: string, kind: 'ok' | 'error' = 'ok') => dispatchEvent(new CustomEvent('bos-toast', { detail: { message, kind } }));

export function Toasts() {
    const [items, setItems] = useState<{ id: number; message: string; kind: string; leaving?: boolean }[]>([]);
    useEffect(() => {
        let n = 0;
        const on = (e: Event) => {
            const { message, kind } = (e as CustomEvent).detail; const id = ++n;
            setItems((l) => [...l.slice(-3), { id, message, kind }]);
            const after = kind === 'error' ? 6000 : 3600;
            setTimeout(() => setItems((l) => l.map((t) => (t.id === id ? { ...t, leaving: true } : t))), after - 160);
            setTimeout(() => setItems((l) => l.filter((t) => t.id !== id)), after);
        };
        addEventListener('bos-toast', on); return () => removeEventListener('bos-toast', on);
    }, []);
    return (
        <div className="toasts" role="status" aria-live="polite">
            {items.map((it) => (
                <div key={it.id} className={`toast ${it.kind}${it.leaving ? ' leaving' : ''}`}>
                    <span>{it.message}</span>
                    <button type="button" aria-label={t('Dismiss')} onClick={() => setItems((l) => l.filter((x) => x.id !== it.id))}><Icon name="close" /></button>
                </div>
            ))}
        </div>
    );
}
