import { afterAll, describe, expect, it } from 'vitest';
import request from 'supertest';
import { disconnectDatabase } from '../../src/database/connection.ts';
import { app } from '../../src/server.ts';

afterAll(disconnectDatabase);

// Found by the staging pen test: both of these answered 500 and logged a stack trace for a client's mistake.
describe('request body errors', () => {
    it('answers malformed JSON with 400', async () => {
        const res = await request(app).post('/api/leads').set('content-type', 'application/json').send('{"a":');
        expect(res.status).toBe(400);
    });

    it('answers an oversized JSON body with 413', async () => {
        const res = await request(app).post('/api/leads').set('content-type', 'application/json').send(JSON.stringify({ x: 'y'.repeat(300_000) }));
        expect(res.status).toBe(413);
    });
});
