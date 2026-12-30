import { ConnectionNotice } from './ConnectionNotice.tsx';
import { lazy, Suspense, useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
import { api, setCsrf, DEMO } from './api.ts';
import { Icon, Mark, Palette, ProviderIcon, Skeleton, Toasts, toast, type Command } from './ui.tsx';
import { useLocation } from 'react-router-dom';
import { Footer } from './Footer.tsx';
import { ErrorBoundary } from './ErrorBoundary.tsx';
import { Shortcuts } from './Shortcuts.tsx';
import { AccountMenu } from './AccountMenu.tsx';
import { nextPref, setPref, usePref } from './theme.ts';
import { t, getLocale, setLocale } from './i18n.ts';

const Impressum = lazy(() => import('./pages/Legal.tsx').then((m) => ({ default: m.Impressum })));
const Privacy = lazy(() => import('./pages/Legal.tsx').then((m) => ({ default: m.Privacy })));
// Each screen is its own file the browser fetches on first visit; the shell and sign-in stay small.
const FeedbackPage = lazy(() => import('./pages/Feedback.tsx').then((m) => ({ default: m.FeedbackPage })));
const Dashboard = lazy(() => import('./pages/Dashboard.tsx').then((m) => ({ default: m.Dashboard })));
const Discover = lazy(() => import('./pages/Discover.tsx').then((m) => ({ default: m.Discover })));
const Pipeline = lazy(() => import('./pages/Pipeline.tsx').then((m) => ({ default: m.Pipeline })));
const LeadDetail = lazy(() => import('./pages/Pipeline.tsx').then((m) => ({ default: m.LeadDetail })));
const Invoices = lazy(() => import('./pages/Finance.tsx').then((m) => ({ default: m.Invoices })));
const InvoiceDetail = lazy(() => import('./pages/Finance.tsx').then((m) => ({ default: m.InvoiceDetail })));
const NewInvoice = lazy(() => import('./pages/Finance.tsx').then((m) => ({ default: m.NewInvoice })));
const Payments = lazy(() => import('./pages/Finance.tsx').then((m) => ({ default: m.Payments })));
const SettingsPage = lazy(() => import('./pages/Settings.tsx').then((m) => ({ default: m.SettingsPage })));
const Soon = lazy(() => import('./pages/Soon.tsx').then((m) => ({ default: m.Soon })));
const Assistant = lazy(() => import('./pages/Assistant.tsx').then((m) => ({ default: m.Assistant })));
const Briefings = lazy(() => import('./pages/Briefings.tsx').then((m) => ({ default: m.Briefings })));
const Activity = lazy(() => import('./pages/System.tsx').then((m) => ({ default: m.Activity })));
const AuditLog = lazy(() => import('./pages/System.tsx').then((m) => ({ default: m.AuditLog })));
const Automations = lazy(() => import('./pages/System.tsx').then((m) => ({ default: m.Automations })));
const ProposalDetail = lazy(() => import('./pages/Proposals.tsx').then((m) => ({ default: m.ProposalDetail })));
const Proposals = lazy(() => import('./pages/Proposals.tsx').then((m) => ({ default: m.Proposals })));
const Followups = lazy(() => import('./pages/Followups.tsx').then((m) => ({ default: m.Followups })));
const ProjectDetail = lazy(() => import('./pages/Projects.tsx').then((m) => ({ default: m.ProjectDetail })));
const Projects = lazy(() => import('./pages/Projects.tsx').then((m) => ({ default: m.Projects })));

const NAV: { group: string; items: [string, string, string, string?][] }[] = [
    { group: 'Overview', items: [['/', 'Dashboard', 'home'], ['/assistant', 'AI Assistant', 'spark'], ['/briefings', 'Briefings', 'brief'], ['/activity', 'Activity', 'pulse']] },
    { group: 'Sales', items: [['/discover', 'Discover leads', 'search'], ['/pipeline', 'Pipeline & CRM', 'board'], ['/proposals', 'Proposals', 'doc']] },
    { group: 'Projects', items: [['/projects', 'Projects & time', 'folder']] },
    { group: 'Finance', items: [['/invoices', 'Invoices', 'invoice'], ['/payments', 'Payments & receipts', 'coin']] },
    { group: 'Communication', items: [['/followups', 'Follow-ups', 'bell']] },
    { group: 'System', items: [['/automations', 'Automations', 'bolt'], ['/settings', 'Settings', 'gear'], ['/feedback', 'Feedback', 'mail'], ['/audit', 'Audit log', 'shield']] },
];

const commands = (): Command[] => [
    { label: t('New invoice'), to: '/invoices/new', icon: 'plus', hint: t('Action') },
    { label: t('Add lead'), to: '/pipeline?add=1', icon: 'plus', hint: t('Action') },
    { label: t('Find leads nearby'), to: '/discover', icon: 'search', hint: t('Action') },
    ...NAV.flatMap((g) => g.items.filter((i) => !i[3]).map(([to, label, icon]) => ({ label: t(label), to, icon, hint: t(g.group) }))),
    { label: t('Toggle light or dark theme'), icon: 'sun', hint: t('Appearance'), run: () => dispatchEvent(new CustomEvent('bos-appearance', { detail: { toggle: true } })) },
    ...(matchMedia('(hover: none)').matches ? [] : [{ label: t('Keyboard shortcuts'), icon: 'bolt', hint: t('Help'), run: () => setTimeout(() => dispatchEvent(new KeyboardEvent('keydown', { key: '?' })), 0) }]),
    { label: t('Send feedback'), icon: 'mail', hint: t('Action'), run: () => dispatchEvent(new Event('open-feedback')) },
];

export function App() {
    const [user, setUser] = useState<{ email: string; role?: string; avatar?: number | null } | null | undefined>(undefined);
    const [open, setOpen] = useState(false);
    const loc = useLocation();
    useEffect(() => {
        if (!DEMO) return;
        const block = (e: MouseEvent) => { const a = (e.target as Element | null)?.closest?.('a[href^="/api/"]'); if (a) { e.preventDefault(); toast(t('PDFs and downloads are not part of the static demo.'), 'error'); } };
        document.addEventListener('click', block); return () => document.removeEventListener('click', block);
    }, []);
    useEffect(() => { api('/auth/me').then((u) => { if (u) setCsrf(u.csrf); setUser(u ?? null); }, (e) => { if (e.status !== 0) setUser(null); }); }, []);
    // Each screen names itself in the tab, in history and to screen readers; the long title stays for the signed-out page.
    useEffect(() => {
        const items = NAV.flatMap((g) => g.items).filter(([to]) => (to === '/' ? loc.pathname === '/' : loc.pathname.startsWith(to)));
        if (!user || !items.length) return;
        const before = document.title;
        document.title = `${t(items[0]![1])} · Kontor`;
        return () => { document.title = before; };
    }, [loc.pathname, user]);

    // The same appearance control as inside the app, so the theme can be changed (and is visibly shared) on every page.
    if (loc.pathname === '/impressum') return <><div className="corner-picker"><Picker /></div><Suspense fallback={null}><Impressum /></Suspense></>;
    if (loc.pathname === '/privacy') return <><div className="corner-picker"><Picker /></div><Suspense fallback={null}><Privacy /></Suspense></>;
    if (!DEMO && loc.pathname === '/demo' && user !== undefined) return <DemoEntry onDone={(u) => setUser(u)} signedIn={Boolean(user)} />;
    if (user === undefined) return <><ConnectionNotice /><p className="boot">{t('Loading')}…</p></>;
    if (!user) return <Login onDone={(u) => setUser(u)} />;
    return (
        <div className={`shell${open ? ' drawer' : ''}`}>
            <a className="skip-link" href="#main">{t('Skip to content')}</a>
            <ConnectionNotice />
            <header className="topbar">
                <button className="icon-btn" aria-label={open ? t('Close menu') : t('Open menu')} aria-expanded={open} aria-controls="nav" onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'} /></button>
                <span className="brand"><Mark />Kontor</span>
                <button className="icon-btn" aria-label={t('Search and commands')} onClick={() => dispatchEvent(new Event('open-palette'))}><Icon name="search" /></button>
            </header>
            <div className="backdrop" onClick={() => setOpen(false)} />
            <aside className="side" id="nav">
                <div className="brand"><Mark />Kontor</div>
                <button className="searchbtn" onClick={() => dispatchEvent(new Event('open-palette'))}><Icon name="search" /><span>{t('Search')}</span><kbd>Ctrl K</kbd></button>
                <nav className="nav" aria-label={t('Main')} onClick={() => setOpen(false)}>
                    {NAV.map((g) => (
                        <div className={`nav-group g-${g.group.toLowerCase()}`} key={g.group}>
                            <div className="small">{t(g.group)}</div>
                            {g.items.filter(([to]) => (to !== '/feedback' || user.role !== 'viewer') && (to !== '/briefings' || user.role === 'owner' || DEMO)).map(([to, label, icon, soon]) => (
                                <NavLink key={to} to={to} end={to === '/'}><Icon name={icon} /><span>{t(label)}</span>{soon && <span className="soon" title={t('Planned, not built yet')}>{soon}</span>}</NavLink>
                            ))}
                        </div>
                    ))}
                </nav>
            </aside>
            <AccountMenu email={user.email} role={user.role} picture={user.avatar} onSignOut={async () => { await api('/auth/logout', { method: 'POST' }); setUser(null); }} />
            <main className="main" id="main" tabIndex={-1} key={loc.pathname}>
                {user.role === 'viewer' && <p className="demo-note" role="note"><b>{t('Demo.')}</b> {t('Fictional data, read-only. Nothing you click is saved or sent.')}</p>}
                <ErrorBoundary resetKey={loc.pathname}><Suspense fallback={<Skeleton />}><Routes>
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
                    <Route path="/briefings" element={<Briefings />} />
                    <Route path="/activity" element={<Activity />} />
                    <Route path="/automations" element={<Automations />} />
                    <Route path="/settings" element={<SettingsPage readOnly={user.role === 'viewer'} />} />
                    <Route path="*" element={<Soon />} />
                </Routes></Suspense></ErrorBoundary>
            </main>
            <Footer />
            <Palette commands={commands()} />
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
    useEffect(() => { if (params.get('login_error')) setErr(t('That account is not allowed to sign in here.')); }, []);
    return (
        <div className="login">
            <div className="corner-picker"><Picker /></div>
            <main className="login-split">
                <aside className="login-pitch" aria-hidden="false">
                    <div className="brand"><Mark />Kontor</div>
                    <div>
                        <h1>{t('From first lead to paid invoice, in one quiet place.')}</h1>
                        <ul>
                            <li><b>{t('Find')}</b> {t('local businesses and see what their website is missing.')}</li>
                            <li><b>{t('Offer')}</b> {t('with a proposal that follows the findings.')}</li>
                            <li><b>{t('Bill')}</b> {t('with Austrian invoices that cannot be edited after issue.')}</li>
                        </ul>
                        <ol className="pitch-flow" aria-label={t('Example: one customer from lead to payment')}>
                            <li data-k="lead"><span>1</span><div><b>Tischlerei Moser</b><small>{t('Lead')} · {t('Score')} 72</small></div><i className="tag warn">{t('Qualified')}</i></li>
                            <li data-k="offer"><span>2</span><div><b>{t('Proposal')} · € 1.500,00</b><small>{t('Valid until')} 17.01.2027</small></div><i className="tag good">{t('Approved')}</i></li>
                            <li data-k="bill"><span>3</span><div><b>RE-2026-000008</b><small>{t('Invoice')} · € 1.800,00</small></div><i className="tag good">{t('Paid')}</i></li>
                        </ol>
                    </div>
                    <p className="small">{t('Private workspace. Nothing is sent to anyone without you.')}</p>
                </aside>
                <form className="login-card form" onSubmit={async (e) => {
                    e.preventDefault();
                    const f = new FormData(e.currentTarget);
                    try { const u = await api('/auth/login', { method: 'POST', body: { email: f.get('email'), password: f.get('password') } }); setCsrf(u.csrf); onDone(u); }
                    catch (x) { setErr((x as Error).message); }
                }}>
                    <div><div className="brand login-brand"><Mark />Kontor</div>
<h2>{t('Sign in')}</h2><p className="sub">{demo ? t('This is a demo with fictional data.') : t('Welcome back.')}</p></div>
                    {demo ? (
                        <button className="btn primary big" type="button" disabled={busy} onClick={async () => { setBusy(true); try { const u = await api('/auth/demo', { method: 'POST' }); setCsrf(u.csrf); onDone(u); } catch (x) { setErr((x as Error).message); setBusy(false); } }}>{busy ? t('Opening') : t('Open the demo')}</button>
                    ) : (<>
                        <label className="f"><span>{t('Email')}</span><input name="email" type="email" autoComplete="username" required autoFocus /></label>
                        <label className="f"><span>{t('Password')}</span><input name="password" type="password" autoComplete="current-password" required /></label>
                        <button className="btn primary big" type="submit">{t('Sign in')}</button>
                    </>)}
                    {err && <p className="err" role="alert">{err}</p>}
                    {!demo && <p className="small">{t('Just looking?')} <a className="demo-link" href="/demo">{t('Open the demo')}</a>{t('. It has made-up data and saves nothing.')}</p>}
                    {providers.length > 0 && (
                        <div className="oauth-row" role="group" aria-label={t('Sign in with another account')}>
                            <p className="or"><span>{t('or continue with')}</span></p>
                            {providers.map((p) => <a key={p} className="btn" href={`/api/auth/oauth/${p}`}><ProviderIcon id={p} />{PROVIDER_LABEL[p] ?? p}</a>)}
                        </div>
                    )}
                </form>
            </main>
            <Footer />
        </div>
    );
}

/** The one-button theme control for pages without the account menu (sign-in, legal): Light, Dark, Device. */
function Picker() {
    const pref = usePref();
    const icon = pref === 'light' ? 'sun' : pref === 'dark' ? 'moon' : 'monitor';
    const label = pref === 'system' ? t('Device') : pref === 'light' ? t('Light') : t('Dark');
    return (
        <div className="picker" role="group" aria-label={t('Appearance')}>
            <button className="icon-btn" onClick={() => setPref(nextPref(pref))} aria-label={t('Theme: {label}. Switch theme', { label })} title={t('Theme: {label}', { label })}><Icon name={icon} /></button>
            <button className="icon-btn lang-btn" onClick={() => setLocale(getLocale() === 'de' ? 'en' : 'de')} lang={getLocale() === 'de' ? 'en' : 'de'} aria-label={getLocale() === 'de' ? 'EN: Switch to English' : 'DE: Auf Deutsch umstellen'} title={getLocale() === 'de' ? 'English' : 'Deutsch'}>{getLocale() === 'de' ? 'EN' : 'DE'}</button>
        </div>
    );
}

export const Redirect = Navigate;

/** /demo: on a demo instance it opens the demo workspace straight away; on the real instance it forwards to the demo address, or says there is none yet. */
function DemoEntry({ onDone, signedIn }: { onDone: (u: { email: string; role?: string }) => void; signedIn: boolean }) {
    const [msg, setMsg] = useState('');
    const go = useNavigate();
    useEffect(() => {
        if (signedIn) { go('/', { replace: true }); return; }
        api('/auth/providers').then(async (r) => {
            if (r.demo) { const u = await api('/auth/demo', { method: 'POST' }); setCsrf(u.csrf); onDone(u); go('/', { replace: true }); }
            else if (r.demoUrl) location.replace(`${r.demoUrl}/demo`);
            else setMsg(t('The public demo is not available on this address yet.'));
        }).catch(() => setMsg(t('The demo could not be reached. Try again in a moment.')));
    }, []);
    return (
        <div className="login"><div className="corner-picker"><Picker /></div>
            <main className="login-split"><div className="login-card" role="status"><h1>{t('Demo')}</h1><p className="sub">{msg || t('Opening the demo workspace…')}</p>
                {msg && <a className="btn primary big" href="/">{signedIn ? t('Back to the app') : t('Go to sign in')}</a>}</div></main></div>
    );
}
