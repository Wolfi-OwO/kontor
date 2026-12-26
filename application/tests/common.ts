/** Shared by every test domain: a clean database and the owner the tests sign in as. */
import type request from 'supertest';
import { pool } from '../src/database/connection.ts';
import { migrate } from '../src/database/migrate.ts';
import { hashPassword } from '../src/lib/password.ts';
import { createUser } from '../src/repository/auth.repository.ts';

export const OWNER = { email: 'o@example.test', password: 'correct horse battery' };

/** Clean slate per file. audit_log is append-only by trigger, so it is dropped with the schema. */
export async function resetDatabase() {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await migrate();
}

export async function createOwner() {
    return createUser(OWNER.email, await hashPassword(OWNER.password));
}

/** Signs the agent in and returns the CSRF token its writes need. */
export async function signIn(agent: ReturnType<typeof request.agent>): Promise<string> {
    return (await agent.post('/api/auth/login').send(OWNER)).body.csrf;
}
