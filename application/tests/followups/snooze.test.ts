import { beforeAll, describe, expect, it } from 'vitest';
import { resetDatabase } from '../common.ts';
import { pool } from '../../src/database/connection.ts';
import { snoozeTask } from '../../src/repository/crm.repository.ts';
import { list } from '../../src/services/followup.service.ts';

beforeAll(resetDatabase);

describe('snoozing a task reminder', () => {
    it('removes an overdue task from follow-ups until the new date and ignores finished tasks', async () => {
        const t = (await pool.query("INSERT INTO tasks (title, due_at) VALUES ('Ring back', now() - interval '3 days') RETURNING id")).rows[0].id;
        const before = (await list()).find((f) => f.taskId === t);
        expect(before?.reason).toContain('late');
        const moved = await snoozeTask(t, 7);
        expect(new Date(moved.due_at).getTime()).toBeGreaterThan(Date.now() + 6 * 86400000);
        expect((await list()).find((f) => f.taskId === t)).toBeUndefined();
        await pool.query('UPDATE tasks SET done_at = now() WHERE id = $1', [t]);
        expect(await snoozeTask(t, 7)).toBeUndefined();
    });
});
