import pg from 'pg';
import { config } from '../config/index.ts';

export const pool = new pg.Pool({ connectionString: config.databaseUrl, max: 10 });

/** Runs fn in one transaction; rolls back on any throw. */
export async function withTransaction<T>(fn: (c: pg.PoolClient) => Promise<T>): Promise<T> {
    const client = await pool.connect();
    try {
        await client.query('BEGIN');
        const result = await fn(client);
        await client.query('COMMIT');
        return result;
    } catch (e) {
        await client.query('ROLLBACK');
        throw e;
    } finally {
        client.release();
    }
}

export async function disconnectDatabase(): Promise<void> {
    await pool.end();
}
