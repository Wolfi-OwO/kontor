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
} as const;
