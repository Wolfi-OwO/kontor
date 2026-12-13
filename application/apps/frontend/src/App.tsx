import { useCallback, useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { api, setCsrf } from './api.ts';
import { Dashboard } from './pages/Dashboard.tsx';
import { Discover } from './pages/Discover.tsx';
import { Pipeline, LeadDetail } from './pages/Pipeline.tsx';
import { Invoices, InvoiceDetail, NewInvoice, Payments } from './pages/Finance.tsx';
import { SettingsPage } from './pages/Settings.tsx';
import { Soon } from './pages/Soon.tsx';
import { ProposalDetail, Proposals } from './pages/Proposals.tsx';
import { Followups } from './pages/Followups.tsx';
import { ProjectDetail, Projects } from './pages/Projects.tsx';

const NAV: { group: string; items: [string, string, string?][] }[] = [
    { group: 'Overview', items: [['/', 'Dashboard'], ['/assistant', 'AI Assistant', 'P7'], ['/activity', 'Activity', 'P7']] },
    { group: 'Sales', items: [['/discover', 'Discover leads'], ['/pipeline', 'Pipeline & CRM'], ['/proposals', 'Proposals']] },
    { group: 'Projects', items: [['/projects', 'Projects & time']] },
    { group: 'Finance', items: [['/invoices', 'Invoices'], ['/payments', 'Payments & receipts']] },
    { group: 'Marketing', items: [['/marketing', 'Marketing dashboard', 'P6'], ['/seo', 'SEO assistant', 'P6'], ['/ads', 'Google Ads', 'P6']] },
    { group: 'Communication', items: [['/inbox', 'Inbox', 'P4'], ['/followups', 'Follow-ups']] },
    { group: 'System', items: [['/automations', 'Automations', 'P7'], ['/settings', 'Settings'], ['/audit', 'Audit log', 'P8']] },
];

export function App() {
    const [user, setUser] = useState<{ email: string } | null | undefined>(undefined);
    const [open, setOpen] = useState(false);
    useEffect(() => { api('/auth/me').then((u) => { setCsrf(u.csrf); setUser(u); }, () => setUser(null)); }, []);
    if (user === undefined) return null;
    if (!user) return <Login onDone={(u) => setUser(u)} />;
    return (
        <div className="shell">
            <aside className={`side${open ? ' open' : ''}`}>
                <div className="brand">Woofi <span>Business</span>
                    <button className="btn menu-btn" aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}>{open ? 'Close' : 'Menu'}</button></div>
                <nav className="nav" id="nav" aria-label="Main" onClick={() => setOpen(false)}>
                    {NAV.map((g) => (
                        <div className="nav-group" key={g.group}>
                            <div className="small">{g.group}</div>
                            {g.items.map(([to, label, soon]) => (
                                <NavLink key={to} to={to} end={to === '/'}>{label}{soon && <span className="soon" title="Planned, see documentation/roadmap.md">{soon}</span>}</NavLink>
                            ))}
                        </div>
                    ))}
                </nav>
                <div className="small muted" style={{ padding: '24px 8px 0' }}>
                    {user.email}<br />
                    <a href="#" onClick={async (e) => { e.preventDefault(); await api('/auth/logout', { method: 'POST' }); setUser(null); }}>Sign out</a>
                </div>
            </aside>
            <main className="main">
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
                    <Route path="/settings" element={<SettingsPage />} />
                    <Route path="*" element={<Soon />} />
                </Routes>
            </main>
            <Picker />
        </div>
    );
}

function Login({ onDone }: { onDone: (u: { email: string }) => void }) {
    const [err, setErr] = useState('');
    return (
        <div className="login">
            <form className="form" onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                try { const u = await api('/auth/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } }); setCsrf(u.csrf); onDone(u); }
                catch (x) { setErr((x as Error).message); }
            }}>
                <div><h1>Woofi Business</h1><p className="sub">Private workspace. Sign in.</p></div>
                <label className="f"><span>Email</span><input name="email" type="email" autoComplete="username" required autoFocus /></label>
                <label className="f"><span>Password</span><input name="password" type="password" autoComplete="current-password" required /></label>
                {err && <p className="err" role="alert">{err}</p>}
                <button className="btn primary" type="submit">Sign in</button>
            </form>
        </div>
    );
}

/** Theme and accent hue; stored locally, same idea as the portfolio's colour picker. */
function Picker() {
    const [theme, setTheme] = useState(() => localStorage.getItem('bos-theme') ?? (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light'));
    const [hue, setHue] = useState(() => Number(localStorage.getItem('bos-hue') ?? 228));
    const apply = useCallback(() => { document.documentElement.dataset.theme = theme; document.documentElement.style.setProperty('--h', String(hue)); }, [theme, hue]);
    useEffect(() => { apply(); localStorage.setItem('bos-theme', theme); localStorage.setItem('bos-hue', String(hue)); }, [apply, theme, hue]);
    return (
        <aside className="picker" aria-label="Appearance">
            <button className="btn" onClick={() => setTheme(theme === 'dark' ? 'light' : 'dark')} aria-label="Toggle theme">{theme === 'dark' ? 'Light' : 'Dark'}</button>
            <label>Accent <input type="range" min="0" max="360" value={hue} onChange={(e) => setHue(Number(e.target.value))} aria-label="Accent hue" /></label>
        </aside>
    );
}

export const Redirect = Navigate;
