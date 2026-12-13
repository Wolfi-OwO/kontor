let csrf = '';
export const setCsrf = (t: string) => { csrf = t; };

export class ApiFail extends Error {
    constructor(public status: number, message: string, public issues?: { path: (string | number)[]; message: string }[]) { super(message); }
}

export async function api<T = any>(path: string, init: { method?: string; body?: unknown } = {}): Promise<T> {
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
