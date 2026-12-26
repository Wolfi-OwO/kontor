import { withTransaction } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';
import type { SafeFetchOptions } from '../lib/safe-fetch.ts';
import * as crm from '../repository/crm.repository.ts';
import { audit } from '../repository/audit.repository.ts';
import { analyseWebsite } from './website-analyser.ts';
import { scoreLead } from './scoring.ts';

/** Target region for the "inside the target region" score part; configurable later in settings. */
const REGION = /(villach|landskron|klagenfurt|spittal|feldkirchen|k[aä]rnten|carinthia)/i;

/**
 * Analyses the lead's website, replaces its findings with the fresh measurements,
 * scores the lead and moves a freshly discovered one to "analyzed".
 */
export async function analyseLead(id: string, actor: string, opts: SafeFetchOptions = {}) {
    const lead = await crm.getLead(id);
    if (!lead) throw new ApiError(404, 'Lead not found');
    const website: string | null = lead.company.website;

    let analysis = null;
    if (website) {
        try {
            analysis = await analyseWebsite(website, opts);
        } catch (e) {
            // An unreachable or forbidden site is a result, recorded as evidence, never invented around.
            throw new ApiError(422, `Website could not be analysed: ${(e as Error).message}`);
        }
    }
    const findings = analysis?.findings ?? [];
    const result = scoreLead({
        hasWebsite: Boolean(website), findings, industry: lead.industry,
        inRegion: REGION.test(lead.company.city ?? ''), hasEmail: Boolean(lead.company.email), hasPhone: Boolean(lead.company.phone),
    });

    await withTransaction(async (db) => {
        await db.query('DELETE FROM website_findings WHERE lead_id = $1', [id]);
        for (const f of findings) {
            await db.query(
                'INSERT INTO website_findings (lead_id, url, category, severity, message, evidence) VALUES ($1,$2,$3,$4,$5,$6)',
                [id, analysis!.url, f.category, f.severity, f.message, JSON.stringify(f.evidence)]);
        }
        await db.query('UPDATE leads SET score = $2, score_explanation = $3, updated_at = now() WHERE id = $1',
            [id, result.score, JSON.stringify(result.parts)]);
        if (lead.stage === 'discovered') await crm.moveLead(db, id, 'analyzed', 0);
        await audit(db, actor, 'analyse', 'lead', id, { score: result.score, findings: findings.length, url: analysis?.url ?? null });
    });
    return { score: result.score, band: result.band, parts: result.parts, findings };
}
