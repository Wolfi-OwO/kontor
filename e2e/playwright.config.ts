/** Drives the built app (npm run build -w @kontor/frontend) against a disposable database. */
import { defineConfig } from '@playwright/test';

const PORT = 18098;
const DATABASE_URL = process.env.E2E_DATABASE_URL ?? 'postgres://bos:bos_local_only@localhost:55440/bos_e2e';
// The database is wiped on every run, so refuse anything that is not clearly a test one.
if (!DATABASE_URL.endsWith('_e2e')) throw new Error('E2E_DATABASE_URL must name a database ending in _e2e');
process.env.E2E_DATABASE_URL = DATABASE_URL;

export default defineConfig({
    testDir: '.',
    workers: 1,
    forbidOnly: Boolean(process.env.CI),
    reporter: 'list',
    use: { baseURL: `http://127.0.0.1:${PORT}`, locale: 'en-GB', trace: 'retain-on-failure' },
    webServer: {
        // reset.ts must run before the server: the server answers as soon as it listens
        command: 'npx tsx ../e2e/reset.ts && npx tsx src/server.ts',
        cwd: '../application',
        url: `http://127.0.0.1:${PORT}/livez`,
        env: { DATABASE_URL, PORT: String(PORT) },
        reuseExistingServer: false,
    },
});
