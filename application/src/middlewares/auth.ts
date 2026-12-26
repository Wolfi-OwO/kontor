import type { NextFunction, Request, Response } from 'express';
import { findSession } from '../repository/auth.repository.ts';
import { ApiError } from '../lib/types.ts';

export const COOKIE = 'bos_session';

declare module 'express-serve-static-core' {
    interface Request {
        user?: { id: string; email: string; role: string; csrf: string };
    }
}

/**
 * Like requireAuth for a GET, but nobody signed in is not an error: the page asks "who am I" on every load, also
 * for visitors without a session, and a 401 there is a red console error on the public pages.
 */
export async function optionalAuth(req: Request, res: Response, next: NextFunction) {
    const token = req.cookies?.[COOKIE];
    const session = token ? await findSession(token) : undefined;
    if (!session) {
        res.json(null);
        return;
    }
    await requireAuth(req, res, next);
}

/** Loads the session, and on state-changing methods requires the matching CSRF header. */
export async function requireAuth(req: Request, _res: Response, next: NextFunction) {
    const token = req.cookies?.[COOKIE];
    const session = token ? await findSession(token) : undefined;
    if (!session) throw new ApiError(401, 'Not signed in');
    req.user = { id: session.user_id, email: session.email, role: session.role, csrf: session.csrf_token };
    if (!['GET', 'HEAD', 'OPTIONS'].includes(req.method) && req.get('x-csrf-token') !== session.csrf_token) {
        throw new ApiError(403, 'Missing or wrong CSRF token');
    }
    if (req.user.role !== 'owner' && !['GET', 'HEAD'].includes(req.method)) {
        throw new ApiError(403, 'Read-only account');
    }
    next();
}
