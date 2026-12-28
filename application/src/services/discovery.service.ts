import { z } from 'zod';
import { pool, withTransaction } from '../database/connection.ts';
import * as crm from '../repository/crm.repository.ts';
import { audit } from '../repository/audit.repository.ts';
import { config } from '../config/index.ts';
import { ApiError } from '../lib/types.ts';

/** Industry keyword → OpenStreetMap tag. Only industries that map cleanly are offered. */
export const INDUSTRIES: Record<string, { tag: string; label: string }> = {
    restaurant: { tag: '"amenity"~"restaurant|cafe|fast_food"', label: 'Restaurant / Café' },
    hotel: { tag: '"tourism"~"hotel|guest_house|apartment|hostel"', label: 'Hotel / Pension' },
    hairdresser: { tag: '"shop"="hairdresser"', label: 'Friseur' },
    craft: { tag: '"craft"', label: 'Handwerk' },
    construction: { tag: '"office"="construction_company"', label: 'Bau' },
    dentist: { tag: '"amenity"="dentist"', label: 'Zahnarzt' },
    doctor: { tag: '"amenity"~"doctors|clinic"', label: 'Arzt / Ordination' },
    fitness: { tag: '"leisure"~"fitness_centre|sports_centre"', label: 'Fitness' },
};

export const searchInput = z.object({
    city: z.string().trim().min(2).max(80).regex(/^[\p{L}\p{M}\s.'-]+$/u, 'Letters only'),
    industry: z.enum(Object.keys(INDUSTRIES) as [string, ...string[]]),
    limit: z.number().int().min(1).max(100).default(40),
    source: z.enum(['osm', 'google_places']).default('osm'),
    onlyWithoutWebsite: z.boolean().default(false),
}).strict();

export interface Candidate {
    source: 'osm' | 'google_places' | 'web_search'; sourceRef: string; name: string; industry: string; city: string;
    website: string | null; email: string | null; phone: string | null; street: string | null; alreadyKnown: boolean;
}

type Fetcher = typeof fetch;
/** The main server often answers 502/504 under load; the mirrors serve the same data, so a busy one is skipped, not reported. */
const OVERPASS = ['https://overpass-api.de/api/interpreter', 'https://overpass.kumi.systems/api/interpreter', 'https://overpass.private.coffee/api/interpreter'];

/** Overpass QL is built only from validated letters and the fixed tag table, never from raw input. */
export function overpassQuery(city: string, tag: string, limit: number): string {
    return `[out:json][timeout:25];area["name"="${city}"]["boundary"="administrative"]->.a;nwr(area.a)[${tag}]["name"];out center tags ${limit};`;
}

type Element = { type: string; id: number; tags?: Record<string, string> };
const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));
const NOMINATIM_TERM: Record<string, string> = { restaurant: 'restaurant', hotel: 'hotel', hairdresser: 'hairdresser', craft: 'craft', construction: 'construction company', dentist: 'dentist', doctor: 'doctor', fitness: 'fitness centre' };

/**
 * Overpass first, each server in turn; an answer only counts when it is JSON with an elements list, because a broken
 * mirror answers HTTP 200 with an XML error page. The busy main server gets one retry after a short wait.
 */
async function overpassElements(q: string, doFetch: Fetcher): Promise<{ elements: Element[]; last: string } | { elements: null; last: string }> {
    let last = 'no server answered';
    // One shared budget: with three servers and retries the worst case was about 140 s, and the Nominatim fallback could never answer inside the UI's give-up time.
    const t0 = Date.now(); const left = () => 45_000 - (Date.now() - t0);
    for (const [i, url] of OVERPASS.entries()) {
        for (let attempt = 0; attempt < (i === 0 ? 2 : 1); attempt++) {
            if (attempt) await wait(2500);
            if (left() < 3000) return { elements: null, last: 'the map servers were too slow' };
            try {
                const r = await doFetch(url, { method: 'POST', body: new URLSearchParams({ data: q }), headers: { 'user-agent': 'WoofiBusinessOS/0.3 (lead research)', accept: 'application/json' }, signal: AbortSignal.timeout(Math.min(30_000, left())) });
                if (!r.ok) { last = `answered ${r.status}`; continue; }
                const j = JSON.parse(await r.text()) as { elements?: Element[] };
                if (Array.isArray(j.elements)) return { elements: j.elements, last };
                last = 'answered without data';
            } catch { last = 'did not answer with data'; }
        }
    }
    return { elements: null, last };
}

/** Same OpenStreetMap data through Nominatim, used only when every Overpass server is down. Slower and less exact, but it carries website and phone. */
async function nominatimElements(city: string, industry: string, limit: number, doFetch: Fetcher): Promise<Element[] | null> {
    try {
        const u = new URL('https://nominatim.openstreetmap.org/search');
        u.search = new URLSearchParams({ q: `${NOMINATIM_TERM[industry]} in ${city}`, format: 'jsonv2', extratags: '1', addressdetails: '1', limit: String(Math.min(limit, 40)) }).toString();
        const r = await doFetch(u, { headers: { 'user-agent': 'WoofiBusinessOS/0.3 (lead research)', accept: 'application/json' }, signal: AbortSignal.timeout(20_000) });
        if (!r.ok) return null;
        const rows = JSON.parse(await r.text()) as { osm_type: string; osm_id: number; name?: string; address?: Record<string, string>; extratags?: Record<string, string> }[];
        return rows.filter((x) => x.name).map((x) => ({ type: x.osm_type, id: x.osm_id, tags: { name: x.name!, 'addr:street': x.address?.road ?? '', 'addr:housenumber': x.address?.house_number ?? '', 'addr:city': x.address?.city ?? x.address?.town ?? x.address?.village ?? '', ...x.extratags } }));
    } catch { return null; }
}

export async function searchOsm(input: z.infer<typeof searchInput>, doFetch: Fetcher = fetch): Promise<Candidate[]> {
    const q = overpassQuery(input.city, INDUSTRIES[input.industry]!.tag, input.limit);
    const op = await overpassElements(q, doFetch);
    const elements = op.elements ?? await nominatimElements(input.city, input.industry, input.limit, doFetch);
    if (!elements) throw new ApiError(502, `OpenStreetMap is overloaded right now (the main server ${op.last}, the mirrors are down). Try again in a minute.`);
    const json = { elements };
    const out = (json.elements ?? []).map((e): Candidate => {
        const t = e.tags ?? {};
        const site = t.website ?? t['contact:website'] ?? null;
        return {
            source: 'osm', sourceRef: `${e.type}/${e.id}`, name: t.name!, industry: INDUSTRIES[input.industry]!.label, city: t['addr:city'] || input.city,
            website: site && /^https?:\/\//i.test(site) ? site : site ? `https://${site}` : null,
            email: t.email ?? t['contact:email'] ?? null, phone: t.phone ?? t['contact:phone'] ?? null,
            street: [t['addr:street'], t['addr:housenumber']].filter(Boolean).join(' ') || null, alreadyKnown: false,
        };
    }).filter((c) => !input.onlyWithoutWebsite || !c.website);
    const known = await pool.query<{ source_ref: string }>("SELECT source_ref FROM leads WHERE source = 'osm' AND source_ref = ANY($1)", [out.map((c) => c.sourceRef)]);
    const set = new Set(known.rows.map((r) => r.source_ref));
    return out.map((c) => ({ ...c, alreadyKnown: set.has(c.sourceRef) }));
}

/** Google Places is a paid API, so it only runs when a key is configured. */
export async function searchPlaces(): Promise<Candidate[]> {
    if (!config.googlePlacesKey) throw new ApiError(503, 'Google Places is not configured (GOOGLE_PLACES_API_KEY). Use OpenStreetMap, which is free.');
    throw new ApiError(501, 'Google Places search is wired to the key check only; the request itself is not implemented yet.');
}

export async function search(body: unknown, doFetch?: Fetcher) {
    const i = searchInput.parse(body);
    return i.source === 'google_places' ? searchPlaces() : searchOsm(i, doFetch);
}

/** Imports selected candidates as leads with their source and retrieval date; duplicates are skipped by (source, source_ref). */
export async function importCandidates(candidates: Candidate[], actor: string) {
    return withTransaction(async (db) => {
        let created = 0;
        for (const c of candidates) {
            const exists = await db.query('SELECT 1 FROM leads WHERE source = $1 AND source_ref = $2', [c.source, c.sourceRef]);
            if (exists.rowCount) continue;
            const id = await crm.createLead(db, { name: c.name, industry: c.industry, city: c.city, website: c.website ?? undefined,
                email: c.email ?? undefined, phone: c.phone ?? undefined, language: 'de-AT', source: c.source, sourceRef: c.sourceRef, lawfulBasis: 'none' });
            await audit(db, actor, 'import', 'lead', id, { source: c.source, ref: c.sourceRef });
            created++;
        }
        return { created, skipped: candidates.length - created };
    });
}

export const importInput = z.object({ candidates: z.array(z.object({
    source: z.enum(['osm', 'google_places', 'web_search']), sourceRef: z.string().max(100), name: z.string().min(1).max(200), industry: z.string().max(100),
    city: z.string().max(100), website: z.url({ protocol: /^https?$/ }).nullable(), email: z.email().nullable(), phone: z.string().max(60).nullable(),
    street: z.string().max(200).nullable(), alreadyKnown: z.boolean(),
})).min(1).max(100) }).strict();
