import { z } from 'zod';
import { pool, withTransaction } from '../database/connection.ts';
import { gfetch, status, type Fetcher } from '../lib/google.ts';
import { ApiError } from '../lib/types.ts';
import { audit } from '../repository/audit.repository.ts';

const GM = 'https://gmail.googleapis.com/gmail/v1/users/me';
const OPT_OUT = /abmelden|austragen|unsubscribe|opt[- ]?out/i;
export const FOOTER = 'Keine weiteren Nachrichten gewünscht? Antworten Sie einfach mit „Abmelden“. / Reply “unsubscribe” and I will not write again.';
const BASIS_OK = ['consent', 'existing_customer', 'reply_to_inbound'];

/**
 * The outreach gate. Austrian TKG 2021 treats unsolicited electronic mail as allowed only with prior consent
 * (or an existing customer relationship, or a reply to an inbound request), so a lead without a recorded basis
 * is blocked rather than warned about. Returns every reason, an empty list means the draft may go out.
 * This is a technical safeguard, not legal advice; the rules should still be checked by a lawyer.
 */
export function outreachGate(d: { to_email: string; body: string; status: string }, lead: { lawful_basis: string } | null, suppressed: boolean, company: { legal_name: string | null; street: string | null; email: string | null }): string[] {
    const r: string[] = [];
    if (d.status !== 'approved') r.push('The draft has not been approved by you.');
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.to_email)) r.push('The recipient address is not valid.');
    if (suppressed) r.push('This address is on the suppression list.');
    if (!lead) r.push('The draft is not linked to a lead, so no lawful basis is recorded.');
    else if (!BASIS_OK.includes(lead.lawful_basis)) r.push(`No lawful basis for electronic contact is recorded on the lead (${lead.lawful_basis}). Cold email needs prior consent in Austria; use phone or post, or record consent first.`);
    if (!OPT_OUT.test(d.body)) r.push('The message has no opt-out line.');
    if (!company.legal_name || !company.street || !company.email) r.push('Your company name, address and email are missing in Settings; the sender must be identifiable.');
    return r;
}

/** RFC 2822 message, UTF-8 subject and base64 body, base64url-wrapped as the Gmail API wants it. */
export function rawMessage(to: string, subject: string, body: string): string {
    const msg = [`To: ${to}`, `Subject: =?UTF-8?B?${Buffer.from(subject).toString('base64')}?=`, 'MIME-Version: 1.0', 'Content-Type: text/plain; charset=UTF-8', 'Content-Transfer-Encoding: base64', '', Buffer.from(body).toString('base64')].join('\r\n');
    return Buffer.from(msg).toString('base64url');
}

const Draft = z.object({ leadId: z.uuid().nullish(), to: z.string().trim().max(200), subject: z.string().trim().min(1).max(200), body: z.string().trim().min(1).max(10_000) });

export async function createDraft(raw: unknown, actor: string) {
    const b = Draft.parse(raw);
    const body = OPT_OUT.test(b.body) ? b.body : `${b.body}\n\n--\n${FOOTER}`;
    return withTransaction(async (c) => {
        const r = (await c.query('INSERT INTO email_drafts (lead_id, to_email, subject, body) VALUES ($1,$2,$3,$4) RETURNING *', [b.leadId ?? null, b.to.toLowerCase(), b.subject, body])).rows[0];
        await audit(c, actor, 'mail.draft', 'email', r.id, { to: r.to_email, lead: b.leadId ?? null });
        return r;
    });
}

export const listDrafts = async () => (await pool.query(`SELECT d.*, c.name AS company_name, l.lawful_basis FROM email_drafts d LEFT JOIN leads l ON l.id = d.lead_id LEFT JOIN companies c ON c.id = l.company_id ORDER BY d.created_at DESC LIMIT 50`)).rows;

export async function approve(id: string, actor: string) {
    return withTransaction(async (c) => {
        const r = await c.query("UPDATE email_drafts SET status='approved', approved_at=now(), block_reason=NULL WHERE id=$1 AND status IN ('draft','blocked') RETURNING *", [id]);
        if (!r.rows[0]) throw new ApiError(409, 'Only a draft can be approved');
        await audit(c, actor, 'mail.approve', 'email', id, { to: r.rows[0].to_email });
        return r.rows[0];
    });
}

export async function discard(id: string, actor: string) {
    const r = await pool.query("DELETE FROM email_drafts WHERE id=$1 AND status IN ('draft','blocked','approved') RETURNING id", [id]);
    if (!r.rows[0]) throw new ApiError(409, 'A sent message cannot be discarded');
    await audit(pool, actor, 'mail.discard', 'email', id);
}

/** The one place a message leaves the system. Needs the explicit confirm flag, an approved draft and a clean gate. */
export async function send(id: string, raw: unknown, actor: string, f: Fetcher = fetch) {
    if (!z.object({ confirm: z.literal(true) }).safeParse(raw).success) throw new ApiError(400, 'Sending needs an explicit confirmation');
    const d = (await pool.query('SELECT * FROM email_drafts WHERE id=$1', [id])).rows[0];
    if (!d) throw new ApiError(404, 'Draft not found');
    if (d.status === 'sent') throw new ApiError(409, 'Already sent');
    const [lead, sup, company] = await Promise.all([
        d.lead_id ? pool.query('SELECT lawful_basis FROM leads WHERE id=$1', [d.lead_id]) : { rows: [] },
        pool.query('SELECT 1 FROM suppression_list WHERE email=$1', [d.to_email]),
        pool.query('SELECT legal_name, street, email FROM company_settings LIMIT 1'),
    ]);
    const reasons = outreachGate(d, lead.rows[0] ?? null, !!sup.rowCount, company.rows[0] ?? { legal_name: null, street: null, email: null });
    if (reasons.length) {
        await pool.query("UPDATE email_drafts SET status='blocked', block_reason=$2 WHERE id=$1 AND status <> 'sent'", [id, reasons.join(' ')]);
        await audit(pool, actor, 'mail.blocked', 'email', id, { reasons });
        throw new ApiError(422, reasons.join(' '));
    }
    if (!(await status()).connected) throw new ApiError(409, 'Google is not connected');
    await gfetch(`${GM}/messages/send`, { method: 'POST', body: { raw: rawMessage(d.to_email, d.subject, d.body) } }, f);
    await pool.query("UPDATE email_drafts SET status='sent', sent_at=now() WHERE id=$1", [id]);
    await audit(pool, actor, 'mail.send', 'email', id, { to: d.to_email });
    return { sent: true };
}

/** Puts the draft into Gmail's own Drafts folder so it can be edited there; nothing is sent. */
export async function saveToGmail(id: string, actor: string, f: Fetcher = fetch) {
    const d = (await pool.query('SELECT * FROM email_drafts WHERE id=$1', [id])).rows[0];
    if (!d) throw new ApiError(404, 'Draft not found');
    const r = await gfetch<{ id: string }>(`${GM}/drafts`, { method: 'POST', body: { message: { raw: rawMessage(d.to_email, d.subject, d.body) } } }, f);
    await pool.query('UPDATE email_drafts SET gmail_draft_id=$2 WHERE id=$1', [id, r.id]);
    await audit(pool, actor, 'mail.gmail_draft', 'email', id, { gmailDraftId: r.id });
    return { gmailDraftId: r.id };
}

interface GmHeader { name: string; value: string }
interface GmPart { mimeType?: string; body?: { data?: string }; parts?: GmPart[] }
const header = (hs: GmHeader[] | undefined, n: string) => hs?.find((h) => h.name.toLowerCase() === n)?.value ?? '';
function plainText(p: GmPart | undefined): string {
    if (!p) return '';
    if (p.mimeType === 'text/plain' && p.body?.data) return Buffer.from(p.body.data, 'base64url').toString('utf8');
    for (const c of p.parts ?? []) { const t = plainText(c); if (t) return t; }
    return '';
}

export async function threads(f: Fetcher = fetch) {
    const list = await gfetch<{ threads?: { id: string; snippet: string }[] }>(`${GM}/threads?maxResults=20&q=${encodeURIComponent('in:inbox')}`, {}, f);
    return Promise.all((list.threads ?? []).map(async (t) => {
        const full = await gfetch<{ messages: { payload: { headers: GmHeader[] }; internalDate: string }[] }>(`${GM}/threads/${t.id}?format=metadata&metadataHeaders=From&metadataHeaders=Subject`, {}, f);
        const last = full.messages[full.messages.length - 1]!;
        return { id: t.id, snippet: t.snippet, subject: header(last.payload.headers, 'subject') || '(no subject)', from: header(last.payload.headers, 'from'), at: new Date(Number(last.internalDate)).toISOString(), count: full.messages.length };
    }));
}

export async function thread(id: string, f: Fetcher = fetch) {
    if (!/^[0-9a-f]+$/i.test(id)) throw new ApiError(400, 'Invalid thread id');
    const full = await gfetch<{ messages: { payload: GmPart & { headers: GmHeader[] }; internalDate: string }[] }>(`${GM}/threads/${id}?format=full`, {}, f);
    return full.messages.map((m) => ({ from: header(m.payload.headers, 'from'), to: header(m.payload.headers, 'to'), subject: header(m.payload.headers, 'subject'), at: new Date(Number(m.internalDate)).toISOString(), text: plainText(m.payload).slice(0, 20_000) }));
}

export const listSuppressed = async () => (await pool.query('SELECT email, reason, created_at FROM suppression_list ORDER BY created_at DESC')).rows;
export async function suppress(raw: unknown, actor: string) {
    const b = z.object({ email: z.email().transform((e) => e.toLowerCase()), reason: z.string().trim().min(1).max(200).default('asked not to be contacted') }).parse(raw);
    await pool.query('INSERT INTO suppression_list (email, reason) VALUES ($1,$2) ON CONFLICT (email) DO NOTHING', [b.email, b.reason]);
    await audit(pool, actor, 'mail.suppress', 'email', b.email, { reason: b.reason });
    return b;
}
export async function unsuppress(email: string, actor: string) {
    await pool.query('DELETE FROM suppression_list WHERE email=$1', [email.toLowerCase()]);
    await audit(pool, actor, 'mail.unsuppress', 'email', email.toLowerCase());
}
