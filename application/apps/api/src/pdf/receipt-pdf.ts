import { INK, MUTED, M, addressLines, dateAT, euro, footer, label, newDocument, rule, toBuffer, width } from './kit.ts';

export interface ReceiptData {
    number: string; issued_at: string; paid_on: string; amount_cents: number | string; method: string; reference: string | null;
    invoice_number: string; seller: Record<string, string | null>; recipient: Record<string, string | null>; invoice_gross_cents: number | string;
}

const METHOD: Record<string, string> = { bank_transfer: 'Überweisung', cash: 'Bar', card: 'Karte', other: 'Sonstige' };

/** Proof of one received payment; it states the amount and the invoice it settles, nothing more. */
export async function renderReceipt(d: ReceiptData): Promise<Buffer> {
    const doc = newDocument(`Zahlungsbestätigung ${d.number}`);
    const W = width(doc);
    doc.font('text-bold').fontSize(15).text(d.seller.trade_name ?? d.seller.legal_name ?? '', M, M);
    doc.font('text-bold').fontSize(22).text('Zahlungsbestätigung', M, M - 2, { width: W, align: 'right' });
    doc.font('mono').fontSize(9).fillColor(MUTED).text(d.number, M, M + 28, { width: W, align: 'right' });

    label(doc, 'Erhalten von', M, 150);
    doc.font('text-medium').fontSize(10.5).fillColor(INK).text(addressLines(d.recipient).join('\n'), M, 163, { width: 250, lineGap: 2 });

    rule(doc, 270, INK);
    label(doc, 'Erhaltener Betrag', M, 286);
    doc.font('mono-medium').fontSize(26).text(euro(Number(d.amount_cents)), M, 300);
    const rows: [string, string][] = [['Zahlungsdatum', dateAT(d.paid_on)], ['Zahlungsart', METHOD[d.method] ?? d.method],
        ['Zu Rechnung', d.invoice_number], ['Rechnungsbetrag', euro(Number(d.invoice_gross_cents))], ...(d.reference ? [['Referenz', d.reference] as [string, string]] : [])];
    rows.forEach(([k, v], i) => {
        const y = 360 + i * 30;
        rule(doc, y - 6);
        label(doc, k, M, y);
        doc.font('mono').fontSize(9.5).text(v, M + 200, y - 1, { width: W - 200 });
    });
    doc.font('text').fontSize(9.5).fillColor(INK).text(`Der Zahlungseingang wird hiermit bestätigt. Ausgestellt am ${dateAT(d.issued_at)}.`, M, 360 + rows.length * 30 + 20, { width: 380 });
    footer(doc, d.seller);
    return toBuffer(doc);
}
