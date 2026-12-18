import { computeTotals } from '@kontor/shared';
import { INK, MUTED, BAND, M, dateAT, euro, footer, header, label, newDocument, rule, toBuffer, width } from './kit.ts';

export interface ProposalData {
    title: string; status: string; language: string; valid_until: string | null; created_at: string; company_name: string;
    body: { sections: { title: string; text: string }[]; items: { description: string; quantityMilli: number; unitNetCents: number; optional?: boolean }[]; terms: string };
    seller: Record<string, string | null>; vat_regime: string; vat_rate_bp: number;
}

const L = {
    en: { offer: 'Proposal', for: 'Prepared for', date: 'Date', valid: 'Valid until', price: 'Price overview', desc: 'Item', qty: 'Qty', unit: 'Unit', net: 'Net', optional: 'optional', net_t: 'Total net', vat: 'VAT', gross: 'Total gross', terms: 'Terms', draft: 'DRAFT', accepted: 'ACCEPTED', declined: 'DECLINED', expired: 'EXPIRED', exempt: 'No VAT charged (small business exemption).' },
    de: { offer: 'Angebot', for: 'Erstellt für', date: 'Datum', valid: 'Gültig bis', price: 'Preisübersicht', desc: 'Position', qty: 'Menge', unit: 'Einzelpreis', net: 'Netto', optional: 'optional', net_t: 'Summe netto', vat: 'USt', gross: 'Gesamt brutto', terms: 'Bedingungen', draft: 'ENTWURF', accepted: 'ANGENOMMEN', declined: 'ABGELEHNT', expired: 'ABGELAUFEN', exempt: 'Umsatzsteuerfrei (Kleinunternehmerregelung).' },
};

export async function renderProposal(d: ProposalData): Promise<Buffer> {
    const t = d.language === 'en' ? L.en : L.de;
    const doc = newDocument(d.title);
    const W = width(doc);
    // Whoever opens the file later should see at a glance whether the offer still stands.
    const stamp = d.status === 'draft' ? t.draft : ({ accepted: t.accepted, declined: t.declined, expired: t.expired } as Record<string, string>)[d.status] ?? '';
    header(doc, d.seller, t.offer, stamp);
    label(doc, t.for, M, BAND + 30);
    doc.font('text-medium').fontSize(12).text(d.company_name, M, BAND + 43, { width: 300 });
    label(doc, t.date, M + 340, BAND + 30); doc.font('mono').fontSize(9).text(dateAT(d.created_at), M + 340, BAND + 42);
    if (d.valid_until) { label(doc, t.valid, M + 340, BAND + 60); doc.font('mono').fontSize(9).text(dateAT(d.valid_until), M + 340, BAND + 72); }
    doc.font('text-bold').fontSize(16).text(d.title, M, BAND + 104, { width: W });
    doc.moveDown(0.8);
    for (const s of d.body.sections) {
        if (!s.text.trim()) continue;
        doc.font('text-bold').fontSize(11).fillColor(INK).text(s.title, { width: W });
        doc.moveDown(0.2).font('text').fontSize(10).text(s.text, { width: W, lineGap: 3 });
        doc.moveDown(0.9);
    }
    // Price table on its own block so it never splits mid-row
    if (doc.y > doc.page.height - 280) doc.addPage();
    doc.font('text-bold').fontSize(11).text(t.price, M, doc.y, { width: W });
    let y = doc.y + 8;
    rule(doc, y, INK); y += 7;
    doc.font('text-medium').fontSize(7.5).fillColor(MUTED).text(t.desc.toUpperCase(), M, y).text(t.qty.toUpperCase(), M + 270, y, { width: 40, align: 'right' })
        .text(t.unit.toUpperCase(), M + 320, y, { width: 70, align: 'right' }).text(t.net.toUpperCase(), M + 400, y, { width: W - 400, align: 'right' });
    y += 15; rule(doc, y); y += 8;
    for (const it of d.body.items) {
        const h = doc.font('text').fontSize(9.5).heightOfString(it.description, { width: 250 });
        if (y + h > doc.page.height - 120) { doc.addPage(); y = M; }
        const net = computeTotals([{ quantityMilli: it.quantityMilli, unitNetCents: it.unitNetCents, vatRateBp: 0 }]).netCents;
        doc.font('text').fontSize(9.5).fillColor(INK).text(it.description + (it.optional ? ` (${t.optional})` : ''), M, y, { width: 250 });
        doc.font('mono').fontSize(8.5).text(String(it.quantityMilli / 1000), M + 270, y + 1, { width: 40, align: 'right' }).text(euro(it.unitNetCents), M + 320, y + 1, { width: 70, align: 'right' })
            .text(euro(net), M + 400, y + 1, { width: W - 400, align: 'right' });
        y += h + 9; rule(doc, y - 4);
    }
    const base = computeTotals(d.body.items.filter((i) => !i.optional).map((i) => ({ quantityMilli: i.quantityMilli, unitNetCents: i.unitNetCents, vatRateBp: d.vat_rate_bp })), d.vat_regime !== 'small_business');
    y += 6;
    const row = (k: string, v: string, bold = false) => { doc.font(bold ? 'text-bold' : 'text').fontSize(bold ? 11 : 9.5).fillColor(INK).text(k, M + 280, y, { width: 120 });
        doc.font(bold ? 'mono-medium' : 'mono').fontSize(bold ? 11 : 9).text(v, M + 380, y, { width: W - 380, align: 'right' }); y += bold ? 22 : 16; };
    row(t.net_t, euro(base.netCents));
    if (d.vat_regime === 'small_business') { doc.font('text').fontSize(8.5).fillColor(MUTED).text(t.exempt, M + 280, y, { width: W - 280 }); y += 14; }
    else base.groups.forEach((g) => row(`${t.vat} ${g.rateBp / 100} %`, euro(g.vatCents)));
    rule(doc, y - 2, INK); y += 6; row(t.gross, euro(base.grossCents), true);
    if (d.body.terms.trim()) { doc.font('text-bold').fontSize(11).fillColor(INK).text(t.terms, M, y + 16, { width: W }); doc.moveDown(0.2).font('text').fontSize(9.5).text(d.body.terms, { width: W, lineGap: 2 }); }
    footer(doc, d.seller);
    return toBuffer(doc);
}
