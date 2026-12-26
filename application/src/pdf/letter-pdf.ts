import { INK, M, dateAT, footer, label, newDocument, toBuffer, width } from './kit.ts';

export interface LetterData {
    seller: Record<string, string | null>;
    recipient: { name: string; street: string; postal_code: string; city: string };
    industry: string | null;
    date: string;
}

/** First-touch letter by post. Short, no claims about the recipient we cannot back, and the data source plus objection route that GDPR art. 14 asks for. */
export async function renderLetter(d: LetterData): Promise<Buffer> {
    const doc = newDocument(`Brief an ${d.recipient.name}`);
    const W = width(doc);
    const sender = d.seller.trade_name ?? d.seller.legal_name ?? '';
    doc.font('text-medium').fontSize(9).fillColor(INK).text([sender, d.seller.street, `${d.seller.postal_code ?? ''} ${d.seller.city ?? ''}`.trim()].filter(Boolean).join(' · '), M, 48, { width: W });
    doc.font('text').fontSize(11).text([d.recipient.name, d.recipient.street, `${d.recipient.postal_code} ${d.recipient.city}`].join('\n'), M, 130, { width: 260, lineGap: 2 });
    doc.font('text').fontSize(10).text(`${d.seller.city ?? ''}, ${dateAT(d.date)}`.replace(/^, /, ''), M, 130, { width: W, align: 'right' });

    const trade = d.industry ? ` als ${d.industry}` : '';
    doc.font('text-bold').fontSize(13).text('Ein kostenloser Blick auf Ihren Online-Auftritt', M, 250, { width: W });
    doc.font('text').fontSize(10.5).text([
        'Sehr geehrte Damen und Herren,',
        `ich bin ${sender}, ein kleines Unternehmen aus Österreich, das Websites für lokale Betriebe baut. Beim Durchsehen öffentlicher Branchenverzeichnisse bin ich auf Ihren Betrieb${trade} gestoßen und habe keine eigene Website von Ihnen gefunden.`,
        'Gäste und Kunden suchen heute zuerst im Internet nach Öffnungszeiten, Leistungen und Preisen. Eine einfache, schnelle Seite, die auch am Handy gut lesbar ist, kann dabei helfen, gefunden zu werden.',
        'Wenn Sie möchten, sende ich Ihnen unverbindlich und kostenlos einen kurzen Vorschlag, wie eine solche Seite für Ihren Betrieb aussehen könnte. Sie müssen nichts unterschreiben und nichts bestellen. Rufen Sie mich einfach an oder schreiben Sie mir kurz.',
        'Mit freundlichen Grüßen',
    ].join('\n\n'), M, 280, { width: W, lineGap: 3, paragraphGap: 0 });
    doc.font('text-medium').fontSize(10.5).text(sender, M, doc.y + 36, { width: W });
    doc.font('text').fontSize(10).text([d.seller.phone, d.seller.email, d.seller.website].filter(Boolean).join(' · '), M, doc.y + 2, { width: W });

    label(doc, 'Hinweis zum Datenschutz', M, 640, W);
    doc.font('text').fontSize(8.5).fillColor('#6b6f78').text(
        `Ihre Adresse und Branche stammen aus öffentlich zugänglichen Branchenverzeichnissen. Ich verwende sie nur für dieses Schreiben (Art. 6 Abs. 1 lit. f DSGVO, Direktwerbung per Post). Sie können dem jederzeit widersprechen, formlos unter ${d.seller.email ?? 'der oben genannten Adresse'}; Ihre Daten werden dann gelöscht und nicht mehr verwendet.`,
        M, 654, { width: W, lineGap: 2 });
    footer(doc, d.seller);
    return toBuffer(doc);
}
