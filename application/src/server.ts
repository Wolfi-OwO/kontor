import express, { type NextFunction, type Request, type Response } from 'express';
import helmet from 'helmet';
import cookieParser from 'cookie-parser';
import { rateLimit } from 'express-rate-limit';
import http from 'node:http';
import { fileURLToPath } from 'node:url';
import { ZodError } from 'zod';
import { config } from './config/index.ts';
import { disconnectDatabase, pool } from './database/connection.ts';
import { router } from './routes/index.ts';
import { agentRouter } from './routes/agent.ts';
import { ApiError } from './lib/types.ts';
import { existsSync } from 'node:fs';
import path from 'node:path';

export const app = express();
app.disable('x-powered-by');
// In production the app sits behind Caddy: without this every visitor has the proxy's address, so the login
// limit (10 per 15 minutes) would be one shared bucket that anyone could use up to lock the owner out.
if (config.isProduction) app.set('trust proxy', 1);
app.use(helmet());
app.use(express.json({ limit: '256kb' }));
app.use(cookieParser());

app.get('/livez', (_req, res) => void res.json({ ok: true }));
app.get('/readyz', async (_req, res) => {
    try {
        await pool.query('SELECT 1');
        res.json({ ok: true });
    } catch {
        res.status(503).json({ ok: false });
    }
});

// A ceiling per address over everything that does work, far above what one person clicks; the stricter limits below still apply.
app.use(rateLimit({ windowMs: 60_000, limit: config.isProduction ? 600 : 6000, standardHeaders: true, legacyHeaders: false, skip: (r) => r.path === '/livez' || r.path === '/readyz' }));
// Answers carry business data: neither a browser cache nor a proxy may keep them.
app.use('/api', (_req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });
// Brute-force guard on sign-in.
app.use('/api/auth/login', rateLimit({ windowMs: 15 * 60_000, limit: 10, standardHeaders: true, legacyHeaders: false }));
// Anonymous endpoint: the limiter keeps the address in memory only, nothing is written to the database.
app.use('/api/feedback', rateLimit({ windowMs: 60 * 60_000, limit: 8, skip: (r) => r.method !== 'POST', standardHeaders: true, legacyHeaders: false }));
app.use('/api/auth/demo', rateLimit({ windowMs: 15 * 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }));
app.use('/api/auth/oauth', rateLimit({ windowMs: 15 * 60_000, limit: 40, standardHeaders: true, legacyHeaders: false }));
// Customer-facing proposal link. Anonymous, so it is throttled per address (kept in memory only) before any database work.
import { publicView } from './handlers/share.handlers.ts';
app.get('/p/:file', rateLimit({ windowMs: 60_000, limit: 60, standardHeaders: true, legacyHeaders: false }), (req, res, next) => void publicView(req, res).catch(next));
// Scheduled runs call a handful of times an hour; anything near this limit is guessing or a loop.
app.use('/api/agent', rateLimit({ windowMs: 15 * 60_000, limit: config.isProduction ? 300 : 3000, standardHeaders: true, legacyHeaders: false }), agentRouter);
app.use('/api', router);

// In the container the built frontend sits next to the API; in development Vite serves it and proxies /api.
const webRoot = fileURLToPath(new URL('../client/dist', import.meta.url));
if (existsSync(webRoot)) {
    const hashed = path.join(webRoot, 'assets') + path.sep;
    // Vite puts a content hash into every name under assets/, so a browser never has to ask again.
    app.use(express.static(webRoot, {
        index: false,
        maxAge: '1h',
        setHeaders: (res, file) => { if (file.startsWith(hashed)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable'); },
    }));
    // Only the landing page ("/") may be indexed. Every other route is the app, the demo or a login step, so it carries noindex as a header
    // (the shell HTML is the same file for all of them, which is why this cannot live in a meta tag).
    app.get(/^\/(?!api\/).*/, (req, res) => {
        if (req.path !== '/') res.set('X-Robots-Tag', 'noindex');
        res.sendFile(path.join(webRoot, 'index.html'));
    });
}

app.use((err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    if (err instanceof ZodError) return void res.status(400).json({ error: 'Invalid input', issues: err.issues });
    if (err instanceof ApiError) return void res.status(err.status).json({ error: err.message });
    // Postgres refuses a NUL byte in text (22021) and in jsonb (22P05): the input was wrong, not the server.
    if (['22021', '22P05'].includes((err as { code?: string }).code ?? '')) return void res.status(400).json({ error: 'Invalid input' });
    // Database trigger refusals (immutable invoices etc.) are the caller's mistake, not a crash.
    if ((err as { code?: string }).code === 'P0001') return void res.status(409).json({ error: (err as Error).message });
    // body-parser rejects an oversized or malformed body with an http-errors object. Pen test 2026-12-23:
    // both answered 500 and filled the error log with a client's mistake.
    const parserStatus = (err as { status?: unknown } | null)?.status;
    if (typeof parserStatus === 'number' && parserStatus >= 400 && parserStatus < 500) {
        return void res
            .status(parserStatus === 413 ? 413 : 400)
            .json({ error: parserStatus === 413 ? 'Request body too large' : 'Request body could not be read' });
    }
    console.error(err);
    res.status(500).json({ error: 'Internal error' });
});

import { run as automationRun } from './services/automation.service.ts';

const isMainModule = process.argv[1] === fileURLToPath(import.meta.url);
if (isMainModule) {
    const server = http.createServer(app).listen(config.port, () => console.log(`api listening on ${config.port}`));
    // Hourly pass of the owner's enabled automation rules; they only create internal tasks.
    const timer = setInterval(() => void automationRun('system').catch((e) => console.error('automation run failed', e)), 60 * 60 * 1000);
    timer.unref();
    const stop = () => server.close(() => void disconnectDatabase());
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
}
