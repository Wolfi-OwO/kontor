import { useEffect, useRef, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { t } from './i18n.ts';

/** Anonymous yes/no plus a reason. Needs no account and sends no e-mail, address or user id. */
export function FeedbackButton() {
    const ref = useRef<HTMLDialogElement>(null);
    const loc = useLocation();
    const [use, setUse] = useState<boolean | null>(null);
    const [reason, setReason] = useState('');
    const [state, setState] = useState<'idle' | 'sending' | 'done' | 'error'>('idle');
    const [msg, setMsg] = useState('');
    useEffect(() => { const open = () => ref.current?.showModal(); addEventListener('open-feedback', open); return () => removeEventListener('open-feedback', open); }, []);
    useEffect(() => { if (state === 'done') { const t = setTimeout(() => { ref.current?.close(); setState('idle'); setUse(null); setReason(''); }, 2200); return () => clearTimeout(t); } }, [state]);
    const ready = use !== null && reason.trim().length >= 5 && state !== 'sending';
    async function send(e: React.FormEvent) {
        e.preventDefault();
        if (!ready) return;
        setState('sending');
        try {
            const r = await fetch('/api/feedback', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ wouldUse: use, reason: reason.trim(), page: /^\/[a-z0-9/_-]*$/i.test(loc.pathname) ? loc.pathname.slice(0, 80) : undefined }) });
            if (r.status === 429) throw new Error(t('You have sent a few already. Please try again later.'));
            if (!r.ok) throw new Error(t('That did not go through. Please try again.'));
            setState('done');
        } catch (x) { setMsg((x as Error).message); setState('error'); }
    }
    return (
        <>
            <button type="button" className="footer-link footer-btn" onClick={() => ref.current?.showModal()}>{t('Feedback')}</button>
            <dialog ref={ref} className="fb" aria-labelledby="fb-title" onClose={() => state !== 'done' && setState('idle')}>
                {state === 'done' ? (
                    <div className="fb-done" role="status"><h2 id="fb-title">{t('Thank you')}</h2><p>{t('That helps more than you might think.')}</p></div>
                ) : (
                    <form onSubmit={send}>
                        <h2 id="fb-title">{t('Would you use this?')}</h2>
                        <p className="fb-sub">{t('Anonymous. No e-mail, no account, nothing that identifies you.')}</p>
                        <div className="fb-choice" role="radiogroup" aria-label={t('Would you use Kontor')}>
                            <button type="button" role="radio" aria-checked={use === true} className={use === true ? 'on' : ''} onClick={() => setUse(true)}>{t('Yes')}</button>
                            <button type="button" role="radio" aria-checked={use === false} className={use === false ? 'on' : ''} onClick={() => setUse(false)}>{t('No')}</button>
                        </div>
                        <label className="f"><span>{t('Why?')}</span>
                            <textarea rows={4} maxLength={1000} value={reason} onChange={(e) => setReason(e.target.value)} placeholder={t('What works, what is missing, what put you off')} required />
                        </label>
                        {state === 'error' && <p className="err" role="alert">{msg}</p>}
                        <div className="fb-actions">
                            <button type="button" className="btn" onClick={() => ref.current?.close()}>{t('Cancel')}</button>
                            <button type="submit" className="btn primary" disabled={!ready}>{state === 'sending' ? t('Sending') : t('Send')}</button>
                        </div>
                    </form>
                )}
            </dialog>
        </>
    );
}
