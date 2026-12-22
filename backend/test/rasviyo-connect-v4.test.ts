import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { createApp } from '../src/app.js';
import { totpCodeForCounter } from '../src/domain/mfa.js';
import { connectStore, discoverWebsiteConnector, validateConnectWebsiteUrl } from '../src/domain/rasviyoConnect.js';
import { db, SUPER_ADMIN_ID } from '../src/store/db.js';

function startServer(app: express.Express): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function apiJson(baseUrl: string, path: string, opts?: { method?: string; token?: string; body?: unknown; headers?: Record<string, string> }) {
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

describe('Rasviyo Connect V4.0 — Universal Provider-Aware Integration Engine', () => {
  let rasviyoServer: http.Server;
  let rasviyoUrl: string;
  let adminToken: string;
  let customerToken: string;

  // Controlled remote test servers
  let wooServer: http.Server;
  let wooUrl: string;
  let restServer: http.Server;
  let restUrl: string;
  let mcpServer: http.Server;
  let mcpUrl: string;
  let feedServer: http.Server;
  let feedUrl: string;
  let wafServer: http.Server;
  let wafUrl: string;
  let unknownServer: http.Server;
  let unknownUrl: string;

  before(async () => {
    connectStore.reset();
    const rasviyoApp = createApp();
    const started = await startServer(rasviyoApp);
    rasviyoServer = started.server;
    rasviyoUrl = started.baseUrl;

    // Login as Super Admin (Password + TOTP MFA) and Customer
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

    const otpReq = await apiJson(rasviyoUrl, '/api/v1/auth/otp/request', {
      method: 'POST',
      body: { phone: '+919888888888' },
    });
    assert.equal(otpReq.status, 200);
    const challengeId = otpReq.json.data.challengeId;
    const otpCode = db.otpChallenges.get(challengeId)?.code || otpReq.json.data.devCode || '123456';
    const otpVer = await apiJson(rasviyoUrl, '/api/v1/auth/otp/verify', {
      method: 'POST',
      body: { challengeId, code: otpCode },
    });
    assert.equal(otpVer.status, 200);
    customerToken = otpVer.json.data.accessToken;

    // 1. Controlled WooCommerce REST v3 server (NO Rasviyo SDK!)
    const wooApp = express();
    wooApp.use(express.json());
    wooApp.get('/', (_req, res) => {
      res.type('html').send('<html><head><title>Spice Route WooCommerce</title></head><body>wp-content woocommerce</body></html>');
    });
    wooApp.get('/wp-json/wc/v3', (_req, res) => {
      res.json({ namespace: 'wc/v3', routes: { '/wc/v3/products': {} } });
    });
    wooApp.get('/wp-json/wc/v3/products', (req, res) => {
      const auth = req.header('authorization') || '';
      if (!auth.startsWith('Basic ')) return res.status(401).json({ code: 'woocommerce_rest_cannot_view' });
      res.json([
        {
          id: 501,
          name: 'Butter Paneer Masala',
          price: '280.00',
          regular_price: '310.00',
          sale_price: '280.00',
          in_stock: true,
          stock_quantity: 20,
          categories: [{ id: 10, name: 'Main Course' }],
          images: [{ src: 'https://cdn.example.com/butter-paneer.jpg' }],
          short_description: 'Rich tomato gravy with fresh paneer',
        },
      ]);
    });
    wooApp.post('/wp-json/wc/v3/orders', (req, res) => {
      const auth = req.header('authorization') || '';
      if (!auth.startsWith('Basic ')) return res.status(401).json({ code: 'unauthorized' });
      res.status(201).json({ id: 9001, status: 'processing', total: '320.00' });
    });
    ({ server: wooServer, baseUrl: wooUrl } = await startServer(wooApp));

    // 2. Controlled Authorized REST API + OpenAPI server (NO Rasviyo SDK, catalog-only)
    const restApp = express();
    restApp.use(express.json());
    restApp.get('/', (_req, res) => {
      res.type('html').send('<html><head><title>Biryani Express API</title></head><body>Next.js /_next/ app</body></html>');
    });
    restApp.get('/openapi.json', (_req, res) => {
      res.json({ openapi: '3.0.3', info: { title: 'Biryani Express REST API', version: '1.0' }, paths: { '/api/menu': { get: {} } } });
    });
    restApp.get('/api/menu', (req, res) => {
      if (req.header('authorization') !== 'Bearer biryani_live_token_999') return res.status(401).json({ error: 'UNAUTHORIZED' });
      res.json({
        items: [
          {
            id: 'bir_1',
            name: 'Hyderabadi Dum Biryani',
            category: 'Biryani',
            price: 320,
            is_veg: false,
            available: true,
            city: 'Gwalior',
            state: 'Madhya Pradesh',
            pin_code: '474002',
            image_url: 'https://cdn.example.com/biryani.jpg',
          },
        ],
      });
    });
    ({ server: restServer, baseUrl: restUrl } = await startServer(restApp));

    // 3. Controlled Official MCP JSON-RPC 2.0 server
    const mcpApp = express();
    mcpApp.use(express.json());
    mcpApp.post('/food', (req, res) => {
      if (req.header('authorization') !== 'Bearer mcp_pkce_token_valid') {
        return res.status(401).json({ jsonrpc: '2.0', error: { code: -32001, message: 'OAuth 2.1 token required' } });
      }
      const { id, method } = req.body ?? {};
      if (method === 'initialize') {
        return res.json({ jsonrpc: '2.0', id, result: { protocolVersion: '2025-03-26', serverInfo: { name: 'Controlled Food MCP' } } });
      }
      if (method === 'tools/list') {
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            tools: [{ name: 'search_restaurants' }, { name: 'get_menu' }, { name: 'place_order' }],
          },
        });
      }
      if (method === 'tools/call') {
        if (req.body?.params?.name === 'place_order') {
          return res.json({ jsonrpc: '2.0', id, result: { externalOrderId: 'MCP-ORD-777', status: 'ORDER_PLACED' } });
        }
        return res.json({
          jsonrpc: '2.0',
          id,
          result: {
            items: [{ id: 'mcp_dish_1', name: 'Masala Dosa', category: 'South Indian', price: 140, is_veg: true, pin_code: '474002' }],
          },
        });
      }
      return res.json({ jsonrpc: '2.0', id, result: {} });
    });
    ({ server: mcpServer, baseUrl: mcpUrl } = await startServer(mcpApp));

    // 4. Controlled JSON & CSV Feed Server (Public authorized feeds — NO API secret needed!)
    const feedApp = express();
    feedApp.get('/', (_req, res) => res.type('html').send('<html><head><title>Chaat Junction</title></head><body>Fresh chaat</body></html>'));
    feedApp.get('/menu.json', (_req, res) => {
      res.json([
        { id: 'ch_1', name: 'Pani Puri Platter', category: 'Chaat', price: 90, is_veg: true, city: 'Gwalior', state: 'Madhya Pradesh', pin_code: '474011' },
      ]);
    });
    feedApp.get('/menu.csv', (_req, res) => {
      res.type('text/csv').send('id,name,category,price,is_veg,city,state,pin_code\ncsv_1,Aloo Tikki,Chaat,80,true,Indore,Madhya Pradesh,452001\n');
    });
    ({ server: feedServer, baseUrl: feedUrl } = await startServer(feedApp));

    // 5. Controlled CloudFront WAF 403 server (Access-Denied test)
    const wafApp = express();
    wafApp.use((_req, res) => {
      res.status(403).setHeader('Server', 'CloudFront').send('<html><title>ERROR: The request could not be satisfied</title></html>');
    });
    ({ server: wafServer, baseUrl: wafUrl } = await startServer(wafApp));

    // 6. Controlled Unknown Plain Website (Missing manifest, no API docs)
    const unknownApp = express();
    unknownApp.get('/', (_req, res) => res.type('html').send('<html><head><title>Local Dhaba</title></head><body><h1>Best Dal Fry</h1></body></html>'));
    ({ server: unknownServer, baseUrl: unknownUrl } = await startServer(unknownApp));
  });

  after(async () => {
    await Promise.all(
      [rasviyoServer, wooServer, restServer, mcpServer, feedServer, wafServer, unknownServer].map(
        (s) => new Promise<void>((resolve) => s.close(() => resolve()))
      )
    );
  });

  it('1. Enforces SSRF protection & URL validation', () => {
    assert.throws(() => validateConnectWebsiteUrl('http://169.254.169.254/latest/meta-data/'), /blocked/i);
    assert.throws(() => validateConnectWebsiteUrl('file:///etc/passwd'), /HTTP|HTTPS|protocol/i);
    assert.throws(() => validateConnectWebsiteUrl('not-a-url'), /valid/i);
  });

  it('2. Provider Registry exposes all 14 provider profiles & Swiggy Official MCP auto-detection works without SDK', async () => {
    const provRes = await apiJson(rasviyoUrl, '/api/v1/admin/connect/providers', { token: adminToken });
    assert.equal(provRes.status, 200);
    assert.equal(provRes.json.data.providers.length, 14);

    // Swiggy domain must auto-select OFFICIAL_MCP (https://mcp.swiggy.com/food) without requiring Rasviyo SDK!
    const swiggyDisc = await apiJson(rasviyoUrl, '/api/v1/admin/connect/discover', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: 'https://www.swiggy.com' },
    });
    assert.equal(swiggyDisc.status, 200);
    assert.equal(swiggyDisc.json.data.v4Status, 'PROVIDER_DETECTED');
    assert.equal(swiggyDisc.json.data.recommendedMode, 'OFFICIAL_MCP');
    assert.equal(swiggyDisc.json.data.sdkRequired, false);
    assert.equal(swiggyDisc.json.data.compatible, true);
    assert.equal(swiggyDisc.json.data.discoveredEndpoints.mcpEndpoint, 'https://mcp.swiggy.com/food');

    // Swiggy PKCE helper returns S256 codeChallenge & docs link
    const pkce = await apiJson(rasviyoUrl, '/api/v1/admin/connect/providers/swiggy/pkce', {
      method: 'POST',
      token: adminToken,
      body: { clientId: 'swiggy_prod_test_client' },
    });
    assert.equal(pkce.status, 200);
    assert.equal(pkce.json.data.codeChallengeMethod, 'S256');
    assert.equal(pkce.json.data.mcpEndpoint, 'https://mcp.swiggy.com/food');

    // Zomato domain detects cleanly with PRODUCTION_APPROVAL_PENDING & sdkRequired: false
    const zomatoDisc = await discoverWebsiteConnector('https://www.zomato.com');
    assert.equal(zomatoDisc.v4Status, 'PRODUCTION_APPROVAL_PENDING');
    assert.equal(zomatoDisc.sdkRequired, false);
  });

  it('3. Distinguishes Shared Backend (Khana Khajana), Access-Denied WAF 403, Unknown Website, and Unavailable Host', async () => {
    // Khana Khajana shared backend
    const kkDisc = await discoverWebsiteConnector(rasviyoUrl);
    assert.equal(kkDisc.v4Status, 'NATIVE_CONNECTOR_AVAILABLE');
    assert.equal(kkDisc.recommendedMode, 'SHARED_BACKEND');
    assert.equal(kkDisc.providerId, 'khana_khajana');

    // CloudFront WAF 403 -> PROVIDER_ACCESS_DENIED (does NOT bypass WAF)
    const wafDisc = await discoverWebsiteConnector(wafUrl);
    assert.equal(wafDisc.v4Status, 'PROVIDER_ACCESS_DENIED');
    assert.equal(wafDisc.failureKind, 'ACCESS_DENIED');
    assert.equal(wafDisc.availability.wafProtected, true);
    assert.equal(wafDisc.sdkRequired, false);

    // Unknown plain HTML site -> API_DOCUMENTATION_REQUIRED (does NOT demand SDK)
    const unkDisc = await discoverWebsiteConnector(unknownUrl);
    assert.equal(unkDisc.v4Status, 'API_DOCUMENTATION_REQUIRED');
    assert.equal(unkDisc.sdkRequired, false);
    assert.ok(unkDisc.availableModes.includes('REFERRAL_ONLY'));
    assert.ok(unkDisc.availableModes.includes('JSON_FEED'));

    // Unavailable / closed local port -> TEMPORARILY_UNAVAILABLE
    const deadDisc = await discoverWebsiteConnector('http://127.0.0.1:1');
    assert.equal(deadDisc.v4Status, 'TEMPORARILY_UNAVAILABLE');
    assert.equal(deadDisc.failureKind, 'UNREACHABLE');
  });

  it('4. Connects, Syncs, Tests, Publishes & Routes a Real Order through WooCommerce REST v3 (No Rasviyo SDK)', async () => {
    const disc = await discoverWebsiteConnector(wooUrl);
    assert.equal(disc.recommendedMode, 'WOOCOMMERCE');
    assert.equal(disc.v4Status, 'AUTHORIZATION_REQUIRED');
    assert.equal(disc.sdkRequired, false);

    const created = await apiJson(rasviyoUrl, '/api/v1/admin/connect/websites', {
      method: 'POST',
      token: adminToken,
      body: {
        websiteUrl: wooUrl,
        merchantName: 'Spice Route WooCommerce',
        integrationMode: 'WOOCOMMERCE',
        authMethod: 'API_KEY_AND_SECRET',
        consumerKey: 'ck_live_spice_route',
        consumerSecret: 'cs_live_secret_12345678',
      },
    });
    assert.equal(created.status, 201);
    const websiteId = created.json.data.website.id;
    assert.equal(created.json.data.website.integrationMode, 'WOOCOMMERCE');
    assert.equal(created.json.data.website.orderingSupported, true);

    const sync = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${websiteId}/sync`, { method: 'POST', token: adminToken });
    assert.equal(sync.status, 200);
    assert.equal(sync.json.data.itemsSynced, 1);

    const test = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${websiteId}/test`, { method: 'POST', token: adminToken });
    assert.equal(test.status, 200);
    assert.equal(test.json.data.passed, true);

    const pub = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${websiteId}/publish`, {
      method: 'POST',
      token: adminToken,
      body: { published: true },
    });
    assert.equal(pub.status, 200);
    assert.equal(pub.json.data.website.v4Status, 'CONNECTED');

    // Find WooCommerce offer in Unified Catalog & place a real order!
    const cat = await apiJson(rasviyoUrl, `/api/v1/connect/catalog?websiteId=${websiteId}`);
    assert.equal(cat.status, 200);
    assert.equal(cat.json.data.items.length, 1);
    const offerId = cat.json.data.items[0].offerId;
    assert.equal(cat.json.data.items[0].integrationMode, 'WOOCOMMERCE');
    assert.equal(cat.json.data.items[0].orderingSupported, true);

    const ord = await apiJson(rasviyoUrl, '/api/v1/connect/orders', {
      method: 'POST',
      token: customerToken,
      headers: { 'idempotency-key': 'woo_order_idem_001' },
      body: {
        pinCode: '474002',
        fulfillmentMode: 'DELIVERY',
        paymentMethod: 'COD',
        lines: [{ offerId, quantity: 1 }],
      },
    });
    assert.equal(ord.status, 201);
    assert.equal(ord.json.data.order.externalOrderId, '9001');
  });

  it('5. Connects Official MCP server with OAuth 2.1 PKCE token & verifies MCP handshake, catalog sync & order call', async () => {
    const created = await apiJson(rasviyoUrl, '/api/v1/admin/connect/websites', {
      method: 'POST',
      token: adminToken,
      body: {
        websiteUrl: mcpUrl,
        merchantName: 'Controlled Swiggy-Style MCP',
        providerId: 'swiggy',
        integrationMode: 'OFFICIAL_MCP',
        authMethod: 'OAUTH2_PKCE',
        oauthAccessToken: 'mcp_pkce_token_valid',
        mcpEndpoint: `${mcpUrl}/food`,
      },
    });
    assert.equal(created.status, 201);
    const websiteId = created.json.data.website.id;

    const test = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${websiteId}/test`, { method: 'POST', token: adminToken });
    assert.equal(test.status, 200);
    assert.equal(test.json.data.passed, true);

    const sync = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${websiteId}/sync`, { method: 'POST', token: adminToken });
    assert.equal(sync.status, 200);
    assert.equal(sync.json.data.itemsSynced, 1);
  });

  it('6. Authorized REST API (Browse-Only) + JSON/CSV Feeds (No API Secret) + Referral-Only block fake ordering honestly', async () => {
    // REST API with OpenAPI detected
    const restDisc = await discoverWebsiteConnector(restUrl);
    assert.equal(restDisc.recommendedMode, 'REST_API');
    assert.equal(restDisc.discoveredEndpoints.openApiUrl, `${restUrl}/openapi.json`);

    const restConn = await apiJson(rasviyoUrl, '/api/v1/admin/connect/websites', {
      method: 'POST',
      token: adminToken,
      body: {
        websiteUrl: restUrl,
        merchantName: 'Biryani Express',
        integrationMode: 'REST_API',
        authMethod: 'BEARER_TOKEN',
        bearerToken: 'biryani_live_token_999',
        customEndpoints: { catalog: '/api/menu' },
      },
    });
    assert.equal(restConn.status, 201);
    const restId = restConn.json.data.website.id;
    assert.equal(restConn.json.data.website.orderingSupported, false);
    assert.equal(restConn.json.data.website.browseOnly, true);

    await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${restId}/sync`, { method: 'POST', token: adminToken });
    const restTest = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${restId}/test`, { method: 'POST', token: adminToken });
    assert.equal(restTest.json.data.passed, true);
    const restPub = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${restId}/publish`, {
      method: 'POST',
      token: adminToken,
      body: { published: true },
    });
    assert.equal(restPub.status, 200);
    assert.equal(restPub.json.data.website.v4Status, 'CATALOG_ONLY_CONNECTED');

    // Attempting to place an order on a browse-only REST integration must fail cleanly with 422 ORDERING_NOT_SUPPORTED (NO fake order!)
    const restCat = await apiJson(rasviyoUrl, `/api/v1/connect/catalog?websiteId=${restId}`);
    const restOfferId = restCat.json.data.items[0].offerId;
    assert.equal(restCat.json.data.items[0].browseOnly, true);
    assert.ok(restCat.json.data.items[0].referralUrl);

    const fakeOrdAttempt = await apiJson(rasviyoUrl, '/api/v1/connect/orders', {
      method: 'POST',
      token: customerToken,
      headers: { 'idempotency-key': 'browse_only_block_001' },
      body: { pinCode: '474002', fulfillmentMode: 'DELIVERY', paymentMethod: 'COD', lines: [{ offerId: restOfferId, quantity: 1 }] },
    });
    assert.equal(fakeOrdAttempt.status, 422);
    assert.equal(fakeOrdAttempt.json.error.code, 'ORDERING_NOT_SUPPORTED');

    // JSON Feed & CSV Feed connect WITHOUT any apiSecret!
    const jsonFeedConn = await apiJson(rasviyoUrl, '/api/v1/admin/connect/websites', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: feedUrl, merchantName: 'Chaat JSON Feed', integrationMode: 'JSON_FEED', authMethod: 'NONE', feedUrl: `${feedUrl}/menu.json` },
    });
    assert.equal(jsonFeedConn.status, 201);
    const jfId = jsonFeedConn.json.data.website.id;
    const jfSync = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${jfId}/sync`, { method: 'POST', token: adminToken });
    assert.equal(jfSync.json.data.itemsSynced, 1);
    await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${jfId}/test`, { method: 'POST', token: adminToken });
    await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${jfId}/publish`, { method: 'POST', token: adminToken, body: { published: true } });

    const csvFeedConn = await apiJson(rasviyoUrl, '/api/v1/admin/connect/websites', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: feedUrl, merchantName: 'Indore CSV Feed', integrationMode: 'CSV_FEED', authMethod: 'NONE', feedUrl: `${feedUrl}/menu.csv` },
    });
    assert.equal(csvFeedConn.status, 201);
    const cfId = csvFeedConn.json.data.website.id;
    await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${cfId}/sync`, { method: 'POST', token: adminToken });
    await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${cfId}/test`, { method: 'POST', token: adminToken });
    await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${cfId}/publish`, { method: 'POST', token: adminToken, body: { published: true } });

    // Full geo hierarchy filter check (cityName=Indore, pinCode=452001, stateName=Madhya Pradesh)
    const indoreCat = await apiJson(rasviyoUrl, '/api/v1/connect/catalog?countryCode=IN&stateName=Madhya%20Pradesh&cityName=Indore&pinCode=452001');
    assert.equal(indoreCat.status, 200);
    assert.equal(indoreCat.json.data.items.length, 1);
    assert.equal(indoreCat.json.data.items[0].name, 'Aloo Tikki');

    // Referral-Only website connects WITHOUT apiSecret and publishes in REFERRAL_ORDERING mode
    const refConn = await apiJson(rasviyoUrl, '/api/v1/admin/connect/websites', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: unknownUrl, merchantName: 'Local Dhaba Referral', integrationMode: 'REFERRAL_ONLY', authMethod: 'NONE', referralUrl: unknownUrl },
    });
    assert.equal(refConn.status, 201);
    const refId = refConn.json.data.website.id;
    const refTest = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${refId}/test`, { method: 'POST', token: adminToken });
    assert.equal(refTest.json.data.passed, true);
    const refPub = await apiJson(rasviyoUrl, `/api/v1/admin/connect/websites/${refId}/publish`, { method: 'POST', token: adminToken, body: { published: true } });
    assert.equal(refPub.status, 200);
    assert.equal(refPub.json.data.website.v4Status, 'ORDERING_NOT_SUPPORTED');
  });

  it('7. AI Test Generator, Response Structure Validator & Operational Telemetry APIs work cleanly', async () => {
    const genTests = await apiJson(rasviyoUrl, '/api/v1/admin/connect/ai/generate-tests', {
      method: 'POST',
      token: adminToken,
      body: { websiteUrl: 'https://www.swiggy.com', merchantName: 'Swiggy', integrationMode: 'OFFICIAL_MCP' },
    });
    assert.equal(genTests.status, 200);
    assert.ok(genTests.json.data.testCases.length >= 3);

    const badVal = await apiJson(rasviyoUrl, '/api/v1/admin/connect/ai/validate-response', {
      method: 'POST',
      token: adminToken,
      body: {
        payload: [
          { id: 'd1', name: 'Valid Dish', price: 120, imageUrl: 'https://cdn.example.com/a.jpg' },
          { id: 'd1', name: '', price: -50, imageUrl: '/relative.jpg' },
        ],
      },
    });
    assert.equal(badVal.status, 200);
    assert.equal(badVal.json.data.valid, false);
    assert.ok(badVal.json.data.issues.length >= 3);

    const ops = await apiJson(rasviyoUrl, '/api/v1/admin/connect/operations', { token: adminToken });
    assert.equal(ops.status, 200);
    assert.equal(ops.json.data.providerCount, 14);
    assert.ok(ops.json.data.health.length >= 5);
    assert.ok(ops.json.data.credentials.length >= 5);
    assert.ok(ops.json.data.orderRouting.length >= 1);
  });

  it('8. Swiggy MCP Builders Hub (4 servers, 62 tools, 5 recipes, OAuth 2.1 PKCE vault & live structuredContent invocation)', async () => {
    const ov = await apiJson(rasviyoUrl, '/api/v1/connect/swiggy-mcp/overview', { token: adminToken });
    assert.equal(ov.status, 200);
    assert.equal(ov.json.data.totalServers, 4);
    assert.equal(ov.json.data.totalTools, 62);
    assert.equal(ov.json.data.recipes.length, 5);
    assert.equal(ov.json.data.productionChecklist.length, 6);
    assert.equal(ov.json.data.session.authorized, false);

    // Must NOT fabricate responses when OAuth token is absent
    const unauth = await apiJson(rasviyoUrl, '/api/v1/connect/swiggy-mcp/invoke', {
      method: 'POST',
      token: adminToken,
      body: { serverId: 'food', toolName: 'get_addresses', args: { page: 1 }, overrideEndpoint: `${mcpUrl}/food` },
    });
    assert.equal(unauth.status, 401);
    assert.equal(unauth.json.data.error.code, 'AUTHORIZATION_REQUIRED');

    // Save OAuth 2.1 token encrypted in AES-256-GCM vault & invoke controlled MCP server
    const saved = await apiJson(rasviyoUrl, '/api/v1/connect/swiggy-mcp/session', {
      method: 'POST',
      token: adminToken,
      body: {
        clientId: 'rasviyo_pos_client',
        accessToken: 'mcp_pkce_token_valid',
        environment: 'LOCALHOST_DEV',
        customEndpoints: { food: `${mcpUrl}/food` },
      },
    });
    assert.equal(saved.status, 200);
    assert.equal(saved.json.data.authorized, true);
    assert.ok(!JSON.stringify(saved.json.data).includes('mcp_pkce_token_valid'));

    const invoked = await apiJson(rasviyoUrl, '/api/v1/connect/swiggy-mcp/invoke', {
      method: 'POST',
      token: adminToken,
      body: { serverId: 'food', toolName: 'search_restaurants', args: { query: 'Dosa' } },
    });
    assert.equal(invoked.status, 200);
    assert.equal(invoked.json.data.ok, true);
    assert.equal(invoked.json.data.structuredContent.items[0].name, 'Masala Dosa');

    // Clean up session
    const cleared = await apiJson(rasviyoUrl, '/api/v1/connect/swiggy-mcp/session', { method: 'DELETE', token: adminToken });
    assert.equal(cleared.status, 200);
    assert.equal(cleared.json.data.authorized, false);
  });
});
