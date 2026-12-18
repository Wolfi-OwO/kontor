let csrf = '';
export const setCsrf = (t: string) => { csrf = t; };

export class ApiFail extends Error {
    constructor(public status: number, message: string, public issues?: { path: (string | number)[]; message: string }[]) { super(message); }
}

/** True on /demo: every call is answered from a bundled snapshot, so the demo needs no backend, session or database. */
export const DEMO = typeof location !== 'undefined' && (location.pathname === '/demo' || location.pathname.startsWith('/demo/'));
const DEMO_USER = { email: 'demo@kontor.example', role: 'viewer', csrf: 'demo', avatar: null };
// Invented businesses (no real names), so the search animation and the result table have something to show.
const DEMO_SEARCH = [
    ['Gasthof Beispielhof', 'Restaurant', 'Villach', 'Musterweg 3', null, '+43 4242 000001', false], ['Café Probierstube', 'Restaurant', 'Villach', 'Probegasse 8', 'https://example.test', null, false],
    ['Pizzeria Erfunden', 'Restaurant', 'Villach', 'Erdachtstraße 12', null, null, false], ['Wirtshaus Scheinblick', 'Restaurant', 'Villach', 'Scheinplatz 1', 'https://example.test', '+43 4242 000004', false],
    ['Bistro Platzhalter', 'Restaurant', 'Villach', 'Platzhalterweg 5', null, '+43 4242 000005', false], ['Café Drauufer (demo)', 'Restaurant', 'Villach', 'Uferweg 2', null, null, true],
].map(([name, industry, city, street, website, phone, alreadyKnown], i) => ({ source: 'osm', sourceRef: `demo/${i}`, name, industry, city, website, email: null, phone, street, alreadyKnown }));
let fixture: Promise<Record<string, unknown>> | undefined;

async function demoApi(path: string, method: string): Promise<any> {
    const bare = path.split('?')[0]!;
    if (bare === '/auth/me' || bare === '/auth/demo') return DEMO_USER;
    if (bare === '/auth/providers') return { providers: [], demo: true };
    if (bare === '/auth/logout') return undefined;
    if (bare === '/discovery/search') return DEMO_SEARCH;
    if (method !== 'GET') throw new ApiFail(403, 'This is the demo: nothing can be saved or sent.');
    fixture ??= import('./demo-fixture.json').then((m) => m.default as Record<string, unknown>);
    const data = await fixture;
    if (bare in data) return data[bare];
    if (bare === '/auth/sessions') return [];
    throw new ApiFail(404, 'This screen is not part of the demo.');
}

export async function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
    if (DEMO && path !== '/version') return demoApi(path, init.method ?? 'GET');
    const res = await fetch(`/api${path}`, {
        method: init.method ?? 'GET', credentials: 'same-origin',
        headers: { ...(init.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(csrf ? { 'x-csrf-token': csrf } : {}) },
        body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    if (res.status === 204) return undefined as T;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new ApiFail(res.status, data.error ?? `Error ${res.status}`, data.issues);
    return data as T;
}

export const eur = (cents: number) => new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' }).format(cents / 100);
export const dateAT = (v?: string | null) => (v ? new Date(v).toLocaleDateString('de-AT', { day: '2-digit', month: '2-digit', year: 'numeric' }) : '–');

export const STAGES: [string, string][] = [['discovered', 'Discovered'], ['analyzed', 'Analyzed'], ['qualified', 'Qualified'],
    ['contact_research', 'Contact research'], ['ready_for_outreach', 'Ready for outreach'], ['contacted', 'Contacted'],
    ['response_received', 'Response received'], ['meeting_scheduled', 'Meeting scheduled'], ['proposal_sent', 'Proposal sent'],
    ['negotiation', 'Negotiation'], ['won', 'Won'], ['lost', 'Lost']];
