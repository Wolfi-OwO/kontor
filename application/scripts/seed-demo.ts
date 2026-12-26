/**
 * Fills a DEMO database with clearly fake data (all emails end in .test, all companies carry the tag "demo").
 * Refuses to run unless DATABASE_URL points at a database whose name contains "demo".
 */
import { config } from '../src/config/index.ts';
import { disconnectDatabase, pool } from '../src/database/connection.ts';
import { migrate } from '../src/database/migrate.ts';
import { hashPassword } from '../src/lib/password.ts';
import { createUser } from '../src/repository/auth.repository.ts';
import { createLead, moveLead } from '../src/repository/crm.repository.ts';
import { createDraft, issue, recordPayment, issueReceipt } from '../src/services/invoice.service.ts';
import * as proposals from '../src/services/proposal.service.ts';
import { addTime } from '../src/services/project.service.ts';

if (!/demo/i.test(new URL(config.databaseUrl).pathname)) throw new Error('Refusing to seed: DATABASE_URL is not a demo database');
await migrate();
// Re-running used to stack a second copy of every row on top of the first; start from empty so the demo is always the same.
await pool.query('TRUNCATE audit_log, automation_runs, invoice_lines, payments, receipts, invoices, time_entries, tasks, website_findings, email_drafts, proposals, projects, leads, contacts, companies, document_counters, sessions, oauth_identities, users RESTART IDENTITY CASCADE');
const password = process.env.DEMO_PASSWORD ?? 'demo-password-123';
await pool.query("DELETE FROM users WHERE email = 'demo@woofi.test'");
await createUser('demo@woofi.test', await hashPassword(password));
await pool.query("UPDATE users SET role = 'viewer' WHERE email = 'demo@woofi.test'"); // read-only: requireAuth refuses every write for a viewer
await pool.query(`UPDATE company_settings SET legal_name='Demo Developments e.U.', trade_name='Demo Developments', street='Musterweg 1', postal_code='9500', city='Villach',
  email='office@demo.test', website='demo.test', vat_id='ATU00000000', tax_number='00 000/0000', iban='AT611904300234573201', bic='BKAUATWW',
  vat_regime='standard', invoice_footer='DEMO DATA, not a real company.'`);

const leads: [string, string, string, string | undefined, string, number][] = [
    ['Gasthof Alpenblick (demo)', 'Restaurant', 'Villach', undefined, 'discovered', 0], ['Café Drauufer (demo)', 'Restaurant', 'Villach', undefined, 'discovered', 0],
    ['Tischlerei Moser (demo)', 'Handwerk', 'Spittal an der Drau', undefined, 'qualified', 72], ['Pension Seeblick (demo)', 'Hotel', 'Velden', undefined, 'contacted', 81],
    ['Friseur Haarscharf (demo)', 'Friseur', 'Klagenfurt', undefined, 'proposal_sent', 64], ['Elektro Brandl (demo)', 'Handwerk', 'Feldkirchen', undefined, 'won', 90],
    // Added after the indexed ones above, which later steps refer to by position.
    ['Bäckerei Sonnleitner (demo)', 'Bäckerei', 'St. Veit an der Glan', undefined, 'discovered', 0], ['Malerbetrieb Kofel (demo)', 'Handwerk', 'Villach', undefined, 'analyzed', 55],
    ['Kosmetik Lichtblick (demo)', 'Kosmetik', 'Klagenfurt', undefined, 'qualified', 68], ['Gasthaus Zum Fischer (demo)', 'Restaurant', 'Völkermarkt', undefined, 'analyzed', 47],
    ['Fahrschule Tempo (demo)', 'Fahrschule', 'Wolfsberg', undefined, 'contacted', 76], ['Blumen Rosenhof (demo)', 'Einzelhandel', 'Spittal an der Drau', undefined, 'qualified', 70],
];
const ids: string[] = [];
for (const [name, industry, city, website, stage, score] of leads) {
    const id = await createLead(pool, { name, industry, city, website, language: 'de-AT', source: 'manual', lawfulBasis: stage === 'contacted' ? 'reply_to_inbound' : 'none' });
    await moveLead(pool, id, stage, 1);
    if (score) await pool.query('UPDATE leads SET score = $2, score_explanation = $3 WHERE id = $1', [id, score, JSON.stringify([{ label: 'Demo score', points: score }])]);
    ids.push(id);
}
await pool.query("UPDATE companies SET tags = '{demo}', street = 'Demostraße 3', postal_code = '9500'");
await pool.query("INSERT INTO tasks (title, lead_id, due_at, priority) SELECT 'Angebot nachfassen', id, now() + interval '2 days', 'high' FROM leads WHERE stage = 'proposal_sent'");

// Measured-looking findings for three leads (demo values), then proposals through the real service
const findings: [string, string, string, object][] = [
    ['mobile', 'major', 'No viewport meta tag.', { viewport: null }], ['accessibility', 'minor', '5 of 8 images have no alt text.', { images: 8, withoutAlt: 5 }],
    ['conversion', 'major', 'No tap-to-call link, email link or form.', { tel: false, mail: false, form: false }], ['seo', 'minor', 'No meta description.', { description: null }],
];
for (const [i, stage] of [[2, 'qualified'], [4, 'proposal_sent'], [5, 'won']] as const) {
    await pool.query('UPDATE companies SET website = $2 WHERE id = (SELECT company_id FROM leads WHERE id = $1)', [ids[i], `https://demo-${i}.example`]);
    for (const [cat, sev, msg, ev] of findings) await pool.query('INSERT INTO website_findings (lead_id, url, category, severity, message, evidence) VALUES ($1,$2,$3,$4,$5,$6)', [ids[i], `https://demo-${i}.example`, cat, sev, msg, JSON.stringify(ev)]);
    void stage;
}
const wonProposal = await proposals.createForLead(ids[5]!, undefined, 'seed');
await proposals.patch(wonProposal, { items: [{ description: 'Responsive Webseite mit Online-Terminbuchung (Demo)', quantityMilli: 1000, unitNetCents: 180000, optional: false }, { description: 'Fotoshooting vor Ort (Demo)', quantityMilli: 1000, unitNetCents: 45000, optional: true }] }, 'seed');
await proposals.approve(wonProposal, 'seed');
const { projectId } = await proposals.accept(wonProposal, 'seed');
await addTime(projectId, { minutes: 150, startedAt: '2026-12-01T08:30:00Z', note: 'Kick-off und Struktur' }, 'seed');
await addTime(projectId, { minutes: 270, startedAt: '2026-12-03T08:00:00Z', note: 'Umsetzung Startseite' }, 'seed');
await pool.query("UPDATE projects SET status = 'in_progress', deadline = current_date + 12 WHERE id = $1", [projectId]);
await pool.query("UPDATE tasks SET done_at = now() WHERE project_id = $1 AND title IN ('Kick-off und Zugangsdaten klären','Inhalte und Bilder einsammeln')", [projectId]);
const sentProposal = await proposals.createForLead(ids[4]!, undefined, 'seed');
await proposals.patch(sentProposal, { items: [{ description: 'Webseite mit Terminbuchung (Demo)', quantityMilli: 1000, unitNetCents: 150000, optional: false }] }, 'seed');
await proposals.approve(sentProposal, 'seed');
await proposals.createForLead(ids[2]!, undefined, 'seed'); // left as an unpriced draft

const company = (await pool.query("SELECT company_id FROM leads WHERE id = $1", [ids[5]])).rows[0].company_id;
const otherCompanies = (await pool.query('SELECT DISTINCT company_id FROM leads WHERE company_id IS NOT NULL AND company_id <> $1 ORDER BY company_id', [company])).rows.map((r) => r.company_id as string);
const mk = async (desc: string, net: number, companyId: string = company) => createDraft({ companyId, serviceFrom: '2026-11-01', serviceTo: '2026-11-30', lines: [{ description: desc, quantityMilli: 1000, unitNetCents: net }] }, 'seed');
const a = await mk('Webseite mit Online-Terminbuchung (Demo)', 180000); await issue(a, 'seed');
const p = await recordPayment(a, { amountCents: 216000, paidOn: new Date().toISOString().slice(0, 10) }, 'seed'); await issueReceipt(p.paymentId, 'seed');
// Earlier months of paid work so the revenue chart on the dashboard shows a year's shape, not one lonely bar.
for (const [monthsAgo, desc, net] of [[1, 'Relaunch Webshop, Teil 2 (Demo)', 240000], [2, 'Wartung und Hosting, Quartal (Demo)', 45000], [3, 'Landingpage und Tracking (Demo)', 130000], [5, 'Webseite Handwerksbetrieb (Demo)', 210000], [6, 'Hosting und Support (Demo)', 38000], [8, 'Web-App Prototyp (Demo)', 320000], [10, 'Webseite Gastronomie (Demo)', 175000]] as const) {
    // Different customers and due dates that match the payment month, so the invoice list does not read as one repeated row.
    const h = await mk(desc, net, otherCompanies[(monthsAgo - 1) % Math.max(otherCompanies.length, 1)] ?? company);
    await pool.query('UPDATE company_settings SET payment_terms_days = $1', [14 - monthsAgo * 30]);
    await issue(h, 'seed');
    await pool.query('UPDATE company_settings SET payment_terms_days = 14');
    const d = new Date(); d.setMonth(d.getMonth() - monthsAgo, 12);
    const hp = await recordPayment(h, { amountCents: Math.round(net * 1.2), paidOn: d.toISOString().slice(0, 10) }, 'seed'); await issueReceipt(hp.paymentId, 'seed');
}
const b = await mk('Wartung und Hosting, Quartal (Demo)', 45000); await issue(b, 'seed');
// An overdue example: issued invoices are immutable, so back-date the term before issuing instead of editing afterwards.
const c = await mk('Logo und Visitenkarten (Demo)', 60000);
await pool.query('UPDATE company_settings SET payment_terms_days = -9');
await issue(c, 'seed');
await pool.query('UPDATE company_settings SET payment_terms_days = 14');
console.log('demo ready: demo@woofi.test /', password);
await disconnectDatabase();
