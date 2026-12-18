// Snapshots every read-only screen of a seeded demo API into one JSON file, so /demo in the real app needs no backend.
// Run against a local demo instance: DEMO_MODE=1 API on :8099 seeded with `npm run seed-demo`, then `npm run demo-fixture`.
import { writeFileSync } from 'node:fs';

const base = process.env.DEMO_API ?? 'http://localhost:8099';
const out = new URL('../../frontend/src/demo-fixture.json', import.meta.url);
const login = await fetch(`${base}/api/auth/demo`, { method: 'POST' });
if (!login.ok) throw new Error(`demo login failed: ${login.status}`);
const cookie = (login.headers.getSetCookie?.() ?? []).map((c) => c.split(';')[0]).join('; ');
const get = async (path: string) => {
    const r = await fetch(`${base}/api${path}`, { headers: { cookie } });
    if (!r.ok) { console.warn(`skip ${path}: ${r.status}`); return undefined; }
    return r.json();
};

const fixture: Record<string, unknown> = {};
const grab = async (path: string) => { const v = await get(path); if (v !== undefined) fixture[path] = v; return v; };

for (const p of ['/dashboard', '/settings', '/leads', '/tasks', '/invoices', '/payments', '/proposals', '/projects', '/followups', '/audit', '/automations', '/discovery/industries', '/version']) await grab(p);
const ids = async (list: string, key = 'id') => ((fixture[list] as { [k: string]: unknown }[] | undefined) ?? []).map((r) => String(r[key]));
for (const id of await ids('/leads')) { await grab(`/leads/${id}`); await grab(`/leads/${id}/timeline`); }
for (const id of await ids('/invoices')) await grab(`/invoices/${id}`);
for (const id of await ids('/proposals')) await grab(`/proposals/${id}`);
for (const id of await ids('/projects')) await grab(`/projects/${id}`);

writeFileSync(out, JSON.stringify(fixture));
console.log(`wrote ${Object.keys(fixture).length} responses to ${out.pathname}`);
