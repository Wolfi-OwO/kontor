import type { Finding } from './website-analyser.ts';

export interface ScoreInput {
    hasWebsite: boolean; findings: Finding[]; industry?: string | null; city?: string | null;
    hasEmail: boolean; hasPhone: boolean; inRegion: boolean;
}
export interface ScorePart { label: string; points: number }
export type Band = 'hot' | 'high' | 'medium' | 'low' | 'not_suitable';

/** Industries where a booking/appointment website is directly worth money. */
const FIT = /(restaurant|gasthof|café|cafe|hotel|pension|handwerk|bau|friseur|arzt|zahn|physio|kosmetik|fitness|tischler|maler|elektr|installat)/i;

/** Every point is listed with its reason, so the score is never a black box. */
export function scoreLead(i: ScoreInput): { score: number; band: Band; parts: ScorePart[] } {
    const parts: ScorePart[] = [];
    const add = (label: string, points: number) => { if (points) parts.push({ label, points }); };

    if (!i.hasWebsite) add('No website at all', 35);
    else {
        const major = i.findings.filter((f) => f.severity === 'major').length;
        const minor = i.findings.filter((f) => f.severity === 'minor').length;
        add(`${major} major website problem${major === 1 ? '' : 's'}`, Math.min(major * 10, 40));
        add(`${minor} minor website problem${minor === 1 ? '' : 's'}`, Math.min(minor * 3, 12));
    }
    if (i.industry && FIT.test(i.industry)) add('Industry that benefits from booking and contact features', 15);
    if (i.inRegion) add('Inside the target region', 10);
    if (i.hasEmail || i.hasPhone) add('A public way to contact the business exists', 8);

    const score = Math.min(100, parts.reduce((s, p) => s + p.points, 0));
    const band: Band = score >= 75 ? 'hot' : score >= 55 ? 'high' : score >= 35 ? 'medium' : score >= 15 ? 'low' : 'not_suitable';
    return { score, band, parts };
}
