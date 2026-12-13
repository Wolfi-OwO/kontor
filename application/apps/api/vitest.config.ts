import { defineConfig } from 'vitest/config';

export default defineConfig({
    test: {
        env: { DATABASE_URL: process.env.TEST_DATABASE_URL ?? 'postgres://bos:bos_local_only@localhost:55440/bos_test' },
        fileParallelism: false, // tests share one database
        testTimeout: 20000,
    },
});
