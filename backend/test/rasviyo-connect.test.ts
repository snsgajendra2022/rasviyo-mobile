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
import { decryptSecret } from '../src/domain/secrets.js';
import { db, SUPER_ADMIN_ID } from '../src/store/db.js';
import { platformDb } from '../src/store/platformDb.js';

interface MockWebsiteState {
  server: http.Server;
  url: string;
  secret: string;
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
  secret: string;
  cityName: string;
  stateName: string;
  pinCode: string;
  tenants?: { tenantId: string; name: string; cityName: string; pinCode: string; itemId: string; itemName: string }[];
}): Promise<MockWebsiteState> {
  const state: Omit<MockWebsiteState, 'server' | 'url'> = {
    secret: config.secret,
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
      resolve(Object.assign(state, { server, url: boundUrl }));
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
    secret: 'hub_secret_key_2026_strong',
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
    secret: 'bistro_secret_key_2026_strong',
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

    // Step 3: Authorize both websites
    const authHub = await api('POST', '/api/v1/admin/connect/websites', {
      token: superAdminToken,
      body: { websiteUrl: hubSite.url, apiSecret: hubSite.secret },
    });
    assert.equal(authHub.status, 201);
    const hubId = authHub.body.data.website.id as string;

    const authBistro = await api('POST', '/api/v1/admin/connect/websites', {
      token: superAdminToken,
      body: { websiteUrl: bistroSite.url, apiSecret: bistroSite.secret },
    });
    assert.equal(authBistro.status, 201);
    const bistroId = authBistro.body.data.website.id as string;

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
      body: { websiteUrl: bistroSite.url, apiSecret: bistroSite.secret, autoSync: true, autoPublish: true },
    });
    const websiteId = auth.body.data.website.id as string;
    const rawWebhookSecret = decryptSecret(connectStore.websites.get(websiteId)!.webhookSecretEnc);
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
});
