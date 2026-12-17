import { useCallback, useEffect, useRef, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { api, setCsrf } from './api.ts';
import { Icon, Mark, Palette, ProviderIcon, Toasts, type Command } from './ui.tsx';
import { useLocation } from 'react-router-dom';
import { Footer } from './Footer.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { Shortcuts } from './Shortcuts.tsx';
import { FeedbackPage } from './pages/Feedback.tsx';
import { Impressum, Privacy } from './pages/Legal.tsx';
import { Dashboard } from './pages/Dashboard.tsx';
import { Discover } from './pages/Discover.tsx';
import { Pipeline, LeadDetail } from './pages/Pipeline.tsx';
import { Invoices, InvoiceDetail, NewInvoice, Payments } from './pages/Finance.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { Soon } from './pages/Soon.tsx';
import { Assistant } from './pages/Assistant.tsx';
import { Activity, AuditLog, Automations } from './pages/System.tsx';
import { ProposalDetail, Proposals } from './pages/Proposals.tsx';
import { Followups } from './pages/Followups.tsx';
import { ProjectDetail, Projects } from './pages/Projects.tsx';

const NAV: { group: string; items: [string, string, string, string?][] }[] = [
    { group: 'Overview', items: [['/', 'Dashboard', 'home'], ['/assistant', 'AI Assistant', 'spark'], ['/activity', 'Activity', 'pulse']] },
    { group: 'Sales', items: [['/discover', 'Discover leads', 'search'], ['/pipeline', 'Pipeline & CRM', 'board'], ['/proposals', 'Proposals', 'doc']] },
    { group: 'Projects', items: [['/projects', 'Projects & time', 'folder']] },
    { group: 'Finance', items: [['/invoices', 'Invoices', 'invoice'], ['/payments', 'Payments & receipts', 'coin']] },
    { group: 'Communication', items: [['/followups', 'Follow-ups', 'bell']] },
    { group: 'System', items: [['/automations', 'Automations', 'bolt'], ['/settings', 'Settings', 'gear'], ['/feedback', 'Feedback', 'mail'], ['/audit', 'Audit log', 'shield']] },
];

const SCHEMES = [
    { id: 'pine', label: 'Pine', swatch: '#1f4d3a' },
    { id: 'ink', label: 'Ink', swatch: '#243a6b' },
    { id: 'claret', label: 'Claret', swatch: '#6e1f31' },
    { id: 'bronze', label: 'Bronze', swatch: '#7a5a1c' },
    { id: 'graphite', label: 'Graphite', swatch: '#2c3138' },
    { id: 'aubergine', label: 'Aubergine', swatch: '#4a2d63' },
];

const COMMANDS: Command[] = [
    { label: 'New invoice', to: '/invoices/new', icon: 'plus', hint: 'Action' },
    { label: 'Add lead', to: '/pipeline?add=1', icon: 'plus', hint: 'Action' },
    { label: 'Find leads nearby', to: '/discover', icon: 'search', hint: 'Action' },
    ...NAV.flatMap((g) => g.items.filter((i) => !i[3]).map(([to, label, icon]) => ({ label, to, icon, hint: g.group }))),
    { label: 'Toggle light or dark theme', icon: 'sun', hint: 'Appearance', run: () => dispatchEvent(new CustomEvent('bos-appearance', { detail: { toggle: true } })) },
    ...SCHEMES.map((s) => ({ label: `Colour scheme: ${s.label}`, icon: 'sun', hint: 'Appearance', run: () => dispatchEvent(new CustomEvent('bos-appearance', { detail: { scheme: s.id } })) })),
    { label: 'Keyboard shortcuts', icon: 'bolt', hint: 'Help', run: () => setTimeout(() => dispatchEvent(new KeyboardEvent('keydown', { key: '?' })), 0) },
    { label: 'Send feedback', icon: 'mail', hint: 'Action', run: () => dispatchEvent(new Event('open-feedback')) },
];

export function App() {
    const [user, setUser] = useState<{ email: string; role?: string } | null | undefined>(undefined);
    const [open, setOpen] = useState(false);
    const loc = useLocation();
    useEffect(() => { api('/auth/me').then((u) => { setCsrf(u.csrf); setUser(u); }, () => setUser(null)); }, []);
    if (loc.pathname === '/impressum') return <Impressum />;
    if (loc.pathname === '/privacy') return <Privacy />;
    if (user === undefined) return null;
    if (!user) return <Login onDone={(u) => setUser(u)} />;
    return (
        <div className={`shell${open ? ' drawer' : ''}`}>
            <header className="topbar">
                <button className="icon-btn" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'} /></button>
                <span className="brand"><Mark />Kontor</span>
                <button className="icon-btn" aria-label="Search and commands" onClick={() => dispatchEvent(new Event('open-palette'))}><Icon name="search" /></button>
            </header>
            <div className="backdrop" onClick={() => setOpen(false)} />
            <aside className="side" id="nav">
                <div className="brand"><Mark />Kontor</div>
                <button className="searchbtn" onClick={() => dispatchEvent(new Event('open-palette'))}><Icon name="search" /><span>Search</span><kbd>Ctrl K</kbd></button>
                <nav className="nav" aria-label="Main" onClick={() => setOpen(false)}>
                    {NAV.map((g) => (
                        <div className="nav-group" key={g.group}>
                            <div className="small">{g.group}</div>
                            {g.items.filter(([to]) => to !== '/feedback' || user.role !== 'viewer').map(([to, label, icon, soon]) => (
                                <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} /><span>{label}</span>{soon && <span className="soon" title="Planned, see documentation/roadmap.md">{soon}</span>}</NavLink>
                            ))}
                        </div>
                    ))}
                </nav>
                <div className="side-foot">
                    <Picker />
                    <div className="who"><span title={user.email}>{user.email}</span>
                        <button className="icon-btn" aria-label="Sign out" title="Sign out" onClick={async () => { await api('/auth/logout', { method: 'POST' }); setUser(null); }}><Icon name="out" /></button></div>
                </div>
            </aside>
            <main className="main" key={loc.pathname}>
                {user.role === 'viewer' && <p className="demo-note" role="note"><b>Demo.</b> Fictional data, read-only. Nothing you click is saved or sent.</p>}
                <ErrorBoundary resetKey={loc.pathname}><Routes>
                    <Route path="/" element={<Dashboard />} />
                    <Route path="/discover" element={<Discover />} />
                    <Route path="/pipeline" element={<Pipeline />} />
                    <Route path="/leads/:id" element={<LeadDetail />} />
                    <Route path="/invoices" element={<Invoices />} />
                    <Route path="/invoices/new" element={<NewInvoice />} />
                    <Route path="/invoices/:id" element={<InvoiceDetail />} />
                    <Route path="/payments" element={<Payments />} />
                    <Route path="/followups" element={<Followups />} />
                    <Route path="/proposals" element={<Proposals />} />
                    <Route path="/proposals/:id" element={<ProposalDetail />} />
                    <Route path="/projects" element={<Projects />} />
                    <Route path="/projects/:id" element={<ProjectDetail />} />
                    <Route path="/assistant" element={<Assistant />} />
                    <Route path="/feedback" element={<FeedbackPage />} />
                    <Route path="/audit" element={<AuditLog />} />
                    <Route path="/activity" element={<Activity />} />
                    <Route path="/automations" element={<Automations />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="*" element={<Soon />} />
                </Routes></ErrorBoundary>
            </main>
            <Footer />
            <Palette commands={COMMANDS} />
            <Toasts />
            <Shortcuts />
        </div>
    );
}

const PROVIDER_LABEL: Record<string, string> = { google: 'Google', microsoft: 'Microsoft', github: 'GitHub' };

function Login({ onDone }: { onDone: (u: { email: string; role?: string }) => void }) {
    const [err, setErr] = useState('');
    const [providers, setProviders] = useState<string[]>([]);
    const [demo, setDemo] = useState(false);
    const [busy, setBusy] = useState(false);
    useEffect(() => { api('/auth/providers').then((r) => { setProviders(r.providers ?? []); setDemo(Boolean(r.demo)); }).catch(() => setProviders([])); }, []);
    const params = new URLSearchParams(location.search);
    useEffect(() => { if (params.get('login_error')) setErr('That account is not allowed to sign in here.'); }, []);
    return (
        <div className="login">
            <main className="login-split">
                <aside className="login-pitch" aria-hidden="false">
                    <div className="brand"><Mark />Kontor</div>
                    <div>
                        <h2>From first lead to paid invoice, in one quiet place.</h2>
                        <ul>
                            <li><b>Find</b> local businesses and see what their website is missing.</li>
                            <li><b>Offer</b> with a proposal that follows the findings.</li>
                            <li><b>Bill</b> with Austrian invoices that cannot be edited after issue.</li>
                        </ul>
                    </div>
                    <p className="small">Private workspace. Nothing is sent to anyone without you.</p>
                </aside>
                <form className="login-card form" onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    try { const u = await api('/auth/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } }); setCsrf(u.csrf); onDone(u); }
                    catch (x) { setErr((x as Error).message); }
                }}>
                    <div><h1>Sign in</h1><p className="sub">{demo ? 'This is a demo with fictional data.' : 'Welcome back.'}</p></div>
                    {demo ? (
                        <button className="btn primary big" type="button" disabled={busy} onClick={async () => { setBusy(true); try { const u = await api('/auth/demo', { method: 'POST' }); setCsrf(u.csrf); onDone(u); } catch (x) { setErr((x as Error).message); setBusy(false); } }}>{busy ? 'Opening' : 'Open the demo'}</button>
                    ) : (<>
                        <label className="f"><span>Email</span><input name="email" type="email" autoComplete="username" required autoFocus /></label>
                        <label className="f"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
                        <button className="btn primary big" type="submit">Sign in</button>
                    </>)}
                    {err && <p className="err" role="alert">{err}</p>}
                    {providers.length > 0 && (
                        <div className="oauth-row" role="group" aria-label="Sign in with another account">
                            <p className="or"><span>or continue with</span></p>
                            {providers.map((p) => <a key={p} className="btn" href={`/api/auth/oauth/${p}`}><ProviderIcon id={p} />{PROVIDER_LABEL[p] ?? p}</a>)}
                        </div>
                    )}
                </form>
            </main>
            <Footer />
        </div>
    );
}

/** Light or dark, plus one of a few curated schemes. No free colour slider: every combination here was chosen to keep contrast and feel. */
function Picker() {
    const [theme, setTheme] = useState(() => localStorage.getItem('bos-theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    const [scheme, setScheme] = useState(() => { const s = localStorage.getItem('bos-scheme'); return SCHEMES.some((x) => x.id === s) ? s! : 'pine'; });
    const first = useRef(true);
    useEffect(() => {
        const on = (e: Event) => { const d = (e as CustomEvent).detail; if (d.toggle) setTheme((t) => (t === 'dark' ? 'light' : 'dark')); if (d.scheme) setScheme(d.scheme); };
        addEventListener('bos-appearance', on); return () => removeEventListener('bos-appearance', on);
    }, []);
    useEffect(() => { const r = document.documentElement; const animate = !first.current; first.current = false; if (animate) r.classList.add('theming'); const t = setTimeout(() => r.classList.remove('theming'), 360); r.dataset.theme = theme; document.documentElement.dataset.scheme = scheme; localStorage.setItem('bos-theme', theme); localStorage.setItem('bos-scheme', scheme); return () => clearTimeout(t); }, [theme, scheme]);
    return (
        <div className="picker" role="group" aria-label="Appearance">
            <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title="Theme"><Icon name="sun" /></button>
            <div className="swatches" role="radiogroup" aria-label="Colour scheme">
                {SCHEMES.map((s) => (
                    <button key={s.id} type="button" role="radio" aria-checked={scheme === s.id} aria-label={s.label} title={s.label} className="swatch" style={{ ['--sw' as string]: s.swatch }} onClick={() => setScheme(s.id)} />
                ))}
            </div>
        </div>
    );
}

export const Redirect = Navigate;
