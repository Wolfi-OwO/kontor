import { pool } from '../src/database/connection.ts';
import { migrate } from '../src/database/migrate.ts';

/** Clean slate per file. audit_log is append-only by trigger, so it is dropped with the schema. */
export async function resetDatabase() {
    await pool.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
    await migrate();
}
