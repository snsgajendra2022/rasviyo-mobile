import crypto from 'node:crypto';

/**
 * AES-256-GCM encrypted secret vault for platform integration credentials.
 * Plaintext secrets are encrypted at rest and never exposed in API responses,
 * frontend code, mobile apps, or logs.
 */

const ALGO = 'aes-256-gcm';
const FALLBACK_DEV_KEY = 'khana-khajana-local-sandbox-vault-key-rotate-in-prod';

let warnedFallback = false;

function getMasterKey(): Buffer {
  const raw = process.env.PLATFORM_SECRET_KEY;
  if (!raw && !warnedFallback && process.env.NODE_ENV !== 'test') {
    warnedFallback = true;
    console.warn('[vault] PLATFORM_SECRET_KEY not set; using local sandbox key. Set a 32+ byte secret in production.');
  }
  return crypto.createHash('sha256').update(raw || FALLBACK_DEV_KEY).digest();
}

export function encryptSecret(plaintext: string): string {
  const key = getMasterKey();
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv(ALGO, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();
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

export function maskSecret(plaintext: string): string {
  if (!plaintext) return '••••••••';
  if (plaintext.length <= 4) return '••••••••';
  return `••••••••${plaintext.slice(-4)}`;
}

const SENSITIVE_KEYS = /(secret|token|password|apikey|api_key|authorization|credential|privatekey)/i;

/**
 * Redacts sensitive keys recursively before writing payloads to logs or error records.
 */
export function redactSecrets<T>(value: T): T {
  if (value === null || value === undefined) return value;
  if (typeof value === 'string') {
    if (value.startsWith('enc:v1:') || value.startsWith('Bearer ')) return '[REDACTED]' as unknown as T;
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
