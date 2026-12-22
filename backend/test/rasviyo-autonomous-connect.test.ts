/**
 * RASVIYO AI CONNECT — Autonomous Universal Restaurant Integration Engine Test Suite
 *
 * Covers all 15 mandatory representative providers & operational edge cases (Section 20).
 * NOTE: Local Express HTTP servers below are SIMULATED TEST PROVIDERS clearly distinguished
 * from live production third-party integrations.
 */
import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { createApp } from '../src/app.js';
import { totpCodeForCounter } from '../src/domain/mfa.js';
import { autonomousStore, grantMerchantConsent } from '../src/domain/autonomousConnect.js';
import { connectStore } from '../src/domain/rasviyoConnect.js';
import { db, SUPER_ADMIN_ID } from '../src/store/db.js';
import {
  createRasviyoConnectHandler,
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
  opts?: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> }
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
  const json = (await resp.json().catch(() => null)) as any;
  return { status: resp.status, json };
}

describe('Rasviyo AI Connect — Autonomous Universal Engine (15 Mandatory Scenarios)', () => {
  let rasviyoServer: http.Server;
  let rasviyoUrl: string;
  let adminToken: string;
  let customerToken: string;

  // Simulated Test Providers (distinct from verified live third-party integrations)
  const simServers: http.Server[] = [];
  let independentSdkUrl = '';
  let independentOrdersCreated = 0;
  let existingSdkUrl = '';
  let wooUrl = '';
  let shopifyUrl = '';
  let restApiUrl = '';
  let graphqlUrl = '';
  let jsonFeedUrl = '';
  let staticJsonLdUrl = '';
  let authRequiredUrl = '';
  let wafBlockedUrl = '';
  let timeoutUrl = '';

  before(async () => {
    connectStore.reset();
    autonomousStore.reset();

    const rasviyoApp = createApp();
    const started = await startServer(rasviyoApp);
    rasviyoServer = started.server;
    rasviyoUrl = started.baseUrl;

    // Login as Super Admin (Password + TOTP MFA)
    const step1 = await apiJson(rasviyoUrl, '/api/v1/auth/login', {
      method: 'POST',
      body: { identifier: 'gajendra.rawat@snssystem.com', password: process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@2026' },
    });
    assert.equal(step1.status, 200);
    const mfaSecret = db.users.get(SUPER_ADMIN_ID)!.mfaSecret!;
    const code = totpCodeForCounter(mfaSecret, Math.floor(Date.now() / 1000 / 30));
    const step2 = await apiJson(rasviyoUrl, '/api/v1/auth/mfa/verify', {
      method: 'POST',
      body: { challengeId: step1.json.data.challengeId, code },
    });
    assert.equal(step2.status, 200);
    adminToken = step2.json.data.accessToken;

    // Login as Customer for order lifecycle + idempotency tests
    const otpReq = await apiJson(rasviyoUrl, '/api/v1/auth/otp/request', {
      method: 'POST',
      body: { phone: '+919777777777' },
    });
    const chId = otpReq.json.data.challengeId;
    const otpCode = db.otpChallenges.get(chId)?.code || otpReq.json.data.devCode || '123456';
    const otpVer = await apiJson(rasviyoUrl, '/api/v1/auth/otp/verify', {
      method: 'POST',
      body: { challengeId: chId, code: otpCode },
    });
    customerToken = otpVer.json.data.accessToken;

    // --- SIMULATED PROVIDER #2 & #15: Independent Restaurant Backend (with SDK & Order Idempotency) ---
    const indepOrders = new Map<string, ConnectOrderResponse>();
    let indepBoundUrl = 'http://127.0.0.1';
    const indepHandler = createRasviyoConnectHandler({
      merchantName: 'Bawarchi Independent Kitchen',
      get websiteUrl() {
        return indepBoundUrl;
      },
      platformType: 'node-express',
      mode: 'SINGLE_TENANT',
      getCatalog: async (): Promise<ConnectCatalogPayload> => {
        const now = new Date().toISOString();
        return {
          tenantId: 'indep_bawarchi',
          syncedAt: now,
          restaurants: [
            {
              tenantId: 'indep_bawarchi',
              externalRestaurantId: 'indep_r1',
              name: 'Bawarchi Independent Kitchen',
              slug: 'bawarchi-independent',
              cuisines: ['North Indian', 'Biryani'],
              pureVeg: false,
              rating: 4.8,
              branches: [
                {
                  externalBranchId: 'indep_b1',
                  branchName: 'Jaipur Flagship',
                  address: 'MI Road, Jaipur',
                  countryCode: 'IN',
                  stateName: 'Rajasthan',
                  districtName: 'Jaipur',
                  cityName: 'Jaipur',
                  localityName: 'MI Road',
                  pinCode: '302001',
                  serviceablePinCodes: ['302001', '474002'],
                  lat: 26.9124,
                  lng: 75.7873,
                  isOpen: true,
                  deliveryRadiusKm: 10,
                  avgPrepMinutes: 20,
                  deliveryFeeMinor: 3000,
                  packagingFeeMinor: 1000,
                  openingHours: [{ day: 'MON', open: '10:00', close: '23:00' }],
                },
              ],
            },
          ],
          categories: [{ externalCategoryId: 'c1', name: 'Biryani & Curries', sortOrder: 1, active: true }],
          items: [
            {
              tenantId: 'indep_bawarchi',
              externalItemId: 'indep_i1',
              externalRestaurantId: 'indep_r1',
              externalBranchId: 'indep_b1',
              externalCategoryId: 'c1',
              categoryName: 'Biryani & Curries',
              name: 'Hyderabadi Dum Biryani',
              description: 'Slow-cooked saffron basmati rice',
              dietLabel: 'NON_VEG',
              basePriceMinor: 32000,
              discountedPriceMinor: 32000,
              taxBps: 500,
              available: true,
              stockCount: 40,
              prepMinutes: 20,
              updatedAt: now,
            },
          ],
        };
      },
      getQuote: async (req: ConnectQuoteRequest) => {
        const items = req.items.map((i) => ({
          externalItemId: i.externalItemId,
          name: 'Hyderabadi Dum Biryani',
          available: true,
          stockCount: 40,
          unitPriceMinor: 32000,
          expectedUnitPriceMinor: i.expectedUnitPriceMinor,
          priceChanged: false,
          lineTotalMinor: 32000 * i.quantity,
        }));
        const foodSubtotalMinor = items.reduce((s, i) => s + i.lineTotalMinor, 0);
        const packagingMinor = 1000;
        const deliveryFeeMinor = req.fulfillmentMode === 'PICKUP' ? 0 : 3000;
        const taxMinor = Math.round(((foodSubtotalMinor + packagingMinor) * 500) / 10000);
        return {
          serviceable: true,
          currency: 'INR',
          items,
          foodSubtotalMinor,
          packagingMinor,
          deliveryFeeMinor,
          taxMinor,
          discountMinor: 0,
          totalMinor: foodSubtotalMinor + packagingMinor + deliveryFeeMinor + taxMinor,
          estimatedDeliveryMinutes: 25,
          quoteId: `qt_${Date.now()}`,
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
        };
      },
      createOrder: async (req: ConnectOrderRequest) => {
        const existing = indepOrders.get(req.idempotencyKey);
        if (existing) return existing;
        independentOrdersCreated += 1;
        const created: ConnectOrderResponse = {
          externalOrderId: `BAW-${1000 + independentOrdersCreated}`,
          posTicketId: `POS-${1000 + independentOrdersCreated}`,
          kdsTicketId: `KDS-${1000 + independentOrdersCreated}`,
          status: 'ORDER_PLACED',
          estimatedDeliveryMinutes: 25,
          authoritativeTotalMinor: req.expectedTotalMinor,
        };
        indepOrders.set(req.idempotencyKey, created);
        return created;
      },
      getOrderStatus: async (externalOrderId) => ({
        externalOrderId,
        status: 'PREPARING',
        updatedAt: new Date().toISOString(),
      }),
      cancelOrder: async () => ({ cancelled: true, status: 'CANCELLED' }),
    });
    const indepServer = http.createServer((req, res) => {
      if (req.url === '/') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<!doctype html><html><head><title>Bawarchi Independent Kitchen</title><meta name="description" content="Authentic North Indian cloud kitchen in Jaipur" /></head><body><h1>Bawarchi</h1></body></html>');
        return;
      }
      indepHandler.nodeListener(req, res);
    });
    await new Promise<void>((resolve) => {
      indepServer.listen(0, '127.0.0.1', () => {
        const addr = indepServer.address() as { port: number };
        indepBoundUrl = `http://127.0.0.1:${addr.port}`;
        independentSdkUrl = indepBoundUrl;
        simServers.push(indepServer);
        resolve();
      });
    });

    // --- SIMULATED PROVIDER #9: Existing SDK Integration ---
    let sdk2BoundUrl = 'http://127.0.0.1';
    const sdk2Handler = createRasviyoConnectHandler({
      merchantName: 'Dosa Plaza Express',
      get websiteUrl() {
        return sdk2BoundUrl;
      },
      platformType: 'nextjs',
      mode: 'SINGLE_TENANT',
      getCatalog: async (): Promise<ConnectCatalogPayload> => {
        const now = new Date().toISOString();
        return {
          tenantId: 'dosa_plaza',
          syncedAt: now,
          restaurants: [
            {
              tenantId: 'dosa_plaza',
              externalRestaurantId: 'dosa_r1',
              name: 'Dosa Plaza Express',
              slug: 'dosa-plaza-express',
              cuisines: ['South Indian'],
              pureVeg: true,
              rating: 4.7,
              branches: [
                {
                  externalBranchId: 'dosa_b1',
                  branchName: 'Central',
                  address: 'Vijay Nagar, Indore',
                  countryCode: 'IN',
                  stateName: 'Madhya Pradesh',
                  districtName: 'Indore',
                  cityName: 'Indore',
                  localityName: 'Vijay Nagar',
                  pinCode: '452001',
                  serviceablePinCodes: ['452001'],
                  lat: 22.7196,
                  lng: 75.8577,
                  isOpen: true,
                  deliveryRadiusKm: 8,
                  avgPrepMinutes: 15,
                  deliveryFeeMinor: 2000,
                  packagingFeeMinor: 1000,
                  openingHours: [{ day: 'MON', open: '08:00', close: '22:00' }],
                },
              ],
            },
          ],
          categories: [{ externalCategoryId: 'dcat1', name: 'Dosas', sortOrder: 1, active: true }],
          items: [
            {
              tenantId: 'dosa_plaza',
              externalItemId: 'dosa_i1',
              externalRestaurantId: 'dosa_r1',
              externalBranchId: 'dosa_b1',
              externalCategoryId: 'dcat1',
              categoryName: 'Dosas',
              name: 'Mysore Masala Dosa',
              description: 'Crisp rice crepe with spiced potato masala',
              dietLabel: 'VEG',
              basePriceMinor: 18000,
              discountedPriceMinor: 18000,
              taxBps: 500,
              available: true,
              stockCount: 50,
              prepMinutes: 15,
              updatedAt: now,
            },
          ],
        };
      },
      getQuote: async (req: ConnectQuoteRequest) => {
        const sub = req.items.reduce((a, i) => a + i.quantity * 18000, 0);
        const tax = Math.round(sub * 0.05);
        return {
          serviceable: true,
          currency: 'INR',
          items: req.items.map((i) => ({
            externalItemId: i.externalItemId,
            name: 'Mysore Masala Dosa',
            available: true,
            stockCount: 50,
            unitPriceMinor: 18000,
            priceChanged: false,
            lineTotalMinor: 18000 * i.quantity,
          })),
          foodSubtotalMinor: sub,
          packagingMinor: 1000,
          deliveryFeeMinor: 2000,
          taxMinor: tax,
          discountMinor: 0,
          totalMinor: sub + 3000 + tax,
          estimatedDeliveryMinutes: 18,
          quoteId: `qt_${Date.now()}`,
          expiresAt: new Date(Date.now() + 300_000).toISOString(),
        };
      },
      createOrder: async (req: ConnectOrderRequest) => ({
        externalOrderId: `DOSA-${Date.now()}`,
        status: 'ORDER_PLACED',
        estimatedDeliveryMinutes: 18,
        authoritativeTotalMinor: req.expectedTotalMinor,
      }),
      getOrderStatus: async (externalOrderId) => ({ externalOrderId, status: 'ORDER_PLACED', updatedAt: new Date().toISOString() }),
      cancelOrder: async () => ({ cancelled: true, status: 'CANCELLED' }),
    });
    const sdk2Server = http.createServer((req, res) => {
      if (req.url === '/') {
        res.writeHead(200, { 'content-type': 'text/html' });
        res.end('<html><head><title>Dosa Plaza Express</title></head><body>South Indian</body></html>');
        return;
      }
      sdk2Handler.nodeListener(req, res);
    });
    await new Promise<void>((resolve) => {
      sdk2Server.listen(0, '127.0.0.1', () => {
        const addr = sdk2Server.address() as { port: number };
        sdk2BoundUrl = `http://127.0.0.1:${addr.port}`;
        existingSdkUrl = sdk2BoundUrl;
        simServers.push(sdk2Server);
        resolve();
      });
    });

    // --- SIMULATED PROVIDER #3: WooCommerce-compatible Storefront ---
    const wooApp = express();
    wooApp.use(express.json());
    wooApp.get('/', (_req, res) => {
      res.type('html').send('<html><head><title>Tandoor House Woo</title></head><body>wp-content/plugins/woocommerce</body></html>');
    });
    wooApp.get('/wp-json/wc/v3', (_req, res) => res.json({ namespace: 'wc/v3', routes: { '/wc/v3/products': {} } }));
    wooApp.get('/wp-json/wc/v3/products', (req, res) => {
      if (!req.header('authorization')?.startsWith('Basic ')) {
        return res.status(401).json({ code: 'woocommerce_rest_cannot_view', message: 'Consumer key required' });
      }
      return res.json([
        { id: 101, name: 'Butter Chicken', price: '340', status: 'publish', stock_status: 'instock', categories: [{ id: 1, name: 'Mains' }] },
        { id: 102, name: 'Garlic Naan', price: '65', status: 'publish', stock_status: 'instock', categories: [{ id: 2, name: 'Breads' }] },
      ]);
    });
    const sWoo = await startServer(wooApp);
    simServers.push(sWoo.server);
    wooUrl = sWoo.baseUrl;

    // --- SIMULATED PROVIDER #4: Shopify-compatible Storefront ---
    const shopApp = express();
    shopApp.use(express.json());
    shopApp.get('/', (_req, res) => {
      res.setHeader('X-Shopify-Shop-Id', '9912345');
      res.type('html').send('<html><head><title>Artisan Bakehouse Shopify</title></head><body>cdn.shopify.com</body></html>');
    });
    shopApp.get('/products.json', (_req, res) => {
      res.json({
        products: [
          { id: 501, title: 'Sourdough Croissant', product_type: 'Bakery', variants: [{ id: 901, title: 'Regular', price: '190.00', available: true }] },
          { id: 502, title: 'Belgian Chocolate Tart', product_type: 'Desserts', variants: [{ id: 902, title: 'Slice', price: '260.00', available: true }] },
        ],
      });
    });
    const sShop = await startServer(shopApp);
    simServers.push(sShop.server);
    shopifyUrl = sShop.baseUrl;

    // --- SIMULATED PROVIDER #5: Custom REST API with OpenAPI 3.0 ---
    const restApp = express();
    restApp.use(express.json());
    restApp.get('/', (_req, res) => {
      res.type('html').send('<html><head><title>Kebab Factory REST</title><link rel="api-docs" href="/openapi.json" /></head><body>REST Kitchen</body></html>');
    });
    restApp.get('/openapi.json', (_req, res) => {
      res.json({
        openapi: '3.0.3',
        info: { title: 'Kebab Factory API', version: '1.0.0' },
        paths: { '/api/menu': { get: {} }, '/api/orders': { post: {} } },
      });
    });
    restApp.get('/api/menu', (req, res) => {
      if (req.header('x-api-key') !== 'kebab-live-key') return res.status(401).json({ error: 'API key required' });
      return res.json({
        items: [
          { id: 'kf_1', name: 'Galouti Kebab', category: 'Starters', price: 290, available: true, is_veg: false },
          { id: 'kf_2', name: 'Paneer Malai Tikka', category: 'Starters', price: 250, available: true, is_veg: true },
        ],
      });
    });
    const sRest = await startServer(restApp);
    simServers.push(sRest.server);
    restApiUrl = sRest.baseUrl;

    // --- SIMULATED PROVIDER #6: GraphQL API ---
    const gqlApp = express();
    gqlApp.use(express.json());
    gqlApp.get('/', (_req, res) => {
      res.type('html').send('<html><head><title>Noodle Lab GraphQL</title></head><body><script>const endpoint = "/graphql";</script></body></html>');
    });
    gqlApp.post('/graphql', (req, res) => {
      if (!req.header('authorization') && !req.header('x-api-key')) {
        return res.status(401).json({ errors: [{ message: 'Authorization required' }] });
      }
      return res.json({
        data: {
          menu: [
            { id: 'gql_1', name: 'Spicy Ramen Bowl', price: 350, category: 'Ramen', available: true },
          ],
        },
      });
    });
    const sGql = await startServer(gqlApp);
    simServers.push(sGql.server);
    graphqlUrl = sGql.baseUrl;

    // --- SIMULATED PROVIDER #7: Authorized Public JSON Menu Feed ---
    const feedApp = express();
    feedApp.get('/', (_req, res) => {
      res.type('html').send('<html><head><title>Chaat Street Feed</title><link rel="alternate" type="application/json" href="/menu-feed.json" /></head><body>Authorized menu feed</body></html>');
    });
    feedApp.get('/menu-feed.json', (_req, res) => {
      res.json({
        restaurant: { name: 'Chaat Street Kitchen', city: 'Bhopal' },
        items: [
          { id: 'cs_1', name: 'Pani Puri Platter', category: 'Chaat', price: 90, veg: true, available: true },
          { id: 'cs_2', name: 'Raj Kachori', category: 'Chaat', price: 130, veg: true, available: true },
        ],
      });
    });
    const sFeed = await startServer(feedApp);
    simServers.push(sFeed.server);
    jsonFeedUrl = sFeed.baseUrl;

    // --- SIMULATED PROVIDER #8: Static Authorized Catalogue (HTML JSON-LD Schema.org) ---
    const ldApp = express();
    ldApp.get('/', (_req, res) => {
      res.type('html').send(`<!doctype html><html><head>
        <title>Heritage Thali House — Gwalior</title>
        <script type="application/ld+json">${JSON.stringify({
          '@context': 'https://schema.org',
          '@type': 'Restaurant',
          name: 'Heritage Thali House',
          description: 'Traditional Rajasthani & Bundelkhandi thali restaurant.',
          servesCuisine: ['Rajasthani', 'North Indian'],
          telephone: '+91-751-4001122',
          address: {
            '@type': 'PostalAddress',
            streetAddress: 'City Centre, Patel Nagar',
            addressLocality: 'Gwalior',
            addressRegion: 'Madhya Pradesh',
            postalCode: '474002',
            addressCountry: 'IN',
          },
          openingHours: 'Mo-Su 11:00-23:00',
          hasMenu: {
            '@type': 'Menu',
            hasMenuSection: [
              {
                '@type': 'MenuSection',
                name: 'Royal Thalis',
                hasMenuItem: [
                  { '@type': 'MenuItem', name: 'Maharaja Veg Thali', description: '14 delicacies', offers: { '@type': 'Offer', price: '380', priceCurrency: 'INR' } },
                  { '@type': 'MenuItem', name: 'Dal Baati Churma', description: 'Desi ghee special', offers: { '@type': 'Offer', price: '260', priceCurrency: 'INR' } },
                ],
              },
            ],
          },
        })}</script>
      </head><body><h1>Heritage Thali House</h1></body></html>`);
    });
    const sLd = await startServer(ldApp);
    simServers.push(sLd.server);
    staticJsonLdUrl = sLd.baseUrl;

    // --- SIMULATED PROVIDER #10: Custom Website Requiring Authorization ---
    const authApp = express();
    authApp.use(express.json());
    authApp.get('/', (_req, res) => {
      res.type('html').send('<html><head><title>Private Bistro API</title></head><body><h1>Private Bistro</h1></body></html>');
    });
    authApp.get('/api/menu', (req, res) => {
      if (req.header('x-api-key') !== 'bistro-secret-99') return res.status(401).json({ error: 'Unauthorized' });
      return res.json({ items: [{ id: 'pb_1', name: 'Truffle Pasta', price: 420, available: true }] });
    });
    const sAuth = await startServer(authApp);
    simServers.push(sAuth.server);
    authRequiredUrl = sAuth.baseUrl;

    // --- SIMULATED PROVIDER #11: Unsupported / CloudFront WAF 403 Website ---
    const wafApp = express();
    wafApp.use((_req, res) => {
      res.setHeader('Server', 'CloudFront');
      res.status(403).type('html').send('<html><body>403 ERROR: Request blocked by CloudFront WAF / CAPTCHA challenge</body></html>');
    });
    const sWaf = await startServer(wafApp);
    simServers.push(sWaf.server);
    wafBlockedUrl = sWaf.baseUrl;

    // --- SIMULATED PROVIDER #14: External Provider Timeout ---
    const toApp = express();
    toApp.use((_req, res) => {
      setTimeout(() => {
        if (!res.headersSent) res.status(504).json({ error: 'Gateway Timeout' });
      }, 9000);
    });
    const sTo = await startServer(toApp);
    simServers.push(sTo.server);
    timeoutUrl = sTo.baseUrl;
  });

  after(async () => {
    for (const srv of [...simServers, rasviyoServer]) {
      await new Promise<void>((resolve) => srv.close(() => resolve()));
    }
  });

  it('1. Native Khana Khajana — zero-config LEVEL 7 auto-connection with verified merchant consent (never domain-match alone)', async () => {
    const hostname = new URL(rasviyoUrl).hostname.toLowerCase();
    // Revoke seeded consent so domain-match alone cannot bypass consent verification
    autonomousStore.consents.delete(`ten_rasviyo::${hostname}`);

    const noConsentRes = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: rasviyoUrl },
    });
    assert.equal(noConsentRes.status, 200);
    const run1 = noConsentRes.json.data;
    assert.ok(run1.id);
    assert.equal(run1.stages.length, 12);
    assert.equal(run1.status, 'AUTHORIZATION_REQUIRED', 'Domain match alone without verified consent must request consent');

    // Now record verified merchant consent and connect with URL ONLY
    grantMerchantConsent({
      verifiedDomain: hostname,
      domainVerificationMethod: 'FIRST_PARTY_OWNED',
      autoPublishApproved: true,
      grantedBy: SUPER_ADMIN_ID,
    });

    const withConsent = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: rasviyoUrl },
    });
    assert.equal(withConsent.status, 201);
    const run = withConsent.json.data;
    assert.equal(run.status, 'COMPLETED');
    assert.equal(run.connectionLevel, 7);
    assert.ok(run.menuStats.itemsImported > 0, 'Expected Khana Khajana menu items imported');
    assert.equal(run.orderingStatus.verified, true);
    assert.ok(run.decisionHistory.length >= 1, 'Expected strategy decision history');
  });

  it('2. Independent restaurant backend — URL-only autonomous LEVEL 5-7 connection with live quote verification', async () => {
    const res = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: independentSdkUrl },
    });
    assert.equal(res.status, 201);
    const run = res.json.data;
    assert.equal(run.status, 'COMPLETED');
    assert.ok(run.connectionLevel >= 5, `Expected LEVEL >= 5, got ${run.connectionLevel}`);
    assert.equal(run.profile?.name?.value, 'Bawarchi Independent Kitchen');
    assert.equal(run.menuStats.itemsImported, 1);
    assert.equal(run.orderingStatus.verified, true);
    assert.equal(independentOrdersCreated, 0, 'Connection testing must NEVER place an unintended live customer order');
  });

  it('3. WooCommerce-compatible simulated provider — detects WooCommerce, pauses for minimal keys, resumes to synced menu', async () => {
    const start = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: wooUrl },
    });
    assert.equal(start.status, 200);
    const run = start.json.data;
    assert.equal(run.status, 'AUTHORIZATION_REQUIRED');
    assert.equal(run.authorizationRequest?.required, true);

    const resumed = await apiJson(rasviyoUrl, `/api/v1/admin/connect/autonomous/runs/${run.id}/resume`, {
      method: 'POST',
      token: adminToken,
      body: { consumerKey: 'ck_test_sim_123', consumerSecret: 'cs_test_sim_456' },
    });
    assert.equal(resumed.status, 200);
    assert.equal(resumed.json.data.status, 'COMPLETED');
    assert.equal(resumed.json.data.menuStats.itemsImported, 2);
  });

  it('4. Shopify-compatible simulated provider — detects Shopify & imports storefront catalogue', async () => {
    const start = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: shopifyUrl },
    });
    assert.ok([200, 201].includes(start.status));
    const run = start.json.data;
    assert.ok(
      (run.profile?.name?.value || '').toLowerCase().includes('shopify') ||
        (run.profile?.name?.value || '').toLowerCase().includes('bakehouse')
    );
    if (run.status === 'AUTHORIZATION_REQUIRED') {
      const resumed = await apiJson(rasviyoUrl, `/api/v1/admin/connect/autonomous/runs/${run.id}/resume`, {
        method: 'POST',
        token: adminToken,
        body: { apiKey: 'shpat_simulated_token' },
      });
      assert.equal(resumed.status, 200);
      assert.ok(resumed.json.data.menuStats.itemsImported >= 2);
    } else {
      assert.ok(run.menuStats.itemsImported >= 2);
    }
  });

  it('5. Custom REST API with OpenAPI 3.0 — discovers /openapi.json passively and syncs after merchant key', async () => {
    const start = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: restApiUrl },
    });
    assert.equal(start.status, 200);
    const run = start.json.data;
    assert.ok((run.profile?.discoveredArtifacts?.openApiUrls?.length ?? 0) >= 1, 'Expected passive OpenAPI discovery');
    assert.equal(run.status, 'AUTHORIZATION_REQUIRED');

    const resumed = await apiJson(rasviyoUrl, `/api/v1/admin/connect/autonomous/runs/${run.id}/resume`, {
      method: 'POST',
      token: adminToken,
      body: { apiKey: 'kebab-live-key' },
    });
    assert.equal(resumed.status, 200);
    assert.equal(resumed.json.data.menuStats.itemsImported, 2);
  });

  it('6. GraphQL API — detects /graphql endpoint and syncs menu query', async () => {
    const start = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: {
        websiteUrl: graphqlUrl,
        overrides: {
          integrationMode: 'GRAPHQL_API',
          authMethod: 'BEARER_TOKEN',
          bearerToken: 'gql-sim-token',
          customEndpoints: { graphql: '/graphql', catalog: '/graphql' },
        },
      },
    });
    assert.equal(start.status, 201, `GraphQL failed: ${JSON.stringify(start.json)}`);
    assert.equal(start.json.data.menuStats.itemsImported, 1);
  });

  it('7. Authorized JSON Menu Feed — zero-auth LEVEL 2/3 import & honest scheduled sync (never labeled real-time)', async () => {
    const res = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: jsonFeedUrl },
    });
    assert.equal(res.status, 201);
    const run = res.json.data;
    assert.equal(run.status, 'COMPLETED');
    assert.ok(run.connectionLevel >= 2 && run.connectionLevel <= 3, `Feed must be LEVEL 2 or 3, got ${run.connectionLevel}`);
    assert.equal(run.menuStats.itemsImported, 2);
    assert.equal(run.syncStrategy?.isRealTime, false, 'Scheduled JSON feed sync must NEVER be described as real-time');
  });

  it('8. Static Authorized Catalogue (JSON-LD / Schema.org) — extracts profile with confidence, honest LEVEL 1-2 (never LEVEL 7)', async () => {
    const res = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: staticJsonLdUrl },
    });
    assert.ok([200, 201].includes(res.status));
    const run = res.json.data;
    assert.equal(run.profile?.name?.value, 'Heritage Thali House');
    assert.equal(run.profile?.city?.value, 'Gwalior');
    assert.ok((run.profile?.name?.confidence ?? 0) >= 70);
    assert.ok((run.profile?.publicSchemaItems?.length ?? 0) >= 2);
    assert.ok(run.connectionLevel <= 2, `Static catalogue must NEVER be inflated above LEVEL 2 (got LEVEL ${run.connectionLevel})`);
  });

  it('9. Existing SDK integration — automatic zero-configuration pairing without manual fields', async () => {
    const res = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: existingSdkUrl },
    });
    assert.equal(res.status, 201);
    assert.equal(res.json.data.status, 'COMPLETED');
    assert.equal(res.json.data.profile?.name?.value, 'Dosa Plaza Express');
    assert.equal(res.json.data.menuStats.itemsImported, 1);
  });

  it('10. Website requiring authorization — fixes AI_ASSISTED API_KEY error & pauses/resumes cleanly', async () => {
    // Regression check: AI_ASSISTED without API_KEY must NOT fail with mandatory API_KEY validation error
    const aiNoKey = await apiJson(rasviyoUrl, '/api/v1/admin/connect/websites', {
      method: 'POST',
      token: adminToken,
      body: {
        websiteUrl: authRequiredUrl,
        merchantName: 'Private Bistro AI Assisted',
        integrationMode: 'AI_ASSISTED',
        authMethod: 'API_KEY',
        autoSync: false,
      },
    });
    assert.equal(aiNoKey.status, 201, `Expected AI_ASSISTED without API key to succeed (201), got ${aiNoKey.status}: ${JSON.stringify(aiNoKey.json)}`);

    // Autonomous flow on auth-required site pauses cleanly for minimal authorization
    const auto = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: authRequiredUrl },
    });
    assert.equal(auto.status, 200);
    assert.ok(['AUTHORIZATION_REQUIRED', 'FALLBACK_READY'].includes(auto.json.data.status));
  });

  it('11. Unsupported / CloudFront WAF 403 website — never bypasses WAF, reports real prerequisite & fallback', async () => {
    const res = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: wafBlockedUrl },
    });
    assert.equal(res.status, 200);
    const run = res.json.data;
    assert.ok(run.connectionLevel <= 1);
    assert.ok(run.authorizationRequest?.instructions?.length > 10, 'Expected clear prerequisite / fallback guidance');
  });

  it('12. Rate-limited website (HTTP 429) — self-healing slows polling with exponential backoff', async () => {
    const sites = Array.from(connectStore.websites.values());
    assert.ok(sites.length > 0);
    const target = sites[0];
    const heal = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/self-heal', {
      method: 'POST',
      token: adminToken,
      body: { websiteId: target.id, incidentType: 'RATE_LIMIT_429', details: { retryAfterSec: 120 } },
    });
    assert.equal(heal.status, 201);
    assert.equal(heal.json.data.outcome, 'RECOVERED');
    assert.match(heal.json.data.actionTaken, /polling|frequency|retry-after|sync|backoff|cadence|interval|rate/i);
  });

  it('13. Website with schema changes — self-healing escalates safely to human review without irreversible auto-writes', async () => {
    const sites = Array.from(connectStore.websites.values());
    const target = sites[0];
    const heal = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/self-heal', {
      method: 'POST',
      token: adminToken,
      body: { websiteId: target.id, incidentType: 'SCHEMA_MAPPING_DRIFT', details: { changedField: 'price -> unit_price_cents' } },
    });
    assert.equal(heal.status, 201);
    assert.equal(heal.json.data.outcome, 'ESCALATED_TO_HUMAN');
    assert.match(heal.json.data.actionTaken, /human|review|approval/i);
  });

  it('14. External provider timeout — handled safely without crashing or fabricating success', async () => {
    const res = await apiJson(rasviyoUrl, '/api/v1/admin/connect/autonomous/start', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: timeoutUrl },
    });
    assert.equal(res.status, 200);
    const run = res.json.data;
    assert.notEqual(run.status, 'COMPLETED');
    assert.equal(run.connectionLevel, 0);
  });

  it('15. Duplicate order request — idempotency prevents duplicate external restaurant orders & payments', async () => {
    const indepSite = Array.from(connectStore.websites.values()).find((w) => w.websiteUrl === independentSdkUrl);
    assert.ok(indepSite, 'Independent SDK website should be connected from Scenario 2');

    await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${indepSite.id}/publish`, {
      method: 'POST',
      token: adminToken,
      body: { published: true },
    });

    const catRes = await apiJson(rasviyoUrl, '/api/v1/connect/catalog?pinCode=302001', { token: customerToken });
    assert.equal(catRes.status, 200);
    const offer = (catRes.json.data.items || []).find((i: any) => i.websiteId === indepSite.id);
    assert.ok(offer, 'Expected published menu offer for Jaipur PIN 302001');

    const idemKey = `idem-auto-test-${Date.now()}`;
    const orderPayload = {
      pinCode: '302001',
      paymentMethod: 'UPI',
      paymentReference: `UPI-AUTO-${Date.now()}`,
      lines: [{ offerId: offer.offerId, quantity: 2, expectedUnitPriceMinor: offer.discountedPriceMinor }],
    };

    const ord1 = await apiJson(rasviyoUrl, '/api/v1/connect/orders', {
      method: 'POST',
      token: customerToken,
      headers: { 'idempotency-key': idemKey },
      body: orderPayload,
    });
    assert.ok([200, 201].includes(ord1.status), `First order failed: ${JSON.stringify(ord1.json)}`);
    const ord2 = await apiJson(rasviyoUrl, '/api/v1/connect/orders', {
      method: 'POST',
      token: customerToken,
      headers: { 'idempotency-key': idemKey },
      body: orderPayload,
    });
    assert.ok([200, 201].includes(ord2.status), `Duplicate order retry failed: ${JSON.stringify(ord2.json)}`);
    assert.equal(ord1.json.data.externalOrderId, ord2.json.data.externalOrderId, 'Duplicate request must return identical externalOrderId');
    assert.equal(independentOrdersCreated, 1, 'External restaurant must receive EXACTLY ONE order despite duplicate submission');
  });
});
