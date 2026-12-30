import { z } from 'zod';
import { config } from '../config/index.ts';
import { pool } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import { audit } from '../repository/audit.repository.ts';
import { list as followups } from './followup.service.ts';
import { overview } from './dashboard.service.ts';

const AI_RULES = `You are the assistant inside a private sales and invoicing tool for a small software business in Austria.
Answer only from the JSON context. If the context does not contain the answer, say so in one sentence. Never invent customers, amounts or dates.
Never offer to send emails or change records; you only read and advise. Keep answers short, plain and in the language of the question.`;

const eur = (c: number) => new Intl.NumberFormat('de-AT', { style: 'currency', currency: 'EUR' }).format(c / 100);

/** Everything the assistant may know, read from rows; this is also the only thing a model ever sees. */
export async function buildContext() {
    const [ov, fu, inv, leads] = await Promise.all([
        overview(), followups(),
        pool.query(`SELECT i.number, c.name, i.due_date, i.gross_cents, COALESCE((SELECT sum(amount_cents) FROM payments p WHERE p.invoice_id = i.id), 0)::bigint AS paid_cents
                      FROM invoices i JOIN companies c ON c.id = i.company_id WHERE i.kind = 'invoice' AND i.status IN ('issued','sent','partially_paid') ORDER BY i.due_date LIMIT 10`),
        pool.query(`SELECT c.name, l.stage, COALESCE(l.score_override, l.score) AS score FROM leads l JOIN companies c ON c.id = l.company_id
                     WHERE l.stage NOT IN ('won','lost') AND COALESCE(l.score_override, l.score) IS NOT NULL ORDER BY 3 DESC LIMIT 5`),
    ]);
    return { kpis: ov.kpis, followUps: fu.slice(0, 8).map((f) => ({ priority: f.priority, title: f.title, reason: f.reason })), openInvoices: inv.rows, topLeads: leads.rows };
}

type Ctx = Awaited<ReturnType<typeof buildContext>>;

/** Deterministic answers for the common questions, used when no model is configured. */
export function templateAnswer(q: string, c: Ctx): string {
    const s = q.toLowerCase();
    if (/(today|heute|todo|first|zuerst|priorit|nudge)/.test(s)) {
        return c.followUps.length ? `${c.followUps.length} thing${c.followUps.length === 1 ? '' : 's'} need you. First: ${c.followUps[0]!.title}. ${c.followUps[0]!.reason}` + (c.followUps[1] ? ` Then: ${c.followUps[1].title}.` : '') : 'Nothing is flagged today.';
    }
    if (/(overdue|unpaid|owe|offen|überfällig|zahlung|invoice|rechnung)/.test(s)) {
        // Asked for overdue ones, an invoice that is not due yet is the wrong answer.
        const late = /(overdue|überfällig)/.test(s);
        const today = new Date().toISOString().slice(0, 10);
        const list = late ? c.openInvoices.filter((i: any) => new Date(i.due_date).toISOString().slice(0, 10) < today) : c.openInvoices;
        if (!list.length) return late ? 'No invoice is overdue.' : 'There are no open invoices.';
        return list.map((i: any) => `${i.number} · ${i.name} · ${eur(Number(i.gross_cents) - Number(i.paid_cents))} open, due ${new Date(i.due_date).toLocaleDateString('de-AT')}`).join('\n');
    }
    if (/(lead|score|hot|best|prospect|kunde)/.test(s)) {
        return c.topLeads.length ? 'Highest scored open leads:\n' + c.topLeads.map((l: any) => `${l.name} · score ${l.score} · ${l.stage.replace(/_/g, ' ')}`).join('\n') : 'No open lead has a score yet. Run an analysis on a lead first.';
    }
    if (/(revenue|umsatz|money|income|earn|verdien)/.test(s)) {
        return `Received so far: ${eur(c.kpis.revenueCents)} (${eur(c.kpis.revenueMonthCents)} this month). Still outstanding: ${eur(c.kpis.outstandingCents)}.`;
    }
    return 'I can answer from your records: what needs you today, which invoices are open, which leads score highest, and how revenue looks. Ask one of those. A language model can be connected in the settings for free-form questions.';
}

async function askModel(q: string, ctx: Ctx): Promise<{ answer: string; provider: string }> {
    const prompt = `Context:\n${JSON.stringify(ctx)}\n\nQuestion: ${q}`;
    if (config.aiProvider === 'ollama') {
        if (!config.ollamaModel) throw new ApiError(503, 'AI_PROVIDER=ollama needs OLLAMA_MODEL');
        const r = await fetch(`${config.ollamaUrl}/api/generate`, { method: 'POST', signal: AbortSignal.timeout(120_000), body: JSON.stringify({ model: config.ollamaModel, system: AI_RULES, prompt, stream: false }) }).catch(() => undefined);
        if (!r?.ok) throw new ApiError(502, 'Ollama is not reachable or answered with an error');
        return { answer: ((await r.json()) as { response: string }).response.trim(), provider: `ollama:${config.ollamaModel}` };
    }
    if (!config.anthropicKey) throw new ApiError(503, 'AI_PROVIDER=anthropic needs ANTHROPIC_API_KEY');
    const r = await fetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(60_000),
        headers: { 'x-api-key': config.anthropicKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
        body: JSON.stringify({ model: config.anthropicModel, max_tokens: 800, system: AI_RULES, messages: [{ role: 'user', content: prompt }] }) });
    if (!r.ok) throw new ApiError(502, `Anthropic API answered ${r.status}`);
    return { answer: ((await r.json()) as { content: { text: string }[] }).content[0]!.text.trim(), provider: `anthropic:${config.anthropicModel}` };
}

export async function ask(raw: unknown, actor: string) {
    const { question } = z.object({ question: z.string().trim().min(2).max(500) }).parse(raw);
    const ctx = await buildContext();
    const out = config.aiProvider === 'template' ? { answer: templateAnswer(question, ctx), provider: 'template' } : await askModel(question, ctx);
    await audit(pool, actor, 'assistant.ask', 'assistant', undefined, { provider: out.provider, question });
    return out;
}
