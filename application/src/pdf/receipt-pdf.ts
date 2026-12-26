import { ACCENT, INK, TINT, BAND, M, addressLines, dateAT, euro, footer, header, label, newDocument, rule, toBuffer, width } from './kit.ts';

export interface ReceiptData {
    number: string; issued_at: string; paid_on: string; amount_cents: number | string; method: string; reference: string | null;
    invoice_number: string; seller: Record<string, string | null>; recipient: Record<string, string | null>; invoice_gross_cents: number | string;
}

const METHOD: Record<string, string> = { bank_transfer: 'Überweisung', cash: 'Bar', card: 'Karte', other: 'Sonstige' };

/** Proof of one received payment; it states the amount and the invoice it settles, nothing more. */
export async function renderReceipt(d: ReceiptData): Promise<Buffer> {
    const doc = newDocument(`Zahlungsbestätigung ${d.number}`);
    const W = width(doc);
    header(doc, d.seller, 'Zahlungsbestätigung', d.number);

    label(doc, 'Erhalten von', M, BAND + 44);
    doc.font('text-medium').fontSize(10.5).fillColor(INK).text(addressLines(d.recipient).join('\n'), M, BAND + 57, { width: 250, lineGap: 2 });

    // Amount card with a paid mark: the one number this document exists to state
    const cy = BAND + 150;
    doc.roundedRect(M, cy, W, 92, 8).fill(TINT);
    doc.circle(M + 40, cy + 46, 16).fill(ACCENT);
    doc.moveTo(M + 32, cy + 46).lineTo(M + 38, cy + 52).lineTo(M + 49, cy + 40).lineWidth(2.4).lineCap('round').lineJoin('round').strokeColor('#ffffff').stroke();
    label(doc, 'Erhaltener Betrag', M + 76, cy + 22);
    doc.font('mono-medium').fontSize(28).fillColor(INK).text(euro(Number(d.amount_cents)), M + 76, cy + 38, { lineBreak: false });
    const rows: [string, string][] = [['Zahlungsdatum', dateAT(d.paid_on)], ['Zahlungsart', METHOD[d.method] ?? d.method],
        ['Zu Rechnung', d.invoice_number], ['Rechnungsbetrag', euro(Number(d.invoice_gross_cents))], ...(d.reference ? [['Referenz', d.reference] as [string, string]] : [])];
    rows.forEach(([k, v], i) => {
        const y = BAND + 280 + i * 30;
        rule(doc, y - 6);
        label(doc, k, M, y);
        doc.font('mono').fontSize(9.5).text(v, M + 200, y - 1, { width: W - 200 });
    });
    doc.font('text').fontSize(9.5).fillColor(INK).text(`Der Zahlungseingang wird hiermit bestätigt. Ausgestellt am ${dateAT(d.issued_at)}.`, M, BAND + 280 + rows.length * 30 + 20, { width: 380 });
    footer(doc, d.seller);
    return toBuffer(doc);
}
