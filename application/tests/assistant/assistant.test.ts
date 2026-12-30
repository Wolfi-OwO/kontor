import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { ask, buildContext, templateAnswer } from '../../src/services/assistant.service.ts';
import { resetDatabase } from '../common.ts';

beforeAll(resetDatabase);
afterAll(disconnectDatabase);

describe('assistant (template provider)', () => {
    it('names only invoices past their due date when asked for overdue ones', () => {
        const row = (number: string, due_date: string) => ({ number, name: 'Brandl', gross_cents: 100, paid_cents: 0, due_date });
        const ctx = { openInvoices: [row('RE-OLD', '2000-01-01'), row('RE-NEW', '2999-01-01')] } as any;
        expect(templateAnswer('Which invoices are overdue?', ctx)).not.toContain('RE-NEW');
        expect(templateAnswer('Which invoices are open?', ctx)).toContain('RE-NEW');
    });

    it('answers from rows, never invents, and logs the question', async () => {
        const c = (await pool.query("INSERT INTO companies (name) VALUES ('Brandl') RETURNING id")).rows[0].id;
        await pool.query("INSERT INTO leads (company_id, source, stage, score) VALUES ($1,'manual','qualified', 90)", [c]);
        const ctx = await buildContext();
        expect(templateAnswer('Which leads are best?', ctx)).toContain('Brandl · score 90');
        expect(templateAnswer('what is the weather', ctx)).toContain('I can answer from your records');
        expect(templateAnswer('open invoices?', ctx)).toBe('There are no open invoices.');
        const r = await ask({ question: 'What needs me today?' }, 'tester');
        expect(r.provider).toBe('template');
        expect((await pool.query("SELECT detail FROM audit_log WHERE action = 'assistant.ask'")).rows[0].detail.question).toBe('What needs me today?');
    });
    it('rejects an empty question', async () => {
        await expect(ask({ question: ' ' }, 'x')).rejects.toThrow();
    });
});
