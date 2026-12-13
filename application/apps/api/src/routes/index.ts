import { Router } from 'express';
import { requireAuth } from '../middlewares/auth.ts';
import * as auth from '../handlers/auth.handlers.ts';
import * as app from '../handlers/app.handlers.ts';

export const router = Router();
router.post('/auth/login', auth.signIn);
router.post('/auth/logout', auth.signOut);
router.get('/auth/me', requireAuth, auth.me);
router.get('/dashboard', requireAuth, app.getDashboard);
router.get('/settings', requireAuth, app.getSettings);
router.put('/settings', requireAuth, app.putSettings);
