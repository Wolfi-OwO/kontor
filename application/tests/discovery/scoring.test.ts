import { describe, it, expect } from 'vitest';
import { scoreLead } from '../../src/services/scoring.ts';

describe('industry fit covers the trades the lead search offers', () => {
    it('counts painters and electricians like carpenters and plumbers', () => {
        for (const industry of ['Maler', 'Elektriker', 'Tischler', 'Installateur']) {
            const { parts } = scoreLead({ hasWebsite: true, findings: [], industry, city: null, hasEmail: false, hasPhone: false, inRegion: false });
            expect(parts.some((p) => /Industry that benefits/.test(p.label)), industry).toBe(true);
        }
    });
});
