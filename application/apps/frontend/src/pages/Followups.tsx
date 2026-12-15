import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api } from '../api.ts';
import { Skeleton } from '../ui.tsx';

const LABEL: Record<string, string> = { invoice_overdue: 'Invoice', proposal_stale: 'Proposal', proposal_expiring: 'Proposal', task_due: 'Task', lead_idle: 'Lead' };

export function Followups() {
    const [rows, setRows] = useState<any[] | null>(null);
    useEffect(() => { api('/followups').then(setRows); }, []);
    return (
        <>
            <div className="top"><div><h1>Follow-ups</h1><p className="sub">Worked out from your data each time you open this page. Nothing is sent for you.</p></div></div>
            {!rows ? <Skeleton rows={4} /> : (rows.length === 0 ? <p className="empty">Nothing needs a nudge today. It checks overdue invoices, quiet or expiring proposals, due tasks and leads that stalled.</p> : (
                <table className="stack"><thead><tr><th>Priority</th><th>What</th><th>Why it is flagged</th></tr></thead><tbody>
                    {rows.map((r, i) => <tr key={i}>
                        <td data-label="Priority"><span className={`tag ${r.priority === 'high' ? 'bad' : r.priority === 'medium' ? 'warn' : ''}`}>{r.priority}</span></td>
                        <td className="primary"><span className="muted small">{LABEL[r.kind]} · </span><Link to={r.href}>{r.title}</Link></td><td data-label="Why">{r.reason}</td></tr>)}
                </tbody></table>))}
        </>
    );
}
