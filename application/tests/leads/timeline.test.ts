import { beforeAll, describe, expect, it } from 'vitest';
import { resetDatabase } from '../common.ts';
import { pool } from '../../src/database/connection.ts';
import { leadTimeline } from '../../src/repository/crm.repository.ts';

beforeAll(resetDatabase);

describe('lead timeline', () => {
    it('merges creation, tasks, moves and the letter, newest first', async () => {
        const c = (await pool.query("INSERT INTO companies (name) VALUES ('Timeline Co') RETURNING id")).rows[0].id;
        const l = (await pool.query("INSERT INTO leads (company_id, source) VALUES ($1,'manual') RETURNING id", [c])).rows[0].id;
        await pool.query("INSERT INTO tasks (title, lead_id, done_at) VALUES ('Call back', $1, now())", [l]);
        await pool.query("INSERT INTO audit_log (actor, action, entity, entity_id, detail) VALUES ('x','move','lead',$1,'{\"from\":\"discovered\",\"to\":\"qualified\"}')", [l]);
        await pool.query("INSERT INTO audit_log (actor, action, entity, entity_id) VALUES ('x','letter_posted','lead',$1)", [l]);
        const t = await leadTimeline(l);
        const texts = t.map((e) => e.text);
        expect(texts).toContain('Lead created');
        expect(texts).toContain('Task added: Call back');
        expect(texts).toContain('Task done: Call back');
        expect(texts).toContain('Moved from discovered to qualified');
        expect(texts).toContain('Letter marked as posted');
        expect([...t].sort((a, b) => b.at.localeCompare(a.at))).toEqual(t);
    });
});
