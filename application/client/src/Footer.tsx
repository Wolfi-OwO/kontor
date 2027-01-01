import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { FeedbackButton } from './FeedbackDialog.tsx';
import { t } from './i18n.ts';

interface Build { version: string; revision?: string; buildDate?: string; repositoryUrl?: string }

/** Same bottom bar as the other apps: copyright, build chip, then Status, Impressum, Privacy Policy and Contact. */
export function Footer() {
    const [b, setB] = useState<Build | null>(null);
    useEffect(() => { fetch('/api/version').then((r) => (r.ok ? r.json() : null)).then(setB).catch(() => setB(null)); }, []);
    const tip = [b?.revision && t('revision {v}', { v: b.revision }), b?.buildDate && t('built {v}', { v: b.buildDate })].filter(Boolean).join(' · ');
    const slug = b?.repositoryUrl?.replace(/^https?:\/\/github\.com\//, '') ?? 'local';
    const chip = b && (
        <span className="build-chip" title={tip || undefined}>
            <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="M17.25 6.75 22.5 12l-5.25 5.25m-10.5 0L1.5 12l5.25-5.25m7.5-3-4.5 16.5" /></svg>
            <span className="build-chip-name">{slug}</span><span className="build-chip-dot">·</span><span>{b.version}</span>
        </span>
    );
    return (
        <footer className="app-footer">
            <div className="app-footer-grid">
                <p className="footer-copy"><span className="nowrap"><span className="mono">© 2026–{new Date().getFullYear()}</span> Woofi-Developments</span><span className="nowrap footer-rights">{t('All Rights Reserved.')}</span></p>
                <div className="footer-build">{b?.repositoryUrl ? <a className="build-chip-link" href={b.repositoryUrl} target="_blank" rel="noopener noreferrer">{chip}</a> : chip}</div>
                <ul className="footer-links" aria-label={t('Legal and contact')}>
                    <li><a href="https://status.woofi-developments.at" className="footer-link"><span className="live-dot" />{t('Status')}</a></li>
                    <li><FeedbackButton /></li>
                    <li><Link to="/impressum" className="footer-link">{t('Impressum')}</Link></li>
                    <li><Link to="/privacy" className="footer-link">{t('Privacy Policy')}</Link></li>
                    <li><a href="https://www.woofi-developments.at/contact" className="footer-link">{t('Contact')}</a></li>
                </ul>
            </div>
        </footer>
    );
}
