import { beforeAll, describe, expect, it } from 'vitest';
import { resetDatabase } from '../common.ts';
import { createUser, createSession, deleteOtherSessions, findSession, listSessions } from '../../src/repository/auth.repository.ts';

beforeAll(resetDatabase);

describe('sessions', () => {
    it('lists them, marks this browser and ends only the others', async () => {
        const u = await createUser('owner@sessions.test', 'x');
        const a = await createSession(u), b = await createSession(u), c = await createSession(u);
        const before = await listSessions(u, a.token);
        expect(before).toHaveLength(3);
        expect(before.filter((s) => s.current)).toHaveLength(1);
        expect(JSON.stringify(before)).not.toContain(a.token);
        expect(await deleteOtherSessions(u, a.token)).toBe(2);
        expect(await findSession(a.token)).toBeTruthy();
        expect(await findSession(b.token)).toBeUndefined();
        expect(await findSession(c.token)).toBeUndefined();
    });
    it("leaves other users' sessions alone", async () => {
        const x = await createUser('x@sessions.test', 'x'), y = await createUser('y@sessions.test', 'x');
        const sx = await createSession(x), sy = await createSession(y);
        await deleteOtherSessions(x, sx.token);
        expect(await findSession(sy.token)).toBeTruthy();
    });
});
