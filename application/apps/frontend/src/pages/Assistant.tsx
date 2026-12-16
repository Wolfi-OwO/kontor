import { useEffect, useRef, useState } from 'react';
import { api } from '../api.ts';

const ASKS = ['What needs me today?', 'Which invoices are open?', 'Which leads score highest?', 'How is revenue?'];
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
    return (
        <>
            <div className="top"><div><h1>AI Assistant</h1><p className="sub">Answers only from your own records. It reads and advises, it never sends or changes anything.</p></div></div>
            <section className="chat" aria-label="Conversation">
                <div className="log" aria-live="polite">
                    {msgs.length === 0 && <div className="starter"><p className="muted">Ask about your work, or start with one of these.</p>
                        <div className="chips">{ASKS.map((a) => <button key={a} onClick={() => void ask(a)}>{a}</button>)}</div></div>}
                    {msgs.map((m, i) => <div key={i} className={`bubble ${m.role}`}><p>{m.text}</p>{m.provider && <span className="muted small">{m.provider === 'template' ? 'Answered from your records' : `Model ${m.provider}`}</span>}</div>)}
                    {busy && <div className="bubble ai"><p className="muted">Reading your records…</p></div>}
                    <div ref={end} />
                </div>
                <form onSubmit={(e) => { e.preventDefault(); void ask(q); }}>
                    <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Ask a question" aria-label="Your question" maxLength={500} />
                    <button className="btn primary" disabled={busy || q.trim().length < 2}>Ask</button>
                </form>
            </section>
        </>
    );
}
