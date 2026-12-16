import { useCallback, useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { api, setCsrf } from './api.ts';
import { Icon, Mark, Palette, type Command } from './ui.tsx';
import { useLocation } from 'react-router-dom';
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
    { group: 'System', items: [['/automations', 'Automations', 'bolt'], ['/settings', 'Settings', 'gear'], ['/audit', 'Audit log', 'shield']] },
];

const COMMANDS: Command[] = [
    { label: 'New invoice', to: '/invoices/new', icon: 'plus', hint: 'Action' },
    { label: 'Add lead', to: '/pipeline?add=1', icon: 'plus', hint: 'Action' },
    { label: 'Find leads nearby', to: '/discover', icon: 'search', hint: 'Action' },
    ...NAV.flatMap((g) => g.items.filter((i) => !i[3]).map(([to, label, icon]) => ({ label, to, icon, hint: g.group }))),
];

export function App() {
    const [user, setUser] = useState<{ email: string } | null | undefined>(undefined);
    const [open, setOpen] = useState(false);
    const loc = useLocation();
    useEffect(() => { api('/auth/me').then((u) => { setCsrf(u.csrf); setUser(u); }, () => setUser(null)); }, []);
    if (user === undefined) return null;
    if (!user) return <Login onDone={(u) => setUser(u)} />;
    return (
        <div className={`shell${open ? ' drawer' : ''}`}>
            <header className="topbar">
                <button className="icon-btn" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'} /></button>
                <span className="brand"><Mark />Woofi <span>Business</span></span>
                <button className="icon-btn" aria-label="Search and commands" onClick={() => dispatchEvent(new Event('open-palette'))}><Icon name="search" /></button>
            </header>
            <div className="backdrop" onClick={() => setOpen(false)} />
            <aside className="side" id="nav">
                <div className="brand"><Mark />Woofi <span>Business</span></div>
                <button className="searchbtn" onClick={() => dispatchEvent(new Event('open-palette'))}><Icon name="search" /><span>Search</span><kbd>Ctrl K</kbd></button>
                <nav className="nav" aria-label="Main" onClick={() => setOpen(false)}>
                    {NAV.map((g) => (
                        <div className="nav-group" key={g.group}>
                            <div className="small">{g.group}</div>
                            {g.items.map(([to, label, icon, soon]) => (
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
                <Routes>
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
                    <Route path="/audit" element={<AuditLog />} />
                    <Route path="/activity" element={<Activity />} />
                    <Route path="/automations" element={<Automations />} />
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="*" element={<Soon />} />
                </Routes>
            </main>
            <Palette commands={COMMANDS} />
        </div>
    );
}

const PROVIDER_LABEL: Record<string, string> = { google: 'Google', microsoft: 'Microsoft', github: 'GitHub' };

function Login({ onDone }: { onDone: (u: { email: string }) => void }) {
    const [err, setErr] = useState(() => new URLSearchParams(location.search).has('login_error') ? 'That account is not allowed to sign in.' : '');
    const [providers, setProviders] = useState<string[]>([]);
    useEffect(() => { api('/auth/providers').then((r) => setProviders(r.providers ?? [])).catch(() => setProviders([])); }, []);
    return (
        <div className="login">
            <form className="login-card form" style={{ maxWidth: 'none' }} onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try { const u = await api('/auth/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } }); setCsrf(u.csrf); onDone(u); }
                catch (x) { setErr((x as Error).message); }
            }}>
                <div><div className="brand"><Mark />Woofi <span>Business</span></div><h1>Sign in</h1><p className="sub">Private workspace.</p></div>
                <label className="f"><span>Email</span><input name="email" type="email" autoComplete="username" required autoFocus /></label>
                <label className="f"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
                {err && <p className="err" role="alert">{err}</p>}
                <button className="btn primary" type="submit" style={{ justifyContent: 'center' }}>Sign in</button>
                {providers.length > 0 && (
                    <div className="oauth-row" role="group" aria-label="Sign in with another account">
                        {providers.map((p) => <a key={p} className="btn" href={`/api/auth/oauth/${p}`}>{PROVIDER_LABEL[p] ?? p}</a>)}
                    </div>
                )}
            </form>
        </div>
    );
}

/** Theme and accent hue; stored locally, same idea as the portfolio's colour picker. */
function Picker() {
    const [theme, setTheme] = useState(() => localStorage.getItem('bos-theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    const [hue, setHue] = useState(() => Number(localStorage.getItem('bos-hue-v3') ?? 147));
    useEffect(() => { document.documentElement.dataset.theme = theme; document.documentElement.style.setProperty('--h', String(hue)); localStorage.setItem('bos-theme', theme); localStorage.setItem('bos-hue-v3', String(hue)); }, [theme, hue]);
    return (
        <div className="picker" role="group" aria-label="Appearance">
            <button className="icon-btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label={theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'} title="Theme"><Icon name="sun" /></button>
            <input type="range" min="0" max="360" value={hue} onChange={(e) => setHue(Number(e.target.value))} aria-label="Accent hue" style={{ ['--hue-thumb' as string]: `hsl(${hue} 80% 55%)` }} />
        </div>
    );
}

export const Redirect = Navigate;
