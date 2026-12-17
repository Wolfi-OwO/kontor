import PDFDocument from 'pdfkit';
import { createRequire } from 'node:module';
import { formatEuro } from '@kontor/shared';
import qrcode from 'qrcode-generator';

const require = createRequire(import.meta.url);
const font = (pkg: string, file: string) => require.resolve(`@fontsource/${pkg}/files/${file}`);

export const INK = '#17181c';
export const MUTED = '#6b6f78';
export const LINE = '#d9dbe0';
export const ACCENT = '#296042';
export const TINT = '#f1ece2'; // light accent wash for table heads and cards
export const BAND = 96; // height of the coloured header band, pt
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

/** Coloured header band: ledger-line mark and wordmark on the left, document title and number on the right. Content starts below BAND. */
export function header(doc: PDFKit.PDFDocument, seller: Record<string, string | null>, title: string, sub: string) {
    const W = width(doc);
    doc.rect(0, 0, doc.page.width, BAND).fill(ACCENT);
    doc.roundedRect(M, 30, 28, 28, 6).fill('#ffffff');
    doc.moveTo(M + 7, 39).lineTo(M + 21, 39).moveTo(M + 7, 44).lineTo(M + 21, 44).moveTo(M + 7, 49).lineTo(M + 14, 49)
        .lineWidth(1.8).lineCap('round').strokeColor(ACCENT).stroke();
    doc.font('text-bold').fontSize(15).fillColor('#ffffff').text(seller.trade_name ?? seller.legal_name ?? '', M + 38, 36, { lineBreak: false });
    doc.font('text-bold').fontSize(24).fillColor('#ffffff').text(title, M, 28, { width: W, align: 'right', lineBreak: false });
    doc.font('mono').fontSize(9).fillColor('#cfe2d6').text(sub, M, 60, { width: W, align: 'right', lineBreak: false });
    doc.fillColor(INK).font('text').fontSize(9.5);
}

/** Tinted table head with small caps labels; returns the y below it. */
export function tableHead(doc: PDFKit.PDFDocument, y: number, cells: { text: string; x: number; w: number; align?: 'left' | 'right' }[]) {
    doc.rect(M, y, width(doc), 22).fill(TINT);
    doc.font('text-medium').fontSize(7.5).fillColor(ACCENT);
    for (const c of cells) doc.text(c.text, c.x, y + 7, { width: c.w, align: c.align ?? 'left', characterSpacing: 0.6, lineBreak: false });
    doc.fillColor(INK);
    return y + 22;
}

type Qr = ReturnType<typeof qrcode>;

/** EPC / "Zahlen mit Code" payload so a banking app can pay the invoice by scanning. Needs an IBAN; returns null otherwise. */
export function epcQr(seller: Record<string, string | null>, amountCents: number, reference: string): Qr | null {
    if (!seller.iban) return null;
    const payload = ['BCD', '002', '1', 'SCT', (seller.bic ?? '').replace(/\s/g, ''), (seller.legal_name ?? '').slice(0, 70), seller.iban.replace(/\s/g, ''),
        `EUR${(amountCents / 100).toFixed(2)}`, '', reference.slice(0, 35), ''].join('\n');
    const q = qrcode(0, 'M');
    q.addData(payload);
    q.make();
    return q;
}

/** Draws the module matrix as filled squares. */
export function drawQr(doc: PDFKit.PDFDocument, q: Qr, x: number, y: number, size: number) {
    const n = q.getModuleCount();
    const u = size / n;
    doc.fillColor(INK);
    for (let r = 0; r < n; r++) for (let c = 0; c < n; c++) if (q.isDark(r, c)) doc.rect(x + c * u, y + r * u, u + 0.15, u + 0.15).fill();
}
