import type { Request, Response } from 'express';
import { z } from 'zod';
import { COOKIE } from '../middlewares/auth.ts';
import { config } from '../config/index.ts';
import { verifyPassword, hashPassword } from '../lib/password.ts';
import * as repo from '../repository/auth.repository.ts';
import { audit } from '../repository/audit.repository.ts';
import { pool } from '../database/connection.ts';
import { ApiError } from '../lib/types.ts';

const login = z.object({ email: z.email(), password: z.string().min(1).max(200) });
// Hash of a throwaway string so an unknown email costs the same time as a wrong password.
const DUMMY = await hashPassword('not-a-real-password');

export async function signIn(req: Request, res: Response) {
    const { email, password } = login.parse(req.body);
    const user = await repo.findUserByEmail(email);
    const ok = await verifyPassword(password, user?.password_hash ?? DUMMY);
    if (!user || !ok) {
        await audit(pool, 'anonymous', 'login_failed', 'user', undefined, { email });
        throw new ApiError(401, 'Wrong email or password');
    }
    const { token, csrf } = await repo.createSession(user.id);
    res.cookie(COOKIE, token, {
        httpOnly: true, secure: config.isProduction, sameSite: 'lax', maxAge: config.sessionDays * 86_400_000, path: '/',
    });
    await audit(pool, user.id, 'login', 'user', user.id);
    res.json({ email: user.email, role: user.role, csrf });
}

export async function signOut(req: Request, res: Response) {
    const token = req.cookies?.[COOKIE];
    if (token) await repo.deleteSession(token);
    res.clearCookie(COOKIE, { path: '/' });
    res.status(204).end();
}

export function me(req: Request, res: Response) {
    res.json({ email: req.user!.email, role: req.user!.role, csrf: req.user!.csrf });
}
