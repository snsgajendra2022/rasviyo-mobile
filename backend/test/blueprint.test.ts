import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { totpCodeForCounter, verifyTotp } from '../src/domain/mfa.js';
import { db, SUPER_ADMIN_ID } from '../src/store/db.js';

let server: http.Server;
let baseUrl = '';

async function req(
  method: string,
  path: string,
  options?: { body?: unknown; headers?: Record<string, string>; userId?: string }
) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    'x-demo-user-id': options?.userId ?? 'u_cust_1',
    ...(options?.headers ?? {}),
  };
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const json = (await res.json()) as any;
  return { status: res.status, body: json };
}

before(async () => {
  const app = createApp();
  server = app.listen(0);
  const addr = server.address();
  if (!addr || typeof addr === 'string') throw new Error('Failed to bind test port');
  baseUrl = `http://127.0.0.1:${addr.port}`;
});

after(() => {
  server.close();
});

beforeEach(() => {
  db.reset();
});

describe('Khana Khajana Blueprint v1.1 API Verification', () => {
  it('T03/T06/T07: enforces serviceability, modifier min/max rules, and single-outlet cart conflict', async () => {
    // Out-of-zone address check
    const svc = await req('POST', '/api/v1/serviceability/check', { body: { addressId: 'addr_out' } });
    assert.equal(svc.status, 200);
    assert.equal(svc.body.data.serviceable, false);

    // Missing required modifier group (T06)
    const badMod = await req('POST', '/api/v1/cart/items', {
      body: { itemId: 'm1', quantity: 1, variantId: 'v1_reg', modifierOptionIds: [] },
    });
    assert.equal(badMod.status, 422);
    assert.equal(badMod.body.error.code, 'REQUIRED_MODIFIER_MISSING');

    // Valid add to cart from outlet r1
    const goodAdd = await req('POST', '/api/v1/cart/items', {
      body: { itemId: 'm1', quantity: 1, variantId: 'v1_reg', modifierOptionIds: ['mo_roti'] },
    });
    assert.equal(goodAdd.status, 201);
    assert.equal(goodAdd.body.data.outletId, 'r1');

    // Switching restaurant without replaceExisting triggers 409 CART_OUTLET_CONFLICT (T07)
    const conflict = await req('POST', '/api/v1/cart/items', {
      body: { itemId: 'm4', quantity: 1, modifierOptionIds: [] },
    });
    assert.equal(conflict.status, 409);
    assert.equal(conflict.body.error.code, 'CART_OUTLET_CONFLICT');
  });

  it('T12/T13/T14/T15/T21–T31/T40: full end-to-end order, idempotency, signed webhook, partner, rider OTP, balanced ledger & refund limit', async () => {
    // 1. Add item + apply coupon + quote
    await req('POST', '/api/v1/cart/items', {
      body: { itemId: 'm1', quantity: 1, variantId: 'v1_reg', modifierOptionIds: ['mo_naan'] },
    });
    const couponRes = await req('POST', '/api/v1/cart/coupon', { body: { code: 'KKWELCOME' } });
    assert.equal(couponRes.status, 200);

    const quoteRes = await req('POST', '/api/v1/checkout/quotes', {
      body: { addressId: 'addr_1', fulfillmentMode: 'DELIVERY', paymentMethod: 'UPI' },
    });
    assert.equal(quoteRes.status, 201);
    const quote = quoteRes.body.data;
    assert.ok(quote.totalMinor > 0);

    // 2. Create order in PAYMENT_PENDING with Idempotency-Key (T12)
    const idemKey = 'idem-order-test-1';
    const orderRes1 = await req('POST', '/api/v1/orders', {
      headers: { 'idempotency-key': idemKey },
      body: { quoteId: quote.quoteId, paymentMethod: 'UPI', simulatePaymentPending: true },
    });
    assert.equal(orderRes1.status, 201);
    const order = orderRes1.body.data;
    assert.equal(order.orderState, 'PAYMENT_PENDING');

    // Replay same key & payload returns identical order
    const orderRes2 = await req('POST', '/api/v1/orders', {
      headers: { 'idempotency-key': idemKey },
      body: { quoteId: quote.quoteId, paymentMethod: 'UPI', simulatePaymentPending: true },
    });
    assert.equal(orderRes2.status, 201);
    assert.equal(orderRes2.body.data.id, order.id);

    // Same key with different payload returns 409 IDEMPOTENCY_CONFLICT (T13)
    const orderRes3 = await req('POST', '/api/v1/orders', {
      headers: { 'idempotency-key': idemKey },
      body: { quoteId: quote.quoteId, paymentMethod: 'COD' },
    });
    assert.equal(orderRes3.status, 409);
    assert.equal(orderRes3.body.error.code, 'IDEMPOTENCY_CONFLICT');

    // 3. Forged payment webhook rejected (T14)
    const webhookPayload = {
      eventId: 'evt_pay_1',
      orderId: order.id,
      eventType: 'payment.captured',
      amountMinor: order.totalMinor,
    };
    const forged = await req('POST', '/api/v1/webhooks/payments/razorpay', {
      headers: { 'x-webhook-signature': 'forged_sig' },
      body: webhookPayload,
    });
    assert.equal(forged.status, 401);

    // Valid signed webhook transitions order to SUBMITTED and posts balanced ledger journal (T15)
    const sig = crypto
      .createHmac('sha256', 'kk_sandbox_payment_secret')
      .update(JSON.stringify(webhookPayload))
      .digest('hex');
    const wh1 = await req('POST', '/api/v1/webhooks/payments/razorpay', {
      headers: { 'x-webhook-signature': sig },
      body: webhookPayload,
    });
    assert.equal(wh1.status, 200);
    assert.equal(wh1.body.data.paymentState, 'CAPTURED');

    // Duplicate webhook is deduplicated
    const wh2 = await req('POST', '/api/v1/webhooks/payments/razorpay', {
      headers: { 'x-webhook-signature': sig },
      body: webhookPayload,
    });
    assert.equal(wh2.body.data.deduplicated, true);
    assert.equal(db.ledgerJournals.length, 1);

    // Verify ledger journal is balanced
    const j = db.ledgerJournals[0];
    const sumDr = j.entries.reduce((s, e) => s + e.debitMinor, 0);
    const sumCr = j.entries.reduce((s, e) => s + e.creditMinor, 0);
    assert.equal(sumDr, sumCr);

    // 4. Partner accepts -> prepares -> marks ready; out-of-sequence transition rejected (T23)
    const badReady = await req('POST', `/api/v1/partner/orders/${order.id}/ready`, { userId: 'u_partner_1' });
    assert.equal(badReady.status, 409);

    const acc = await req('POST', `/api/v1/partner/orders/${order.id}/accept`, { userId: 'u_partner_1', body: {} });
    assert.equal(acc.status, 200);
    assert.equal(acc.body.data.orderState, 'ACCEPTED');

    const prep = await req('POST', `/api/v1/partner/orders/${order.id}/start-preparation`, { userId: 'u_partner_1' });
    assert.equal(prep.body.data.orderState, 'PREPARING');

    const ready = await req('POST', `/api/v1/partner/orders/${order.id}/ready`, { userId: 'u_partner_1' });
    assert.equal(ready.body.data.orderState, 'READY_FOR_PICKUP');

    // 5. Rider claims offer -> verifies pickup -> invalid OTP rejected (T30) -> valid OTP completes delivery
    const offersRes = await req('GET', '/api/v1/rider/offers', { userId: 'u_rider_1' });
    assert.equal(offersRes.body.data.length, 1);
    const offerId = offersRes.body.data[0].id;

    const acceptOffer = await req('POST', `/api/v1/rider/offers/${offerId}/accept`, { userId: 'u_rider_1' });
    assert.equal(acceptOffer.status, 200);

    const pickup = await req('POST', `/api/v1/rider/jobs/${order.id}/verify-pickup`, {
      userId: 'u_rider_1',
      body: { pickupCode: order.pickupCode },
    });
    assert.equal(pickup.status, 200);
    assert.equal(pickup.body.data.orderState, 'PICKED_UP');

    const badOtp = await req('POST', `/api/v1/rider/jobs/${order.id}/complete`, {
      userId: 'u_rider_1',
      body: { otp: '000000', cashCollectedMinor: 0 },
    });
    assert.equal(badOtp.status, 422);
    assert.equal(badOtp.body.error.code, 'OTP_INVALID');

    const goodOtp = await req('POST', `/api/v1/rider/jobs/${order.id}/complete`, {
      userId: 'u_rider_1',
      body: { otp: order.deliveryOtp, cashCollectedMinor: 0 },
    });
    assert.equal(goodOtp.status, 200);
    assert.equal(goodOtp.body.data.order.orderState, 'DELIVERED');

    // 6. Refund greater than captured amount rejected (T40)
    const badRefund = await req('POST', `/api/v1/ops/orders/${order.id}/refund-requests`, {
      userId: 'u_ops_1',
      body: { amountMinor: order.totalMinor + 100, reason: 'Over-refund test' },
    });
    assert.equal(badRefund.status, 422);
    assert.equal(badRefund.body.error.code, 'REFUND_LIMIT_EXCEEDED');
  });

  it('T63/T72/T74: Integration Hub SSRF rejection & table reservation capacity + walk-in safety', async () => {
    // SSRF rejection (T63)
    const ssrf = await req('POST', '/api/v1/partner/integrations/connections', {
      userId: 'u_partner_1',
      body: {
        outletId: 'r1',
        providerKey: 'custom',
        providerName: 'Internal Attack',
        connectorClass: 'INDEPENDENT_WEBSITE',
        endpointUrl: 'https://127.0.0.1/admin',
      },
    });
    assert.equal(ssrf.status, 422);
    assert.equal(ssrf.body.error.code, 'FORBIDDEN_ENDPOINT');

    // Table reservation capacity + walk-in competition (T72, T74)
    // Outlet r3 has 16 seats total
    const date = '2026-12-25';
    const slotLabel = '08:00 PM';

    const book1 = await req('POST', '/api/v1/reservations', {
      body: { outletId: 'r3', date, slotLabel, partySize: 10 },
    });
    assert.equal(book1.status, 201);
    // Independent website starts CONFIRMATION_PENDING
    assert.equal(book1.body.data.status, 'CONFIRMATION_PENDING');

    // Walk-in takes 4 more seats (14/16 used)
    const wi = await req('POST', '/api/v1/partner/outlets/r3/walk-ins', {
      userId: 'u_partner_1',
      body: { date, slotLabel, partySize: 4, guestLabel: 'Walk-in Family' },
    });
    assert.equal(wi.status, 201);

    // Another booking for 4 seats exceeds remaining capacity (2 left) -> rejected 409 SLOT_UNAVAILABLE
    const book2 = await req('POST', '/api/v1/reservations', {
      body: { outletId: 'r3', date, slotLabel, partySize: 4 },
    });
    assert.equal(book2.status, 409);
    assert.equal(book2.body.error.code, 'SLOT_UNAVAILABLE');
  });
});

describe('Super admin: password + TOTP second factor (RFC 6238)', () => {
  const SUPER_EMAIL = 'gajendra.rawat@snssystem.com';
  const SUPER_PASSWORD = process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@2026';

  function currentCounter(offsetSteps = 0) {
    return Math.floor(Date.now() / 1000 / 30) + offsetSteps;
  }

  function superSecret(): string {
    const secret = db.users.get(SUPER_ADMIN_ID)?.mfaSecret;
    assert.ok(secret, 'super admin must be seeded with a TOTP secret');
    return secret;
  }

  it('matches the RFC 6238 SHA-1 test vector (T=59 -> 287082)', () => {
    // RFC secret "12345678901234567890" in base32
    const secret = 'GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ';
    assert.equal(totpCodeForCounter(secret, 1), '287082');
    assert.equal(verifyTotp(secret, '287082', 0, 59_000), 1);
    assert.equal(verifyTotp(secret, '000000', 0, 59_000), null);
  });

  it('super admin password login returns an MFA challenge, not a session', async () => {
    const res = await req('POST', '/api/v1/auth/login', {
      body: { identifier: SUPER_EMAIL, password: SUPER_PASSWORD },
    });
    assert.equal(res.status, 200);
    assert.equal(res.body.data.mfaRequired, true);
    assert.ok(res.body.data.challengeId);
    assert.equal(res.body.data.accessToken, undefined);
  });

  it('rejects a wrong password before any MFA step', async () => {
    const res = await req('POST', '/api/v1/auth/login', {
      body: { identifier: SUPER_EMAIL, password: 'not-the-password' },
    });
    assert.equal(res.status, 401);
    assert.equal(res.body.error.code, 'INVALID_CREDENTIALS');
  });

  it('rejects an incorrect TOTP code', async () => {
    const login = await req('POST', '/api/v1/auth/login', {
      body: { identifier: SUPER_EMAIL, password: SUPER_PASSWORD },
    });
    const wrong = totpCodeForCounter(superSecret(), currentCounter(5));
    const res = await req('POST', '/api/v1/auth/mfa/verify', {
      body: { challengeId: login.body.data.challengeId, code: wrong },
    });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'MFA_CODE_INVALID');
  });

  it('issues a short-lived super admin session with the right code, and never leaks secrets', async () => {
    const login = await req('POST', '/api/v1/auth/login', {
      body: { identifier: SUPER_EMAIL, password: SUPER_PASSWORD },
    });
    const code = totpCodeForCounter(superSecret(), currentCounter());
    const res = await req('POST', '/api/v1/auth/mfa/verify', {
      body: { challengeId: login.body.data.challengeId, code },
    });
    assert.equal(res.status, 200);
    const { accessToken, user } = res.body.data;
    assert.ok(accessToken.startsWith('tok_'));
    assert.ok(user.roles.includes('SUPER_ADMIN'));
    assert.ok(user.roles.includes('OPS_ADMIN'), 'super admin inherits ops permissions');
    assert.equal(user.passwordHash, undefined);
    assert.equal(user.mfaSecret, undefined);

    const session = db.sessions.get(accessToken);
    assert.ok(session);
    const hours = (new Date(session.expiresAt).getTime() - Date.now()) / 3_600_000;
    assert.ok(hours > 7 && hours <= 8.01, `expected ~8h session, got ${hours.toFixed(2)}h`);

    const dash = await req('GET', '/api/v1/ops/dashboard', { headers: { authorization: `Bearer ${accessToken}` } });
    assert.equal(dash.status, 200);
  });

  it('blocks replay of an already-used TOTP code', async () => {
    const code = totpCodeForCounter(superSecret(), currentCounter());
    const first = await req('POST', '/api/v1/auth/login', { body: { identifier: SUPER_EMAIL, password: SUPER_PASSWORD } });
    await req('POST', '/api/v1/auth/mfa/verify', { body: { challengeId: first.body.data.challengeId, code } });

    const second = await req('POST', '/api/v1/auth/login', { body: { identifier: SUPER_EMAIL, password: SUPER_PASSWORD } });
    const replay = await req('POST', '/api/v1/auth/mfa/verify', { body: { challengeId: second.body.data.challengeId, code } });
    assert.equal(replay.status, 422);
    assert.equal(replay.body.error.code, 'MFA_CODE_REUSED');
  });

  it('cannot sign in as super admin through the OTP shortcut', async () => {
    const otp = await req('POST', '/api/v1/auth/otp/request', { body: { phone: '+919800000001' } });
    const res = await req('POST', '/api/v1/auth/otp/verify', {
      body: { challengeId: otp.body.data.challengeId, code: '123456' },
    });
    assert.equal(res.status, 403);
    assert.equal(res.body.error.code, 'MFA_REQUIRED');
  });

  it('cannot impersonate the super admin with the x-demo-user-id header', async () => {
    const res = await req('GET', '/api/v1/ops/dashboard', { userId: SUPER_ADMIN_ID });
    assert.notEqual(res.status, 200);
    assert.equal(res.status, 401);
  });
});
