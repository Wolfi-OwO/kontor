import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDatabase } from '../../src/database/connection.ts';
import { importCandidates, overpassQuery, search, searchInput } from '../../src/services/discovery.service.ts';
import { resetDatabase } from '../common.ts';

const fake = (elements: object[]) => (async () => new Response(JSON.stringify({ elements }))) as unknown as typeof fetch;
const els = [
    { type: 'node', id: 1, tags: { name: 'Gasthof Alt', 'addr:street': 'Hauptplatz', 'addr:housenumber': '1', website: 'gasthof-alt.at' } },
    { type: 'way', id: 2, tags: { name: 'Café Ohne Seite', phone: '+43 4242 1' } },
];

beforeAll(resetDatabase);
afterAll(disconnectDatabase);

describe('discovery', () => {
    it('rejects query injection in the city', () => {
        expect(() => searchInput.parse({ city: 'Villach"];out;', industry: 'restaurant' })).toThrow();
        expect(overpassQuery('Villach', '"amenity"="dentist"', 5)).toContain('area["name"="Villach"]');
    });
    it('maps OSM elements and normalises websites', async () => {
        const r = await search({ city: 'Villach', industry: 'restaurant' }, fake(els));
        expect(r).toHaveLength(2);
        expect(r[0]).toMatchObject({ name: 'Gasthof Alt', website: 'https://gasthof-alt.at', street: 'Hauptplatz 1', source: 'osm', sourceRef: 'node/1' });
    });
    it('can filter to businesses without a website', async () => {
        const r = await search({ city: 'Villach', industry: 'restaurant', onlyWithoutWebsite: true }, fake(els));
        expect(r.map((c) => c.name)).toEqual(['Café Ohne Seite']);
    });
    it('imports once and marks known leads on the next search', async () => {
        const r = await search({ city: 'Villach', industry: 'restaurant' }, fake(els));
        expect(await importCandidates(r, 't')).toEqual({ created: 2, skipped: 0 });
        expect(await importCandidates(r, 't')).toEqual({ created: 0, skipped: 2 });
        expect((await search({ city: 'Villach', industry: 'restaurant' }, fake(els))).every((c) => c.alreadyKnown)).toBe(true);
    });
    it('says plainly when Google Places has no key', async () => {
        await expect(search({ city: 'Villach', industry: 'restaurant', source: 'google_places' })).rejects.toThrow(/not configured/);
    });
});

describe('discovery when OpenStreetMap is unwell', () => {
    const xml = '<?xml version="1.0"?><html><body>Error: runtime error</body></html>';
    it('skips a mirror that answers 200 with an XML error page and uses the next one', async () => {
        let n = 0;
        const f = (async () => (++n < 3 ? new Response(xml, { status: 200 }) : new Response(JSON.stringify({ elements: els })))) as unknown as typeof fetch;
        const r = await search({ city: 'Villach', industry: 'restaurant' }, f);
        expect(r).toHaveLength(2);
    });
    it('falls back to Nominatim when every Overpass server fails', async () => {
        const f = (async (url: string | URL) => String(url).includes('nominatim')
            ? new Response(JSON.stringify([{ osm_type: 'node', osm_id: 9, name: 'Brauhof', address: { road: 'Bahnhofstraße', house_number: '8', city: 'Villach' }, extratags: { website: 'https://brauhof.example' } }]))
            : new Response('busy', { status: 502 })) as unknown as typeof fetch;
        const r = await search({ city: 'Villach', industry: 'restaurant' }, f);
        expect(r[0]).toMatchObject({ name: 'Brauhof', website: 'https://brauhof.example', street: 'Bahnhofstraße 8', sourceRef: 'node/9' });
    }, 20_000);
    it('says so plainly when nothing answers', async () => {
        const f = (async () => new Response('busy', { status: 502 })) as unknown as typeof fetch;
        await expect(search({ city: 'Villach', industry: 'restaurant' }, f)).rejects.toThrow('overloaded');
    }, 20_000);
});
