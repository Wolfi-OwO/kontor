/** Empties the e2e database, migrates it and creates the owner the tests sign in as. */
import { pool } from '../application/src/database/connection.ts';
import { migrate } from '../application/src/database/migrate.ts';
import { hashPassword } from '../application/src/lib/password.ts';
import { createUser } from '../application/src/repository/auth.repository.ts';
import { OWNER } from './owner.ts';

await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
await migrate();
await createUser(OWNER.email, await hashPassword(OWNER.password));
await pool.end();
