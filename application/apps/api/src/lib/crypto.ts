import { createCipheriv, createDecipheriv, randomBytes } from 'node:crypto';
import { config } from '../config/index.ts';
import { ApiError } from './types.ts';

function key(): Buffer {
    if (!/^[0-9a-f]{64}$/i.test(config.encryptionKey)) throw new ApiError(503, 'APP_ENCRYPTION_KEY is not set (64 hex characters: openssl rand -hex 32)');
    return Buffer.from(config.encryptionKey, 'hex');
}

/** AES-256-GCM, layout iv(12) | tag(16) | ciphertext. A tampered blob fails to decrypt instead of returning garbage. */
export function encrypt(plain: string): Buffer {
    const iv = randomBytes(12);
    const c = createCipheriv('aes-256-gcm', key(), iv);
    const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
    return Buffer.concat([iv, c.getAuthTag(), body]);
}

export function decrypt(blob: Buffer): string {
    const d = createDecipheriv('aes-256-gcm', key(), blob.subarray(0, 12));
    d.setAuthTag(blob.subarray(12, 28));
    return Buffer.concat([d.update(blob.subarray(28)), d.final()]).toString('utf8');
}
