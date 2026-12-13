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

if (!/demo/i.test(new URL(config.databaseUrl).pathname)) throw new Error('Refusing to seed: DATABASE_URL is not a demo database');
await migrate();
const password = process.env.DEMO_PASSWORD ?? 'demo-password-123';
await pool.query("DELETE FROM users WHERE email = 'demo@woofi.test'");
await createUser('demo@woofi.test', await hashPassword(password));
await pool.query(`UPDATE company_settings SET legal_name='Demo Developments e.U.', trade_name='Demo Developments', street='Musterweg 1', postal_code='9500', city='Villach',
  email='office@demo.test', website='demo.test', vat_id='ATU00000000', tax_number='00 000/0000', iban='AT611904300234573201', bic='BKAUATWW',
  vat_regime='standard', invoice_footer='DEMO DATA, not a real company.'`);

const leads: [string, string, string, string | undefined, string, number][] = [
    ['Gasthof Alpenblick (demo)', 'Restaurant', 'Villach', undefined, 'discovered', 0], ['Café Drauufer (demo)', 'Restaurant', 'Villach', undefined, 'discovered', 0],
    ['Tischlerei Moser (demo)', 'Handwerk', 'Spittal an der Drau', undefined, 'qualified', 72], ['Pension Seeblick (demo)', 'Hotel', 'Velden', undefined, 'contacted', 81],
    ['Friseur Haarscharf (demo)', 'Friseur', 'Klagenfurt', undefined, 'proposal_sent', 64], ['Elektro Brandl (demo)', 'Handwerk', 'Feldkirchen', undefined, 'won', 90],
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

const company = (await pool.query("SELECT company_id FROM leads WHERE stage = 'won'")).rows[0].company_id;
const mk = async (desc: string, net: number) => createDraft({ companyId: company, serviceFrom: '2026-11-01', serviceTo: '2026-11-30', lines: [{ description: desc, quantityMilli: 1000, unitNetCents: net }] }, 'seed');
const a = await mk('Webseite mit Online-Terminbuchung (Demo)', 180000); await issue(a, 'seed');
const p = await recordPayment(a, { amountCents: 216000, paidOn: new Date().toISOString().slice(0, 10) }, 'seed'); await issueReceipt(p.paymentId, 'seed');
const b = await mk('Wartung und Hosting, Quartal (Demo)', 45000); await issue(b, 'seed');
// An overdue example: issued invoices are immutable, so back-date the term before issuing instead of editing afterwards.
const c = await mk('Logo und Visitenkarten (Demo)', 60000);
await pool.query('UPDATE company_settings SET payment_terms_days = -9');
await issue(c, 'seed');
await pool.query('UPDATE company_settings SET payment_terms_days = 14');
console.log('demo ready: demo@woofi.test /', password);
await disconnectDatabase();
