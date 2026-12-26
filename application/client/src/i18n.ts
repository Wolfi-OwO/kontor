import { useSyncExternalStore } from 'react';
import { de, dePatterns } from './de.ts';

// Messages are keyed by their English text: the English UI needs no catalogue, a missing German entry falls back to
// English instead of showing a key, and i18n.test.ts fails the build when a t('...') call has no German entry.
export type Locale = 'en' | 'de';
const KEY = 'bos-locale';

function detect(): Locale {
    try { const saved = localStorage.getItem(KEY); if (saved === 'en' || saved === 'de') return saved; } catch { /* storage blocked */ }
    return typeof navigator !== 'undefined' && (navigator.language || '').toLowerCase().startsWith('de') ? 'de' : 'en';
}

let current: Locale = detect();
if (typeof document !== 'undefined') document.documentElement.lang = current;
const subscribers = new Set<() => void>();

export const getLocale = () => current;
/** BCP 47 tag for Intl and toLocale*String: German UI uses Austrian formats, English keeps the day-month order users already see. */
export const dateLocale = () => (current === 'de' ? 'de-AT' : 'en-GB');

export function setLocale(next: Locale) {
    if (next === current) return;
    current = next;
    try { localStorage.setItem(KEY, next); } catch { /* storage blocked */ }
    document.documentElement.lang = next;
    subscribers.forEach((f) => f());
}

export const useLocale = () => useSyncExternalStore((cb) => { subscribers.add(cb); return () => { subscribers.delete(cb); }; }, getLocale);

/** Translate an English source string; `{name}` placeholders are filled from `vars`. */
export function t(en: string, vars?: Record<string, string | number>): string {
    let s = current === 'de' ? (de[en] ?? en) : en;
    if (vars) s = s.replace(/\{(\w+)\}/g, (_, k: string) => String(vars[k] ?? `{${k}}`));
    return s;
}

/** Text that comes from the server (follow-up reasons, activity lines, industry names): exact match first, then numbered patterns, else untouched. */
export function tr(text: string | null | undefined): string {
    if (!text) return '';
    if (current !== 'de') return text;
    if (de[text]) return de[text]!;
    for (const [re, to] of dePatterns) if (re.test(text)) return text.replace(re, to);
    return text;
}
