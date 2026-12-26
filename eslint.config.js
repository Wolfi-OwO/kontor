// Errors only for things that are bugs. Style is not linted: there is no formatter in this repo, and reformatting
// every file to introduce one would bury the real history.
import js from '@eslint/js';
import tseslint from 'typescript-eslint';
import reactHooks from 'eslint-plugin-react-hooks';
import globals from 'globals';

export default tseslint.config(
    { ignores: ['**/dist/**', '**/node_modules/**', '**/*.mjs', 'application/client/public/**'] },
    js.configs.recommended,
    ...tseslint.configs.recommended,
    {
        files: ['application/client/**/*.{ts,tsx}'],
        plugins: { 'react-hooks': reactHooks },
        languageOptions: { globals: globals.browser },
        rules: { 'react-hooks/rules-of-hooks': 'error', 'react-hooks/exhaustive-deps': 'warn' },
    },
    {
        files: ['application/{src,tests,scripts}/**/*.ts', 'application/*.ts', 'packages/**/*.ts', 'e2e/**/*.ts'],
        languageOptions: { globals: globals.node },
    },
    {
        rules: {
            '@typescript-eslint/no-unused-vars': ['error', { argsIgnorePattern: '^_', varsIgnorePattern: '^_' }],
            '@typescript-eslint/no-explicit-any': 'warn',
        },
    },
);
