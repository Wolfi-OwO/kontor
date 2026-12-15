/** Renders the example documents in documentation/examples from fixed sample data (no database), so the README images can be regenerated. */
import { writeFileSync, mkdirSync } from 'node:fs';
import { renderInvoice } from '../src/pdf/invoice-pdf.ts';
import { renderReceipt } from '../src/pdf/receipt-pdf.ts';

const seller = { trade_name: 'Woofi', legal_name: 'Woofi Developments e.U.', street: 'Beispielgasse 1', postal_code: '9500', city: 'Villach', email: 'office@example.test', website: 'woofi-developments.at',
    vat_id: 'ATU12345678', iban: 'AT61 1904 3002 3457 3201', bic: 'BKAUATWW', register_number: null, tax_number: null, invoice_footer: null, phone: null };
const recipient = { name: 'Gasthof Alpenblick GmbH', street: 'Dorfstraße 4', postal_code: '9560', city: 'Feldkirchen', vat_id: null };
const dir = new URL('../../../../documentation/examples/', import.meta.url).pathname;
mkdirSync(dir, { recursive: true });
writeFileSync(dir + 'example-invoice.pdf', await renderInvoice({ kind: 'invoice', number: 'RE-2026-000001', issue_date: '2026-12-13', due_date: '2026-12-27', service_from: '2026-11-01', service_to: '2026-12-01',
    exemption_note: null, notes: '', seller, recipient, lines: [
        { position: 1, description: 'Responsive Webseite mit Tischreservierung', quantity_milli: 1000, unit_net_cents: 240000, vat_rate_bp: 2000, net_cents: 240000 },
        { position: 2, description: 'Hosting und Betrieb, 12 Monate', quantity_milli: 12000, unit_net_cents: 1500, vat_rate_bp: 2000, net_cents: 18000 }] }));
writeFileSync(dir + 'example-receipt.pdf', await renderReceipt({ number: 'QU-2026-000001', issued_at: '2026-12-13', paid_on: '2026-12-13', amount_cents: 309600, method: 'bank_transfer', reference: null,
    invoice_number: 'RE-2026-000001', seller, recipient, invoice_gross_cents: 309600 }));
console.log('written');
