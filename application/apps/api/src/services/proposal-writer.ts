import { config } from '../config/index.ts';
import { ApiError } from '../lib/types.ts';

export interface Section { key: string; title: string; text: string }
export interface WriterInput {
    language: 'de' | 'de-AT' | 'en' | 'it' | 'sl';
    company: { name: string; industry: string | null; city: string | null; website: string | null };
    findings: { category: string; severity: string; message: string; evidence: Record<string, unknown> }[];
}

const AI_RULES = `Write like a developer who looked at the business, not like marketing.
Forbidden: greetings like "I hope this finds you well", "in today's digital landscape", "excited to connect", buzzwords, flattery, exclamation marks.
Use only the facts given. Never invent numbers, prices, reviews, deadlines or technologies. Short sentences. Explain what the owner gains, not which technology is used.
Return JSON: {"sections":[{"key":"situation|findings|solution|scope|timeline|next","title":"...","text":"..."}]}`;

const T = {
    de: {
        situation: 'Ausgangslage', findings: 'Was ich gefunden habe', solution: 'Mein Vorschlag', scope: 'Umfang', timeline: 'Zeitplan', next: 'Nächste Schritte',
        s1: (n: string, c: string | null) => `Ich habe mir die Website von ${n}${c ? ` in ${c}` : ''} angesehen und die Punkte unten gemessen, nicht geschätzt.`,
        none: (n: string) => `Von ${n} habe ich keine eigene Website gefunden. Wer Sie im Netz sucht, landet bei Verzeichnissen statt bei Ihnen.`,
        noFind: 'Bei der technischen Prüfung ist nichts Gravierendes aufgefallen. Ein Angebot lohnt nur, wenn Sie selbst Änderungswünsche haben.',
        sol: 'Eine neue Website, die auf dem Handy funktioniert, Ihre Kontaktdaten sofort zeigt und die Punkte oben behebt. Gebaut so, dass Sie Texte und Bilder selbst ändern können.',
        solBooking: ' Dazu eine einfache Online-Reservierung, damit Anfragen nicht nur per Telefon eingehen.',
        scopeText: 'Der genaue Umfang und die Positionen stehen in der Preisübersicht. Alles, was dort nicht steht, ist nicht enthalten.',
        time: 'Eine Website dauert in der Regel zwei bis vier Wochen ab Freigabe des Umfangs. Sie zahlen die Hälfte als Anzahlung zum Start und den Rest bei der Übergabe. Nach dem Start gibt es 14 Tage für Änderungswünsche, die im Preis enthalten sind. Zusätzliche Arbeit außerhalb des Umfangs kostet 30 Euro pro Stunde.',
        nextText: 'Wenn das passt, antworten Sie kurz. Wir klären offene Punkte in einem Telefonat von zehn Minuten und ich passe das Angebot an.',
    },
    en: {
        situation: 'Situation', findings: 'What I found', solution: 'Proposal', scope: 'Scope', timeline: 'Timeline', next: 'Next steps',
        s1: (n: string, c: string | null) => `I looked at the website of ${n}${c ? ` in ${c}` : ''}. The points below were measured, not estimated.`,
        none: (n: string) => `I could not find a website of its own for ${n}. People searching for you land on directories instead.`,
        noFind: 'The technical check found nothing serious. A proposal only makes sense if you have changes you want.',
        sol: 'A new website that works on a phone, shows your contact details immediately and fixes the points above. Built so you can change text and images yourself.',
        solBooking: ' Plus a simple online reservation so enquiries do not depend on the phone.',
        scopeText: 'The exact scope and line items are in the price overview. Anything not listed there is not included.',
        time: 'A website usually takes two to four weeks from the day the scope is approved. You pay half as a deposit at the start and the rest on handover. After launch there are 14 days for change requests, included in the price. Work outside the scope costs 30 euros per hour.',
        nextText: 'If this fits, reply briefly. We clear open points in a ten minute call and I adjust the proposal.',
    },
} as const;

/** Plain-language rendering of each finding, with its evidence value, so every claim in the offer can be checked. */
function findingLine(f: WriterInput['findings'][number], lang: 'de' | 'en'): string {
    const e = f.evidence;
    const de: Record<string, string> = {
        mobile: 'Die Seite sagt dem Handy nicht, wie sie darzustellen ist (kein Viewport-Eintrag). Sie ist sehr wahrscheinlich nicht fürs Smartphone gebaut.',
        security: 'Die Seite wird ohne HTTPS ausgeliefert. Browser warnen davor.',
        seo: f.message.includes('title') || f.message.includes('Titel') ? `Der Seitentitel ist ${e.length ?? 0} Zeichen lang, Google zeigt etwa 15 bis 60.` : 'Es gibt keine Meta-Beschreibung für die Suchergebnisse.',
        structure: `Die Überschriftenstruktur stimmt nicht (h1: ${e.h1}).`,
        accessibility: `${e.withoutAlt} von ${e.images} Bildern haben keinen Alternativtext. Das trifft Sehbehinderte und die Bildersuche.`,
        conversion: 'Auf der Startseite gibt es weder Anruf-Link noch E-Mail-Link noch Formular. Besucher müssen suchen, wie sie Sie erreichen.',
        performance: `Die Seite brauchte ${e.ms} ms zum Laden.`,
        freshness: `Im Fuß der Seite steht noch ${e.copyrightYear}.`,
        technical: 'Die Seite nutzt veraltete Layout-Technik (verschachtelte Tabellen, font- oder center-Tags).',
        availability: `Die Seite antwortet mit HTTP ${e.status}.`,
    };
    const en: Record<string, string> = {
        mobile: 'The page does not tell phones how to render it (no viewport tag). It is very likely not built for smartphones.',
        security: 'The site is served without HTTPS. Browsers warn about this.',
        seo: 'The title or meta description is missing or outside the length search results show.',
        structure: `The heading structure is off (h1 count: ${e.h1}).`,
        accessibility: `${e.withoutAlt} of ${e.images} images have no alt text.`,
        conversion: 'The start page has no tap-to-call link, email link or form. Visitors have to hunt for a way to reach you.',
        performance: `The page took ${e.ms} ms to load.`,
        freshness: `The footer still says ${e.copyrightYear}.`,
        technical: 'The page uses obsolete layout markup (nested tables, font or center tags).',
        availability: `The page answers with HTTP ${e.status}.`,
    };
    return (lang === 'de' ? de : en)[f.category] ?? f.message;
}

const BOOKING = /(restaurant|gasthof|caf[eé]|hotel|pension|friseur|zahn|arzt|physio|kosmetik|fitness)/i;

/** Deterministic writer: every sentence maps to a stored finding. Used when no model is configured, and for de / en only. */
export function templateSections(i: WriterInput): Section[] {
    const lang = i.language === 'en' ? 'en' : 'de';
    const t = T[lang];
    const rank = (x: string) => ['major', 'minor', 'info'].indexOf(x);
    const major = i.findings.filter((f) => f.severity !== 'info').sort((a, b) => rank(a.severity) - rank(b.severity));
    const situation = i.company.website ? t.s1(i.company.name, i.company.city) : t.none(i.company.name);
    const findings = major.length ? major.map((f) => `• ${findingLine(f, lang)}`).join('\n') : t.noFind;
    const booking = i.company.industry && BOOKING.test(i.company.industry);
    return [
        { key: 'situation', title: t.situation, text: situation }, { key: 'findings', title: t.findings, text: findings },
        { key: 'solution', title: t.solution, text: t.sol + (booking ? t.solBooking : '') },
        { key: 'scope', title: t.scope, text: t.scopeText }, { key: 'timeline', title: t.timeline, text: t.time }, { key: 'next', title: t.next, text: t.nextText },
    ];
}

type Fetcher = typeof fetch;

function parseSections(raw: string): Section[] {
    const m = /\{[\s\S]*\}/.exec(raw);
    const j = JSON.parse(m ? m[0] : raw) as { sections?: Section[] };
    if (!Array.isArray(j.sections) || !j.sections.length) throw new Error('model returned no sections');
    return j.sections.map((s) => ({ key: String(s.key), title: String(s.title), text: String(s.text) }));
}

const userPrompt = (i: WriterInput) => `Language: ${i.language} (use natural ${i.language === 'de-AT' ? 'Austrian business German' : i.language} conventions).
Business: ${i.company.name}, ${i.company.industry ?? 'industry unknown'}, ${i.company.city ?? ''}. Website: ${i.company.website ?? 'none'}.
Measured findings (the only facts you may use): ${JSON.stringify(i.findings.map((f) => ({ category: f.category, severity: f.severity, message: f.message, evidence: f.evidence })))}`;

/** Chooses the configured provider. A model failure is an error shown to the user, never silently replaced by invented text. */
export async function writeSections(i: WriterInput, doFetch: Fetcher = fetch): Promise<{ sections: Section[]; provider: string }> {
    const provider = config.aiProvider;
    if (provider === 'ollama') {
        if (!config.ollamaModel) throw new ApiError(503, 'AI_PROVIDER=ollama needs OLLAMA_MODEL');
        const r = await doFetch(`${config.ollamaUrl}/api/generate`, { method: 'POST', signal: AbortSignal.timeout(120_000),
            body: JSON.stringify({ model: config.ollamaModel, system: AI_RULES, prompt: userPrompt(i), format: 'json', stream: false }) }).catch(() => undefined);
        if (!r?.ok) throw new ApiError(502, 'Ollama is not reachable or answered with an error');
        return { sections: parseSections(((await r.json()) as { response: string }).response), provider: `ollama:${config.ollamaModel}` };
    }
    if (provider === 'anthropic') {
        if (!config.anthropicKey) throw new ApiError(503, 'AI_PROVIDER=anthropic needs ANTHROPIC_API_KEY');
        const r = await doFetch('https://api.anthropic.com/v1/messages', { method: 'POST', signal: AbortSignal.timeout(60_000),
            headers: { 'x-api-key': config.anthropicKey, 'anthropic-version': '2023-06-01', 'content-type': 'application/json' },
            body: JSON.stringify({ model: config.anthropicModel, max_tokens: 2000, system: AI_RULES, messages: [{ role: 'user', content: userPrompt(i) }] }) });
        if (!r.ok) throw new ApiError(502, `Anthropic API answered ${r.status}`);
        const body = (await r.json()) as { content: { text: string }[] };
        return { sections: parseSections(body.content[0]!.text), provider: `anthropic:${config.anthropicModel}` };
    }
    if (i.language !== 'de' && i.language !== 'de-AT' && i.language !== 'en') {
        throw new ApiError(422, `The template writer covers German and English only. For ${i.language} configure AI_PROVIDER=ollama or anthropic.`);
    }
    return { sections: templateSections(i), provider: 'template' };
}
