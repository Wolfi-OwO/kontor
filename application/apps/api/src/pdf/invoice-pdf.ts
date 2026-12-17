import { computeTotals } from '@kontor/shared';
import { ACCENT, INK, MUTED, TINT, BAND, M, addressLines, dateAT, drawQr, epcQr, euro, footer, header, label, newDocument, rule, tableHead, toBuffer, width } from './kit.ts';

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

    header(doc, d.seller, credit ? 'Gutschrift' : 'Rechnung', d.number);
    doc.font('text').fontSize(8).fillColor(MUTED).text([d.seller.legal_name, d.seller.street, `${d.seller.postal_code ?? ''} ${d.seller.city ?? ''}`.trim()].filter(Boolean).join(' · '), M, BAND + 14, { width: W, lineBreak: false });

    // Recipient + meta
    const top = BAND + 44;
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
    const cols = { n: M, desc: M + 28, qty: M + 245, unit: M + 300, vat: M + 372, net: M + 410 };
    const netW = W - (cols.net - M);
    let y = tableHead(doc, BAND + 160, [{ text: '#', x: cols.n + 6, w: 16 }, { text: 'BESCHREIBUNG', x: cols.desc, w: 200 }, { text: 'MENGE', x: cols.qty, w: 50, align: 'right' },
        { text: 'EINZELPREIS', x: cols.unit, w: 65, align: 'right' }, { text: 'USt', x: cols.vat, w: 30, align: 'right' }, { text: 'NETTO', x: cols.net - 6, w: netW, align: 'right' }]) + 10;
    doc.fillColor(INK);
    for (const l of d.lines) {
        const h = doc.font('text').fontSize(9.5).heightOfString(l.description, { width: 215 });
        if (y + h > doc.page.height - 200) { doc.addPage(); y = M; }
        doc.font('mono').fontSize(8.5).fillColor(MUTED).text(String(l.position), cols.n + 6, y + 1);
        doc.font('text').fontSize(9.5).fillColor(INK).text(l.description, cols.desc, y, { width: 215 });
        const q = Number(l.quantity_milli) / 1000;
        doc.font('mono').fontSize(8.5)
            .text(q.toLocaleString('de-AT', { maximumFractionDigits: 3 }), cols.qty, y + 1, { width: 50, align: 'right' })
            .text(euro(Number(l.unit_net_cents)), cols.unit, y + 1, { width: 65, align: 'right' })
            .text(d.exemption_note ? '–' : `${l.vat_rate_bp / 100} %`, cols.vat, y + 1, { width: 30, align: 'right' })
            .text(euro(Number(l.net_cents)), cols.net - 6, y + 1, { width: netW, align: 'right' });
        y += h + 9;
        rule(doc, y - 4);
    }

    // Totals (VAT table recomputed with the same deterministic function that issued it)
    const t = computeTotals(d.lines.map((l) => ({ quantityMilli: Number(l.quantity_milli), unitNetCents: Number(l.unit_net_cents), vatRateBp: l.vat_rate_bp })), !d.exemption_note);
    if (y > doc.page.height - 230) { doc.addPage(); y = M; }
    y += 8;
    const tx = M + 290, tw = W - 290;
    const row = (k: string, v: string) => {
        doc.font('text').fontSize(9.5).fillColor(MUTED).text(k, tx, y, { width: 150, lineBreak: false });
        doc.font('mono').fontSize(9).fillColor(INK).text(v, tx + 100, y + 0.5, { width: tw - 100, align: 'right', lineBreak: false });
        y += 17;
    };
    row('Summe netto', euro(t.netCents));
    if (!d.exemption_note) t.groups.forEach((g) => row(`USt ${g.rateBp / 100} % auf ${euro(g.netCents)}`, euro(g.vatCents)));
    y += 4;
    doc.roundedRect(tx - 12, y, tw + 12, 40, 6).fill(ACCENT);
    doc.font('text-medium').fontSize(10).fillColor('#ffffff').text(credit ? 'Gutschrift gesamt' : 'Gesamtbetrag', tx, y + 14, { lineBreak: false });
    doc.font('mono-medium').fontSize(14).text(euro(t.grossCents), tx + 60, y + 12, { width: tw - 72, align: 'right', lineBreak: false });
    doc.fillColor(INK);
    y += 40;

    if (d.exemption_note) { doc.font('text').fontSize(8.5).fillColor(MUTED).text(d.exemption_note, M, y + 6, { width: 300 }); }

    // Payment card with a scannable EPC code
    if (!credit) {
        const py = Math.max(y + 40, doc.y + 20);
        doc.roundedRect(M, py, W, 112, 8).fill(TINT);
        doc.fillColor(INK);
        label(doc, 'Zahlung', M + 18, py + 16);
        doc.font('text').fontSize(9.5).text('Bitte überweisen Sie den Betrag unter Angabe der Rechnungsnummer, oder scannen Sie den Code mit Ihrer Banking-App.', M + 18, py + 30, { width: 190 });
        const rx = M + 230;
        label(doc, 'IBAN', rx, py + 16);
        doc.font('mono').fontSize(9).text(d.seller.iban ?? '', rx, py + 28, { lineBreak: false });
        label(doc, 'BIC', rx, py + 50);
        doc.font('mono').fontSize(9).text(d.seller.bic ?? '–', rx, py + 62, { lineBreak: false });
        label(doc, 'Zahlungsreferenz', rx, py + 82);
        doc.font('mono').fontSize(9).text(d.number, rx, py + 94, { lineBreak: false });
        const qr = epcQr(d.seller, Math.round(t.grossCents), d.number);
        if (qr) {
            doc.roundedRect(M + W - 106, py + 12, 88, 88, 4).fill('#ffffff');
            drawQr(doc, qr, M + W - 100, py + 18, 76);
        }
        doc.fillColor(INK);
        doc.y = py + 112;
    }
    if (d.notes) doc.font('text').fontSize(9).fillColor(MUTED).text(d.notes, M, doc.y + 16, { width: W });
    footer(doc, d.seller, d.seller.invoice_footer ?? undefined);
    return toBuffer(doc);
}
