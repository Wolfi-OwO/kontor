import { useLocation } from 'react-router-dom';

const PLANS: Record<string, { phase: string; title: string; what: string[] }> = {
    '/inbox': { phase: 'Phase 4', title: 'Inbox', what: ['Gmail through official OAuth', 'Drafts only, nothing is sent without your approval', 'Replies linked to the lead or customer', 'Suppression list checked before any first contact'] },
    '/marketing': { phase: 'Phase 6', title: 'Marketing dashboard', what: ['Search Console and GA4, read-only', 'Business Profile insights', 'Every number labelled with its source and date'] },
    '/seo': { phase: 'Phase 6', title: 'SEO assistant', what: ['Findings from your own pages with evidence', 'Concrete fixes, not scores without reasons'] },
    '/ads': { phase: 'Phase 6', title: 'Google Ads', what: ['Read and plan only', 'Budgets and changes always need your approval'] },
    '/assistant': { phase: 'Phase 7', title: 'AI assistant', what: ['Answers from your own records', 'Never invents figures, never sends or issues anything'] },
    '/activity': { phase: 'Phase 7', title: 'Activity', what: ['A readable feed of what changed, from the audit log'] },
    '/automations': { phase: 'Phase 7', title: 'Automations', what: ['Lead nurturing drafts, gated by the legal basis', 'Priority flags with their reasons'] },
    '/audit': { phase: 'Phase 8', title: 'Audit log', what: ['Every consequential action, append-only', 'Filter by actor, entity and date'] },
};

/** Honest placeholder: says what is planned instead of showing fake data. */
export function Soon() {
    const { pathname } = useLocation();
    const p = PLANS[pathname];
    return (
        <>
            <div className="top"><div><h1>{p ? p.title : 'Page not found'}</h1><p className="sub">{p ? `Not built yet. Planned for ${p.phase}.` : 'This page does not exist.'}</p></div></div>
            {p ? <div className="soon-card"><h2>What it will do</h2><ul>{p.what.map((w) => <li key={w}>{w}</li>)}</ul><p className="small muted" style={{ marginTop: 16 }}>Plan and costs: <span className="mono">documentation/roadmap.md</span></p></div>
                : <p className="muted">Use the menu, or press Ctrl K.</p>}
        </>
    );
}
