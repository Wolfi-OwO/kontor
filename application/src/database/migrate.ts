/** Applies migrations/*.sql in name order, once each, each inside its own transaction. */
import { readdir, readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { disconnectDatabase, pool, withTransaction } from './connection.ts';

const dir = fileURLToPath(new URL('../../migrations/', import.meta.url));

export async function migrate(): Promise<string[]> {
    await pool.query('CREATE TABLE IF NOT EXISTS schema_migrations (name text PRIMARY KEY, applied_at timestamptz NOT NULL DEFAULT now())');
    const done = new Set((await pool.query<{ name: string }>('SELECT name FROM schema_migrations')).rows.map((r) => r.name));
    const applied: string[] = [];
    for (const file of (await readdir(dir)).filter((f) => f.endsWith('.sql')).sort()) {
        if (done.has(file)) continue;
        const sql = await readFile(dir + file, 'utf8');
        await withTransaction(async (c) => {
            await c.query(sql);
            await c.query('INSERT INTO schema_migrations (name) VALUES ($1)', [file]);
        });
        applied.push(file);
    }
    return applied;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
    const applied = await migrate();
    console.log(applied.length ? `applied ${applied.join(', ')}` : 'database is up to date');
    await disconnectDatabase();
}
