import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { disconnectDatabase, pool } from '../../src/database/connection.ts';
import { audit } from '../../src/repository/audit.repository.ts';
import * as auditSvc from '../../src/services/audit.service.ts';
import * as auto from '../../src/services/automation.service.ts';
import { resetDatabase } from '../common.ts';

beforeAll(resetDatabase);
afterAll(disconnectDatabase);

describe('audit log', () => {
    it('lists newest first, filters by entity and text, and pages by id', async () => {
        for (let i = 0; i < 5; i++) await audit(pool, 'system', 'thing.done', i % 2 ? 'invoice' : 'lead', String(i), { n: i });
        const all = await auditSvc.list({ limit: 3 });
        expect(all.rows.map((r) => r.entity_id)).toEqual(['4', '3', '2']);
        const next = await auditSvc.list({ limit: 3, before: all.rows[2]!.id });
        expect(next.rows.map((r) => r.entity_id)).toEqual(['1', '0']);
        expect((await auditSvc.list({ entity: 'invoice' })).rows).toHaveLength(2);
        expect((await auditSvc.list({ q: '"n": 4' })).rows).toHaveLength(1);
        expect(all.entities.find((e) => e.entity === 'lead')?.n).toBe(3);
    });
    it('cannot be edited, the database refuses', async () => {
        await expect(pool.query("UPDATE audit_log SET action = 'x'")).rejects.toThrow();
    });
});

describe('automations', () => {
    let leadId = '';
    beforeAll(async () => {
        const c = (await pool.query("INSERT INTO companies (name) VALUES ('Alt GmbH') RETURNING id")).rows[0].id;
        leadId = (await pool.query("INSERT INTO leads (company_id, source, stage, score) VALUES ($1,'manual','qualified', 88) RETURNING id", [c])).rows[0].id;
    });
    it('all rules start switched off and a run does nothing', async () => {
        const l = await auto.list();
        expect(l.rules.every((r) => !r.enabled)).toBe(true);
        expect(await auto.run('system')).toEqual([]);
        expect((await pool.query('SELECT count(*)::int AS n FROM tasks')).rows[0].n).toBe(0);
    });
    it('creates a task for a hot lead once, not again on the next run', async () => {
        await auto.patch('hot_lead_task', { enabled: true }, 'tester');
        expect(await auto.run('system')).toEqual([{ key: 'hot_lead_task', created: 1 }]);
        expect(await auto.run('system')).toEqual([{ key: 'hot_lead_task', created: 0 }]);
        const t = (await pool.query('SELECT title, priority, lead_id FROM tasks')).rows;
        expect(t).toEqual([{ title: 'Hot lead: Alt GmbH (score 88)', priority: 'high', lead_id: leadId }]);
    });
    it('honours the threshold parameter and writes an audit row', async () => {
        await auto.patch('hot_lead_task', { params: { minScore: 95 } }, 'tester');
        await pool.query('DELETE FROM tasks');
        expect(await auto.run('system')).toEqual([{ key: 'hot_lead_task', created: 0 }]);
        const a = await pool.query("SELECT action FROM audit_log WHERE entity = 'automation' ORDER BY id");
        expect(a.rows.map((r) => r.action)).toContain('automation.update');
    });
    it('rejects an unknown rule', async () => {
        await expect(auto.patch('nope', { enabled: true }, 'x')).rejects.toThrow('Unknown rule');
    });
});
