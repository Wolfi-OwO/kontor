import { useEffect, useState } from 'react';
import * as Popover from '@radix-ui/react-popover';
import { Link } from 'react-router-dom';
import { Icon } from './ui.tsx';
import { setPref, usePref, type ThemePref } from './theme.ts';

const HUES = ['--c-overview', '--c-sales', '--c-projects', '--c-finance', '--c-communication', '--c-system'];
const THEMES: { id: ThemePref; label: string; icon: string }[] = [
    { id: 'light', label: 'Light', icon: 'sun' },
    { id: 'dark', label: 'Dark', icon: 'moon' },
    { id: 'system', label: 'Device', icon: 'monitor' },
];

/** One hue per person, from the same six group colours the navigation uses, so the avatar belongs to the palette. */
function Avatar({ email, big }: { email: string; big?: boolean }) {
    let h = 0; for (const ch of email) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
    const hue = HUES[h % HUES.length];
    return <span className={`avatar${big ? ' big' : ''}`} style={{ ['--hue' as string]: `var(${hue})` }} aria-hidden="true">{email.slice(0, 2).toUpperCase()}</span>;
}

export function AccountMenu({ email, role, onSignOut }: { email: string; role?: string; onSignOut: () => void }) {
    const pref = usePref();
    const [open, setOpen] = useState(false);
    const name = email.split('@')[0];

    // The command palette's "toggle theme" flips what is on screen right now, even when the preference is "device".
    useEffect(() => {
        const on = (e: Event) => {
            if (!(e as CustomEvent).detail?.toggle) return;
            setPref(document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark');
        };
        addEventListener('bos-appearance', on); return () => removeEventListener('bos-appearance', on);
    }, []);

    return (
        <div className="account">
            <Popover.Root open={open} onOpenChange={setOpen}>
                <Popover.Trigger asChild>
                    <button className="account-pill" aria-label={`Account menu for ${email}`}>
                        <Avatar email={email} /><span className="account-name">{name}</span>
                        <svg className="account-chev" width="12" height="12" viewBox="0 0 12 12" aria-hidden="true"><path d="M2.5 4.5 6 8l3.5-3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" /></svg>
                    </button>
                </Popover.Trigger>
                <Popover.Portal>
                    <Popover.Content className="account-menu" align="end" sideOffset={8} collisionPadding={12} onOpenAutoFocus={(e) => { e.preventDefault(); (e.currentTarget as HTMLElement).focus(); }}>
                        <div className="account-head">
                            <Avatar email={email} big />
                            <div className="account-id"><span className="account-who"><b>{name}</b><span className="tag info">{role === 'viewer' ? 'Demo viewer' : 'Owner'}</span></span><span className="account-mail" title={email}>{email}</span></div>
                        </div>
                        <div className="account-row">
                            <span id="theme-label">Theme</span>
                            <div className="seg" role="radiogroup" aria-labelledby="theme-label">
                                {THEMES.map((t) => (
                                    <button key={t.id} role="radio" aria-checked={pref === t.id} aria-label={t.label} title={t.label} className={pref === t.id ? 'on' : ''} onClick={() => setPref(t.id)}><Icon name={t.icon} /></button>
                                ))}
                            </div>
                        </div>
                        <Link className="account-item" to="/settings" onClick={() => setOpen(false)}><Icon name="gear" />Settings</Link>
                        <button className="account-item danger" onClick={onSignOut}><Icon name="out" />Sign out</button>
                    </Popover.Content>
                </Popover.Portal>
            </Popover.Root>
        </div>
    );
}
