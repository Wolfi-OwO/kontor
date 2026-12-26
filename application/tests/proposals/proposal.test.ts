import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { accept, approve, createForLead, decline, get, guessLanguage, patch } from '../../src/services/proposal.service.ts';
import { templateSections } from '../../src/services/proposal-writer.ts';
import { createLead } from '../../src/repository/crm.repository.ts';
import { renderProposal } from '../../src/pdf/proposal-pdf.ts';
import { resetDatabase } from '../common.ts';

let leadId = '';
const findings = [
    { category: 'mobile', severity: 'major', message: 'x', evidence: { viewport: null } },
    { category: 'accessibility', severity: 'minor', message: 'x', evidence: { images: 8, withoutAlt: 5 } },
    { category: 'conversion', severity: 'info', message: 'x', evidence: { searchedFor: 'booking' } },
];

beforeAll(async () => {
    await resetDatabase();
    leadId = await createLead(pool, { name: 'Gasthof Alt', industry: 'Restaurant', city: 'Villach', website: 'https://gasthof-alt.example', language: 'de-AT', source: 'manual', lawfulBasis: 'none' });
    for (const f of findings) await pool.query('INSERT INTO website_findings (lead_id, url, category, severity, message, evidence) VALUES ($1,$2,$3,$4,$5,$6)', [leadId, 'https://gasthof-alt.example', f.category, f.severity, f.message, JSON.stringify(f.evidence)]);
});
afterAll(disconnectDatabase);

describe('template writer', () => {
    it('writes German from the evidence and mentions only measured numbers', () => {
        const s = templateSections({ language: 'de-AT', company: { name: 'Gasthof Alt', industry: 'Restaurant', city: 'Villach', website: 'https://x' }, findings });
        const text = s.map((x) => x.text).join('\n');
        expect(text).toContain('5 von 8 Bildern');
        expect(text).toContain('Reservierung'); // restaurant gets the booking line
        expect(text).not.toMatch(/hoffe|digitalen Zeitalter|aufgeregt/i);
        expect(text).not.toMatch(/info/); // info-level findings are not sold as problems
    });
    it('says plainly when nothing is wrong', () => {
        expect(templateSections({ language: 'en', company: { name: 'A', industry: null, city: null, website: 'https://x' }, findings: [] })[1]!.text).toMatch(/nothing serious/);
    });
    it('refuses Italian without a model instead of faking it', async () => {
        await expect(createForLead(leadId, 'it', 't')).rejects.toThrow(/German and English only/);
    });
});

describe('proposal lifecycle', () => {
    let id = '';
    it('needs an analysed website first', async () => {
        const bare = await createLead(pool, { name: 'Ohne Analyse', website: 'https://x.example', language: 'de-AT', source: 'manual', lawfulBasis: 'none' });
        await expect(createForLead(bare, undefined, 't')).rejects.toThrow(/Analyse the website first/);
    });
    it('creates a draft with evidence-based text', async () => {
        id = await createForLead(leadId, undefined, 't');
        const p = await get(id);
        expect(p.status).toBe('draft');
        expect(p.body.provider).toBe('template');
        expect(p.body.terms).toMatch(/50 Prozent Anzahlung/); // the owner's standing conditions arrive pre-filled
        expect(p.body.items).toHaveLength(0); // prices stay the owner's to set
        expect(p.body.sections.length).toBeGreaterThan(4);
    });
    it('cannot be approved without prices', async () => {
        await expect(approve(id, 't')).rejects.toThrow(/price line/);
    });
    it('totals the non-optional lines and ignores optional ones', async () => {
        const p = await patch(id, { items: [{ description: 'Website', quantityMilli: 1000, unitNetCents: 240000 }, { description: 'Fotos', quantityMilli: 1000, unitNetCents: 50000, optional: true }] }, 't');
        expect(Number(p.total_net_cents)).toBe(240000);
    });
    it('renders a PDF, draft marked', async () => {
        const s = (await pool.query('SELECT * FROM company_settings')).rows[0];
        const buf = await renderProposal({ ...(await get(id)), seller: s, vat_regime: 'standard', vat_rate_bp: 2000 });
        expect(buf.subarray(0, 5).toString()).toBe('%PDF-');
    });
    it('freezes after approval', async () => {
        await approve(id, 't');
        await expect(patch(id, { title: 'x' }, 't')).rejects.toThrow(/Only a draft/);
    });
    it('accepting creates a project with the agreed price and starter tasks and wins the lead', async () => {
        const r = await accept(id, 't');
        const proj = (await pool.query('SELECT * FROM projects WHERE id = $1', [r.projectId])).rows[0];
        expect(Number(proj.agreed_net_cents)).toBe(240000);
        expect((await pool.query('SELECT count(*)::int AS n FROM tasks WHERE project_id = $1', [r.projectId])).rows[0].n).toBe(5);
        expect((await pool.query('SELECT stage FROM leads WHERE id = $1', [leadId])).rows[0].stage).toBe('won');
    });
    it('cannot be accepted twice or declined afterwards', async () => {
        await expect(accept(id, 't')).rejects.toThrow(/Only an approved/);
        await expect(decline(id, 't')).rejects.toThrow(/Only an approved/);
    });
});

describe('language guess', () => {
    it('uses the site domain for Italian and Slovenian, else the stored language', () => {
        expect(guessLanguage('de-AT', 'https://hotel.it')).toBe('it');
        expect(guessLanguage('de-AT', 'https://hotel.si')).toBe('sl');
        expect(guessLanguage('en', 'https://hotel.at')).toBe('en');
    });
});
