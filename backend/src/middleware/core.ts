import crypto from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';
import { db } from '../store/db.js';
import type { User, UserRole } from '../types.js';

declare global {
  namespace Express {
    interface Request {
      requestId: string;
      user?: User;
    }
  }
}

export function correlationMiddleware(req: Request, res: Response, next: NextFunction) {
  const incoming = req.header('x-request-id');
  const requestId = incoming && incoming.length <= 64 ? incoming : `req_${crypto.randomBytes(6).toString('hex')}`;
  req.requestId = requestId;
  res.setHeader('x-request-id', requestId);
  next();
}

export function ok<T>(req: Request, res: Response, data: T, status = 200, extraMeta?: Record<string, unknown>) {
  return res.status(status).json({
    data,
    meta: {
      requestId: req.requestId,
      ...extraMeta,
    },
  });
}

export function fail(
  req: Request,
  res: Response,
  status: number,
  code: string,
  message: string,
  retryable = false,
  details?: Record<string, unknown>
) {
  return res.status(status).json({
    error: {
      code,
      message,
      details,
      requestId: req.requestId,
      retryable,
    },
  });
}

/**
 * SUPER_ADMIN is a superset role: it implicitly holds every operations/finance permission.
 * Expansion happens per request (copy), so the stored user record is never mutated.
 */
const SUPER_ADMIN_IMPLIED_ROLES: UserRole[] = ['OPS_ADMIN', 'DISPATCH', 'SUPPORT', 'FINANCE'];

export function effectiveRoles(roles: UserRole[]): UserRole[] {
  if (!roles.includes('SUPER_ADMIN')) return roles;
  return Array.from(new Set<UserRole>([...roles, ...SUPER_ADMIN_IMPLIED_ROLES]));
}

export function withEffectiveRoles(user: User): User {
  return { ...user, roles: effectiveRoles(user.roles) };
}

// The x-demo-user-id header is a local-sandbox convenience only. It is disabled in production
// and can never impersonate a SUPER_ADMIN.
const DEMO_HEADER_ENABLED = process.env.NODE_ENV !== 'production';

const SESSION_SIGNING_KEY = process.env.RASVIYO_SESSION_SECRET || process.env.RASVIYO_MASTER_ENCRYPTION_KEY || 'rasviyo-dev-session-hmac-key-2026';

export function signNonAdminSessionToken(userId: string, expiresAtMs: number): string {
  const payload = Buffer.from(JSON.stringify({ u: userId, e: expiresAtMs, n: crypto.randomBytes(8).toString('hex') })).toString('base64url');
  const sig = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
  return `tok_v2.${payload}.${sig}`;
}

export function verifySignedNonAdminToken(token: string): { userId: string; expiresAtMs: number } | null {
  if (!token.startsWith('tok_v2.')) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  const [, payload, sig] = parts;
  const expected = crypto.createHmac('sha256', SESSION_SIGNING_KEY).update(payload).digest('base64url');
  try {
    const a = Buffer.from(sig);
    const b = Buffer.from(expected);
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return null;
    const parsed = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8')) as { u?: string; e?: number };
    if (!parsed.u || !parsed.e || parsed.e <= Date.now()) return null;
    return { userId: parsed.u, expiresAtMs: parsed.e };
  } catch {
    return null;
  }
}

export const revokedSessionTokens = new Set<string>();

export function attachOptionalAuth(req: Request, _res: Response, next: NextFunction) {
  const authHeader = req.header('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    if (!revokedSessionTokens.has(token)) {
      const session = db.sessions.get(token);
      if (session && !session.revokedAt && new Date(session.expiresAt).getTime() > Date.now()) {
        const user = db.users.get(session.userId);
        if (user) req.user = withEffectiveRoles(user);
      } else if (!session) {
        // Recover valid non-SUPER_ADMIN signed session seamlessly across dev server restarts
        const verified = verifySignedNonAdminToken(token);
        if (verified) {
          const user = db.users.get(verified.userId);
          if (user && !user.roles.includes('SUPER_ADMIN')) {
            req.user = withEffectiveRoles(user);
          }
        }
      }
    }
  }
  if (!req.user && DEMO_HEADER_ENABLED) {
    const demoUserId = req.header('x-demo-user-id') ?? 'u_cust_1';
    const fallback = db.users.get(demoUserId);
    if (fallback && !fallback.roles.includes('SUPER_ADMIN')) req.user = withEffectiveRoles(fallback);
  }
  next();
}

export function requireAuth(roles?: UserRole[]) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) {
      return fail(req, res, 401, 'SESSION_EXPIRED', 'Please sign in to continue.');
    }
    if (roles && roles.length > 0 && !roles.some((r) => req.user!.roles.includes(r))) {
      return fail(req, res, 403, 'ACCESS_DENIED', 'You do not have permission for this action.');
    }
    return next();
  };
}

export function checkIdempotency(req: Request, res: Response, endpoint: string): {
  handled: boolean;
  save?: (statusCode: number, body: unknown) => void;
} {
  const key = req.header('idempotency-key');
  if (!key) return { handled: false };

  const actorId = req.user?.id ?? 'anonymous';
  const lookupKey = `${actorId}:${endpoint}:${key}`;
  const requestHash = crypto.createHash('sha256').update(JSON.stringify(req.body ?? {})).digest('hex');
  const existing = db.idempotencyKeys.get(lookupKey);

  if (existing) {
    if (existing.requestHash !== requestHash) {
      fail(
        req,
        res,
        409,
        'IDEMPOTENCY_CONFLICT',
        'Idempotency-Key was already used with a different request payload.'
      );
      return { handled: true };
    }
    res.status(existing.statusCode).json(existing.responseBody);
    return { handled: true };
  }

  return {
    handled: false,
    save: (statusCode: number, body: unknown) => {
      db.idempotencyKeys.set(lookupKey, {
        actorId,
        endpoint,
        key,
        requestHash,
        statusCode,
        responseBody: body,
        createdAt: new Date().toISOString(),
      });
    },
  };
}

export function recordAudit(
  req: Request,
  action: string,
  objectId: string,
  reason?: string
) {
  db.auditLogs.unshift({
    id: `aud_${crypto.randomBytes(5).toString('hex')}`,
    actorId: req.user?.id ?? 'system',
    actorRole: req.user?.roles[0] ?? 'OPS_ADMIN',
    action,
    objectId,
    reason,
    requestId: req.requestId,
    createdAt: new Date().toISOString(),
  });
}
