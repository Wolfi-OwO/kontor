import { readFileSync } from 'node:fs';

/** The only file that reads process.env. A missing required variable fails at boot. */
function required(name: string, fallback?: string): string {
    const v = process.env[name] ?? fallback;
    if (!v) throw new Error(`Missing required environment variable ${name}`);
    return v;
}

const pkg = JSON.parse(readFileSync(new URL('../../package.json', import.meta.url), 'utf8')) as { version: string };

export const config = {
    buildInfo: { name: 'kontor', version: process.env.BUILD_VERSION ? `v${process.env.BUILD_VERSION.replace(/^v/, '')}` : `v${pkg.version}`, revision: process.env.BUILD_REVISION || 'dev', buildDate: process.env.BUILD_DATE || undefined, repositoryUrl: 'https://github.com/Wolfi-OwO/kontor', ...(process.env.DEMO_MODE === '1' ? { demo: true } : {}) },
    port: Number(process.env.PORT) || 8080,
    databaseUrl: required('DATABASE_URL', 'postgres://bos:bos_local_only@localhost:55440/bos'),
    /** A demo instance runs on its own database with fictional data: one-click read-only sign-in, no password or provider sign-in. */
    demoMode: process.env.DEMO_MODE === '1',
    isProduction: process.env.NODE_ENV === 'production',
    sessionDays: 14,
    /** 32 bytes, hex. Optional until an integration that stores tokens is connected. */
    encryptionKey: process.env.APP_ENCRYPTION_KEY ?? '',
    /** Fine-grained, read-only token for the briefings' GitHub section. Empty: that section is skipped. */
    githubReadToken: process.env.GITHUB_READ_TOKEN ?? '',
    /** Repository names the owner does not want to hear about. An env value: this repository is public and they are not. */
    githubIgnoredRepos: (process.env.GITHUB_IGNORED_REPOS ?? '').split(',').map((r) => r.trim().toLowerCase()).filter(Boolean),
    googlePlacesKey: process.env.GOOGLE_PLACES_API_KEY ?? '',
    aiProvider: process.env.AI_PROVIDER ?? 'template', // template | ollama | anthropic
    ollamaUrl: process.env.OLLAMA_URL ?? 'http://localhost:11434',
    ollamaModel: process.env.OLLAMA_MODEL ?? '',
    anthropicKey: process.env.ANTHROPIC_API_KEY ?? '',
    /** Public origin of this app, used to build the OAuth redirect address (no trailing slash). */
    // Where /demo sends visitors when this instance is the real one. Empty until a demo instance exists.
    demoUrl: (process.env.DEMO_URL ?? '').replace(/\/$/, ''),
    publicUrl: (process.env.PUBLIC_URL ?? 'http://localhost:5180').replace(/\/$/, ''),
    /** Verified e-mail addresses that may bind a provider account to the owner on first sign-in. */
    oauthAllowedEmails: (process.env.OAUTH_ALLOWED_EMAILS ?? '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean),
    oauth: {
        google: { id: process.env.OAUTH_GOOGLE_CLIENT_ID ?? '', secret: process.env.OAUTH_GOOGLE_CLIENT_SECRET ?? '' },
        microsoft: { id: process.env.OAUTH_MICROSOFT_CLIENT_ID ?? '', secret: process.env.OAUTH_MICROSOFT_CLIENT_SECRET ?? '' },
        github: { id: process.env.OAUTH_GITHUB_CLIENT_ID ?? '', secret: process.env.OAUTH_GITHUB_CLIENT_SECRET ?? '' },
    },
    anthropicModel: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',
} as const;
