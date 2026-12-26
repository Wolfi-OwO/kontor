import type { Request, Response } from 'express';
import { z } from 'zod';
import { computeTotals } from '@kontor/shared';
import * as share from '../services/share.service.ts';
import { renderProposal } from '../pdf/proposal-pdf.ts';
import { config } from '../config/index.ts';

const id = (req: Request) => z.uuid().parse(req.params.id);

export const create = async (req: Request, res: Response) => {
    const token = await share.createLink(id(req), req.user!.id);
    res.status(201).json({ url: `${config.publicUrl}/p/${token}` });
};
export const revoke = async (req: Request, res: Response) => { await share.revokeLink(id(req), req.user!.id); res.status(204).end(); };

const esc = (s: unknown) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
const eur = (c: number, de: boolean) => new Intl.NumberFormat(de ? 'de-AT' : 'en-GB', { style: 'currency', currency: 'EUR' }).format(c / 100);
const day = (v: string | Date | null, de: boolean) => (v ? new Date(v).toLocaleDateString(de ? 'de-AT' : 'en-GB') : '');
const T = {
    de: { offer: 'Angebot', for: 'Erstellt für', date: 'Datum', valid: 'Gültig bis', item: 'Position', qty: 'Menge', unit: 'Einzelpreis', net: 'Netto', optional: 'optional', netT: 'Summe netto', vat: 'USt', gross: 'Gesamt brutto', terms: 'Bedingungen', exempt: 'Umsatzsteuerfrei (Kleinunternehmerregelung).', pdf: 'Als PDF herunterladen', accepted: 'Angenommen' },
    en: { offer: 'Proposal', for: 'Prepared for', date: 'Date', valid: 'Valid until', item: 'Item', qty: 'Qty', unit: 'Unit', net: 'Net', optional: 'optional', netT: 'Total net', vat: 'VAT', gross: 'Total gross', terms: 'Terms', exempt: 'No VAT charged (small business exemption).', pdf: 'Download as PDF', accepted: 'Accepted' },
};

/** Private by construction: the address is the secret, so the page is never cached, indexed or leaked through a referrer. */
function lock(res: Response) {
    res.set({ 'Cache-Control': 'no-store', 'X-Robots-Tag': 'noindex, nofollow, noarchive', 'Referrer-Policy': 'no-referrer' });
}
const notFound = (res: Response) => { lock(res); res.status(404).type('text/plain').send('Not found'); };

/** Handles `/p/<token>` (page) and `/p/<token>.pdf` (download). */
export async function publicView(req: Request, res: Response) {
    const raw = String(req.params.file ?? '');
    const wantPdf = raw.endsWith('.pdf');
    const found = await share.findShared(wantPdf ? raw.slice(0, -4) : raw);
    if (!found) return notFound(res);
    lock(res);
    const { proposal: p, seller, vat_regime, vat_rate_bp } = found;
    if (wantPdf) {
        const buf = await renderProposal({ ...p, seller, vat_regime, vat_rate_bp });
        return void res.type('application/pdf').set('Content-Disposition', 'inline; filename="angebot.pdf"').send(buf);
    }
    const de = p.language !== 'en'; const t = de ? T.de : T.en;
    const items: { description: string; quantityMilli: number; unitNetCents: number; optional?: boolean }[] = p.body.items ?? [];
    const line = (i: (typeof items)[number]) => computeTotals([{ quantityMilli: i.quantityMilli, unitNetCents: i.unitNetCents, vatRateBp: 0 }]).netCents;
    const sum = computeTotals(items.filter((i) => !i.optional).map((i) => ({ quantityMilli: i.quantityMilli, unitNetCents: i.unitNetCents, vatRateBp: vat_rate_bp })), vat_regime !== 'small_business');
    const sellerName = seller.trade_name || seller.legal_name || '';
    const html = `<!doctype html><html lang="${de ? 'de' : 'en'}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<meta name="robots" content="noindex,nofollow,noarchive"><meta name="referrer" content="no-referrer"><title>${esc(p.title)}</title>
<style>
:root{color-scheme:light dark;--bg:#f6f5f1;--card:#fff;--ink:#1c1b19;--muted:#5d5a54;--line:#e3e0d8;--accent:#b4501a;--on:#fff}
@media(prefers-color-scheme:dark){:root{--bg:#161512;--card:#1f1e1a;--ink:#f1efe9;--muted:#aaa69b;--line:#34322c;--accent:#e58a54;--on:#161512}}
*{box-sizing:border-box}body{margin:0;background:var(--bg);color:var(--ink);font:16px/1.6 system-ui,-apple-system,"Segoe UI",sans-serif}
main{max-width:760px;margin:0 auto;padding:32px 20px 64px}.bar{display:flex;justify-content:space-between;gap:12px;align-items:baseline;flex-wrap:wrap;color:var(--muted);font-size:14px}
.bar b{color:var(--ink);font-size:16px}h1{font-size:28px;line-height:1.2;margin:24px 0 8px}h2{font-size:17px;margin:28px 0 6px}
.meta{display:flex;gap:28px;flex-wrap:wrap;color:var(--muted);font-size:14px;margin-bottom:8px}.meta b{display:block;color:var(--ink);font-weight:600;font-size:15px}
p{margin:0 0 10px;white-space:pre-line}.card{background:var(--card);border:1px solid var(--line);border-radius:12px;padding:8px 18px;margin-top:12px}
table{width:100%;border-collapse:collapse;font-size:15px}th,td{padding:10px 6px;border-bottom:1px solid var(--line);text-align:right;vertical-align:top}
th:first-child,td:first-child{text-align:left;width:50%}th{font-size:12px;letter-spacing:.04em;text-transform:uppercase;color:var(--muted);font-weight:600}
tr:last-child td{border-bottom:0}.tot td{border-bottom:0;padding:4px 6px}.tot .g td{font-weight:700;font-size:17px;border-top:2px solid var(--ink);padding-top:10px}
.mono{font-variant-numeric:tabular-nums}.btn{display:inline-block;margin-top:28px;padding:10px 18px;border-radius:8px;background:var(--accent);color:var(--on);text-decoration:none;font-weight:600}
.btn:focus-visible{outline:3px solid var(--ink);outline-offset:2px}.stamp{color:var(--accent);font-weight:600}
footer{margin-top:40px;color:var(--muted);font-size:13px}
@media(max-width:520px){.items th:nth-child(2),.items td:nth-child(2),.items th:nth-child(3),.items td:nth-child(3){display:none}}
</style></head><body><main>
<div class="bar"><b>${esc(sellerName)}</b><span>${esc(t.offer)}${p.status === 'accepted' ? ` · <span class="stamp">${esc(t.accepted)}</span>` : ''}</span></div>
<h1>${esc(p.title)}</h1>
<div class="meta"><span>${esc(t.for)}<b>${esc(p.company_name)}</b></span><span>${esc(t.date)}<b>${esc(day(p.created_at, de))}</b></span>${p.valid_until ? `<span>${esc(t.valid)}<b>${esc(day(p.valid_until, de))}</b></span>` : ''}</div>
${(p.body.sections ?? []).filter((s: { text: string }) => s.text.trim()).map((s: { title: string; text: string }) => `<h2>${esc(s.title)}</h2><p>${esc(s.text)}</p>`).join('')}
<div class="card"><table class="items"><thead><tr><th>${esc(t.item)}</th><th>${esc(t.qty)}</th><th>${esc(t.unit)}</th><th>${esc(t.net)}</th></tr></thead><tbody>
${items.map((i) => `<tr><td>${esc(i.description)}${i.optional ? ` <span style="color:var(--muted)">(${esc(t.optional)})</span>` : ''}</td><td class="mono">${esc(i.quantityMilli / 1000)}</td><td class="mono">${esc(eur(i.unitNetCents, de))}</td><td class="mono">${esc(eur(line(i), de))}</td></tr>`).join('')}
</tbody></table></div>
<div class="card"><table class="tot"><tr><td>${esc(t.netT)}</td><td class="mono">${esc(eur(sum.netCents, de))}</td></tr>
${vat_regime === 'small_business' ? `<tr><td style="color:var(--muted);font-size:14px">${esc(t.exempt)}</td><td></td></tr>` : sum.groups.map((g) => `<tr><td>${esc(t.vat)} ${g.rateBp / 100} %</td><td class="mono">${esc(eur(g.vatCents, de))}</td></tr>`).join('')}
<tr class="g"><td>${esc(t.gross)}</td><td class="mono">${esc(eur(sum.grossCents, de))}</td></tr></table></div>
${String(p.body.terms ?? '').trim() ? `<h2>${esc(t.terms)}</h2><p>${esc(p.body.terms)}</p>` : ''}
<a class="btn" href="${esc(req.path)}.pdf">${esc(t.pdf)}</a>
<footer>${esc([seller.legal_name, seller.street, [seller.postal_code, seller.city].filter(Boolean).join(' '), seller.email].filter(Boolean).join(' · '))}</footer>
</main></body></html>`;
    res.type('html').send(html);
}
