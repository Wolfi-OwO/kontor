import type { NextFunction, Request, Response } from 'express';
import { useToken } from '../repository/agent.repository.ts';
import { ApiError } from '../lib/types.ts';
import type { Scope } from '../services/agent.service.ts';

declare module 'express-serve-static-core' {
    interface Request {
        agent?: { name: string; scopes: string[] };
    }
}

/** Bearer token only. A browser never sends this header on its own, so there is no CSRF to guard against. */
export const requireScope = (scope?: Scope) => async (req: Request, _res: Response, next: NextFunction) => {
    const token = /^Bearer (kt_[\w-]{20,})$/.exec(req.get('authorization') ?? '')?.[1];
    const found = token ? await useToken(token) : undefined;
    if (!found) throw new ApiError(401, 'Missing or invalid token');
    if (scope && !found.scopes.includes(scope)) throw new ApiError(403, `Token lacks ${scope}`);
    req.agent = found;
    next();
};
