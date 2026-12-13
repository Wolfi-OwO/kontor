import PDFDocument from 'pdfkit';
import { createRequire } from 'node:module';
import { formatEuro } from '@bos/shared';

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string) => require.resolve(`@fontsource/${pkg}/files/${file}`);

export const INK = '#17181c';
export const MUTED = '#6b6f78';
export const LINE = '#d9dbe0';
export const ACCENT = '#2b5cff';
export const M = 56; // page margin, pt

/** A4 document with the Woofi type pair: Schibsted Grotesk for text, JetBrains Mono for figures. */
export function newDocument(title: string) {
    const doc = new PDFDocument({ size: 'A4', margin: M, bufferPages: true, info: { Title: title, Author: 'Woofi Developments' } });
    doc.registerFont('text', font('schibsted-grotesk', 'schibsted-grotesk-latin-400-normal.woff'));
    doc.registerFont('text-medium', font('schibsted-grotesk', 'schibsted-grotesk-latin-600-normal.woff'));
    doc.registerFont('text-bold', font('schibsted-grotesk', 'schibsted-grotesk-latin-700-normal.woff'));
    doc.registerFont('mono', font('jetbrains-mono', 'jetbrains-mono-latin-400-normal.woff'));
    doc.registerFont('mono-medium', font('jetbrains-mono', 'jetbrains-mono-latin-500-normal.woff'));
    doc.font('text').fillColor(INK).fontSize(9.5);
    return doc;
}

export const width = (doc: PDFKit.PDFDocument) => doc.page.width - 2 * M;

export function rule(doc: PDFKit.PDFDocument, y = doc.y, color = LINE) {
    doc.moveTo(M, y).lineTo(M + width(doc), y).lineWidth(0.5).strokeColor(color).stroke();
}

export function label(doc: PDFKit.PDFDocument, text: string, x: number, y: number, w?: number) {
    doc.font('text-medium').fontSize(7.5).fillColor(MUTED).text(text.toUpperCase(), x, y, { width: w, characterSpacing: 0.6 });
    doc.font('text').fontSize(9.5).fillColor(INK);
}

export const dateAT = (iso: string | Date | null | undefined) => {
    if (!iso) return '';
    const d = new Date(iso);
    return `${String(d.getDate()).padStart(2, '0')}.${String(d.getMonth() + 1).padStart(2, '0')}.${d.getFullYear()}`;
};

export const euro = formatEuro;

export function addressLines(p: Record<string, string | null>) {
    return [p.name ?? p.legal_name, p.street, [p.postal_code, p.city].filter(Boolean).join(' '), p.vat_id ? `UID ${p.vat_id}` : null].filter(Boolean) as string[];
}

/** Page numbers and the seller footer on every page; call once, after all content. */
export function footer(doc: PDFKit.PDFDocument, seller: Record<string, string | null>, extra?: string) {
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i++) {
        doc.switchToPage(i);
        doc.page.margins.bottom = 0; // writing inside the bottom margin would otherwise add a blank page
        const y = doc.page.height - 52;
        rule(doc, y);
        const parts = [seller.legal_name, [seller.street, `${seller.postal_code ?? ''} ${seller.city ?? ''}`.trim()].filter(Boolean).join(', '),
            seller.vat_id ? `UID ${seller.vat_id}` : seller.tax_number ? `St.-Nr. ${seller.tax_number}` : null, seller.register_number ? `FN ${seller.register_number}` : null].filter(Boolean);
        doc.font('text').fontSize(7.5).fillColor(MUTED)
            .text(parts.join('  ·  '), M, y + 8, { width: width(doc) - 60, lineBreak: false })
            .text(`${i + 1} / ${range.count}`, M, y + 8, { width: width(doc), align: 'right', lineBreak: false });
        if (extra) doc.text(extra, M, y + 20, { width: width(doc), lineBreak: false });
    }
}

export async function toBuffer(doc: PDFKit.PDFDocument): Promise<Buffer> {
    const chunks: Buffer[] = [];
    doc.on('data', (c: Buffer) => chunks.push(c));
    const done = new Promise<Buffer>((res) => doc.on('end', () => res(Buffer.concat(chunks))));
    doc.end();
    return done;
}
