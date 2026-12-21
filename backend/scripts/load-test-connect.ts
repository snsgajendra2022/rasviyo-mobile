/**
 * Reproducible Load Test for Rasviyo Connect (120+ Independently Configured Restaurant Websites).
 * Run with: npx tsx scripts/load-test-connect.ts
 */
import http from 'node:http';
import { performance } from 'node:perf_hooks';
import { createRasviyoConnectHandler } from '../../packages/rasviyo-connect-sdk/src/index.js';
import { createApp } from '../src/app.js';
import { totpCodeForCounter } from '../src/domain/mfa.js';
import { db, SUPER_ADMIN_ID } from '../src/store/db.js';

const TOTAL_WEBSITES = Number(process.env.LOAD_TEST_WEBSITES ?? 120);
const CONCURRENCY = Number(process.env.LOAD_TEST_CONCURRENCY ?? 20);
const CONCURRENT_ORDERS = Number(process.env.LOAD_TEST_ORDERS ?? 120);
const SECRET = 'load_test_shared_secret_2026';

const CITIES = [
  { city: 'Gwalior', state: 'Madhya Pradesh', pin: '474002' },
  { city: 'Indore', state: 'Madhya Pradesh', pin: '452001' },
  { city: 'Mumbai', state: 'Maharashtra', pin: '400001' },
  { city: 'Delhi', state: 'Delhi', pin: '110001' },
  { city: 'Bengaluru', state: 'Karnataka', pin: '560001' },
  { city: 'Hyderabad', state: 'Telangana', pin: '500001' },
  { city: 'Jaipur', state: 'Rajasthan', pin: '302001' },
  { city: 'Pune', state: 'Maharashtra', pin: '411001' },
  { city: 'Ahmedabad', state: 'Gujarat', pin: '380001' },
  { city: 'Lucknow', state: 'Uttar Pradesh', pin: '226001' },
];

function percentile(values: number[], p: number): number {
  if (values.length === 0) return 0;
  const sorted = [...values].sort((a, b) => a - b);
  const idx = Math.min(sorted.length - 1, Math.floor((p / 100) * sorted.length));
  return Number(sorted[idx].toFixed(2));
}

async function runPool<T, R>(items: T[], concurrency: number, fn: (item: T, idx: number) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length);
  let cursor = 0;
  async function worker() {
    while (cursor < items.length) {
      const i = cursor++;
      results[i] = await fn(items[i], i);
    }
  }
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, () => worker()));
  return results;
}

async function main() {
  process.env.ALLOW_LOCAL_CONNECT_TEST = '1';
  const rasviyoServer = createApp().listen(0, '127.0.0.1');
  await new Promise<void>((resolve) => rasviyoServer.once('listening', () => resolve()));
  const rAddr = rasviyoServer.address();
  if (!rAddr || typeof rAddr === 'string') throw new Error('Failed to bind Rasviyo API');
  const rasviyoUrl = `http://127.0.0.1:${rAddr.port}`;

  // Spin up simulated restaurant website fleet behind a fast router (each website has distinct tenant/brand/menu)
  let fleetUrl = '';
  const fleetHandler = createRasviyoConnectHandler({
    merchantName: 'Simulated Restaurant Website',
    get websiteUrl() {
      return fleetUrl;
    },
    platformType: 'node-express',
    mode: 'SINGLE_TENANT',
    apiSecret: SECRET,
    getCatalog: async ({ tenantId }) => {
      const idx = Number(String(tenantId ?? '0').replace(/\D/g, '')) || 0;
      const geo = CITIES[idx % CITIES.length];
      const now = new Date().toISOString();
      return {
        tenantId: `site_${idx}`,
        syncedAt: now,
        restaurants: [
          {
            tenantId: `site_${idx}`,
            externalRestaurantId: `rest_${idx}`,
            name: `Partner Kitchen #${idx + 1}`,
            slug: `partner-kitchen-${idx + 1}`,
            cuisines: ['Indian', 'Biryani'],
            pureVeg: idx % 2 === 0,
            rating: 4.5,
            branches: [
              {
                externalBranchId: `br_${idx}`,
                branchName: `Branch ${geo.city}`,
                address: `Main Road, ${geo.city}`,
                countryCode: 'IN',
                stateName: geo.state,
                districtName: geo.city,
                cityName: geo.city,
                pinCode: geo.pin,
                serviceablePinCodes: [geo.pin],
                lat: 26.2,
                lng: 78.1,
                isOpen: true,
                deliveryRadiusKm: 10,
                avgPrepMinutes: 18,
                deliveryFeeMinor: 2500,
                packagingFeeMinor: 1000,
                openingHours: [{ day: 'MON', open: '10:00', close: '23:00' }],
              },
            ],
          },
        ],
        categories: [{ externalCategoryId: 'cat_main', name: 'Main Course', sortOrder: 1, active: true }],
        items: Array.from({ length: 5 }, (_, j) => ({
          tenantId: `site_${idx}`,
          externalItemId: `dish_${idx}_${j}`,
          externalRestaurantId: `rest_${idx}`,
          externalBranchId: `br_${idx}`,
          externalCategoryId: 'cat_main',
          categoryName: 'Main Course',
          name: `Signature Dish ${j + 1} (Site #${idx + 1})`,
          description: 'Freshly prepared kitchen special',
          dietLabel: j % 2 === 0 ? 'VEG' : 'NON_VEG',
          imageUrl: 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400',
          basePriceMinor: 25000 + j * 2500,
          discountedPriceMinor: 22000 + j * 2500,
          taxBps: 500,
          available: true,
          stockCount: 50,
          variants: [{ id: 'v1', name: 'Regular', priceDeltaMinor: 0, available: true }],
          addons: [{ id: 'a1', name: 'Extra Dip', priceMinor: 2000, available: true }],
          prepMinutes: 16,
          updatedAt: now,
        })),
        offers: [{ externalOfferId: `off_${idx}`, title: '10% OFF', discountType: 'PERCENT', discountValue: 10, minOrderMinor: 15000, active: true }],
      };
    },
    getQuote: async (q) => {
      const items = q.items.map((i) => {
        const parts = i.externalItemId.split('_');
        const dishIdx = Number(parts[2] ?? 0);
        const unit = 22000 + dishIdx * 2500;
        return {
          externalItemId: i.externalItemId,
          name: i.externalItemId,
          available: true,
          stockCount: 50,
          unitPriceMinor: unit,
          expectedUnitPriceMinor: i.expectedUnitPriceMinor,
          priceChanged: false,
          lineTotalMinor: unit * i.quantity,
        };
      });
      const sub = items.reduce((s, i) => s + i.lineTotalMinor, 0);
      return {
        serviceable: true,
        currency: 'INR',
        items,
        foodSubtotalMinor: sub,
        packagingMinor: 1000,
        deliveryFeeMinor: 2500,
        taxMinor: Math.round((sub + 1000) * 0.05),
        discountMinor: 0,
        totalMinor: sub + 1000 + 2500 + Math.round((sub + 1000) * 0.05),
        estimatedDeliveryMinutes: 25,
        quoteId: `qt_${Date.now()}`,
        expiresAt: new Date(Date.now() + 300_000).toISOString(),
      };
    },
    createOrder: async (o) => ({
      externalOrderId: `EXT-${Math.floor(100000 + Math.random() * 899999)}`,
      posTicketId: `POS-${Math.floor(1000 + Math.random() * 8999)}`,
      kdsTicketId: `KDS-${Math.floor(100 + Math.random() * 899)}`,
      status: 'ORDER_PLACED',
      estimatedDeliveryMinutes: 25,
      authoritativeTotalMinor: o.expectedTotalMinor,
    }),
    getOrderStatus: async (id) => ({ externalOrderId: id, status: 'PREPARING', updatedAt: new Date().toISOString() }),
    cancelOrder: async (_id, reason) => ({ cancelled: true, status: 'CANCELLED', reason }),
  });

  const fleetServer = http.createServer(fleetHandler.nodeListener);
  await new Promise<void>((resolve) =>
    fleetServer.listen(0, '127.0.0.1', () => {
      const a = fleetServer.address();
      if (!a || typeof a === 'string') throw new Error('Bind failed');
      fleetUrl = `http://127.0.0.1:${a.port}`;
      resolve();
    })
  );

  // Login as Super Admin
  const s1 = await fetch(`${rasviyoUrl}/api/v1/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ identifier: 'gajendra.rawat@snssystem.com', password: process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@2026' }),
  }).then((r) => r.json());
  const totp = totpCodeForCounter(db.users.get(SUPER_ADMIN_ID)!.mfaSecret!, Math.floor(Date.now() / 1000 / 30));
  const s2 = await fetch(`${rasviyoUrl}/api/v1/auth/mfa/verify`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ challengeId: s1.data.challengeId, code: totp }),
  }).then((r) => r.json());
  const token = s2.data.accessToken as string;

  // Phase 1: Register, sync & publish 120 independent website connections concurrently
  const onboardLatencies: number[] = [];
  const tOnboardStart = performance.now();
  const websiteIds = await runPool(Array.from({ length: TOTAL_WEBSITES }, (_, i) => i), CONCURRENCY, async (idx) => {
    const t0 = performance.now();
    const res = await fetch(`${rasviyoUrl}/api/v1/admin/connect/websites`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${token}` },
      body: JSON.stringify({
        websiteUrl: fleetUrl,
        merchantName: `Partner Kitchen #${idx + 1}`,
        apiSecret: SECRET,
        connectionMode: 'MULTI_TENANT_HUB',
        tenantFilterIds: [`site_${idx}`],
        rateLimitPerMinute: 1000,
        autoSync: true,
        autoPublish: true,
      }),
    }).then((r) => r.json());
    onboardLatencies.push(performance.now() - t0);
    return res.data.website.id as string;
  });
  const onboardDurationMs = performance.now() - tOnboardStart;

  // Phase 2: Query unified catalog across 120 published websites (600 items across 10 cities)
  const catalogLatencies: number[] = [];
  const catalogRes = await runPool(Array.from({ length: 50 }, (_, i) => i), 10, async (i) => {
    const pin = CITIES[i % CITIES.length].pin;
    const t0 = performance.now();
    const r = await fetch(`${rasviyoUrl}/api/v1/connect/catalog?pinCode=${pin}&pageSize=50`).then((x) => x.json());
    catalogLatencies.push(performance.now() - t0);
    return r.data;
  });

  // Phase 3: Route 120 concurrent idempotent orders across connected websites
  const allCatalog = await fetch(`${rasviyoUrl}/api/v1/connect/catalog?pageSize=100`).then((r) => r.json());
  const sampleItems = allCatalog.data.items as { offerId: string; pinCode: string; discountedPriceMinor: number }[];

  const orderLatencies: number[] = [];
  const tOrderStart = performance.now();
  const orderOutcomes = await runPool(Array.from({ length: CONCURRENT_ORDERS }, (_, i) => i), CONCURRENCY, async (i) => {
    const item = sampleItems[i % sampleItems.length];
    const t0 = performance.now();
    const res = await fetch(`${rasviyoUrl}/api/v1/connect/orders`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-demo-user-id': 'u_cust_1',
        'idempotency-key': `load-idem-${i}-${Date.now()}`,
      },
      body: JSON.stringify({
        pinCode: item.pinCode,
        paymentMethod: 'UPI',
        paymentReference: `UPI-LOAD-${i}`,
        lines: [{ offerId: item.offerId, quantity: 1, expectedUnitPriceMinor: item.discountedPriceMinor }],
      }),
    });
    orderLatencies.push(performance.now() - t0);
    return res.status;
  });
  const orderDurationMs = performance.now() - tOrderStart;

  const report = await fetch(`${rasviyoUrl}/api/v1/admin/connect/reports`, {
    headers: { authorization: `Bearer ${token}` },
  }).then((r) => r.json());

  const mem = process.memoryUsage();
  console.log('\n================ RASVIYO CONNECT 100+ LOAD TEST REPORT ================');
  console.log(JSON.stringify({
    configuredWebsites: websiteIds.length,
    syncedFoodItems: report.data.summary.totalSyncedFoodItems,
    coveredCities: report.data.summary.coveredCitiesCount,
    coveredPinCodes: report.data.summary.coveredPinCodesCount,
    onboarding: {
      totalMs: Number(onboardDurationMs.toFixed(1)),
      websitesPerSec: Number(((websiteIds.length / onboardDurationMs) * 1000).toFixed(1)),
      p50Ms: percentile(onboardLatencies, 50),
      p95Ms: percentile(onboardLatencies, 95),
      p99Ms: percentile(onboardLatencies, 99),
    },
    catalogDiscovery50Queries: {
      sampleTotalItems: catalogRes[0]?.total ?? 0,
      p50Ms: percentile(catalogLatencies, 50),
      p95Ms: percentile(catalogLatencies, 95),
      p99Ms: percentile(catalogLatencies, 99),
    },
    concurrentOrders: {
      totalRequested: CONCURRENT_ORDERS,
      succeeded201: orderOutcomes.filter((s) => s === 201).length,
      failed: orderOutcomes.filter((s) => s !== 201).length,
      totalMs: Number(orderDurationMs.toFixed(1)),
      ordersPerSec: Number(((CONCURRENT_ORDERS / orderDurationMs) * 1000).toFixed(1)),
      p50Ms: percentile(orderLatencies, 50),
      p95Ms: percentile(orderLatencies, 95),
      p99Ms: percentile(orderLatencies, 99),
    },
    memoryMb: {
      rss: Number((mem.rss / 1024 / 1024).toFixed(1)),
      heapUsed: Number((mem.heapUsed / 1024 / 1024).toFixed(1)),
    },
  }, null, 2));
  console.log('=======================================================================\n');

  rasviyoServer.close();
  fleetServer.close();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
