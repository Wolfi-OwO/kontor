import { computeTotals } from '@bos/shared';
import { INK, MUTED, M, addressLines, dateAT, euro, footer, label, newDocument, rule, toBuffer, width } from './kit.ts';

export interface InvoiceData {
    kind: 'invoice' | 'credit_note'; number: string; issue_date: string; due_date: string | null;
    service_from: string | null; service_to: string | null; exemption_note: string | null; notes: string;
    seller: Record<string, string | null>; recipient: Record<string, string | null>;
    lines: { position: number; description: string; quantity_milli: number | string; unit_net_cents: number | string; vat_rate_bp: number; net_cents: number | string }[];
    corrects_number?: string | null;
}

/** Renders an issued invoice or credit note. All amounts come from the stored rows, none are recomputed except the VAT table. */
export async function renderInvoice(d: InvoiceData): Promise<Buffer> {
    const doc = newDocument(`${d.kind === 'invoice' ? 'Rechnung' : 'Gutschrift'} ${d.number}`);
    const W = width(doc);
    const credit = d.kind === 'credit_note';

    // Header: wordmark left, document title right
    doc.font('text-bold').fontSize(15).text(d.seller.trade_name ?? d.seller.legal_name ?? '', M, M);
    doc.font('text').fontSize(8.5).fillColor(MUTED).text([d.seller.legal_name, d.seller.street, `${d.seller.postal_code ?? ''} ${d.seller.city ?? ''}`.trim()].filter(Boolean).join(', '), M, doc.y + 2)
        .text([d.seller.email, d.seller.phone, d.seller.website].filter(Boolean).join('  ·  '), M, doc.y + 1);
    doc.fillColor(INK).font('text-bold').fontSize(22).text(credit ? 'Gutschrift' : 'Rechnung', M, M - 2, { width: W, align: 'right' });
    doc.font('mono').fontSize(9).fillColor(MUTED).text(d.number, M, M + 28, { width: W, align: 'right' });

    // Recipient + meta
    const top = 150;
    label(doc, 'Rechnung an', M, top);
    doc.font('text-medium').fontSize(10.5).text(addressLines(d.recipient).join('\n'), M, top + 13, { width: 250, lineGap: 2 });
    const mx = M + 330, mw = W - 330;
    const meta: [string, string][] = [['Datum', dateAT(d.issue_date)],
        ['Leistungszeitraum', d.service_from ? (d.service_to && d.service_to !== d.service_from ? `${dateAT(d.service_from)} – ${dateAT(d.service_to)}` : dateAT(d.service_from)) : ''],
        ...(d.due_date && !credit ? [['Zahlbar bis', dateAT(d.due_date)] as [string, string]] : []),
        ...(d.corrects_number ? [['Korrigiert', d.corrects_number] as [string, string]] : [])];
    meta.forEach(([k, v], i) => {
        label(doc, k, mx, top + i * 28, mw);
        doc.font('mono').fontSize(9).text(v, mx, top + 11 + i * 28, { width: mw });
    });

    // Line table
    const cols = { n: M, desc: M + 22, qty: M + 245, unit: M + 300, vat: M + 372, net: M + 410 };
    const netW = W - (cols.net - M);
    let y = 290;
    rule(doc, y, INK);
    y += 7;
    doc.font('text-medium').fontSize(7.5).fillColor(MUTED);
    doc.text('POS', cols.n, y).text('BESCHREIBUNG', cols.desc, y).text('MENGE', cols.qty, y, { width: 50, align: 'right' })
        .text('EINZELPREIS', cols.unit, y, { width: 65, align: 'right' }).text('USt', cols.vat, y, { width: 30, align: 'right' })
        .text('NETTO', cols.net, y, { width: netW, align: 'right' });
    y += 16;
    rule(doc, y);
    y += 8;
    doc.fillColor(INK);
    for (const l of d.lines) {
        const h = doc.font('text').fontSize(9.5).heightOfString(l.description, { width: 215 });
        if (y + h > doc.page.height - 200) { doc.addPage(); y = M; }
        doc.font('mono').fontSize(8.5).fillColor(MUTED).text(String(l.position), cols.n, y + 1);
        doc.font('text').fontSize(9.5).fillColor(INK).text(l.description, cols.desc, y, { width: 215 });
        const q = Number(l.quantity_milli) / 1000;
        doc.font('mono').fontSize(8.5)
            .text(q.toLocaleString('de-AT', { maximumFractionDigits: 3 }), cols.qty, y + 1, { width: 50, align: 'right' })
            .text(euro(Number(l.unit_net_cents)), cols.unit, y + 1, { width: 65, align: 'right' })
            .text(d.exemption_note ? '–' : `${l.vat_rate_bp / 100} %`, cols.vat, y + 1, { width: 30, align: 'right' })
            .text(euro(Number(l.net_cents)), cols.net, y + 1, { width: netW, align: 'right' });
        y += h + 9;
        rule(doc, y - 4);
    }

    // Totals (VAT table recomputed with the same deterministic function that issued it)
    const t = computeTotals(d.lines.map((l) => ({ quantityMilli: Number(l.quantity_milli), unitNetCents: Number(l.unit_net_cents), vatRateBp: l.vat_rate_bp })), !d.exemption_note);
    if (y > doc.page.height - 230) { doc.addPage(); y = M; }
    y += 8;
    const tx = M + 300, tw = W - 300;
    const row = (k: string, v: string, bold = false) => {
        doc.font(bold ? 'text-bold' : 'text').fontSize(bold ? 11 : 9.5).fillColor(INK).text(k, tx, y, { width: 130 });
        doc.font(bold ? 'mono-medium' : 'mono').fontSize(bold ? 11 : 9).text(v, tx + 100, y + (bold ? 0 : 0.5), { width: tw - 100, align: 'right' });
        y += bold ? 22 : 16;
    };
    row('Summe netto', euro(t.netCents));
    if (!d.exemption_note) t.groups.forEach((g) => row(`USt ${g.rateBp / 100} % auf ${euro(g.netCents)}`, euro(g.vatCents)));
    rule(doc, y - 2, INK);
    y += 6;
    row(credit ? 'Gutschrift gesamt' : 'Gesamtbetrag', euro(t.grossCents), true);

    if (d.exemption_note) { doc.font('text').fontSize(8.5).fillColor(MUTED).text(d.exemption_note, M, y + 6, { width: 300 }); }

    // Payment block
    if (!credit) {
        const py = Math.max(y + 36, doc.y + 14);
        rule(doc, py);
        label(doc, 'Zahlung', M, py + 10);
        doc.font('text').fontSize(9.5).text('Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer.', M, py + 24, { width: 260 });
        const rx = M + 300;
        label(doc, 'IBAN', rx, py + 10);
        doc.font('mono').fontSize(9).text(d.seller.iban ?? '', rx, py + 22);
        label(doc, 'BIC', rx, py + 40);
        doc.font('mono').fontSize(9).text(d.seller.bic ?? '–', rx, py + 52);
        label(doc, 'Zahlungsreferenz', rx, py + 70);
        doc.font('mono').fontSize(9).text(d.number, rx, py + 82);
        doc.y = py + 100;
    }
    if (d.notes) doc.font('text').fontSize(9).fillColor(MUTED).text(d.notes, M, doc.y + 16, { width: W });
    footer(doc, d.seller, d.seller.invoice_footer ?? undefined);
    return toBuffer(doc);
}
