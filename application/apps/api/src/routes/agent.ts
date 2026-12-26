import { Router } from 'express';
import { requireScope } from '../middlewares/service-token.ts';
import * as agent from '../handlers/agent.handlers.ts';

/** Machine access for scheduled runs and the laptop. Session cookies are not accepted here. */
export const agentRouter = Router();
agentRouter.get('/state', requireScope(), agent.state);
agentRouter.get('/leads', requireScope('leads:read'), agent.leads);
agentRouter.get('/followups', requireScope('leads:read'), agent.followUps);
agentRouter.get('/github', requireScope('reports:write'), agent.github);
agentRouter.post('/leads', requireScope('leads:write'), agent.addLead);
agentRouter.post('/tasks', requireScope('tasks:write'), agent.addTask);
// Which report kinds a token may write is decided in the service, from the body.
agentRouter.post('/reports', requireScope(), agent.addReport);
agentRouter.get('/reports', requireScope('reports:read'), agent.reports);
