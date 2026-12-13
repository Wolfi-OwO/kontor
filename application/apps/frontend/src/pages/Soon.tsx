import { useLocation } from 'react-router-dom';

const PHASE: Record<string, string> = {
    P2: 'Phase 2: projects and time tracking (tables exist, screens do not)', P4: 'Phase 4: proposals, Gmail and the inbox', P6: 'Phase 6: Google marketing integrations',
    P7: 'Phase 7: automations, follow-ups and the AI assistant', P8: 'Phase 8: production review',
};
const MAP: Record<string, string> = { '/projects': 'P2', '/time': 'P2', '/proposals': 'P4', '/inbox': 'P4', '/marketing': 'P6', '/seo': 'P6', '/ads': 'P6',
    '/assistant': 'P7', '/activity': 'P7', '/followups': 'P7', '/automations': 'P7', '/audit': 'P8' };

/** Honest placeholder: says what is planned instead of showing fake data. */
export function Soon() {
    const { pathname } = useLocation();
    const p = MAP[pathname];
    return (
        <>
            <div className="top"><div><h1>Not built yet</h1><p className="sub">{p ? PHASE[p] : 'This page does not exist.'}</p></div></div>
            <p className="muted">The plan and costs are in <span className="mono">documentation/roadmap.md</span>.</p>
        </>
    );
}
