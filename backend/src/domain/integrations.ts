import crypto from 'node:crypto';
import { db } from '../store/db.js';

const BLOCKED_HOSTS = ['localhost', '127.0.0.1', '0.0.0.0', '169.254.169.254', '[::1]'];

/**
 * SSRF guard for Integration Hub endpoints (Blueprint 09, Test T63).
 * Only HTTPS public non-private hosts are permitted.
 */
export function validateConnectorEndpoint(rawUrl: string): { ok: true; host: string } | { ok: false; message: string } {
  try {
    const parsed = new URL(rawUrl);
    if (parsed.protocol !== 'https:') {
      return { ok: false, message: 'Connector endpoint must use HTTPS.' };
    }
    const host = parsed.hostname.toLowerCase();
    if (
      BLOCKED_HOSTS.includes(host) ||
      host.startsWith('10.') ||
      host.startsWith('192.168.') ||
      /^172\.(1[6-9]|2\d|3[0-1])\./.test(host) ||
      host.endsWith('.local') ||
      host.endsWith('.internal')
    ) {
      return { ok: false, message: 'Connector endpoint targets a forbidden internal or private network host.' };
    }
    return { ok: true, host };
  } catch {
    return { ok: false, message: 'Invalid connector URL format.' };
  }
}

export function verifyWebhookSignature(rawBody: string, signatureHeader: string | undefined, secret: string): boolean {
  if (!signatureHeader) return false;
  const expected = crypto.createHmac('sha256', secret).update(rawBody).digest('hex');
  try {
    return crypto.timingSafeEqual(Buffer.from(signatureHeader), Buffer.from(expected));
  } catch {
    return false;
  }
}

export function getOutletConnection(outletId: string) {
  return Array.from(db.connections.values()).find((c) => c.outletId === outletId);
}
