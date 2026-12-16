/** The only file that reads process.env. A missing required variable fails at boot. */
function required(name: string, fallback?: string): string {
    const v = process.env[name] ?? fallback;
    if (!v) throw new Error(`Missing required environment variable ${name}`);
    return v;
}

export const config = {
    port: Number(process.env.PORT) || 8080,
    databaseUrl: required('DATABASE_URL', 'postgres://bos:bos_local_only@localhost:55440/bos'),
    isProduction: process.env.NODE_ENV === 'production',
    sessionDays: 14,
    /** 32 bytes, hex. Optional until an integration that stores tokens is connected. */
    encryptionKey: process.env.APP_ENCRYPTION_KEY ?? '',
    googlePlacesKey: process.env.GOOGLE_PLACES_API_KEY ?? '',
    googleClientId: process.env.GOOGLE_OAUTH_CLIENT_ID ?? '',
    googleClientSecret: process.env.GOOGLE_OAUTH_CLIENT_SECRET ?? '',
    /** Public origin the browser uses, so the OAuth redirect URI is PUBLIC_URL + /api/google/callback. */
    publicUrl: (process.env.PUBLIC_URL ?? 'http://localhost:5180').replace(/\/$/, ''),
    googleAdsDeveloperToken: process.env.GOOGLE_ADS_DEVELOPER_TOKEN ?? '',
    googleAdsApiVersion: process.env.GOOGLE_ADS_API_VERSION ?? 'v21',
    aiProvider: process.env.AI_PROVIDER ?? 'template', // template | ollama | anthropic
    ollamaUrl: process.env.OLLAMA_URL ?? 'http://localhost:11434',
    ollamaModel: process.env.OLLAMA_MODEL ?? '',
    anthropicKey: process.env.ANTHROPIC_API_KEY ?? '',
    anthropicModel: process.env.ANTHROPIC_MODEL ?? 'claude-sonnet-5-5',
} as const;
