import { useEffect, useState } from 'react';
import { api, dateAT } from '../api.ts';
import { Empty } from '../ui.tsx';

interface Row { id: string; created_at: string; would_use: boolean; reason: string; page: string | null; is_demo: boolean }

export function FeedbackPage() {
    const [rows, setRows] = useState<Row[] | null>(null);
    const [denied, setDenied] = useState(false);
    useEffect(() => { api<Row[]>('/feedback').then(setRows).catch(() => { setDenied(true); setRows([]); }); }, []);
    const yes = rows?.filter((r) => r.would_use).length ?? 0;
    return (
        <>
            <div className="top"><div><h1>Feedback</h1><p className="sub">Anonymous answers from testers. Nothing here identifies a sender.</p></div></div>
            {rows && rows.length > 0 && <p className="fb-tally"><b>{yes}</b> of {rows.length} would use it.</p>}
            {denied && <Empty>Only the owner can read feedback.</Empty>}
            {!denied && rows && rows.length === 0 && <Empty>No feedback yet. Testers find the Feedback link in the footer of every page.</Empty>}
            <ul className="fb-list">
                {rows?.map((r) => (
                    <li key={r.id}>
                        <span className={`pill ${r.would_use ? 'good' : 'bad'}`}>{r.would_use ? 'Would use' : 'Would not use'}</span>
                        <p>{r.reason}</p>
                        <small>{dateAT(r.created_at)}{r.page ? ` · ${r.page}` : ''}{r.is_demo ? ' · demo' : ''}</small>
                    </li>
                ))}
            </ul>
        </>
    );
}
