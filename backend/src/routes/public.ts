import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { hashPassword, verifyPassword } from '../db/mysql.js';
import { isSmtpConfigured, sendOtpEmail } from '../domain/mailer.js';
import { verifyTotp } from '../domain/mfa.js';
import { effectiveRoles, fail, ok, revokedSessionTokens, signNonAdminSessionToken } from '../middleware/core.js';
import { db } from '../store/db.js';
import { hiddenOutletIds } from './ops.js';
import type { User } from '../types.js';

export const publicRouter = Router();

const MFA_CHALLENGE_TTL_MS = 5 * 60_000;
const MFA_MAX_ATTEMPTS = 5;

function sanitizeUser(u: User) {
  // Never expose password hashes or TOTP secrets. Roles are returned in their effective form.
  const { passwordHash: _ignoredHash, mfaSecret: _ignoredSecret, ...safe } = u;
  return { ...safe, roles: effectiveRoles(u.roles) };
}

function issueSession(user: User) {
  // Privileged accounts get short-lived sessions (blueprint: privileged-time access).
  const ttlMs = user.roles.includes('SUPER_ADMIN') ? 8 * 60 * 60_000 : 30 * 24 * 60 * 60_000;
  const expiresAtMs = Date.now() + ttlMs;
  const token = user.roles.includes('SUPER_ADMIN')
    ? `tok_${crypto.randomBytes(24).toString('hex')}`
    : signNonAdminSessionToken(user.id, expiresAtMs);
  const refreshToken = `ref_${crypto.randomBytes(24).toString('hex')}`;
  db.sessions.set(token, {
    token,
    refreshToken,
    userId: user.id,
    expiresAt: new Date(expiresAtMs).toISOString(),
  });
  return { accessToken: token, refreshToken, user: sanitizeUser(user) };
}

publicRouter.post('/auth/register', (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(2).max(100),
      email: z.string().email(),
      phone: z.string().min(10).max(15),
      password: z.string().min(6).max(100),
      role: z.enum(['CUSTOMER', 'PARTNER_OWNER', 'RIDER']).default('CUSTOMER'),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_REGISTRATION', 'Enter valid name, email, 10-digit phone, and password (min 6 chars).');
  }
  const emailLower = parsed.data.email.trim().toLowerCase();
  const normalizedPhone = parsed.data.phone.startsWith('+')
    ? parsed.data.phone
    : `+91${parsed.data.phone.replace(/\D/g, '').slice(-10)}`;

  for (const existing of db.users.values()) {
    if (existing.email?.toLowerCase() === emailLower) {
      return fail(req, res, 409, 'EMAIL_EXISTS', 'An account with this email already exists. Please sign in.');
    }
    if (existing.phoneE164 === normalizedPhone) {
      return fail(req, res, 409, 'PHONE_EXISTS', 'An account with this mobile number already exists. Please sign in.');
    }
  }

  const user: User = {
    id: `u_${crypto.randomBytes(5).toString('hex')}`,
    phoneE164: normalizedPhone,
    email: emailLower,
    name: parsed.data.name.trim(),
    passwordHash: hashPassword(parsed.data.password),
    roles: [parsed.data.role],
    outletIds: parsed.data.role === 'PARTNER_OWNER' ? ['r1'] : [],
    locale: 'en',
    marketingOptIn: false,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  };
  db.users.set(user.id, user);
  return ok(req, res, issueSession(user), 201);
});

const mfaEmailCodes = new Map<string, string>();

publicRouter.post('/auth/login', async (req, res) => {
  const parsed = z
    .object({
      identifier: z.string().min(3),
      password: z.string().min(1),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_LOGIN', 'Enter your email or mobile number and password.');
  }
  const ident = parsed.data.identifier.trim().toLowerCase();
  const phoneNorm = ident.startsWith('+') ? ident : `+91${ident.replace(/\D/g, '').slice(-10)}`;

  const user = Array.from(db.users.values()).find(
    (u) => u.email?.toLowerCase() === ident || u.phoneE164 === phoneNorm
  );
  if (!user || !verifyPassword(parsed.data.password, user.passwordHash)) {
    return fail(req, res, 401, 'INVALID_CREDENTIALS', 'Invalid email/phone or password.');
  }
  if (user.mfaEnabled && user.mfaSecret) {
    // Password was correct; a second factor is still required before a session is issued.
    const challengeId = `mfa_${crypto.randomBytes(12).toString('hex')}`;
    db.mfaChallenges.set(challengeId, { userId: user.id, expiresAt: Date.now() + MFA_CHALLENGE_TTL_MS, attempts: 0 });

    let emailSentTo: string | null = null;
    const useLiveEmail = process.env.NODE_ENV !== 'test' && isSmtpConfigured();
    if (useLiveEmail && user.email) {
      const emailCode = String(crypto.randomInt(100000, 1000000));
      mfaEmailCodes.set(challengeId, emailCode);
      const recipients = new Set<string>([user.email.toLowerCase()]);
      if (process.env.APP_EMAIL_SUPPORT) {
        recipients.add(process.env.APP_EMAIL_SUPPORT.toLowerCase());
      }
      try {
        await Promise.all(
          Array.from(recipients).map((to) => sendOtpEmail({ to, code: emailCode, expiresMinutes: 5 }))
        );
        emailSentTo = Array.from(recipients).map(maskEmail).join(' & ');
      } catch {
        // If SMTP fails, TOTP authenticator code still works as fallback
        mfaEmailCodes.delete(challengeId);
      }
    }

    return ok(req, res, {
      mfaRequired: true,
      challengeId,
      method: emailSentTo ? 'EMAIL_OTP_OR_TOTP' : 'TOTP',
      expiresInSeconds: MFA_CHALLENGE_TTL_MS / 1000,
      message: emailSentTo
        ? `6-digit OTP emailed to ${emailSentTo}. Enter it below (or use your authenticator app code).`
        : 'Enter the 6-digit code from your authenticator app.',
    });
  }
  return ok(req, res, issueSession(user));
});

publicRouter.post('/auth/mfa/verify', (req, res) => {
  const parsed = z
    .object({ challengeId: z.string().min(8).max(80), code: z.string().length(6) })
    .safeParse(req.body);
  if (!parsed.success) {
    return fail(req, res, 400, 'MFA_INVALID', 'Enter the 6-digit code from your authenticator app.');
  }
  const { challengeId, code } = parsed.data;
  const challenge = db.mfaChallenges.get(challengeId);
  if (!challenge || challenge.expiresAt < Date.now()) {
    db.mfaChallenges.delete(challengeId);
    return fail(req, res, 422, 'MFA_CHALLENGE_EXPIRED', 'Your sign-in step expired. Sign in again.');
  }
  challenge.attempts += 1;
  if (challenge.attempts > MFA_MAX_ATTEMPTS) {
    db.mfaChallenges.delete(challengeId);
    return fail(req, res, 429, 'RATE_LIMITED', 'Too many invalid codes. Sign in again.');
  }

  const user = db.users.get(challenge.userId);
  if (!user || !user.mfaEnabled || !user.mfaSecret) {
    db.mfaChallenges.delete(challengeId);
    return fail(req, res, 401, 'MFA_NOT_ENROLLED', 'Two-step verification is not set up for this account.');
  }

  const expectedEmailCode = mfaEmailCodes.get(challengeId);
  const matchedEmailOtp = Boolean(expectedEmailCode && expectedEmailCode === code);

  if (!matchedEmailOtp) {
    const step = verifyTotp(user.mfaSecret, code, 1);
    if (step === null) {
      return fail(req, res, 422, 'MFA_CODE_INVALID', 'Incorrect code. Check your email OTP or authenticator app and try again.');
    }
    const lastStep = db.mfaLastStep.get(user.id);
    if (lastStep !== undefined && step <= lastStep) {
      return fail(req, res, 422, 'MFA_CODE_REUSED', 'That code was already used. Wait for the next code.');
    }
    db.mfaLastStep.set(user.id, step);
  }
  mfaEmailCodes.delete(challengeId);
  db.mfaChallenges.delete(challengeId);

  if (user.roles.includes('SUPER_ADMIN')) {
    db.auditLogs.unshift({
      id: `aud_${crypto.randomBytes(5).toString('hex')}`,
      actorId: user.id,
      actorRole: 'SUPER_ADMIN',
      action: 'auth.super_admin.login',
      objectId: user.id,
      reason: 'Password + TOTP verified',
      requestId: req.requestId,
      createdAt: new Date().toISOString(),
    });
  }
  return ok(req, res, issueSession(user));
});

publicRouter.get('/config/bootstrap', (req, res) => {
  return ok(req, res, {
    appName: 'Rasviyo',
    minSupportedVersion: '1.0.0',
    maintenanceMode: false,
    supportedLocales: ['en', 'hi'],
    features: {
      diningReservations: true,
      connectedMarketplace: true,
      pickupMode: true,
      codEnabled: true,
    },
    pilotZones: Array.from(db.zones.values()).filter((z) => z.active),
  });
});

function maskEmail(email: string): string {
  const [local, domain] = email.split('@');
  if (!local || !domain) return email;
  const visible = local.slice(0, Math.min(2, local.length));
  return `${visible}••••@${domain}`;
}

publicRouter.post('/auth/otp/request', async (req, res) => {
  const parsed = z
    .object({
      email: z.string().email().optional(),
      phone: z.string().min(10).max(15).optional(),
      identifier: z.string().min(3).max(160).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_OTP_TARGET', 'Enter a valid email address or 10-digit Indian mobile number.');
  }

  const rawIdent = (parsed.data.email || parsed.data.phone || parsed.data.identifier || '').trim();
  if (!rawIdent) {
    return fail(req, res, 400, 'INVALID_OTP_TARGET', 'Provide an email address or 10-digit mobile number.');
  }

  const isEmail = rawIdent.includes('@');
  const challengeId = `otp_${crypto.randomBytes(5).toString('hex')}`;

  if (isEmail) {
    const emailCheck = z.string().email().safeParse(rawIdent);
    if (!emailCheck.success) {
      return fail(req, res, 400, 'INVALID_EMAIL', 'Enter a valid email address.');
    }
    const emailLower = rawIdent.toLowerCase();
    // Generate real random 6-digit OTP when SMTP is active; deterministic 123456 in test mode
    const useLiveEmail = process.env.NODE_ENV !== 'test' && isSmtpConfigured();
    const code = useLiveEmail ? String(crypto.randomInt(100000, 1000000)) : '123456';

    try {
      await sendOtpEmail({ to: emailLower, code, expiresMinutes: 5 });
    } catch (err) {
      return fail(req, res, 502, 'EMAIL_DELIVERY_FAILED', `Could not send OTP email: ${(err as Error).message}`, true);
    }

    db.otpChallenges.set(challengeId, {
      email: emailLower,
      code,
      expiresAt: Date.now() + 5 * 60_000,
      attempts: 0,
    });
    return ok(req, res, {
      challengeId,
      channel: 'EMAIL',
      emailMasked: maskEmail(emailLower),
      resendAfterSeconds: 30,
      ...(useLiveEmail ? {} : { sandboxHint: 'Use OTP 123456 in local sandbox/test mode.' }),
    });
  }

  // Mobile phone OTP
  const digits = rawIdent.replace(/\D/g, '');
  if (digits.length < 10) {
    return fail(req, res, 400, 'INVALID_PHONE', 'Enter a valid 10-digit Indian mobile number.');
  }
  const normalized = rawIdent.startsWith('+') ? rawIdent : `+91${digits.slice(-10)}`;
  const code = '123456';
  db.otpChallenges.set(challengeId, {
    phoneE164: normalized,
    code,
    expiresAt: Date.now() + 5 * 60_000,
    attempts: 0,
  });
  return ok(req, res, {
    challengeId,
    channel: 'SMS',
    phoneMasked: `${normalized.slice(0, 5)}••••${normalized.slice(-2)}`,
    resendAfterSeconds: 30,
    sandboxHint: 'Use OTP 123456 in local sandbox mode.',
  });
});

publicRouter.post('/auth/otp/verify', (req, res) => {
  const parsed = z
    .object({ challengeId: z.string(), code: z.string().length(6), name: z.string().optional() })
    .safeParse(req.body);
  if (!parsed.success) {
    return fail(req, res, 400, 'OTP_INVALID', 'Enter the 6-digit verification code.');
  }
  const challenge = db.otpChallenges.get(parsed.data.challengeId);
  if (!challenge || challenge.expiresAt < Date.now()) {
    return fail(req, res, 422, 'OTP_EXPIRED', 'Verification code expired. Please request a new OTP.');
  }
  challenge.attempts += 1;
  if (challenge.attempts > 5) {
    return fail(req, res, 429, 'RATE_LIMITED', 'Too many invalid attempts. Request a new OTP.');
  }
  if (challenge.code !== parsed.data.code) {
    return fail(req, res, 422, 'OTP_INVALID', 'Incorrect OTP. Please try again.');
  }

  let user = challenge.email
    ? Array.from(db.users.values()).find((u) => u.email?.toLowerCase() === challenge.email)
    : Array.from(db.users.values()).find((u) => u.phoneE164 === challenge.phoneE164);

  if (user && (user.mfaEnabled || user.roles.includes('SUPER_ADMIN'))) {
    // Privileged accounts must use password + TOTP. OTP alone is not a strong enough factor for them.
    return fail(req, res, 403, 'MFA_REQUIRED', 'This account must sign in with email/password and an authenticator code.');
  }
  if (!user) {
    const randPhone = `+9199${Math.floor(10000000 + Math.random() * 89999999)}`;
    user = {
      id: `u_${crypto.randomBytes(4).toString('hex')}`,
      phoneE164: challenge.phoneE164 ?? randPhone,
      email: challenge.email,
      name: parsed.data.name?.trim() || (challenge.email ? challenge.email.split('@')[0] : 'Rasviyo Guest'),
      roles: ['CUSTOMER'],
      outletIds: [],
      locale: 'en',
      marketingOptIn: false,
      status: 'ACTIVE',
      createdAt: new Date().toISOString(),
    };
    db.users.set(user.id, user);
  }

  const expiresAtMs = Date.now() + 30 * 24 * 60 * 60_000;
  const token = signNonAdminSessionToken(user.id, expiresAtMs);
  const refreshToken = `ref_${crypto.randomBytes(16).toString('hex')}`;
  db.sessions.set(token, {
    token,
    refreshToken,
    userId: user.id,
    expiresAt: new Date(expiresAtMs).toISOString(),
  });
  db.otpChallenges.delete(parsed.data.challengeId);

  return ok(req, res, { accessToken: token, refreshToken, user: sanitizeUser(user) });
});

publicRouter.post('/auth/logout', (req, res) => {
  const authHeader = req.header('authorization');
  if (authHeader?.startsWith('Bearer ')) {
    const token = authHeader.slice(7).trim();
    revokedSessionTokens.add(token);
    const session = db.sessions.get(token);
    if (session) session.revokedAt = new Date().toISOString();
  }
  return ok(req, res, { loggedOut: true });
});

publicRouter.get('/locations/suggestions', (req, res) => {
  const q = String(req.query.q ?? '').toLowerCase();
  const base = [
    { label: 'City Centre, Gwalior', zoneId: 'zone_gwl_central', city: 'Gwalior', lat: 26.2124, lng: 78.1772, serviceable: true },
    { label: 'Phoolbagh, Lashkar, Gwalior', zoneId: 'zone_gwl_central', city: 'Gwalior', lat: 26.2155, lng: 78.169, serviceable: true },
    { label: 'Morar Cantt, Gwalior', zoneId: 'zone_gwl_morar', city: 'Gwalior', lat: 26.228, lng: 78.215, serviceable: true },
    { label: 'Datia Town Market, Datia', zoneId: 'zone_datia_core', city: 'Datia', lat: 25.67, lng: 78.46, serviceable: true },
    { label: 'Highway Bypass Km 18 (Outside Zone)', zoneId: 'zone_out_of_service', city: 'Outer Gwalior', lat: 26.35, lng: 78.35, serviceable: false },
  ];
  const filtered = q ? base.filter((b) => b.label.toLowerCase().includes(q) || b.city.toLowerCase().includes(q)) : base;
  return ok(req, res, filtered);
});

publicRouter.post('/serviceability/check', (req, res) => {
  const parsed = z.object({ addressId: z.string().optional(), zoneId: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_REQUEST', 'Provide addressId or zoneId.');
  }
  let zoneId = parsed.data.zoneId;
  if (parsed.data.addressId) {
    const addr = db.addresses.get(parsed.data.addressId);
    zoneId = addr?.zoneId;
  }
  const zone = zoneId ? db.zones.get(zoneId) : undefined;
  const serviceable = Boolean(zone && zone.active);
  return ok(req, res, {
    serviceable,
    zoneId: zone?.id ?? null,
    zoneName: zone?.name ?? 'Unknown area',
    reason: serviceable ? null : 'We do not deliver to this location yet. Choose a Gwalior or Datia pilot zone.',
  });
});

publicRouter.get('/cuisines', (req, res) => {
  const set = new Set<string>();
  for (const o of db.outlets.values()) o.cuisines.forEach((c) => set.add(c));
  return ok(req, res, ['All', ...Array.from(set)]);
});

publicRouter.get('/home', (req, res) => {
  const zoneId = String(req.query.zoneId ?? 'zone_gwl_central');
  const zone = db.zones.get(zoneId);
  const serviceable = Boolean(zone?.active);
  const outlets = serviceable ? Array.from(db.outlets.values()) : [];

  return ok(req, res, {
    serviceable,
    zoneName: zone?.name ?? 'Outside Pilot Zone',
    collections: [
      {
        id: 'col_lunch',
        title: 'Local lunch favourites',
        titleHi: 'दोपहर के स्थानीय पसंदीदा व्यंजन',
        subtitle: 'Freshly prepared thalis & bowls from verified kitchens',
        outletIds: ['r1', 'r4'],
      },
      {
        id: 'col_veg',
        title: 'Pure Veg Kitchens',
        titleHi: 'शुद्ध शाकाहारी रसोई',
        subtitle: '100% vegetarian restaurants near you',
        outletIds: ['r2', 'r4', 'r5'],
      },
    ],
    outlets,
  });
});

publicRouter.get('/restaurants', (req, res) => {
  const cuisine = String(req.query.cuisine ?? '');
  const vegOnly = req.query.vegOnly === 'true';
  const openNow = req.query.openNow === 'true';
  const mode = String(req.query.mode ?? '');
  const sort = String(req.query.sort ?? 'rating');

  let list = Array.from(db.outlets.values()).filter((o) => !hiddenOutletIds.has(o.id));
  const liveConnected = list.filter((o) => o.id.startsWith('rcw_'));
  if (liveConnected.length > 0 && req.query.includeDemo !== 'true') {
    list = liveConnected;
  }
  if (cuisine && cuisine !== 'All') {
    list = list.filter((o) => o.cuisines.some((c) => c.toLowerCase() === cuisine.toLowerCase()));
  }
  if (vegOnly) list = list.filter((o) => o.pureVeg);
  if (openNow) list = list.filter((o) => o.isOpen);
  if (mode === 'DINE_IN') list = list.filter((o) => o.dineInEnabled);
  if (mode === 'PICKUP') list = list.filter((o) => o.fulfillmentModes.includes('PICKUP'));

  if (sort === 'eta') list.sort((a, b) => a.eta.minMinutes - b.eta.minMinutes);
  else if (sort === 'fee') list.sort((a, b) => a.deliveryFeeMinor - b.deliveryFeeMinor);
  else list.sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));

  return ok(req, res, list);
});

publicRouter.get('/restaurants/:outletId', (req, res) => {
  const outlet = db.outlets.get(req.params.outletId);
  if (!outlet) return fail(req, res, 404, 'OUTLET_NOT_FOUND', 'Restaurant not found.');
  const menu = Array.from(db.menuItems.values()).filter((m) => m.outletId === outlet.id);
  const connection = Array.from(db.connections.values()).find((c) => c.outletId === outlet.id);
  return ok(req, res, {
    ...outlet,
    menu,
    connector: connection
      ? {
          status: connection.status,
          connectorClass: connection.connectorClass,
          capabilities: connection.capabilities,
          lastSyncAt: connection.lastSyncAt,
        }
      : null,
  });
});

publicRouter.get('/restaurants/:outletId/menu', (req, res) => {
  const outlet = db.outlets.get(req.params.outletId);
  if (!outlet) return fail(req, res, 404, 'OUTLET_NOT_FOUND', 'Restaurant not found.');
  const vegOnly = req.query.vegOnly === 'true';
  const q = String(req.query.q ?? '').toLowerCase();
  let items = Array.from(db.menuItems.values()).filter((m) => m.outletId === outlet.id);
  if (vegOnly) items = items.filter((m) => m.dietLabel === 'VEG');
  if (q) items = items.filter((m) => m.name.toLowerCase().includes(q) || m.description.toLowerCase().includes(q));
  return ok(req, res, { outletId: outlet.id, menuVersion: 1, items });
});

publicRouter.get('/restaurants/:outletId/offers', (req, res) => {
  const outlet = db.outlets.get(req.params.outletId);
  if (!outlet) return fail(req, res, 404, 'OUTLET_NOT_FOUND', 'Restaurant not found.');
  const conn = Array.from(db.connections.values()).find((c) => c.outletId === outlet.id);
  return ok(req, res, [
    {
      outletId: outlet.id,
      sourceClass: outlet.sourceClass,
      sourceLabel: outlet.sourceLabel,
      fulfillmentModes: outlet.fulfillmentModes,
      capabilities: conn?.capabilities ?? ['catalog_read'],
      lastSyncedAt: outlet.lastSyncedAt,
      fresh: conn ? conn.syncLagSeconds < 300 && conn.status === 'ACTIVE' : true,
    },
  ]);
});

publicRouter.get('/search', (req, res) => {
  const q = String(req.query.q ?? '').trim().toLowerCase();
  const vegOnly = req.query.vegOnly === 'true';

  const outlets = Array.from(db.outlets.values()).filter((o) => {
    if (vegOnly && !o.pureVeg) return false;
    if (!q) return true;
    return (
      o.name.toLowerCase().includes(q) ||
      o.cuisines.some((c) => c.toLowerCase().includes(q)) ||
      (o.nameHi && o.nameHi.includes(q))
    );
  });

  const dishes = Array.from(db.menuItems.values())
    .filter((m) => {
      if (vegOnly && m.dietLabel !== 'VEG') return false;
      if (!q) return true;
      return (
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q) ||
        m.categoryName.toLowerCase().includes(q)
      );
    })
    .map((m) => ({
      ...m,
      outletName: db.outlets.get(m.outletId)?.name ?? '',
    }));

  return ok(req, res, { query: q, outlets, dishes });
});
