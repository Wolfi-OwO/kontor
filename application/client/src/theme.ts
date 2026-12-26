import { useEffect, useState } from 'react';

export type ThemePref = 'light' | 'dark' | 'system';
const KEY = 'bos-theme';

/** Dark stays the default for a first visit; 'system' follows the device and is chosen on purpose. */
export function getPref(): ThemePref {
    try { const v = localStorage.getItem(KEY); return v === 'light' || v === 'dark' || v === 'system' ? v : 'dark'; } catch { return 'dark'; }
}

const resolve = (p: ThemePref): 'light' | 'dark' => p === 'system' ? (matchMedia('(prefers-color-scheme: light)').matches ? 'light' : 'dark') : p;

function apply(p: ThemePref, animate: boolean) {
    const r = document.documentElement;
    if (animate) { r.classList.add('theming'); setTimeout(() => r.classList.remove('theming'), 360); }
    r.dataset.theme = resolve(p);
}

export function setPref(p: ThemePref) {
    try { localStorage.setItem(KEY, p); } catch { /* private mode: the choice lasts for this page only */ }
    apply(p, true);
    dispatchEvent(new CustomEvent('bos-theme-change', { detail: p }));
}

/** The next preference in the order Light, Dark, System, for the one-button picker on pages without the account menu. */
export const nextPref = (p: ThemePref): ThemePref => (p === 'light' ? 'dark' : p === 'dark' ? 'system' : 'light');

export function usePref(): ThemePref {
    const [pref, setLocal] = useState<ThemePref>(getPref);
    useEffect(() => {
        const on = (e: Event) => setLocal((e as CustomEvent<ThemePref>).detail);
        addEventListener('bos-theme-change', on);
        // While on "system" the page must follow the device when it switches at sunset.
        const mq = matchMedia('(prefers-color-scheme: light)');
        const follow = () => { if (getPref() === 'system') apply('system', true); };
        mq.addEventListener('change', follow);
        apply(pref, false);
        return () => { removeEventListener('bos-theme-change', on); mq.removeEventListener('change', follow); };
    }, []);
    return pref;
}
