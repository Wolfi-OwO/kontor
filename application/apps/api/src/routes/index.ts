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

import * as crm from '../handlers/crm.handlers.ts';
router.get('/leads', requireAuth, crm.listLeads);
router.post('/leads', requireAuth, crm.createLead);
router.get('/leads/:id', requireAuth, crm.getLead);
router.patch('/leads/:id', requireAuth, crm.patchLead);
router.post('/leads/:id/move', requireAuth, crm.moveLead);
router.patch('/companies/:id', requireAuth, crm.patchCompany);
router.post('/companies/:id/contacts', requireAuth, crm.addContact);
router.get('/tasks', requireAuth, crm.listTasks);
router.post('/tasks', requireAuth, crm.createTask);
router.patch('/tasks/:id', requireAuth, crm.setTaskDone);
router.post('/leads/:id/analyse', requireAuth, crm.analyseLead);
