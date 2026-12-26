import { describe, expect, it } from 'vitest';
import { config } from '../../src/config/index.ts';
import { demoStart, signIn } from '../../src/handlers/auth.handlers.ts';

const call = async (fn: (req: any, res: any) => unknown, body: unknown = {}) => {
    let err: any;
    await Promise.resolve(fn({ body } as any, { cookie() {}, json() {} } as any)).catch((e) => { err = e; });
    return err?.status;
};

describe('demo mode', () => {
    it('is off by default: the one-click demo route does not exist', async () => {
        expect(config.demoMode).toBe(false);
        expect(await call(demoStart)).toBe(404);
    });
    it('turns password sign-in off when it is on', async () => {
        (config as any).demoMode = true;
        try {
            expect(await call(signIn, { email: 'demo@woofi.test', password: 'whatever' })).toBe(404);
            // No viewer account in the test database, so the demo refuses instead of signing anyone in.
            expect(await call(demoStart)).toBe(503);
        } finally { (config as any).demoMode = false; }
    });
});
