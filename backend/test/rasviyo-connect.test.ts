import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, beforeEach, describe, it } from 'node:test';
import {
  createRasviyoConnectHandler,
  emitRasviyoWebhook,
  type ConnectCatalogPayload,
  type ConnectOrderRequest,
  type ConnectOrderResponse,
  type ConnectQuoteRequest,
} from '../../packages/rasviyo-connect-sdk/src/index.js';
import { createApp } from '../src/app.js';
import { totpCodeForCounter } from '../src/domain/mfa.js';
import { connectStore } from '../src/domain/rasviyoConnect.js';
import { decryptSecret, inspectEncryptedEnvelope } from '../src/domain/secrets.js';
import { db, SUPER_ADMIN_ID } from '../src/store/db.js';
import { platformDb } from '../src/store/platformDb.js';

interface MockWebsiteState {
  server: http.Server;
  url: string;
  secret?: string;
  grantCode?: string;
  getCredentialState: () => { apiKey?: string; keyVersion: number; revoked: boolean; webhookCallbackUrl?: string; provisionedAt?: string; rotatedAt?: string; revokedAt?: string };
  getActiveWebhookSecret: () => string;
  posTickets: { order: ConnectOrderRequest; res: ConnectOrderResponse }[];
  kdsTickets: { order: ConnectOrderRequest; res: ConnectOrderResponse }[];
  orders: Map<string, { status: string; req: ConnectOrderRequest; res: ConnectOrderResponse }>;
  itemPriceMinor: number;
  itemAvailable: boolean;
  itemStock: number;
  failNextOrderCreate: boolean;
}

function startRestaurantSdkServer(config: {
  merchantName: string;
  mode: 'SINGLE_TENANT' | 'MULTI_TENANT_HUB';
  secret?: string;
  authorizationGrantCode?: string;
  cityName: string;
  stateName: string;
  pinCode: string;
  tenants?: { tenantId: string; name: string; cityName: string; pinCode: string; itemId: string; itemName: string }[];
}): Promise<MockWebsiteState> {
  const state: Omit<MockWebsiteState, 'server' | 'url' | 'getCredentialState' | 'getActiveWebhookSecret'> = {
    secret: config.secret,
    grantCode: config.authorizationGrantCode,
    posTickets: [],
    kdsTickets: [],
    orders: new Map(),
    itemPriceMinor: 28000,
    itemAvailable: true,
    itemStock: 10,
    failNextOrderCreate: false,
  };

  let boundUrl = '';

  const handler = createRasviyoConnectHandler({
    merchantName: config.merchantName,
    get websiteUrl() {
      return boundUrl;
    },
    platformType: config.mode === 'MULTI_TENANT_HUB' ? 'nextjs' : 'node-express',
    mode: config.mode,
    apiSecret: config.secret,
    authorizationGrantCode: config.authorizationGrantCode,
    listTenants: async () =>
      (config.tenants ?? []).map((t) => ({ tenantId: t.tenantId, name: t.name, domain: `${t.tenantId}.local`, active: true })),
    getCatalog: async ({ tenantId }): Promise<ConnectCatalogPayload> => {
      const now = new Date().toISOString();
      if (config.mode === 'MULTI_TENANT_HUB' && config.tenants) {
        const subset = tenantId ? config.tenants.filter((t) => t.tenantId === tenantId) : config.tenants;
        return {
          tenantId,
          syncedAt: now,
          restaurants: subset.map((t) => ({
            tenantId: t.tenantId,
            externalRestaurantId: `rest_${t.tenantId}`,
            name: t.name,
            slug: t.tenantId,
            cuisines: ['North Indian', 'Biryani'],
            pureVeg: false,
            rating: 4.7,
            fssaiLicense: 'FSSAI-100200300',
            branches: [
              {
                externalBranchId: `br_${t.tenantId}`,
                branchName: `${t.name} Main`,
                address: `Main Market, ${t.cityName}`,
                countryCode: 'IN',
                stateName: config.stateName,
                districtName: t.cityName,
                cityName: t.cityName,
                localityName: 'Central',
                pinCode: t.pinCode,
                serviceablePinCodes: [t.pinCode],
                lat: 26.2183,
                lng: 78.1828,
                isOpen: true,
                deliveryRadiusKm: 10,
                avgPrepMinutes: 18,
                deliveryFeeMinor: 2500,
                packagingFeeMinor: 1500,
                openingHours: [{ day: 'MON', open: '10:00', close: '23:00' }],
              },
            ],
          })),
          categories: [{ externalCategoryId: 'cat_sig', name: 'Signature Dishes', sortOrder: 1, active: true }],
          items: subset.map((t) => ({
            tenantId: t.tenantId,
            externalItemId: t.itemId,
            externalRestaurantId: `rest_${t.tenantId}`,
            externalBranchId: `br_${t.tenantId}`,
            externalCategoryId: 'cat_sig',
            categoryName: 'Signature Dishes',
            name: t.itemName,
            description: `Freshly cooked ${t.itemName}`,
            dietLabel: 'VEG',
            imageUrl: 'https://images.unsplash.com/photo-1589302168068-964664d93dc0?w=400',
            basePriceMinor: state.itemPriceMinor + 4000,
            discountedPriceMinor: state.itemPriceMinor,
            taxBps: 500,
            available: state.itemAvailable,
            stockCount: state.itemStock,
            variants: [{ id: 'v_full', name: 'Full Portion', priceDeltaMinor: 0, available: true }],
            addons: [{ id: 'a_raita', name: 'Mint Raita', priceMinor: 3500, available: true }],
            offerText: 'FLAT 10% OFF',
            prepMinutes: 18,
            updatedAt: now,
          })),
          offers: [{ externalOfferId: 'off_1', title: 'FLAT 10% OFF', discountType: 'PERCENT', discountValue: 10, minOrderMinor: 15000, active: true }],
        };
      }

      return {
        tenantId: 'single_bistro',
        syncedAt: now,
        restaurants: [
          {
            tenantId: 'single_bistro',
            externalRestaurantId: 'rest_bistro_1',
            name: config.merchantName,
            slug: 'bombay-bistro',
            cuisines: ['Street Food', 'Fast Food'],
            pureVeg: true,
            rating: 4.6,
            fssaiLicense: 'FSSAI-999888777',
            branches: [
              {
                externalBranchId: 'br_bistro_1',
                branchName: `${config.merchantName} Colaba`,
                address: `Colaba Causeway, ${config.cityName}`,
                countryCode: 'IN',
                stateName: config.stateName,
                districtName: config.cityName,
                cityName: config.cityName,
                localityName: 'Colaba',
                pinCode: config.pinCode,
                serviceablePinCodes: [config.pinCode, '400002'],
                lat: 18.9067,
                lng: 72.8147,
                isOpen: true,
                deliveryRadiusKm: 8,
                avgPrepMinutes: 15,
                deliveryFeeMinor: 3000,
                packagingFeeMinor: 1000,
                openingHours: [{ day: 'MON', open: '09:00', close: '23:30' }],
              },
            ],
          },
        ],
        categories: [{ externalCategoryId: 'cat_bistro', name: 'Bistro Specials', sortOrder: 1, active: true }],
        items: [
          {
            tenantId: 'single_bistro',
            externalItemId: 'item_pav_bhaji',
            externalRestaurantId: 'rest_bistro_1',
            externalBranchId: 'br_bistro_1',
            externalCategoryId: 'cat_bistro',
            categoryName: 'Bistro Specials',
            name: 'Butter Pav Bhaji',
            description: 'Amul butter topped Mumbai street style pav bhaji',
            dietLabel: 'VEG',
            imageUrl: 'https://images.unsplash.com/photo-1606491956689-2ea866880c84?w=400',
            basePriceMinor: state.itemPriceMinor + 2000,
            discountedPriceMinor: state.itemPriceMinor,
            taxBps: 500,
            available: state.itemAvailable,
            stockCount: state.itemStock,
            variants: [{ id: 'v_cheese', name: 'Extra Cheese', priceDeltaMinor: 4000, available: true }],
            addons: [{ id: 'a_pav', name: 'Extra Butter Pav', priceMinor: 2500, available: true }],
            offerText: 'FREE BUTTER PAV',
            prepMinutes: 14,
            updatedAt: now,
          },
        ],
        offers: [{ externalOfferId: 'off_b1', title: 'FREE BUTTER PAV', discountType: 'FLAT', discountValue: 2500, minOrderMinor: 20000, active: true }],
      };
    },
    getQuote: async (req: ConnectQuoteRequest) => {
      const items = req.items.map((i) => ({
        externalItemId: i.externalItemId,
        name: i.externalItemId,
        available: state.itemAvailable && state.itemStock >= i.quantity,
        stockCount: state.itemStock,
        unitPriceMinor: state.itemPriceMinor,
        expectedUnitPriceMinor: i.expectedUnitPriceMinor,
        priceChanged: i.expectedUnitPriceMinor !== undefined && i.expectedUnitPriceMinor !== state.itemPriceMinor,
        lineTotalMinor: state.itemPriceMinor * i.quantity,
      }));
      const foodSubtotalMinor = items.reduce((s, i) => s + i.lineTotalMinor, 0);
      const packagingMinor = 1500;
      const deliveryFeeMinor = req.fulfillmentMode === 'PICKUP' ? 0 : 2500;
      const taxMinor = Math.round(((foodSubtotalMinor + packagingMinor) * 500) / 10000);
      return {
        serviceable: req.pinCode !== '999999',
        reason: req.pinCode === '999999' ? 'Outside restaurant delivery area' : undefined,
        currency: 'INR',
        items,
        foodSubtotalMinor,
        packagingMinor,
        deliveryFeeMinor,
        taxMinor,
        discountMinor: 0,
        totalMinor: foodSubtotalMinor + packagingMinor + deliveryFeeMinor + taxMinor,
        estimatedDeliveryMinutes: 28,
        quoteId: `qt_${Date.now()}`,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      };
    },
    createOrder: async (req: ConnectOrderRequest) => {
      if (state.failNextOrderCreate) {
        state.failNextOrderCreate = false;
        const err = new Error('Simulated POS printer offline (HTTP 503)') as Error & { statusCode?: number; code?: string };
        err.statusCode = 503;
        err.code = 'POS_UNAVAILABLE';
        throw err;
      }
      const extId = `EXT-${state.orders.size + 1001}`;
      const res: ConnectOrderResponse = {
        externalOrderId: extId,
        posTicketId: `POS-${state.orders.size + 501}`,
        kdsTicketId: `KDS-${state.orders.size + 101}`,
        status: 'ORDER_PLACED',
        estimatedDeliveryMinutes: 28,
        authoritativeTotalMinor: req.expectedTotalMinor,
      };
      state.orders.set(extId, { status: 'ORDER_PLACED', req, res });
      return res;
    },
    onPosOrder: (order, res) => {
      state.posTickets.push({ order, res });
    },
    onKitchenTvOrder: (order, res) => {
      state.kdsTickets.push({ order, res });
    },
    getOrderStatus: async (externalOrderId) => {
      const rec = state.orders.get(externalOrderId);
      return {
        externalOrderId,
        status: (rec?.status as ConnectOrderResponse['status']) ?? 'PREPARING',
        posTicketId: rec?.res.posTicketId,
        kdsTicketId: rec?.res.kdsTicketId,
        deliveryTracking: { riderName: 'Vikram Singh', riderPhone: '+919826099999', etaMinutes: 11, lat: 26.22, lng: 78.19 },
        updatedAt: new Date().toISOString(),
      };
    },
    cancelOrder: async (externalOrderId, reason) => {
      const rec = state.orders.get(externalOrderId);
      if (rec) rec.status = 'CANCELLED';
      return { cancelled: true, status: 'CANCELLED', reason };
    },
  });

  return new Promise((resolve) => {
    const server = http.createServer(handler.nodeListener);
    server.listen(0, '127.0.0.1', () => {
      const addr = server.address();
      if (!addr || typeof addr === 'string') throw new Error('Failed to bind mock website');
      boundUrl = `http://127.0.0.1:${addr.port}`;
      resolve(
        Object.assign(state, {
          server,
          url: boundUrl,
          getCredentialState: handler.getCredentialState,
          getActiveWebhookSecret: handler.getActiveWebhookSecret,
        })
      );
    });
  });
}

let rasviyoServer: http.Server;
let rasviyoBaseUrl = '';
let superAdminToken = '';
let hubSite: MockWebsiteState;
let bistroSite: MockWebsiteState;
let incompatibleSite: { server: http.Server; url: string };

async function api(method: string, path: string, opts?: { body?: unknown; token?: string; userId?: string; headers?: Record<string, string> }) {
  const headers: Record<string, string> = {
    'content-type': 'application/json',
    ...(opts?.token ? { authorization: `Bearer ${opts.token}` } : { 'x-demo-user-id': opts?.userId ?? 'u_cust_1' }),
    ...(opts?.headers ?? {}),
  };
  const res = await fetch(`${rasviyoBaseUrl}${path}`, {
    method,
    headers,
    body: opts?.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const body = await res.json();
  return { status: res.status, body };
}

async function loginSuperAdmin() {
  const step1 = await api('POST', '/api/v1/auth/login', {
    body: { identifier: 'gajendra.rawat@snssystem.com', password: process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@2026' },
  });
  const secret = db.users.get(SUPER_ADMIN_ID)!.mfaSecret!;
  const code = totpCodeForCounter(secret, Math.floor(Date.now() / 1000 / 30));
  const step2 = await api('POST', '/api/v1/auth/mfa/verify', { body: { challengeId: step1.body.data.challengeId, code } });
  return step2.body.data.accessToken as string;
}

before(async () => {
  rasviyoServer = createApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => rasviyoServer.once('listening', () => resolve()));
  const addr = rasviyoServer.address();
  if (!addr || typeof addr === 'string') throw new Error('Bind failed');
  rasviyoBaseUrl = `http://127.0.0.1:${addr.port}`;

  hubSite = await startRestaurantSdkServer({
    merchantName: 'Royal Kitchen Multi-Tenant Hub',
    mode: 'MULTI_TENANT_HUB',
    cityName: 'Gwalior',
    stateName: 'Madhya Pradesh',
    pinCode: '474002',
    tenants: [
      { tenantId: 'tenant_royal', name: 'Royal Biryani Hub', cityName: 'Gwalior', pinCode: '474002', itemId: 'item_biryani', itemName: 'Hyderabadi Dum Biryani' },
      { tenantId: 'tenant_spice', name: 'Spice Garden Express', cityName: 'Indore', pinCode: '452001', itemId: 'item_paneer', itemName: 'Paneer Lababdar Bowl' },
    ],
  });

  bistroSite = await startRestaurantSdkServer({
    merchantName: 'Bombay Bistro Express',
    mode: 'SINGLE_TENANT',
    cityName: 'Mumbai',
    stateName: 'Maharashtra',
    pinCode: '400001',
  });

  incompatibleSite = await new Promise((resolve) => {
    const server = http.createServer((_req, res) => {
      res.writeHead(200, { 'content-type': 'text/html' });
      res.end('<html><body><h1>Public Brochure Restaurant Site</h1></body></html>');
    });
    server.listen(0, '127.0.0.1', () => {
      const a = server.address();
      if (!a || typeof a === 'string') throw new Error('Bind failed');
      resolve({ server, url: `http://127.0.0.1:${a.port}` });
    });
  });
});

after(() => {
  rasviyoServer.close();
  hubSite.server.close();
  bistroSite.server.close();
  incompatibleSite.server.close();
});

beforeEach(async () => {
  db.reset();
  platformDb.reset();
  connectStore.reset();
  hubSite.posTickets.length = 0;
  hubSite.kdsTickets.length = 0;
  hubSite.orders.clear();
  hubSite.itemPriceMinor = 28000;
  hubSite.itemAvailable = true;
  hubSite.itemStock = 10;
  hubSite.failNextOrderCreate = false;

  bistroSite.posTickets.length = 0;
  bistroSite.kdsTickets.length = 0;
  bistroSite.orders.clear();
  bistroSite.itemPriceMinor = 22000;
  bistroSite.itemAvailable = true;
  bistroSite.itemStock = 8;
  bistroSite.failNextOrderCreate = false;

  superAdminToken = await loginSuperAdmin();
});

describe('Rasviyo Connect — Universal Restaurant Website Integration Engine', () => {
  it('completes 6-step zero-config onboarding for BOTH a Multi-Tenant Hub and an independent Single-Tenant Website, routes orders to POS & Kitchen TV, and prevents duplicate orders', async () => {
    // Step 1 & 2: Discover both compatible websites
    const discHub = await api('POST', '/api/v1/admin/connect/discover', { token: superAdminToken, body: { websiteUrl: hubSite.url } });
    assert.equal(discHub.status, 200);
    assert.equal(discHub.body.data.compatible, true);
    assert.equal(discHub.body.data.connectionMode, 'MULTI_TENANT_HUB');
    assert.equal(discHub.body.data.zeroConfigReady, true);

    const discBistro = await api('POST', '/api/v1/admin/connect/discover', { token: superAdminToken, body: { websiteUrl: bistroSite.url } });
    assert.equal(discBistro.status, 200);
    assert.equal(discBistro.body.data.compatible, true);
    assert.equal(discBistro.body.data.connectionMode, 'SDK_STANDARD');

    // Step 3: Authorize both websites with ZERO manual API keys/secrets (automatic 256-bit credential generation)
    const authHub = await api('POST', '/api/v1/admin/connect/websites', {
      token: superAdminToken,
      body: { websiteUrl: hubSite.url },
    });
    assert.equal(authHub.status, 201);
    const hubId = authHub.body.data.website.id as string;
    assert.equal(authHub.body.data.website.credentialSource, 'AUTO_GENERATED');
    assert.equal(authHub.body.data.website.encryptionAlgorithm, 'AES-256-GCM');
    assert.ok(String(authHub.body.data.website.apiKey).startsWith('rsv_live_'));
    assert.equal(hubSite.getCredentialState().apiKey, authHub.body.data.website.apiKey);

    const authBistro = await api('POST', '/api/v1/admin/connect/websites', {
      token: superAdminToken,
      body: { websiteUrl: bistroSite.url },
    });
    assert.equal(authBistro.status, 201);
    const bistroId = authBistro.body.data.website.id as string;
    assert.equal(authBistro.body.data.website.credentialSource, 'AUTO_GENERATED');
    assert.equal(bistroSite.getCredentialState().apiKey, authBistro.body.data.website.apiKey);

    // Step 4: Auto-Sync (Hub syncs 2 independent tenant brands via 1 connection; Bistro syncs 1 brand)
    const syncHub = await api('POST', `/api/v1/admin/connect/websites/${hubId}/sync`, { token: superAdminToken });
    assert.equal(syncHub.status, 200);
    assert.equal(syncHub.body.data.restaurantsSynced, 2);
    assert.equal(syncHub.body.data.itemsSynced, 2);

    const syncBistro = await api('POST', `/api/v1/admin/connect/websites/${bistroId}/sync`, { token: superAdminToken });
    assert.equal(syncBistro.status, 200);
    assert.equal(syncBistro.body.data.restaurantsSynced, 1);
    assert.equal(syncBistro.body.data.itemsSynced, 1);

    // Step 5: Test Integration
    const testHub = await api('POST', `/api/v1/admin/connect/websites/${hubId}/test`, { token: superAdminToken });
    assert.equal(testHub.status, 200);
    assert.equal(testHub.body.data.passed, true);

    const testBistro = await api('POST', `/api/v1/admin/connect/websites/${bistroId}/test`, { token: superAdminToken });
    assert.equal(testBistro.status, 200);
    assert.equal(testBistro.body.data.passed, true);

    // Step 6: Publish both on Rasviyo
    await api('POST', `/api/v1/admin/connect/websites/${hubId}/publish`, { token: superAdminToken, body: { published: true } });
    await api('POST', `/api/v1/admin/connect/websites/${bistroId}/publish`, { token: superAdminToken, body: { published: true } });

    // Unified Mobile & Web Catalog shows all 3 items across 3 cities/PINs with variants, add-ons, stock & hours
    const catAll = await api('GET', '/api/v1/connect/catalog');
    assert.equal(catAll.status, 200);
    assert.equal(catAll.body.data.total, 3);

    const catMumbai = await api('GET', '/api/v1/connect/catalog?pinCode=400001');
    assert.equal(catMumbai.body.data.total, 1);
    const pavBhaji = catMumbai.body.data.items[0];
    assert.equal(pavBhaji.name, 'Butter Pav Bhaji');
    assert.equal(pavBhaji.variants.length, 1);
    assert.equal(pavBhaji.addons.length, 1);

    // Customer places order inside Rasviyo -> routes to Bombay Bistro POS + Kitchen TV
    const idemKey = 'idem-order-mumbai-001';
    const orderRes = await api('POST', '/api/v1/connect/orders', {
      userId: 'u_cust_1',
      headers: { 'idempotency-key': idemKey },
      body: {
        pinCode: '400001',
        fulfillmentMode: 'DELIVERY',
        paymentMethod: 'UPI',
        paymentReference: 'UPI-TXN-998877',
        lines: [{ offerId: pavBhaji.offerId, quantity: 2, expectedUnitPriceMinor: 22000 }],
      },
    });
    assert.equal(orderRes.status, 201);
    assert.equal(orderRes.body.data.duplicatePrevented, false);
    assert.ok(orderRes.body.data.order.externalOrderId);
    assert.ok(orderRes.body.data.connectMeta.posTicketId);
    assert.ok(orderRes.body.data.connectMeta.kdsTicketId);
    assert.equal(bistroSite.posTickets.length, 1);
    assert.equal(bistroSite.kdsTickets.length, 1);

    // Duplicate order prevention: same Idempotency-Key returns cached order & NEVER duplicates POS/KDS ticket
    const dupRes = await api('POST', '/api/v1/connect/orders', {
      userId: 'u_cust_1',
      headers: { 'idempotency-key': idemKey },
      body: {
        pinCode: '400001',
        fulfillmentMode: 'DELIVERY',
        paymentMethod: 'UPI',
        paymentReference: 'UPI-TXN-998877',
        lines: [{ offerId: pavBhaji.offerId, quantity: 2, expectedUnitPriceMinor: 22000 }],
      },
    });
    assert.equal(dupRes.status, 200);
    assert.equal(dupRes.body.data.duplicatePrevented, true);
    assert.equal(dupRes.body.data.order.id, orderRes.body.data.order.id);
    assert.equal(bistroSite.posTickets.length, 1);
    assert.equal(bistroSite.kdsTickets.length, 1);
  });

  it('rejects stale prices & out-of-stock items while auto-refreshing Rasviyo catalog, handles real-time HMAC webhooks, cancellation, and upstream API failure refunds', async () => {
    const auth = await api('POST', '/api/v1/admin/connect/websites', {
      token: superAdminToken,
      body: { websiteUrl: bistroSite.url, autoSync: true, autoPublish: true },
    });
    assert.equal(auth.status, 201);
    const websiteId = auth.body.data.website.id as string;
    const rawWebhookSecret = bistroSite.getActiveWebhookSecret();
    const catalog = await api('GET', '/api/v1/connect/catalog?pinCode=400001');
    const offerId = catalog.body.data.items[0].offerId as string;

    // 1. Stale price protection: restaurant raises price on POS to ₹260 (26000 minor)
    bistroSite.itemPriceMinor = 26000;
    const staleRes = await api('POST', '/api/v1/connect/orders', {
      userId: 'u_cust_1',
      headers: { 'idempotency-key': 'idem-stale-price-1' },
      body: {
        pinCode: '400001',
        paymentMethod: 'UPI',
        paymentReference: 'UPI-STALE-1',
        lines: [{ offerId, quantity: 1, expectedUnitPriceMinor: 22000 }],
      },
    });
    assert.equal(staleRes.status, 409);
    assert.equal(staleRes.body.error.code, 'STALE_PRICE');
    assert.equal(staleRes.body.error.details.liveUnitPriceMinor, 26000);
    // Verify Rasviyo catalog automatically updated to ₹260
    const refreshedCat = await api('GET', '/api/v1/connect/catalog?pinCode=400001');
    assert.equal(refreshedCat.body.data.items[0].discountedPriceMinor, 26000);

    // 2. Out-of-stock / unavailable item rejection + auto-refresh
    bistroSite.itemAvailable = false;
    bistroSite.itemStock = 0;
    const oosRes = await api('POST', '/api/v1/connect/orders', {
      userId: 'u_cust_1',
      headers: { 'idempotency-key': 'idem-oos-1' },
      body: {
        pinCode: '400001',
        paymentMethod: 'UPI',
        paymentReference: 'UPI-OOS-1',
        lines: [{ offerId, quantity: 1, expectedUnitPriceMinor: 26000 }],
      },
    });
    assert.equal(oosRes.status, 409);
    assert.equal(oosRes.body.error.code, 'ITEM_UNAVAILABLE');
    const oosCat = await api('GET', '/api/v1/connect/catalog?pinCode=400001');
    assert.equal(oosCat.body.data.items[0].available, false);

    // 3. Real-time signed webhook restores availability & updates price
    bistroSite.itemAvailable = true;
    bistroSite.itemStock = 15;
    const badWh = await emitRasviyoWebhook({
      rasviyoWebhookUrl: `${rasviyoBaseUrl}/api/v1/connect/webhooks/${websiteId}`,
      webhookSecret: 'wrong_secret',
      event: 'menu.availability.updated',
      payload: { externalItemId: 'item_pav_bhaji', available: true, stockCount: 15 },
    });
    assert.equal(badWh.status, 401);

    const goodWh = await emitRasviyoWebhook({
      rasviyoWebhookUrl: `${rasviyoBaseUrl}/api/v1/connect/webhooks/${websiteId}`,
      webhookSecret: rawWebhookSecret,
      event: 'menu.item.updated',
      payload: { externalItemId: 'item_pav_bhaji', available: true, stockCount: 15, discountedPriceMinor: 26000 },
    });
    assert.equal(goodWh.status, 200);

    // 4. Place valid order & test real-time status webhook + polling + cancellation
    const okOrder = await api('POST', '/api/v1/connect/orders', {
      userId: 'u_cust_1',
      headers: { 'idempotency-key': 'idem-live-status-1' },
      body: {
        pinCode: '400001',
        paymentMethod: 'UPI',
        paymentReference: 'UPI-OK-99',
        lines: [{ offerId, quantity: 1, expectedUnitPriceMinor: 26000 }],
      },
    });
    assert.equal(okOrder.status, 201);
    const orderId = okOrder.body.data.order.id as string;
    const extOrderId = okOrder.body.data.order.externalOrderId as string;

    const statusWh = await emitRasviyoWebhook({
      rasviyoWebhookUrl: `${rasviyoBaseUrl}/api/v1/connect/webhooks/${websiteId}`,
      webhookSecret: rawWebhookSecret,
      event: 'order.status.updated',
      payload: {
        externalOrderId: extOrderId,
        status: 'OUT_FOR_DELIVERY',
        deliveryTracking: { riderName: 'Rajesh Kumar', riderPhone: '+919820012345', etaMinutes: 9, lat: 18.91, lng: 72.82 },
      },
    });
    assert.equal(statusWh.status, 200);

    const fetched = await api('GET', `/api/v1/connect/orders/${orderId}`, { userId: 'u_cust_1' });
    assert.equal(fetched.body.data.order.status, 'OUT_FOR_DELIVERY');
    assert.equal(fetched.body.data.order.riderInfo.name, 'Rajesh Kumar');

    const cancelled = await api('POST', `/api/v1/connect/orders/${orderId}/cancel`, {
      userId: 'u_cust_1',
      body: { reason: 'Changed mind' },
    });
    assert.equal(cancelled.status, 200);
    assert.equal(cancelled.body.data.order.status, 'CANCELLED');
    assert.equal(cancelled.body.data.order.paymentState, 'REFUNDED');

    // 5. Upstream POS outage recovery: prepaid order auto-refunded & error logged
    bistroSite.failNextOrderCreate = true;
    const failRes = await api('POST', '/api/v1/connect/orders', {
      userId: 'u_cust_1',
      headers: { 'idempotency-key': 'idem-pos-down-1' },
      body: {
        pinCode: '400001',
        paymentMethod: 'UPI',
        paymentReference: 'UPI-REFUND-TEST',
        lines: [{ offerId, quantity: 1, expectedUnitPriceMinor: 26000 }],
      },
    });
    assert.equal(failRes.status, 201);
    assert.equal(failRes.body.data.order.status, 'REFUNDED');
    assert.equal(failRes.body.data.order.refundedMinor, failRes.body.data.order.totalMinor);
  });

  it('honestly flags incompatible websites and provides AI-assisted onboarding, field mapping & error diagnosis', async () => {
    const disc = await api('POST', '/api/v1/admin/connect/discover', {
      token: superAdminToken,
      body: { websiteUrl: incompatibleSite.url },
    });
    assert.equal(disc.status, 200);
    assert.equal(disc.body.data.compatible, false);
    assert.ok(disc.body.data.missingCapabilities.includes('IDEMPOTENT_ORDER_API'));

    const aiDoc = await api('POST', '/api/v1/admin/connect/ai/analyze-docs', {
      token: superAdminToken,
      body: {
        websiteUrl: incompatibleSite.url,
        merchantName: 'Public Brochure Cafe',
        sampleEndpoints: ['GET /api/v1/restaurants', 'GET /api/v1/menus'],
        authDescription: 'API key via x-api-key header',
      },
    });
    assert.equal(aiDoc.status, 200);
    assert.equal(aiDoc.body.data.inferredAuthMethod, 'API_KEY');
    assert.equal(aiDoc.body.data.directOrderingReady, false);
    assert.ok(aiDoc.body.data.missingCapabilities.some((m: { capability: string }) => m.capability === 'ORDER_PLACEMENT'));

    const aiMap = await api('POST', '/api/v1/admin/connect/ai/suggest-mappings', {
      token: superAdminToken,
      body: {
        entityType: 'MENU_ITEM',
        samplePayload: { dish_id: 'd1', dish_name: 'Dal Makhani', sale_price: 240, is_available: true, stock_qty: 12, food_type: 'veg' },
      },
    });
    assert.equal(aiMap.status, 200);
    assert.ok(aiMap.body.data.suggestions.length >= 5);

    const aiDiag = await api('POST', '/api/v1/admin/connect/ai/diagnose-error', {
      token: superAdminToken,
      body: { httpStatus: 409, errorCode: 'STALE_PRICE', message: 'Price mismatch detected during live quote verification' },
    });
    assert.equal(aiDiag.status, 200);
    assert.equal(aiDiag.body.data.category, 'STALE_PRICE');
    assert.equal(aiDiag.body.data.safeToAutoRetry, false);
  });

  it('auto-generates 256-bit AES-256-GCM credentials via one-time grant code, never leaks secrets, rotates atomically on both systems, revokes cleanly, and encrypts third-party provider secrets', async () => {
    const grantSite = await startRestaurantSdkServer({
      merchantName: 'Grant Protected Tandoor',
      mode: 'SINGLE_TENANT',
      authorizationGrantCode: 'PAIR-2026-SECURE-9911',
      cityName: 'Jaipur',
      stateName: 'Rajasthan',
      pinCode: '302001',
    });

    try {
      // 1. Wrong grant code is rejected by restaurant authorization endpoint (403 Forbidden)
      const badAuth = await api('POST', '/api/v1/admin/connect/websites', {
        token: superAdminToken,
        body: { websiteUrl: grantSite.url, authorizationGrantCode: 'WRONG-CODE' },
      });
      assert.equal(badAuth.status, 403);

      // 2. Valid one-time grant code auto-generates unique API key + 256-bit secrets & establishes on BOTH systems
      const goodAuth = await api('POST', '/api/v1/admin/connect/websites', {
        token: superAdminToken,
        body: { websiteUrl: grantSite.url, authorizationGrantCode: 'PAIR-2026-SECURE-9911', autoSync: true },
      });
      assert.equal(goodAuth.status, 201);
      const siteId = goodAuth.body.data.website.id as string;
      const stored = connectStore.websites.get(siteId)!;

      // Verify 256-bit cryptographic strength (64 hex chars = 32 bytes = 256 bits)
      const rawApiSecretV1 = decryptSecret(stored.apiSecretEnc);
      const rawWebhookSecretV1 = decryptSecret(stored.webhookSecretEnc);
      assert.match(rawApiSecretV1, /^[0-9a-f]{64}$/);
      assert.match(rawWebhookSecretV1, /^whsec_[0-9a-f]{64}$/);
      assert.equal(grantSite.getActiveWebhookSecret(), rawWebhookSecretV1);
      assert.equal(grantSite.getCredentialState().apiKey, stored.apiKey);

      // Verify AES-256-GCM envelope has unique 96-bit IV (24 hex chars) & 128-bit authTag (32 hex chars) per secret
      const envApi = inspectEncryptedEnvelope(stored.apiSecretEnc);
      const envWh = inspectEncryptedEnvelope(stored.webhookSecretEnc);
      assert.equal(envApi.algorithm, 'aes-256-gcm');
      assert.equal(envApi.ivHexLength, 24);
      assert.equal(envApi.authTagHexLength, 32);
      assert.notEqual(stored.apiSecretEnc.split(':')[2], stored.webhookSecretEnc.split(':')[2]);

      // Verify NO plaintext secret is ever exposed in authorize, list, or credential metadata responses
      const credMeta = await api('GET', `/api/v1/admin/connect/websites/${siteId}/credentials`, { token: superAdminToken });
      assert.equal(credMeta.status, 200);
      assert.equal(credMeta.body.data.encryption.algorithm, 'aes-256-gcm');
      assert.equal(credMeta.body.data.encryption.ivHexLength, 24);
      assert.equal(credMeta.body.data.encryption.authTagHexLength, 32);
      const serializedResponses = JSON.stringify([goodAuth.body, credMeta.body]);
      assert.equal(serializedResponses.includes(rawApiSecretV1), false);
      assert.equal(serializedResponses.includes(rawWebhookSecretV1), false);

      // 3. Replaying the same one-time grant code is rejected (403 Forbidden)
      const replayAuth = await api('POST', '/api/v1/admin/connect/websites', {
        token: superAdminToken,
        body: { websiteUrl: grantSite.url, authorizationGrantCode: 'PAIR-2026-SECURE-9911' },
      });
      assert.equal(replayAuth.status, 403);

      // 4. Connection test passes with v1 auto-generated credentials
      const testV1 = await api('POST', `/api/v1/admin/connect/websites/${siteId}/test`, { token: superAdminToken });
      assert.equal(testV1.status, 200);
      assert.equal(testV1.body.data.passed, true);

      // 5. Dual-system Credential Rotation -> v2 on both Rasviyo & restaurant website
      const rotated = await api('POST', `/api/v1/admin/connect/websites/${siteId}/credentials/rotate`, { token: superAdminToken });
      assert.equal(rotated.status, 200);
      assert.equal(rotated.body.data.keyVersion, 2);
      assert.notEqual(rotated.body.data.apiKey, goodAuth.body.data.website.apiKey);
      assert.equal(grantSite.getCredentialState().keyVersion, 2);
      assert.equal(grantSite.getCredentialState().apiKey, rotated.body.data.apiKey);

      const rawApiSecretV2 = decryptSecret(connectStore.websites.get(siteId)!.apiSecretEnc);
      const rawWebhookSecretV2 = decryptSecret(connectStore.websites.get(siteId)!.webhookSecretEnc);
      assert.notEqual(rawApiSecretV2, rawApiSecretV1);
      assert.notEqual(rawWebhookSecretV2, rawWebhookSecretV1);
      assert.equal(JSON.stringify(rotated.body).includes(rawApiSecretV2), false);

      // Old webhook secret fails after rotation; new v2 webhook secret succeeds
      const oldWh = await emitRasviyoWebhook({
        rasviyoWebhookUrl: `${rasviyoBaseUrl}/api/v1/connect/webhooks/${siteId}`,
        webhookSecret: rawWebhookSecretV1,
        event: 'menu.availability.updated',
        payload: { externalItemId: 'item_pav_bhaji', available: true, stockCount: 5 },
      });
      assert.equal(oldWh.status, 401);

      const newWh = await emitRasviyoWebhook({
        rasviyoWebhookUrl: `${rasviyoBaseUrl}/api/v1/connect/webhooks/${siteId}`,
        webhookSecret: rawWebhookSecretV2,
        event: 'menu.availability.updated',
        payload: { externalItemId: 'item_pav_bhaji', available: true, stockCount: 5 },
      });
      assert.equal(newWh.status, 200);

      // Connection test passes with rotated v2 credentials
      const testV2 = await api('POST', `/api/v1/admin/connect/websites/${siteId}/test`, { token: superAdminToken });
      assert.equal(testV2.status, 200);
      assert.equal(testV2.body.data.passed, true);

      // 6. Dual-system Credential Revocation -> immediately blocks sync, test, and webhooks
      const revoked = await api('POST', `/api/v1/admin/connect/websites/${siteId}/credentials/revoke`, {
        token: superAdminToken,
        body: { reason: 'Security drill revocation' },
      });
      assert.equal(revoked.status, 200);
      assert.equal(revoked.body.data.credentialStatus, 'REVOKED');
      assert.equal(grantSite.getCredentialState().revoked, true);

      const syncAfterRevoke = await api('POST', `/api/v1/admin/connect/websites/${siteId}/sync`, { token: superAdminToken });
      assert.equal(syncAfterRevoke.status, 401);

      const whAfterRevoke = await emitRasviyoWebhook({
        rasviyoWebhookUrl: `${rasviyoBaseUrl}/api/v1/connect/webhooks/${siteId}`,
        webhookSecret: rawWebhookSecretV2,
        event: 'menu.availability.updated',
        payload: { externalItemId: 'item_pav_bhaji', available: true, stockCount: 5 },
      });
      assert.equal(whAfterRevoke.status, 401);

      // 7. Third-party integration accepts provider-issued credentials and encrypts automatically
      const providerAuth = await api('POST', '/api/v1/admin/connect/websites', {
        token: superAdminToken,
        body: {
          websiteUrl: incompatibleSite.url,
          merchantName: 'Third-Party POS Provider',
          connectionMode: 'CUSTOM_AI_MAPPED',
          apiKey: 'provider_client_9981',
          apiSecret: 'provider_issued_secret_xyz_9981',
        },
      });
      assert.equal(providerAuth.status, 201);
      assert.equal(providerAuth.body.data.website.credentialSource, 'PROVIDER_ISSUED');
      assert.equal(providerAuth.body.data.website.apiKey, 'provider_client_9981');
      assert.equal(JSON.stringify(providerAuth.body).includes('provider_issued_secret_xyz_9981'), false);
      const provStored = connectStore.websites.get(providerAuth.body.data.website.id)!;
      assert.equal(decryptSecret(provStored.apiSecretEnc), 'provider_issued_secret_xyz_9981');
      assert.equal(inspectEncryptedEnvelope(provStored.apiSecretEnc).algorithm, 'aes-256-gcm');

      // 8. Verify complete credential audit trail in connectStore.auditLog (and verify zero secret leakage in audit logs)
      const auditActions = connectStore.auditLog.map((a) => a.action);
      assert.ok(auditActions.includes('CONNECT_CREDENTIALS_AUTO_PROVISIONED'));
      assert.ok(auditActions.includes('CONNECT_WEBSITE_AUTHORIZED'));
      assert.ok(auditActions.includes('CONNECT_CREDENTIALS_ROTATED'));
      assert.ok(auditActions.includes('CONNECT_CREDENTIALS_REVOKED'));
      assert.ok(auditActions.includes('CONNECT_WEBSITE_TESTED'));
      const serializedAudits = JSON.stringify(connectStore.auditLog);
      assert.equal(serializedAudits.includes(rawApiSecretV1), false);
      assert.equal(serializedAudits.includes(rawApiSecretV2), false);
      assert.equal(serializedAudits.includes(rawWebhookSecretV1), false);
      assert.equal(serializedAudits.includes(rawWebhookSecretV2), false);
      assert.equal(serializedAudits.includes('provider_issued_secret_xyz_9981'), false);
    } finally {
      grantSite.server.close();
    }
  });

  it('auto-detects native Khana Khajana Multi-Tenant Hub, enforces verification before activation, routes orders to POS with signed status webhooks back, blocks fake third-party creds, and generates reviewable AI adapters', async () => {
    // 1. Discover our own Khana Khajana backend directly via /.well-known/rasviyo-connect.json
    const discKk = await api('POST', '/api/v1/admin/connect/discover', {
      token: superAdminToken,
      body: { websiteUrl: rasviyoBaseUrl },
    });
    assert.equal(discKk.status, 200);
    assert.equal(discKk.body.data.compatible, true);
    assert.equal(discKk.body.data.connectionMode, 'MULTI_TENANT_HUB');
    assert.equal(discKk.body.data.isOwnInfrastructure, true);
    assert.equal(discKk.body.data.recommendedPath, 'CENTRALIZED_MULTI_TENANT_HUB');
    assert.ok(String(discKk.body.data.detectedTechnology).includes('Khana Khajana'));
    assert.equal(discKk.body.data.missingCapabilities.length, 0);
    assert.ok(discKk.body.data.detectedCapabilities.includes('RASVIYO_CONNECT_DISCOVERY_MANIFEST'));
    assert.ok(discKk.body.data.detectedCapabilities.includes('AUTHORIZED_CATALOG_API'));
    assert.ok(discKk.body.data.detectedCapabilities.includes('LIVE_QUOTE_VERIFICATION'));
    assert.ok(discKk.body.data.detectedCapabilities.includes('IDEMPOTENT_ORDER_API'));
    assert.ok(discKk.body.data.detectedCapabilities.includes('SIGNED_WEBHOOKS'));

    // 2. Issue one-time merchant pairing grant code & authorize with ZERO manual merchant name or API secret
    const pair = await api('POST', '/api/v1/admin/connect/khana-khajana/pairing-code', { token: superAdminToken });
    assert.equal(pair.status, 201);
    assert.ok(String(pair.body.data.grantCode).startsWith('KK-PAIR-'));

    const authKk = await api('POST', '/api/v1/admin/connect/websites', {
      token: superAdminToken,
      body: { websiteUrl: rasviyoBaseUrl, authorizationGrantCode: pair.body.data.grantCode },
    });
    assert.equal(authKk.status, 201);
    const kkSiteId = authKk.body.data.website.id as string;
    assert.equal(authKk.body.data.website.credentialSource, 'AUTO_GENERATED');
    assert.equal(authKk.body.data.website.brandProfile.brandName, 'Khana Khajana');

    // 3. Requirement 40: NEVER allow activation/connected status before catalog & order connectivity are verified
    const prematurePub = await api('POST', `/api/v1/admin/connect/websites/${kkSiteId}/publish`, {
      token: superAdminToken,
      body: { published: true },
    });
    assert.equal(prematurePub.status, 422);
    assert.equal(prematurePub.body.error.code, 'VERIFICATION_REQUIRED');

    // 4. Sync all Khana Khajana outlets & menus + auto-populate brandProfile address/city/branches
    const syncKk = await api('POST', `/api/v1/admin/connect/websites/${kkSiteId}/sync`, { token: superAdminToken });
    assert.equal(syncKk.status, 200);
    assert.ok(syncKk.body.data.restaurantsSynced >= 1);
    assert.ok(syncKk.body.data.itemsSynced >= 1);

    // 5. Run live Connection Test (verifies health, catalog access, quote, order connectivity)
    const testKk = await api('POST', `/api/v1/admin/connect/websites/${kkSiteId}/test`, { token: superAdminToken });
    assert.equal(testKk.status, 200);
    assert.equal(testKk.body.data.passed, true);
    assert.equal(testKk.body.data.catalogCheck.ok, true);
    assert.equal(testKk.body.data.orderConnectivityCheck.ok, true);

    // 6. Now Activate Live succeeds!
    const pubKk = await api('POST', `/api/v1/admin/connect/websites/${kkSiteId}/publish`, {
      token: superAdminToken,
      body: { published: true },
    });
    assert.equal(pubKk.status, 200);
    assert.equal(pubKk.body.data.website.published, true);
    assert.ok(pubKk.body.data.website.brandProfile.city);

    // 7. Complete customer ordering workflow through Rasviyo -> Khana Khajana POS -> Partner Accept -> Signed Webhook back to Rasviyo
    const cat = await api('GET', `/api/v1/connect/catalog?websiteId=${kkSiteId}`);
    assert.equal(cat.status, 200);
    assert.ok(cat.body.data.items.length >= 1);
    const firstOffer = cat.body.data.items[0];

    const ord = await api('POST', '/api/v1/connect/orders', {
      userId: 'u_cust_1',
      headers: { 'idempotency-key': 'idem-kk-e2e-001' },
      body: {
        pinCode: firstOffer.pinCode || '474002',
        fulfillmentMode: 'DELIVERY',
        paymentMethod: 'UPI',
        paymentReference: 'UPI-KK-E2E-1',
        lines: [{ offerId: firstOffer.offerId, quantity: 1, expectedUnitPriceMinor: firstOffer.discountedPriceMinor }],
      },
    });
    assert.equal(ord.status, 201);
    const kkOrderId = ord.body.data.order.externalOrderId as string;
    const rasviyoOrderId = ord.body.data.order.id as string;
    assert.ok(db.orders.has(kkOrderId), 'Order must exist in Khana Khajana POS db.orders');

    // Partner POS accepts order -> triggers signed order.status.updated webhook back to Rasviyo
    const partnerOwner = Array.from(db.users.values()).find((u) => u.roles.includes('PARTNER_OWNER'))!;
    const kkOrderRec = db.orders.get(kkOrderId)!;
    if (!partnerOwner.outletIds.includes(kkOrderRec.outletId)) {
      partnerOwner.outletIds.push(kkOrderRec.outletId);
    }
    const acc = await api('POST', `/api/v1/partner/orders/${kkOrderId}/accept`, {
      userId: partnerOwner.id,
      body: { estimatedPrepMin: 15, estimatedPrepMax: 20 },
    });
    assert.equal(acc.status, 200);

    // Wait briefly for async signed webhook callback to settle, then verify Rasviyo order synced to ACCEPTED
    await new Promise((r) => setTimeout(r, 80));
    const syncedOrd = await api('GET', `/api/v1/connect/orders/${rasviyoOrderId}`, { userId: 'u_cust_1' });
    assert.equal(syncedOrd.status, 200);
    assert.equal(syncedOrd.body.data.order.status, 'ACCEPTED');

    // 8. Requirement 30 & 31: Reject third-party integration without provider-issued credentials (never generate fake creds)
    const fakeThirdParty = await api('POST', '/api/v1/admin/connect/websites', {
      token: superAdminToken,
      body: { websiteUrl: incompatibleSite.url, merchantName: 'External POS', connectionMode: 'CUSTOM_AI_MAPPED' },
    });
    assert.equal(fakeThirdParty.status, 400);
    assert.equal(fakeThirdParty.body.error.code, 'PROVIDER_CREDENTIALS_REQUIRED');

    // 9. Verify .env AI config status (no key leakage) & AI Adapter Generation (Next.js + Laravel)
    const aiCfg = await api('GET', '/api/v1/admin/connect/ai/config', { token: superAdminToken });
    assert.equal(aiCfg.status, 200);
    assert.equal('apiKey' in aiCfg.body.data, false);

    const adpNext = await api('POST', '/api/v1/admin/connect/ai/generate-adapter', {
      token: superAdminToken,
      body: {
        websiteUrl: incompatibleSite.url,
        merchantName: 'External Bistro',
        targetRuntime: 'nextjs',
        endpoints: { menu: '/api/v2/dishes', quote: '/api/v2/quote', orderCreate: '/api/v2/orders' },
      },
    });
    assert.equal(adpNext.status, 200);
    assert.equal(adpNext.body.data.language, 'typescript');
    assert.ok(String(adpNext.body.data.adapterCode).includes('createRasviyoConnectHandler'));

    const adpLaravel = await api('POST', '/api/v1/admin/connect/ai/generate-adapter', {
      token: superAdminToken,
      body: {
        websiteUrl: incompatibleSite.url,
        merchantName: 'External Bistro',
        targetRuntime: 'laravel',
      },
    });
    assert.equal(adpLaravel.status, 200);
    assert.equal(adpLaravel.body.data.language, 'php');
    assert.ok(String(adpLaravel.body.data.adapterCode).includes('RasviyoConnectController'));
  });
});
