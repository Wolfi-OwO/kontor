import * as feedback from '../handlers/feedback.handlers.ts';
import { config } from '../config/index.ts';
import { Router } from 'express';
import { requireAuth, optionalAuth } from '../middlewares/auth.ts';
import * as auth from '../handlers/auth.handlers.ts';
import * as app from '../handlers/app.handlers.ts';
import * as agent from '../handlers/agent.handlers.ts';

export const router = Router();
router.post('/auth/login', auth.signIn);
router.post('/auth/logout', auth.signOut);
router.post('/auth/demo', auth.demoStart);
router.post('/feedback', feedback.submit);
router.get('/feedback', requireAuth, feedback.list);
router.get('/auth/sessions', requireAuth, auth.sessions);
router.post('/auth/sessions/revoke-others', requireAuth, auth.revokeOthers);
router.get('/auth/providers', auth.providers);
router.get('/auth/oauth/:provider', auth.oauthStart);
router.get('/auth/oauth/:provider/callback', auth.oauthCallback);
router.get('/auth/me', optionalAuth, auth.me);
router.get('/auth/avatar', requireAuth, auth.avatar);
router.get('/reports', requireAuth, agent.ownerReports);
router.get('/overview', requireAuth, agent.overview);
router.post('/overview/handled', requireAuth, agent.setHandled);
router.get('/dashboard', requireAuth, app.getDashboard);
router.get('/settings', requireAuth, app.getSettings);
router.put('/settings', requireAuth, app.putSettings);
router.get('/export.json', requireAuth, app.exportData);

import * as crm from '../handlers/crm.handlers.ts';
/** Public on purpose: the footer shows it on the sign-in page too. */
router.get('/version', (_req, res) => void res.json(config.buildInfo));
router.get('/leads', requireAuth, crm.listLeads);
router.post('/leads', requireAuth, crm.createLead);
// Fixed paths first: '/leads/:id' would otherwise take 'export.csv' as an id.
router.get('/leads/export.csv', requireAuth, crm.exportLeads);
router.post('/leads/import', requireAuth, crm.importCsvLeads);
router.get('/leads/:id', requireAuth, crm.getLead);
router.patch('/leads/:id', requireAuth, crm.patchLead);
router.delete('/leads/:id', requireAuth, crm.deleteLead);
router.post('/leads/:id/move', requireAuth, crm.moveLead);
router.get('/leads/:id/timeline', requireAuth, crm.timeline);
router.get('/leads/:id/letter.pdf', requireAuth, crm.letterPdf);
router.post('/leads/:id/letter-posted', requireAuth, crm.letterPosted);
router.patch('/companies/:id', requireAuth, crm.patchCompany);
router.post('/companies/:id/contacts', requireAuth, crm.addContact);
router.get('/tasks', requireAuth, crm.listTasks);
router.post('/tasks', requireAuth, crm.createTask);
router.patch('/tasks/:id', requireAuth, crm.setTaskDone);
router.post('/tasks/:id/snooze', requireAuth, crm.snoozeTask);
router.delete('/tasks/:id', requireAuth, crm.deleteTask);
router.delete('/time-entries/:id', requireAuth, proj.removeTime);
router.post('/leads/:id/analyse', requireAuth, crm.analyseLead);

import * as fin from '../handlers/finance.handlers.ts';
router.get('/invoices', requireAuth, fin.list);
router.post('/invoices', requireAuth, fin.createDraft);
router.get('/invoices/:id', requireAuth, fin.get);
router.post('/invoices/:id/issue', requireAuth, fin.issue);
router.delete('/invoices/:id', requireAuth, fin.removeDraft);
router.post('/invoices/:id/mark-sent', requireAuth, fin.markSent);
router.post('/invoices/:id/payments', requireAuth, fin.payment);
router.post('/invoices/:id/credit-note', requireAuth, fin.creditNote);
router.get('/invoices/:id/pdf', requireAuth, fin.invoicePdf);
router.get('/payments', requireAuth, fin.payments);
router.post('/payments/:id/receipt', requireAuth, fin.receipt);
router.get('/payments/:id/receipt.pdf', requireAuth, fin.receiptPdf);
router.get('/discovery/industries', requireAuth, crm.industries);
router.post('/discovery/search', requireAuth, crm.discover);
router.post('/discovery/import', requireAuth, crm.importLeads);

import * as prop from '../handlers/proposal.handlers.ts';
router.get('/proposals', requireAuth, prop.list);
router.post('/leads/:id/proposals', requireAuth, prop.create);
router.get('/proposals/:id', requireAuth, prop.get);
router.patch('/proposals/:id', requireAuth, prop.patch);
router.delete('/proposals/:id', requireAuth, prop.remove);
router.post('/proposals/:id/approve', requireAuth, prop.approve);
router.post('/proposals/:id/decline', requireAuth, prop.decline);
router.post('/proposals/:id/accept', requireAuth, prop.accept);
router.get('/proposals/:id/pdf', requireAuth, prop.pdf);
import * as shareH from '../handlers/share.handlers.ts';
router.post('/proposals/:id/share', requireAuth, shareH.create);
router.delete('/proposals/:id/share', requireAuth, shareH.revoke);

import * as proj from '../handlers/project.handlers.ts';
router.get('/projects', requireAuth, proj.list);
router.get('/projects/:id', requireAuth, proj.get);
router.patch('/projects/:id', requireAuth, proj.patch);
router.post('/projects/:id/time', requireAuth, proj.addTime);
router.post('/projects/:id/invoice-draft', requireAuth, proj.invoice);

import * as follow from '../handlers/followup.handlers.ts';
router.get('/followups', requireAuth, follow.list);

import * as sys from '../handlers/system.handlers.ts';
router.get('/audit', requireAuth, sys.auditList);
router.get('/automations', requireAuth, sys.automations);
router.patch('/automations/:key', requireAuth, sys.automationPatch);
router.post('/automations/run', requireAuth, sys.automationRun);
router.post('/assistant/ask', requireAuth, sys.assistantAsk);

