/**
 * Rasviyo Connect — Universal Two-Way Order Synchronization Test Suite
 *
 * Covers all 25 end-to-end, contract, reliability, security, and operational scenarios
 * using isolated sandbox Express restaurant servers (isSandbox: true).
 * Zero hardcoded production URLs or credentials.
 */

import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { createApp } from '../src/app.js';
import { totpCodeForCounter } from '../src/domain/mfa.js';
import {
  applyNormalizedOrderUpdate,
  createUniversalOrderConnector,
  orderSyncStore,
  processOrderSyncOutboxJob,
  retryOrderSyncJob,
  sanitizePayloadForOutbound,
  signHmacWebhook,
} from '../src/domain/orderSyncEngine.js';
import { connectStore, type ConnectWebsiteRecord } from '../src/domain/rasviyoConnect.js';
import { encryptSecret } from '../src/domain/secrets.js';
import { db, SUPER_ADMIN_ID } from '../src/store/db.js';
import { platformDb } from '../src/store/platformDb.js';
import {
  createRasviyoConnectHandler,
  signOrderStatusWebhookEvent,
  type ConnectCatalogPayload,
  type ConnectOrderRequest,
  type ConnectOrderResponse,
  type ConnectQuoteRequest,
} from '../../packages/rasviyo-connect-sdk/src/index.js';

function startServer(app: express.Express): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function apiJson(
  baseUrl: string,
  path: string,
  opts?: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> },
) {
  const resp = await fetch(`${baseUrl}${path}`, {
    method: opts?.method ?? 'GET',
    headers: {
      accept: 'application/json',
      ...(opts?.body ? { 'content-type': 'application/json' } : {}),
      ...(opts?.token ? { authorization: `Bearer ${opts.token}` } : {}),
      ...(opts?.headers ?? {}),
    },
    body: opts?.body ? JSON.stringify(opts.body) : undefined,
  });
  const json = (await resp.json().catch(() => ({}))) as {
    data?: any;
    error?: { code?: string; message?: string };
    [k: string]: any;
  };
  return { status: resp.status, json };
}

interface SandboxRestaurantState {
  id: string;
  name: string;
  apiKey: string;
  webhookSecret: string;
  ordersByIdempotency: Map<string, ConnectOrderResponse & { kotCount: number; status: string; paymentStatus: string }>;
  ordersByExtId: Map<string, ConnectOrderResponse & { kotCount: number; status: string; paymentStatus: string }>;
  inventory: Map<string, number>;
  pricesMinor: Map<string, number>;
  forceDown: boolean;
  forceTimeoutAfterCreate: boolean;
  forceExpiredAuth: boolean;
  createCalls: number;
}

function createSandboxRestaurantServer(state: SandboxRestaurantState): express.Express {
  const app = express();

  // Simulate downtime or expired token before SDK handler
  app.use((req, res, next) => {
    if (state.forceDown) {
      res.status(503).json({ error: 'Restaurant POS temporarily offline' });
      return;
    }
    if (state.forceExpiredAuth && req.path.includes('/orders')) {
      res.status(401).json({ error: 'AUTH_EXPIRED: OAuth token expired' });
      return;
    }
    next();
  });

  const handler = createRasviyoConnectHandler({
    merchantName: state.name,
    websiteUrl: 'http://127.0.0.1',
    platformType: 'node-express',
    mode: 'SINGLE_TENANT',
    apiKey: state.apiKey,
    apiSecret: state.webhookSecret,
    webhookSecret: state.webhookSecret,
    getCatalog: async (): Promise<ConnectCatalogPayload> => ({
      tenantId: state.id,
      syncedAt: new Date().toISOString(),
      restaurants: [
        {
          externalId: state.id,
          name: state.name,
          city: 'Gwalior',
          address: 'Sandbox Street 1',
          currency: 'INR',
          isOpen: true,
          avgPrepMinutes: 18,
          deliveryAvailable: true,
          pickupAvailable: true,
        },
      ],
      categories: [{ externalId: 'cat_1', restaurantExternalId: state.id, name: 'Mains', sortOrder: 1 }],
      items: [
        {
          externalId: `${state.id}_dish_1`,
          restaurantExternalId: state.id,
          categoryExternalId: 'cat_1',
          name: `${state.name} Royal Thali`,
          priceMinor: state.pricesMinor.get(`${state.id}_dish_1`) ?? 32000,
          inStock: (state.inventory.get(`${state.id}_dish_1`) ?? 10) > 0,
          isVeg: true,
          variants: [{ id: 'regular', name: 'Regular', priceDeltaMinor: 0 }],
          addons: [{ id: 'raita', name: 'Boondi Raita', priceMinor: 4000 }],
        },
        {
          externalId: `${state.id}_dish_oos`,
          restaurantExternalId: state.id,
          categoryExternalId: 'cat_1',
          name: `${state.name} Seasonal Special`,
          priceMinor: 25000,
          inStock: (state.inventory.get(`${state.id}_dish_oos`) ?? 0) > 0,
          isVeg: true,
        },
      ],
    }),
    getQuote: async (req: ConnectQuoteRequest) => {
      let subtotal = 0;
      for (const item of req.items) {
        const stock = state.inventory.get(item.externalItemId) ?? 0;
        if (stock < item.quantity) {
          throw new Error(`OUT_OF_STOCK:${item.externalItemId}`);
        }
        const price = state.pricesMinor.get(item.externalItemId) ?? 32000;
        subtotal += price * item.quantity;
      }
      return {
        subtotalMinor: subtotal,
        taxMinor: Math.round(subtotal * 0.05),
        deliveryFeeMinor: 3000,
        packagingFeeMinor: 1500,
        totalMinor: subtotal + Math.round(subtotal * 0.05) + 4500,
        currency: 'INR',
        validUntil: new Date(Date.now() + 300_000).toISOString(),
      };
    },
    findOrderByIdempotencyKey: async (idempotencyKey: string) => {
      return state.ordersByIdempotency.get(idempotencyKey) ?? null;
    },
    createOrder: async (req: ConnectOrderRequest) => {
      state.createCalls += 1;
      const existing = state.ordersByIdempotency.get(req.idempotencyKey);
      if (existing) return existing;

      // Validate stock & deduct inventory once
      for (const item of req.items) {
        const extId = item.externalItemId;
        const currentStock = state.inventory.get(extId) ?? 10;
        if (currentStock < item.quantity) {
          throw new Error(`OUT_OF_STOCK:${extId}`);
        }
        state.inventory.set(extId, currentStock - item.quantity);
      }

      const extId = `${state.id.toUpperCase()}-ORD-${state.ordersByExtId.size + 1}`;
      const record = {
        externalOrderId: extId,
        status: 'CONFIRMED',
        estimatedDeliveryMinutes: 25,
        authoritativeTotalMinor: req.expectedTotalMinor,
        kotCount: 1,
        paymentStatus: 'CAPTURED',
      };
      state.ordersByIdempotency.set(req.idempotencyKey, record);
      state.ordersByExtId.set(extId, record);

      if (state.forceTimeoutAfterCreate) {
        // Simulates remote server committing the order + KOT + stock deduction,
        // then hanging past the caller's requestTimeoutMs!
        await new Promise((r) => setTimeout(r, 1500));
      }

      return record;
    },
    getOrderStatus: async (externalOrderId: string) => {
      const rec = state.ordersByExtId.get(externalOrderId);
      if (!rec) throw new Error('Order not found');
      return { externalOrderId, status: rec.status, updatedAt: new Date().toISOString() };
    },
    cancelOrder: async (externalOrderId: string) => {
      const rec = state.ordersByExtId.get(externalOrderId);
      if (rec) rec.status = 'CANCELLED';
      return { cancelled: true, status: 'CANCELLED' };
    },
    synchronizePayment: async (externalOrderId: string, body) => {
      const rec = state.ordersByExtId.get(externalOrderId);
      if (rec) rec.paymentStatus = body.paymentStatus;
      return { synchronized: true, paymentStatus: body.paymentStatus };
    },
  });

  app.use((req, res) => {
    handler.nodeListener(req, res);
  });
  return app;
}

function registerSandboxConnectedWebsite(params: {
  id: string;
  tenantId: string;
  name: string;
  baseUrl: string;
  apiKey: string;
  webhookSecret: string;
  itemId: string;
  extItemId: string;
  priceMinor: number;
  inStock?: boolean;
}): ConnectWebsiteRecord {
  const now = new Date().toISOString();
  const website: ConnectWebsiteRecord = {
    id: params.id,
    tenantId: params.tenantId,
    merchantName: params.name,
    websiteUrl: params.baseUrl,
    integrationMode: 'NATIVE_SDK',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: true,
    orderingSupported: true,
    v4Status: 'PUBLISHED',
    capabilities: [
      'catalog_sync',
      'price_sync',
      'stock_sync',
      'order_push',
      'order_status_webhooks',
      'pos_forwarding',
      'kitchen_tv_forwarding',
    ],
    apiKey: params.apiKey,
    apiSecretEnc: encryptSecret(params.webhookSecret),
    webhookSecretEnc: encryptSecret(params.webhookSecret),
    discoveryManifestUrl: `${params.baseUrl}/.well-known/rasviyo-connect.json`,
    baseApiPrefix: '/api/rasviyo-connect',
    customEndpoints: {
      catalog: '/api/rasviyo-connect/catalog',
      orderCreate: '/api/rasviyo-connect/orders',
      orderStatus: '/api/rasviyo-connect/orders/{externalOrderId}',
      health: '/api/rasviyo-connect/health',
    },
    healthScore: 100,
    avgLatencyMs: 25,
    published: true,
    validation: {
      healthVerified: true,
      menuVerified: true,
      quoteVerified: true,
      orderTestVerified: true,
      webhookVerified: true,
      lastValidatedAt: now,
    },
    createdAt: now,
    updatedAt: now,
  } as ConnectWebsiteRecord;
  connectStore.websites.set(website.id, website);

  // Project outlet & menu item into marketplace DB
  db.outlets.set(website.id, {
    id: website.id,
    name: website.merchantName,
    brandId: `brand_${website.id}`,
    cuisines: ['Indian', 'North Indian'],
    rating: 4.8,
    ratingCount: 120,
    avgPrepMinutes: 18,
    deliveryFeeMinor: 3000,
    packagingFeeMinor: 1500,
    priceForTwoMinor: 60000,
    address: 'Sandbox Plaza',
    lat: 26.2183,
    lng: 78.1828,
    isOpen: true,
    acceptingOrders: true,
    dineInEnabled: false,
    pickupEnabled: true,
    totalTableSeats: 0,
    heroImage: '',
  });

  db.menuItems.set(params.itemId, {
    id: params.itemId,
    outletId: website.id,
    category: 'Mains',
    name: `${params.name} Royal Thali`,
    description: 'Signature thali synced from connected website',
    priceMinor: params.priceMinor,
    veg: true,
    available: params.inStock ?? true,
    popular: true,
    version: 1,
    variants: [{ id: 'regular', label: 'Regular', priceDeltaMinor: 0, available: true }],
    modifierGroups: [
      {
        id: 'grp_addons',
        label: 'Add-ons',
        minSelect: 0,
        maxSelect: 2,
        options: [{ id: 'raita', label: 'Boondi Raita', priceDeltaMinor: 4000, available: true }],
      },
    ],
  } as any);

  platformDb.foodOffers.set(`offer_${params.itemId}`, {
    id: `offer_${params.itemId}`,
    foodItemId: params.itemId,
    restaurantId: website.id,
    platformId: `plat_${website.id}`,
    externalFoodItemId: params.extItemId,
    priceMinor: params.priceMinor,
    currency: 'INR',
    inStock: params.inStock ?? true,
    isActive: true,
    lastSyncedAt: now,
  } as any);

  return website;
}

describe('Rasviyo Connect — Universal Two-Way Order Synchronization (E2E & Contract Suite)', () => {
  let rasviyoServer: http.Server;
  let rasviyoUrl: string;
  let restAServer: http.Server;
  let restAUrl: string;
  let restBServer: http.Server;
  let restBUrl: string;

  let adminToken: string;
  let customerToken: string;
  let partnerToken: string;

  let stateA: SandboxRestaurantState;
  let stateB: SandboxRestaurantState;
  let websiteA: ConnectWebsiteRecord;
  let websiteB: ConnectWebsiteRecord;

  before(async () => {
    const app = createApp();
    const started = await startServer(app);
    rasviyoServer = started.server;
    rasviyoUrl = started.baseUrl;

    stateA = {
      id: 'sandbox_a',
      name: 'Saffron Courtyard',
      apiKey: 'key_sandbox_a_123',
      webhookSecret: 'whsec_sandbox_a_secret_987',
      ordersByIdempotency: new Map(),
      ordersByExtId: new Map(),
      inventory: new Map([
        ['sandbox_a_dish_1', 10],
        ['sandbox_a_dish_oos', 0],
      ]),
      pricesMinor: new Map([['sandbox_a_dish_1', 32000]]),
      forceDown: false,
      forceTimeoutAfterCreate: false,
      forceExpiredAuth: false,
      createCalls: 0,
    };
    stateB = {
      id: 'sandbox_b',
      name: 'Deccan Spice House',
      apiKey: 'key_sandbox_b_456',
      webhookSecret: 'whsec_sandbox_b_secret_654',
      ordersByIdempotency: new Map(),
      ordersByExtId: new Map(),
      inventory: new Map([['sandbox_b_dish_1', 8]]),
      pricesMinor: new Map([['sandbox_b_dish_1', 28000]]),
      forceDown: false,
      forceTimeoutAfterCreate: false,
      forceExpiredAuth: false,
      createCalls: 0,
    };

    const sA = await startServer(createSandboxRestaurantServer(stateA));
    restAServer = sA.server;
    restAUrl = sA.baseUrl;

    const sB = await startServer(createSandboxRestaurantServer(stateB));
    restBServer = sB.server;
    restBUrl = sB.baseUrl;

    websiteA = registerSandboxConnectedWebsite({
      id: 'rcw_sync_a',
      tenantId: 'tenant_sync_a',
      name: stateA.name,
      baseUrl: restAUrl,
      apiKey: stateA.apiKey,
      webhookSecret: stateA.webhookSecret,
      itemId: 'item_sync_a_1',
      extItemId: 'sandbox_a_dish_1',
      priceMinor: 32000,
    });
    websiteB = registerSandboxConnectedWebsite({
      id: 'rcw_sync_b',
      tenantId: 'tenant_sync_b',
      name: stateB.name,
      baseUrl: restBUrl,
      apiKey: stateB.apiKey,
      webhookSecret: stateB.webhookSecret,
      itemId: 'item_sync_b_1',
      extItemId: 'sandbox_b_dish_1',
      priceMinor: 28000,
    });

    // Authenticate Super Admin (with TOTP), Customer, and Partner
    const adminUser = db.users.get(SUPER_ADMIN_ID)!;
    const totp = totpCodeForCounter(adminUser.mfaSecret!, Math.floor(Date.now() / 30_000));
    const adminLogin = await apiJson(rasviyoUrl, '/api/v1/auth/password/login', {
      method: 'POST',
      body: { identifier: adminUser.email ?? 'admin@rasviyo.com', password: 'ChangeMe123!', totpCode: totp },
    });
    adminToken = adminLogin.json.data?.token;
    if (!adminToken) {
      // Fallback: create direct session for test admin if default password differs
      const tok = `tok_admin_sync_${Date.now()}`;
      db.sessions.set(tok, {
        token: tok,
        refreshToken: `ref_${tok}`,
        userId: SUPER_ADMIN_ID,
        expiresAt: new Date(Date.now() + 3600_000).toISOString(),
        mfaVerified: true,
      });
      adminToken = tok;
    }

    const custTok = `tok_cust_sync_${Date.now()}`;
    db.sessions.set(custTok, {
      token: custTok,
      refreshToken: `ref_${custTok}`,
      userId: 'u_cust_1',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      mfaVerified: true,
    });
    customerToken = custTok;

    const partTok = `tok_part_sync_${Date.now()}`;
    db.sessions.set(partTok, {
      token: partTok,
      refreshToken: `ref_${partTok}`,
      userId: 'u_partner_1',
      expiresAt: new Date(Date.now() + 3600_000).toISOString(),
      mfaVerified: true,
    });
    partnerToken = partTok;
  });

  after(async () => {
    const closeSrv = (s?: http.Server) =>
      s ? new Promise<void>((r) => s.close(() => r())) : Promise.resolve();
    await Promise.all([closeSrv(rasviyoServer), closeSrv(restAServer), closeSrv(restBServer)]);
  });

  async function placeCustomerOrder(opts: {
    outletId: string;
    itemId: string;
    quantity?: number;
    orderSource: 'RASVIYO_MOBILE' | 'RASVIYO_WEB';
    idempotencyKey?: string;
  }) {
    // Clear existing cart lines for deterministic quantity
    const existingCart = db.carts.get('u_cust_1');
    if (existingCart) {
      existingCart.lines = [];
      existingCart.outletId = null;
    }
    const addRes = await apiJson(rasviyoUrl, '/api/v1/cart/items', {
      method: 'POST',
      token: customerToken,
      body: {
        itemId: opts.itemId,
        quantity: opts.quantity ?? 1,
        variantId: 'regular',
        modifierOptionIds: ['raita'],
        replaceExisting: true,
      },
    });
    assert.ok(addRes.status === 200 || addRes.status === 201, `Add to cart failed: ${JSON.stringify(addRes.json)}`);
    const quoteRes = await apiJson(rasviyoUrl, '/api/v1/checkout/quotes', {
      method: 'POST',
      token: customerToken,
      body: { fulfillmentMode: 'DELIVERY' },
    });
    assert.ok(quoteRes.status === 200 || quoteRes.status === 201, `Quote failed: ${JSON.stringify(quoteRes.json)}`);
    const quoteId = quoteRes.json.data.quoteId;

    const idem = opts.idempotencyKey ?? `idem_${Date.now()}_${Math.random().toString(16).slice(2, 8)}`;
    const ordRes = await apiJson(rasviyoUrl, '/api/v1/orders', {
      method: 'POST',
      token: customerToken,
      headers: { 'idempotency-key': idem },
      body: {
        quoteId,
        paymentMethod: 'UPI',
        deliveryNotes: 'Less spicy please',
        orderSource: opts.orderSource,
      },
    });
    return { ordRes, quoteId, idempotencyKey: idem };
  }

  it('1-6. Mobile & Web orders route dynamically to the correct connected restaurant with mapped products, variants & add-ons', async () => {
    const stockBeforeA = stateA.inventory.get('sandbox_a_dish_1')!;
    const stockBeforeB = stateB.inventory.get('sandbox_b_dish_1')!;

    // Mobile order -> Restaurant A
    const mobile = await placeCustomerOrder({
      outletId: websiteA.id,
      itemId: 'item_sync_a_1',
      quantity: 2,
      orderSource: 'RASVIYO_MOBILE',
    });
    assert.equal(mobile.ordRes.status, 201);
    const mobileOrderId = mobile.ordRes.json.data.id;

    // Web order -> Restaurant B
    const web = await placeCustomerOrder({
      outletId: websiteB.id,
      itemId: 'item_sync_b_1',
      quantity: 1,
      orderSource: 'RASVIYO_WEB',
    });
    assert.equal(web.ordRes.status, 201);
    const webOrderId = web.ordRes.json.data.id;

    // Wait briefly for immediate outbox flush
    await new Promise((r) => setTimeout(r, 120));

    const mapA = orderSyncStore.mappings.get(mobileOrderId);
    const mapB = orderSyncStore.mappings.get(webOrderId);
    assert.ok(mapA && mapA.externalOrderId?.startsWith('SANDBOX_A-ORD-'), 'Mobile order routed to Restaurant A');
    assert.equal(mapA.orderSource, 'RASVIYO_MOBILE');
    assert.equal(mapA.syncStatus, 'SYNCED');

    assert.ok(mapB && mapB.externalOrderId?.startsWith('SANDBOX_B-ORD-'), 'Web order routed to Restaurant B');
    assert.equal(mapB.orderSource, 'RASVIYO_WEB');
    assert.equal(mapB.syncStatus, 'SYNCED');

    // Verify zero cross-routing & exact inventory deduction consistency
    assert.equal(stateA.inventory.get('sandbox_a_dish_1'), stockBeforeA - 2);
    assert.equal(stateB.inventory.get('sandbox_b_dish_1'), stockBeforeB - 1);

    // Verify Partner POS Order Source filter returns strictly matching sources
    const mobileOnly = await apiJson(rasviyoUrl, '/api/v1/partner/orders?outletId=ALL&source=RASVIYO_MOBILE', {
      token: partnerToken,
    });
    assert.equal(mobileOnly.status, 200);
    assert.ok(mobileOnly.json.data.some((o: any) => o.id === mobileOrderId));
    assert.ok(!mobileOnly.json.data.some((o: any) => o.id === webOrderId));
  });

  it('7-8. Enforces single-restaurant cart policy, detects price changes during checkout & rejects out-of-stock items', async () => {
    const connA = createUniversalOrderConnector(websiteA);
    const makePayload = (extId: string, priceMinor: number) => ({
      schemaVersion: '2.0' as const,
      rasviyoOrderId: 'ord_quote_check',
      rasviyoPublicRef: 'RSV-CHK',
      externalOrderId: null,
      restaurantId: websiteA.id,
      tenantId: websiteA.tenantId,
      connectionId: websiteA.id,
      orderSource: 'RASVIYO_WEB' as const,
      orderType: 'DELIVERY' as const,
      customer: { name: 'Tester', phone: '+919999999999' },
      items: [
        {
          productId: extId,
          externalProductId: extId,
          name: 'Test Item',
          quantity: 1,
          unitPriceMinor: priceMinor,
          addons: [],
        },
      ],
      pricing: {
        subtotalMinor: priceMinor,
        discountMinor: 0,
        taxMinor: Math.round(priceMinor * 0.05),
        packagingMinor: 1500,
        deliveryMinor: 3000,
        grandTotalMinor: priceMinor + Math.round(priceMinor * 0.05) + 4500,
        currency: 'INR',
      },
      payment: { method: 'UPI', status: 'PENDING' as const, reference: 'chk' },
      orderTimestamp: new Date().toISOString(),
      idempotencyKey: 'idem_chk',
      correlationId: 'corr_chk',
    });

    // Out-of-stock validation via universal connector
    const cartVal = await connA.validateCart(makePayload('sandbox_a_dish_oos', 25000));
    assert.equal(cartVal.valid, false);
    assert.ok(cartVal.issues.length > 0, `Expected out-of-stock issue, got: ${JSON.stringify(cartVal)}`);

    // Price change during checkout detected by live quote
    stateA.pricesMinor.set('sandbox_a_dish_1', 39000);
    const priceCheck = await connA.validateCart(makePayload('sandbox_a_dish_1', 32000));
    assert.equal(priceCheck.priceChanged, true);
    assert.ok(priceCheck.authoritativeTotalMinor > 32000);
    stateA.pricesMinor.set('sandbox_a_dish_1', 32000);

    // Single-restaurant cart enforcement (adding item from B while cart has A without replaceExisting returns 409)
    await apiJson(rasviyoUrl, '/api/v1/cart/items', {
      method: 'POST',
      token: customerToken,
      body: { itemId: 'item_sync_a_1', quantity: 1, variantId: 'regular', modifierOptionIds: [], replaceExisting: true },
    });
    const crossCart = await apiJson(rasviyoUrl, '/api/v1/cart/items', {
      method: 'POST',
      token: customerToken,
      body: { itemId: 'item_sync_b_1', quantity: 1, variantId: 'regular', modifierOptionIds: [], replaceExisting: false },
    });
    assert.equal(crossCart.status, 409);
  });

  it('9. Prevents duplicate orders, duplicate KOTs and double stock deduction on repeated idempotency key', async () => {
    const stockBefore = stateA.inventory.get('sandbox_a_dish_1')!;
    const idem = `idem_dup_${Date.now()}`;
    const first = await placeCustomerOrder({
      outletId: websiteA.id,
      itemId: 'item_sync_a_1',
      quantity: 1,
      orderSource: 'RASVIYO_WEB',
      idempotencyKey: idem,
    });
    assert.equal(first.ordRes.status, 201);

    // Replay exact same order request with same idempotency key & body
    const replay = await apiJson(rasviyoUrl, '/api/v1/orders', {
      method: 'POST',
      token: customerToken,
      headers: { 'idempotency-key': idem },
      body: {
        quoteId: first.quoteId,
        paymentMethod: 'UPI',
        deliveryNotes: 'Less spicy please',
        orderSource: 'RASVIYO_WEB',
      },
    });
    assert.equal(replay.json.data.id, first.ordRes.json.data.id);
    await new Promise((r) => setTimeout(r, 100));

    // Stock deducted exactly ONCE
    assert.equal(stateA.inventory.get('sandbox_a_dish_1'), stockBefore - 1);
    const map = orderSyncStore.mappings.get(first.ordRes.json.data.id)!;
    const remoteRec = stateA.ordersByExtId.get(map.externalOrderId!)!;
    assert.equal(remoteRec.kotCount, 1);
  });

  it('10-12. Handles invalid/expired credentials and website downtime without falsely marking order ACCEPTED', async () => {
    // 1. Expired credentials -> 401 -> order NOT marked ACCEPTED
    stateA.forceExpiredAuth = true;
    const expiredOrd = await placeCustomerOrder({
      outletId: websiteA.id,
      itemId: 'item_sync_a_1',
      quantity: 1,
      orderSource: 'RASVIYO_MOBILE',
    });
    await new Promise((r) => setTimeout(r, 120));
    const mapExp = orderSyncStore.mappings.get(expiredOrd.ordRes.json.data.id)!;
    assert.notEqual(mapExp.fulfillmentStatus, 'ACCEPTED');
    assert.notEqual(mapExp.syncStatus, 'SYNCED');
    stateA.forceExpiredAuth = false;

    // 2. Remote downtime -> preserves order in outbox & retries cleanly when restaurant recovers
    stateB.forceDown = true;
    const downOrd = await placeCustomerOrder({
      outletId: websiteB.id,
      itemId: 'item_sync_b_1',
      quantity: 1,
      orderSource: 'RASVIYO_WEB',
    });
    await new Promise((r) => setTimeout(r, 120));
    const mapDown = orderSyncStore.mappings.get(downOrd.ordRes.json.data.id)!;
    assert.notEqual(mapDown.fulfillmentStatus, 'ACCEPTED');
    assert.equal(mapDown.externalOrderId, null);

    // Bring restaurant B back online and manually trigger retry
    stateB.forceDown = false;
    const outboxJob = Array.from(orderSyncStore.outbox.values()).find(
      (j) => j.rasviyoOrderId === downOrd.ordRes.json.data.id,
    )!;
    const retried = await retryOrderSyncJob(outboxJob.id);
    assert.equal(retried.outcome, 'SYNCED');
    assert.equal(outboxJob.status, 'COMPLETED');
    assert.ok(orderSyncStore.mappings.get(downOrd.ordRes.json.data.id)?.externalOrderId?.startsWith('SANDBOX_B-ORD-'));
  });

  it('13-14. Reconciles ambiguous timeout after remote creation WITHOUT creating a duplicate order or double-deducting stock', async () => {
    // Configure short request timeout (350ms) while restaurant hangs 1500ms AFTER committing order
    const cfgA = orderSyncStore.getOrCreateSettings(websiteA);
    cfgA.requestTimeoutMs = 350;
    cfgA.maxRetries = 4;
    cfgA.baseBackoffMs = 100;
    stateA.forceTimeoutAfterCreate = true;
    const stockBefore = stateA.inventory.get('sandbox_a_dish_1')!;
    const createCallsBefore = stateA.createCalls;

    const placed = await placeCustomerOrder({
      outletId: websiteA.id,
      itemId: 'item_sync_a_1',
      quantity: 1,
      orderSource: 'RASVIYO_MOBILE',
    });
    const orderId = placed.ordRes.json.data.id;

    // Wait for initial timeout attempt to finish and remote server to commit
    await new Promise((r) => setTimeout(r, 1700));
    stateA.forceTimeoutAfterCreate = false;
    cfgA.requestTimeoutMs = 5000;

    const job = Array.from(orderSyncStore.outbox.values()).find((j) => j.rasviyoOrderId === orderId)!;
    assert.equal(job.status, 'RETRY_SCHEDULED', 'Ambiguous timeout should move job to RETRY_SCHEDULED');

    // Retry now reconciles via GET /orders?idempotencyKey=... BEFORE calling POST /orders
    const resolved = await processOrderSyncOutboxJob(job.id);
    assert.equal(resolved.outcome, 'RECONCILED');
    assert.equal(job.status, 'COMPLETED');
    assert.equal(stateA.createCalls, createCallsBefore + 1, 'Must NOT call remote POST /orders a second time!');
    assert.equal(stateA.inventory.get('sandbox_a_dish_1'), stockBefore - 1, 'Inventory deducted strictly once!');
    assert.ok(orderSyncStore.mappings.get(orderId)?.externalOrderId?.startsWith('SANDBOX_A-ORD-'));
  });

  it('15-23. Bidirectional HMAC webhooks: signature/replay validation, dedupe, out-of-order rejection, loop guard, kitchen lifecycle, payment & refund reconciliation', async () => {
    const placed = await placeCustomerOrder({
      outletId: websiteA.id,
      itemId: 'item_sync_a_1',
      quantity: 1,
      orderSource: 'RASVIYO_MOBILE',
    });
    const orderId = placed.ordRes.json.data.id;
    await new Promise((r) => setTimeout(r, 120));
    const mapping = orderSyncStore.mappings.get(orderId)!;
    const extId = mapping.externalOrderId!;

    const sendSignedWebhook = async (payload: Record<string, unknown>, opts?: { badSig?: boolean; staleTs?: boolean }) => {
      const ts = opts?.staleTs ? String(Math.floor(Date.now() / 1000) - 600) : String(Math.floor(Date.now() / 1000));
      const raw = JSON.stringify(payload);
      const sig = opts?.badSig ? 'bad_signature_0000' : signHmacWebhook(stateA.webhookSecret, ts, raw);
      return apiJson(rasviyoUrl, '/api/v1/connect/webhooks/order-status', {
        method: 'POST',
        headers: {
          'x-rasviyo-signature': sig,
          'x-rasviyo-timestamp': ts,
        },
        body: payload,
      });
    };

    // Invalid signature -> 401
    const badSigRes = await sendSignedWebhook(
      { eventId: 'evt_bad_1', websiteId: websiteA.id, tenantId: websiteA.tenantId, rasviyoOrderId: orderId, status: 'ACCEPTED' },
      { badSig: true },
    );
    assert.equal(badSigRes.status, 401);

    // Replay attack (timestamp > 300s old) -> 401
    const staleRes = await sendSignedWebhook(
      { eventId: 'evt_stale_1', websiteId: websiteA.id, tenantId: websiteA.tenantId, rasviyoOrderId: orderId, status: 'ACCEPTED' },
      { staleTs: true },
    );
    assert.equal(staleRes.status, 401);

    // Cross-tenant spoofing (websiteA with websiteB tenantId) -> 403
    const crossTenantRes = await sendSignedWebhook({
      eventId: 'evt_cross_1',
      websiteId: websiteA.id,
      tenantId: websiteB.tenantId,
      rasviyoOrderId: orderId,
      status: 'ACCEPTED',
    });
    assert.equal(crossTenantRes.status, 403);

    // Valid kitchen lifecycle progression via SDK webhook signer
    const kitchenSteps: Array<{ eventId: string; status: string; version: number }> = [
      { eventId: 'evt_k_1', status: 'ACCEPTED', version: 2 },
      { eventId: 'evt_k_2', status: 'PREPARING', version: 3 },
      { eventId: 'evt_k_3', status: 'READY', version: 4 },
      { eventId: 'evt_k_4', status: 'OUT_FOR_DELIVERY', version: 5 },
      { eventId: 'evt_k_5', status: 'DELIVERED', version: 6 },
    ];
    for (const step of kitchenSteps) {
      const signed = signOrderStatusWebhookEvent(stateA.webhookSecret, {
        eventId: step.eventId,
        websiteId: websiteA.id,
        tenantId: websiteA.tenantId,
        rasviyoOrderId: orderId,
        externalOrderId: extId,
        status: step.status,
        version: step.version,
      });
      const r = await fetch(`${rasviyoUrl}/api/v1/connect/webhooks/order-status`, {
        method: 'POST',
        headers: signed.headers,
        body: signed.rawBody,
      });
      assert.equal(r.status, 200);
    }
    assert.equal(orderSyncStore.mappings.get(orderId)?.fulfillmentStatus, 'DELIVERED');
    assert.equal(db.orders.get(orderId)?.orderState, 'DELIVERED');

    // Duplicate webhook -> idempotently deduplicated
    const dupRes = await sendSignedWebhook({
      eventId: 'evt_k_5',
      websiteId: websiteA.id,
      tenantId: websiteA.tenantId,
      rasviyoOrderId: orderId,
      status: 'DELIVERED',
      version: 6,
    });
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.json.data.reason, 'DUPLICATE_IGNORED');

    // Out-of-order / regressive status event (DELIVERED -> ACCEPTED) -> ignored safely
    const outOfOrder = await sendSignedWebhook({
      eventId: 'evt_ooo_1',
      websiteId: websiteA.id,
      tenantId: websiteA.tenantId,
      rasviyoOrderId: orderId,
      status: 'ACCEPTED',
      version: 3,
    });
    assert.equal(outOfOrder.status, 200);
    assert.equal(outOfOrder.json.data.ignored, true);
    assert.equal(orderSyncStore.mappings.get(orderId)?.fulfillmentStatus, 'DELIVERED');

    // Infinite loop guard (same origin & duplicate status)
    const loopGuard = applyNormalizedOrderUpdate({
      rasviyoOrderId: orderId,
      websiteId: websiteA.id,
      nextStatus: 'DELIVERED',
      origin: 'RASVIYO_SYSTEM',
      eventVersion: 6,
    });
    assert.equal(loopGuard.applied, false);

    // Payment sync & refund reconciliation separate from fulfillment status
    const connA = createUniversalOrderConnector(websiteA);
    const payRes = await connA.synchronizePayment(extId, {
      paymentStatus: 'REFUNDED',
      refundStatus: 'REFUNDED',
      reference: `ref_${orderId}`,
      amountMinor: 32000,
    });
    assert.equal(payRes.synchronized, true);

    const refundHook = await sendSignedWebhook({
      eventId: 'evt_refund_1',
      websiteId: websiteA.id,
      tenantId: websiteA.tenantId,
      rasviyoOrderId: orderId,
      externalOrderId: extId,
      paymentStatus: 'REFUNDED',
      refundStatus: 'REFUNDED',
      version: 7,
    });
    assert.equal(refundHook.status, 200);
    assert.equal(orderSyncStore.mappings.get(orderId)?.paymentStatus, 'REFUNDED');
    assert.equal(orderSyncStore.mappings.get(orderId)?.refundStatus, 'REFUNDED');
    assert.equal(db.orders.get(orderId)?.paymentState, 'FULLY_REFUNDED');
    assert.equal(orderSyncStore.mappings.get(orderId)?.fulfillmentStatus, 'DELIVERED');
  });

  it('24-25. Cancellation sync, SSRF protection on non-sandbox URLs, sensitive card scrubbing, Admin Overview/Timeline/Reconcile & Customer SSE', async () => {
    // 1. Sensitive payment field scrubbing
    const scrubbed = sanitizePayloadForOutbound({
      schemaVersion: '2.0',
      rasviyoOrderId: 'ord_scrub',
      cardNumber: '4111-1111-1111-1111',
      cvv: '999',
      payment: { method: 'CARD', status: 'CAPTURED', reference: 'pay_123', cardPin: '1234' },
    } as any) as any;
    assert.equal(scrubbed.cardNumber, undefined);
    assert.equal(scrubbed.cvv, undefined);
    assert.equal(scrubbed.payment.cardPin, undefined);

    // 2. SSRF protection blocks private/loopback addresses for non-sandbox production websites
    const nonSandboxPrivate: ConnectWebsiteRecord = {
      ...websiteA,
      id: 'rcw_ssrf_prod',
      isSandbox: false,
      websiteUrl: 'http://169.254.169.254',
    };
    const ssrfConn = createUniversalOrderConnector(nonSandboxPrivate);
    const ssrfHealth = await ssrfConn.healthCheck();
    assert.equal(ssrfHealth.healthy, false);
    assert.ok((ssrfHealth.detail || '').includes('SSRF blocked'));

    // 3. Cancellation sync + restaurant rejection refund
    const cancelOrd = await placeCustomerOrder({
      outletId: websiteB.id,
      itemId: 'item_sync_b_1',
      quantity: 1,
      orderSource: 'RASVIYO_WEB',
    });
    const cId = cancelOrd.ordRes.json.data.id;
    await new Promise((r) => setTimeout(r, 120));
    const cMap = orderSyncStore.mappings.get(cId)!;
    const connB = createUniversalOrderConnector(websiteB);
    const cancelled = await connB.cancelOrder(cMap.externalOrderId!, 'Customer requested cancellation');
    assert.equal(cancelled.cancelled, true);
    assert.equal(stateB.ordersByExtId.get(cMap.externalOrderId!)?.status, 'CANCELLED');

    // Reconcile endpoint detects remote CANCELLED state and updates Rasviyo
    const recRes = await apiJson(rasviyoUrl, `/api/v1/admin/connect/order-sync/websites/${websiteB.id}/reconcile`, {
      method: 'POST',
      token: adminToken,
      body: {},
    });
    assert.equal(recRes.status, 200);
    assert.ok(recRes.json.data.reconciled >= 1);
    assert.equal(orderSyncStore.mappings.get(cId)?.fulfillmentStatus, 'CANCELLED');

    // 4. Admin Order Sync Overview, Settings, Test & Per-Order Timeline APIs
    const ov = await apiJson(rasviyoUrl, '/api/v1/admin/connect/order-sync/overview', { token: adminToken });
    assert.equal(ov.status, 200);
    assert.ok(ov.json.data.kpis.totalOrdersSynchronized >= 4);
    assert.ok(Array.isArray(ov.json.data.websites));

    const tl = await apiJson(rasviyoUrl, `/api/v1/admin/connect/order-sync/orders/${cId}/timeline`, { token: adminToken });
    assert.equal(tl.status, 200);
    assert.equal(tl.json.data.mapping.rasviyoOrderId, cId);
    assert.ok(tl.json.data.attempts.length >= 1);
    assert.ok(tl.json.data.history.length >= 1);

    const testConn = await apiJson(rasviyoUrl, `/api/v1/admin/connect/order-sync/websites/${websiteA.id}/test`, {
      method: 'POST',
      token: adminToken,
      body: {},
    });
    assert.equal(testConn.status, 200);
    assert.equal(testConn.json.data.health.healthy, true);

    // 5. Customer real-time SSE endpoint streams initial snapshot cleanly
    const sseController = new AbortController();
    const sseResp = await fetch(`${rasviyoUrl}/api/v1/orders/${cId}/stream`, {
      headers: { authorization: `Bearer ${customerToken}` },
      signal: sseController.signal,
    });
    assert.equal(sseResp.status, 200);
    assert.ok((sseResp.headers.get('content-type') || '').includes('text/event-stream'));
    const reader = sseResp.body!.getReader();
    const firstChunk = await reader.read();
    const text = new TextDecoder().decode(firstChunk.value);
    assert.ok(text.includes('event: snapshot'), `Expected SSE snapshot event, got: ${text}`);
    sseController.abort();
  });
});
