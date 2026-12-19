import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import http from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';
import { createApp } from '../src/app.js';
import { totpCodeForCounter } from '../src/domain/mfa.js';
import { decryptSecret } from '../src/domain/secrets.js';
import { db, SUPER_ADMIN_ID } from '../src/store/db.js';
import { platformDb } from '../src/store/platformDb.js';

let server: http.Server;
let baseUrl = '';
let superAdminToken = '';

async function req(
  method: string,
  path: string,
  options?: { body?: unknown; headers?: Record<string, string>; userId?: string; token?: string }
) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...(options?.token
      ? { authorization: `Bearer ${options.token}` }
      : { 'x-demo-user-id': options?.userId ?? 'u_cust_1' }),
    ...(options?.headers ?? {}),
  };
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers,
    body: options?.body !== undefined ? JSON.stringify(options.body) : undefined,
  });
  const text = await res.text();
  let body: any = text;
  try {
    body = JSON.parse(text);
  } catch {
    // CSV or HTML response
  }
  return { status: res.status, body, text };
}

async function loginAsSuperAdmin(): Promise<string> {
  const password = process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@2026';
  const step1 = await req('POST', '/api/v1/auth/login', {
    body: { identifier: 'gajendra.rawat@snssystem.com', password },
  });
  assert.equal(step1.status, 200);
  const secret = db.users.get(SUPER_ADMIN_ID)!.mfaSecret!;
  const counter = Math.floor(Date.now() / 1000 / 30);
  const code = totpCodeForCounter(secret, counter);
  const step2 = await req('POST', '/api/v1/auth/mfa/verify', {
    body: { challengeId: step1.body.data.challengeId, code },
  });
  assert.equal(step2.status, 200);
  return step2.body.data.accessToken;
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

beforeEach(async () => {
  db.reset();
  platformDb.reset();
  superAdminToken = await loginAsSuperAdmin();
});

describe('Universal Food Marketplace & Platform Integration System', () => {
  it('calculates dynamic integration dashboard metrics and exposes OpenAPI 3.0 spec', async () => {
    const dash = await req('GET', '/api/v1/admin/integrations/dashboard', { token: superAdminToken });
    assert.equal(dash.status, 200);
    assert.equal(dash.body.data.metrics.totalConnectedPlatforms, 6);
    assert.ok(dash.body.data.metrics.totalSupportedCities >= 16);
    assert.ok(dash.body.data.metrics.totalConnectedRestaurants >= 5);

    const spec = await req('GET', '/api/openapi.json');
    assert.equal(spec.status, 200);
    assert.equal(spec.body.openapi, '3.0.3');
  });

  it('registers a platform with encrypted AES-256-GCM credentials and blocks SSRF internal endpoints', async () => {
    // SSRF guard must block private IP / localhost / http
    const blocked = await req('POST', '/api/v1/admin/integrations/platforms', {
      token: superAdminToken,
      body: {
        name: 'Bad SSRF Platform',
        code: 'BAD_SSRF',
        websiteUrl: 'https://bad.example.com',
        supportEmail: 'a@b.com',
        supportPhone: '+911234567890',
        category: 'CUSTOM_API',
        organization: 'Test Org',
        ownerName: 'Admin',
        orderingModels: ['RESTAURANT_WEBSITE'],
        capabilities: ['RESTAURANT_SYNC'],
        apiBaseUrl: 'https://127.0.0.1/internal',
      },
    });
    assert.equal(blocked.status, 422);
    assert.equal(blocked.body.error.code, 'SSRF_BLOCKED');

    // Valid registration
    const created = await req('POST', '/api/v1/admin/integrations/platforms', {
      token: superAdminToken,
      body: {
        name: 'Petpooja Sandbox Bridge',
        code: 'PETPOOJA_TEST',
        websiteUrl: 'https://petpooja.example.com',
        supportEmail: 'api@petpooja.example.com',
        supportPhone: '+919999900001',
        category: 'POS_SYSTEM',
        organization: 'Petpooja Sandbox',
        ownerName: 'Super Admin',
        adapterKey: 'demo_restaurant_pos',
        orderingModels: ['RESTAURANT_WEBSITE'],
        capabilities: ['RESTAURANT_SYNC', 'MENU_SYNC', 'ORDER_PLACEMENT'],
        apiBaseUrl: 'https://api.petpooja.example.com/v1',
        apiKey: 'super_secret_live_key_9988',
      },
    });
    assert.equal(created.status, 201);
    const pid = created.body.data.id;

    // Credentials endpoint must NEVER expose plaintext secret
    const creds = await req('GET', `/api/v1/admin/integrations/platforms/${pid}/credentials`, { token: superAdminToken });
    assert.equal(creds.status, 200);
    assert.equal(creds.body.data.length, 1);
    assert.equal(creds.body.data[0].encryptedApiKey, undefined);
    assert.equal(creds.body.data[0].maskedPreview, '••••••••9988');

    // Stored vault entry is genuinely encrypted and decrypts back to original
    const stored = Array.from(platformDb.credentials.values()).find((c) => c.platformId === pid)!;
    assert.ok(stored.encryptedApiKey!.startsWith('enc:v1:'));
    assert.equal(decryptSecret(stored.encryptedApiKey!), 'super_secret_live_key_9988');
  });

  it('returns controlled 422 UNSUPPORTED_CAPABILITY when adapter does not support an operation', async () => {
    // Referral-only adapter does NOT support createOrder — must never return fake success
    const res = await req('POST', '/api/v1/admin/integrations/platforms/plat_demo_referral/test', {
      token: superAdminToken,
      body: { operation: 'createOrder' },
    });
    assert.equal(res.status, 422);
    assert.equal(res.body.error.code, 'UNSUPPORTED_CAPABILITY');

    // Supported operation works cleanly
    const okTest = await req('POST', '/api/v1/admin/integrations/platforms/plat_demo_referral/test', {
      token: superAdminToken,
      body: { operation: 'testConnection' },
    });
    assert.equal(okTest.status, 200);
    assert.equal(okTest.body.data.result.reachable, true);
  });

  it('enforces geographical hierarchy serviceability: country alone is insufficient and city toggle takes effect', async () => {
    // Country alone must NOT be treated as deliverable
    const countryOnly = await req('POST', '/api/v1/marketplace/resolve-location', {
      body: { countryId: 'country_in' },
    });
    assert.equal(countryOnly.status, 200);
    assert.equal(countryOnly.body.data.serviceable, false);

    // Gwalior PIN 474011 is serviceable
    const gwl = await req('POST', '/api/v1/marketplace/resolve-location', { body: { pinCode: '474011' } });
    assert.equal(gwl.status, 200);
    assert.equal(gwl.body.data.serviceable, true);
    assert.ok(gwl.body.data.eligiblePlatforms.length >= 3);

    // Deactivate Gwalior city -> immediately unserviceable
    const tog = await req('PATCH', '/api/v1/admin/geo/city/city_gwalior/toggle', {
      token: superAdminToken,
      body: { active: false },
    });
    assert.equal(tog.status, 200);

    const afterToggle = await req('POST', '/api/v1/marketplace/resolve-location', { body: { pinCode: '474011' } });
    assert.equal(afterToggle.body.data.serviceable, false);
  });

  it('performs restaurant sync with duplicate safety (no name-only auto-merge) and category suggestions', async () => {
    const syncJob = await req('POST', '/api/v1/admin/integrations/sync/trigger', {
      token: superAdminToken,
      body: { platformId: 'plat_demo_ext', syncType: 'FULL' },
    });
    assert.equal(syncJob.status, 201);
    assert.equal(syncJob.body.data.state, 'COMPLETED');

    const masterData = await req('GET', '/api/v1/admin/master/restaurants', { token: superAdminToken });
    const pendingDup = masterData.body.data.mappings.find((m: any) => m.externalRestaurantId === 'ext_ord_sim_dup');
    assert.ok(pendingDup, 'unverified similar-name restaurant must remain in review queue');
    assert.equal(pendingDup.status, 'PENDING_MANUAL_REVIEW');

    // Approve duplicate mapping manually
    const dec = await req('POST', `/api/v1/admin/master/restaurant-mappings/${pendingDup.id}/decision`, {
      token: superAdminToken,
      body: { decision: 'REJECTED' },
    });
    assert.equal(dec.status, 200);
    assert.equal(dec.body.data.status, 'REJECTED');
  });

  it('supports unified discovery, multi-platform price comparison, order routing (Models A/B/D), idempotency, honest GPS, and failure recovery', async () => {
    // 1. Discover in Gwalior PIN 474011 with typo-tolerant search ("paneer" misspelled as "paner")
    const disc = await req('GET', '/api/v1/marketplace/discover?pinCode=474011&q=paner');
    assert.equal(disc.status, 200);
    assert.equal(disc.body.data.serviceable, true);
    assert.ok(disc.body.data.restaurants.length >= 1);

    // 2. Multi-platform price comparison for Royal Paneer Butter Masala Thali
    const cmp = await req('GET', '/api/v1/marketplace/items/ufi_paneer_thali/compare?quantity=1&pinCode=474011');
    assert.equal(cmp.status, 200);
    assert.ok(cmp.body.data.offers.length >= 3);
    const refOffer = cmp.body.data.offers.find((o: any) => o.orderingModel === 'REFERRAL_EXTERNAL');
    assert.ok(refOffer);
    assert.equal(refOffer.isLowestCompletePayable, false, 'referral-only offers are never flagged guaranteed cheapest');

    // 3. Direct & External Order Routing with Idempotency-Key duplicate prevention
    const idemKey = 'idem_uni_test_001';
    const order1 = await req('POST', '/api/v1/marketplace/orders', {
      headers: { 'idempotency-key': idemKey },
      body: { offerId: 'off_paneer_ext', quantity: 1, pinCode: '474011', paymentMethod: 'UPI' },
    });
    assert.equal(order1.status, 201);
    assert.equal(order1.body.data.kind, 'ORDER');
    assert.equal(order1.body.data.order.status, 'ORDER_PLACED');
    assert.ok(order1.body.data.order.externalOrderId);

    const order1Dup = await req('POST', '/api/v1/marketplace/orders', {
      headers: { 'idempotency-key': idemKey },
      body: { offerId: 'off_paneer_ext', quantity: 1, pinCode: '474011', paymentMethod: 'UPI' },
    });
    assert.equal(order1Dup.status, 201);
    assert.equal(order1Dup.body.data.order.id, order1.body.data.order.id);

    // 4. Model D Referral External Checkout
    const refOrder = await req('POST', '/api/v1/marketplace/orders', {
      body: { offerId: 'off_paneer_ref', quantity: 1, pinCode: '474011', paymentMethod: 'UPI' },
    });
    assert.equal(refOrder.status, 200);
    assert.equal(refOrder.body.data.kind, 'REFERRAL');
    assert.ok(refOrder.body.data.referral.referralUrl.startsWith('https://'));

    // 5. Honest delivery tracking: Malwa regional adapter does NOT supply GPS -> gpsLocation MUST be null
    const indoreOrder = await req('POST', '/api/v1/marketplace/orders', {
      body: { offerId: 'off_poha_reg', quantity: 1, pinCode: '452001', paymentMethod: 'UPI' },
    });
    assert.equal(indoreOrder.status, 201);
    const tracking = await req('GET', `/api/v1/marketplace/orders/${indoreOrder.body.data.order.id}/tracking`);
    assert.equal(tracking.status, 200);
    assert.equal(tracking.body.data.liveGpsAvailable, false);
    assert.equal(tracking.body.data.gpsLocation, null);

    // 6. Post-payment submission failure recovery -> auto-refunds prepaid amount + creates error record
    const failedOrder = await req('POST', '/api/v1/marketplace/orders', {
      body: {
        offerId: 'off_paneer_ext',
        quantity: 1,
        pinCode: '474011',
        paymentMethod: 'UPI',
        simulateUpstreamFailure: true,
      },
    });
    assert.equal(failedOrder.status, 201);
    assert.equal(failedOrder.body.data.order.status, 'REFUNDED');
    assert.equal(failedOrder.body.data.order.refundedMinor, failedOrder.body.data.order.totalMinor);
  });

  it('verifies platform webhook HMAC signatures, enforces granular RBAC, prevents duplicate settlements, and exports CSV', async () => {
    // Place an order to test webhook status update
    const ord = await req('POST', '/api/v1/marketplace/orders', {
      body: { offerId: 'off_paneer_ext', quantity: 1, pinCode: '474011', paymentMethod: 'UPI' },
    });
    const extId = ord.body.data.order.externalOrderId;

    const payload = { eventType: 'order.status_updated', externalOrderId: extId, externalStatus: 'DELIVERED' };
    // Forged signature rejected
    const badWh = await req('POST', '/api/v1/webhooks/platforms/plat_demo_ext', {
      headers: { 'x-platform-signature': 'forged_sig' },
      body: payload,
    });
    assert.equal(badWh.status, 401);

    // Valid HMAC accepted and normalizes order status
    const wh = platformDb.webhooks.get('wh_plat_demo_ext')!;
    const secret = decryptSecret(wh.encryptedSigningSecret);
    const sig = crypto.createHmac('sha256', secret).update(JSON.stringify(payload)).digest('hex');
    const goodWh = await req('POST', '/api/v1/webhooks/platforms/plat_demo_ext', {
      headers: { 'x-platform-signature': sig },
      body: payload,
    });
    assert.equal(goodWh.status, 200);
    assert.equal(platformDb.universalOrders.get(ord.body.data.order.id)!.status, 'DELIVERED');

    // Granular RBAC: Customer cannot view encrypted credentials
    const forbidden = await req('GET', '/api/v1/admin/integrations/platforms/plat_direct_kk/credentials', {
      userId: 'u_cust_1',
    });
    assert.equal(forbidden.status, 403);

    // Generate settlement and prevent duplicate settlement
    const set1 = await req('POST', '/api/v1/admin/settlements/generate', {
      token: superAdminToken,
      body: { platformId: 'plat_demo_ext' },
    });
    assert.equal(set1.status, 201);
    const setDup = await req('POST', '/api/v1/admin/settlements/generate', {
      token: superAdminToken,
      body: { platformId: 'plat_demo_ext' },
    });
    assert.equal(setDup.status, 409);

    // CSV export
    const csv = await req('GET', '/api/v1/admin/reports/export.csv?type=orders', { token: superAdminToken });
    assert.equal(csv.status, 200);
    assert.ok(csv.text.includes('OrderRef,Platform,OrderingModel'));
  });
});
