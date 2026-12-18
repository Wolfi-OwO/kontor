import { useEffect, useRef, useState } from 'react';
import { api } from '../api.ts';
import { Icon } from '../ui.tsx';
import { t } from '../i18n.ts';

const ASKS: { q: string; hint: string; icon: string; tone: string }[] = [
    { q: 'What needs me today?', hint: 'Overdue invoices, tasks and follow-ups', icon: 'bell', tone: 'communication' },
    { q: 'Which invoices are open?', hint: 'Amounts, due dates and customers', icon: 'invoice', tone: 'finance' },
    { q: 'Which leads score highest?', hint: 'The best candidates to contact next', icon: 'target', tone: 'sales' },
    { q: 'How is revenue?', hint: 'Received, outstanding and per month', icon: 'chart', tone: 'overview' },
];
interface Msg { role: 'me' | 'ai'; text: string; provider?: string }

export function Assistant() {
    const [msgs, setMsgs] = useState<Msg[]>([]);
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState(false);
    const end = useRef<HTMLDivElement>(null);
    useEffect(() => { end.current?.scrollIntoView({ block: 'end' }); }, [msgs]);
    const ask = async (text: string) => {
        if (!text.trim() || busy) return;
        setMsgs((m) => [...m, { role: 'me', text }]); setQ(''); setBusy(true);
        try { const r = await api('/assistant/ask', { method: 'POST', body: { question: text } }); setMsgs((m) => [...m, { role: 'ai', text: r.answer, provider: r.provider }]); }
        catch (e) { setMsgs((m) => [...m, { role: 'ai', text: (e as Error).message }]); }
        setBusy(false);
    };
    const empty = msgs.length === 0;
    return (
        <>
            <div className="top"><div><h1>{t('AI Assistant')}</h1><p className="sub">{t('Answers only from your own records. It reads and advises, it never sends or changes anything.')}</p></div></div>
            <section className={`assist${empty ? ' is-empty' : ''}`} aria-label={t('Conversation')}>
                {empty ? (
                    <div className="assist-hero">
                        <span className="assist-mark"><Icon name="spark" /></span>
                        <h2>{t('What do you want to know?')}</h2>
                        <p>{t('Pick a question or write your own. Every answer is built from the leads, proposals and invoices in this workspace.')}</p>
                        <div className="asks">{ASKS.map((a) => (
                            <button key={a.q} className={`ask t-${a.tone}`} onClick={() => void ask(a.q)}>
                                <span className="ask-ico"><Icon name={a.icon} /></span><b>{t(a.q)}</b><small>{t(a.hint)}</small>
                            </button>))}
                        </div>
                    </div>
                ) : (
                    <div className="log" aria-live="polite">
                        {msgs.map((m, i) => <div key={i} className={`bubble ${m.role}`}>{m.role === 'ai' && <span className="ask-ico t-sales"><Icon name="spark" /></span>}<div><p>{m.text}</p>{m.provider && <span className="muted small">{m.provider === 'template' ? t('Answered from your records') : t('Model {name}', { name: m.provider })}</span>}</div></div>)}
                        {busy && <div className="bubble ai"><span className="ask-ico t-sales"><Icon name="spark" /></span><div><p className="muted">{t('Reading your records…')}</p></div></div>}
                        <div ref={end} />
                    </div>
                )}
                <form className="composer" onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={t('Ask about leads, invoices or revenue')} aria-label={t('Your question')} maxLength={500} />
                    <button className="btn primary send" disabled={busy || q.trim().length < 2} aria-label={t('Ask')}>{t('Ask')}</button>
                </form>
            </section>
        </>
    );
}
