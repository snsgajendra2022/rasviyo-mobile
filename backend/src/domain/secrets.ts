import crypto from 'node:crypto';

/**
 * AES-256-GCM encrypted secret vault & cryptographic credential generator for Rasviyo Connect.
 * - Uses unique 96-bit (12-byte) IV + 128-bit GCM authentication tag per encryption.
 * - Master key is loaded exclusively from server-side environment / secret manager
 *   (RASVIYO_MASTER_ENCRYPTION_KEY or PLATFORM_SECRET_KEY) and never stored in DB.
 * - Plaintext secrets are never exposed in API responses, frontend code, mobile apps, or logs.
 */

const ALGO = 'aes-256-gcm';
const FALLBACK_DEV_KEY = 'rasviyo-local-sandbox-vault-key-rotate-in-prod';

let warnedFallback = false;

function getMasterKey(): Buffer {
  const raw = process.env.RASVIYO_MASTER_ENCRYPTION_KEY || process.env.PLATFORM_SECRET_KEY;
  if (!raw) {
    if (process.env.NODE_ENV === 'production') {
      throw new Error('RASVIYO_MASTER_ENCRYPTION_KEY must be configured in server-side secret storage in production.');
    }
    if (!warnedFallback && process.env.NODE_ENV !== 'test') {
      warnedFallback = true;
      console.warn('[vault] RASVIYO_MASTER_ENCRYPTION_KEY not set; using local sandbox key. Configure a 32+ byte secret in production.');
    }
  }
  return crypto.createHash('sha256').update(raw || FALLBACK_DEV_KEY).digest();
}

/** Generates a unique Rasviyo Connect API key identifier (128-bit random entropy). */
export function generateConnectApiKey(env: 'live' | 'test' = 'live'): string {
  return `rsv_${env}_${crypto.randomBytes(16).toString('hex')}`;
}

/** Generates a cryptographically secure 256-bit (32-byte) API secret (64 hex chars). */
export function generateConnectApiSecret256(): string {
  return crypto.randomBytes(32).toString('hex');
}

/** Generates a cryptographically secure 256-bit (32-byte) webhook signing secret. */
export function generateConnectWebhookSecret256(): string {
  return `whsec_${crypto.randomBytes(32).toString('hex')}`;
}

export function encryptSecret(plaintext: string): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12); // Unique 96-bit IV per encryption
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag(); // 128-bit GCM authentication tag
  return `enc:v1:${iv.toString('hex')}:${authTag.toString('hex')}:${encrypted.toString('hex')}`;
}

export function decryptSecret(ciphertext: string): string {
  if (!ciphertext.startsWith('enc:v1:')) {
    throw new Error('Invalid encrypted secret envelope.');
  }
  const parts = ciphertext.split(':');
  if (parts.length !== 5) {
    throw new Error('Malformed encrypted secret envelope.');
  }
  const [, , ivHex, tagHex, dataHex] = parts;
  const key = getMasterKey();
  const decipher = crypto.createDecipheriv(ALGO, key, Buffer.from(ivHex, 'hex'));
  decipher.setAuthTag(Buffer.from(tagHex, 'hex'));
  const decrypted = Buffer.concat([decipher.update(Buffer.from(dataHex, 'hex')), decipher.final()]);
  return decrypted.toString('utf8');
}

export function inspectEncryptedEnvelope(ciphertext: string): {
  algorithm: 'aes-256-gcm';
  version: string;
  ivHexLength: number;
  authTagHexLength: number;
  encryptedBytes: number;
} {
  const parts = ciphertext.split(':');
  if (parts.length !== 5 || parts[0] !== 'enc') {
    throw new Error('Not a valid encrypted secret envelope.');
  }
  return {
    algorithm: 'aes-256-gcm',
    version: parts[1],
    ivHexLength: parts[2].length,
    authTagHexLength: parts[3].length,
    encryptedBytes: parts[4].length / 2,
  };
}

export function maskSecret(plaintext: string): string {
  if (!plaintext || plaintext.length <= 4) return '••••••••';
  return `••••••••${plaintext.slice(-4)}`;
}

const SENSITIVE_KEYS = /(secret|token|password|apikey|api_key|authorization|credential|privatekey|grantcode|grant_code)/i;

/**
 * Redacts sensitive keys recursively before writing payloads to logs or error records.
 */
export function redactSecrets<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.startsWith('enc:v1:') || value.startsWith('Bearer ') || value.startsWith('whsec_')) {
      return '[REDACTED]' as unknown as T;
    }
    return value;
  }
  if (Array.isArray(value)) {
    return value.map((item) => redactSecrets(item)) as unknown as T;
  }
  if (typeof value === 'object') {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(value as Record<string, unknown>)) {
      out[k] = SENSITIVE_KEYS.test(k) ? '[REDACTED]' : redactSecrets(v);
    }
    return out as T;
  }
  return value;
}
