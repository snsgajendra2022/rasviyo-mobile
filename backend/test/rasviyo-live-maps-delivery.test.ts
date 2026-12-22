/**
 * Rasviyo Intelligent Live Maps, GPS Tracking, Delivery Management & Rider Navigation
 * Comprehensive Automated Test Suite (All 28 Section-23 Workflows)
 */

import assert from 'node:assert/strict';
import http from 'node:http';
import { after, before, describe, it } from 'node:test';
import express from 'express';
import { createApp } from '../src/app.js';
import { db } from '../src/store/db.js';
import { mapProviderStore, calculateRoute, calculateRouteMatrix } from '../src/domain/mapProviderEngine.js';
import {
  assignRiderAtomically,
  deliveryStore,
  ensureDeliveryForOrder,
  handleRiderAcceptanceTimeout,
} from '../src/domain/deliveryEngine.js';

function startServer(app: express.Express): Promise<{ server: http.Server; baseUrl: string }> {
  return new Promise((resolve) => {
    const server = app.listen(0, '127.0.0.1', () => {
      const addr = server.address() as { port: number };
      resolve({ server, baseUrl: `http://127.0.0.1:${addr.port}` });
    });
  });
}

async function reqJson(
  baseUrl: string,
  path: string,
  opts: { method?: string; body?: unknown; userId?: string; headers?: Record<string, string> } = {}
) {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    ...(opts.headers ?? {}),
  };
  if (opts.userId) headers['x-demo-user'] = opts.userId;
  const res = await fetch(`${baseUrl}${path}`, {
    method: opts.method ?? 'GET',
    headers,
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  const json = await res.json();
  return { status: res.status, json };
}

describe('Rasviyo Intelligent Live Maps, GPS Tracking & Delivery Engine', () => {
  let server: http.Server;
  let baseUrl: string;

  before(async () => {
    process.env.NODE_ENV = 'test';
    const app = createApp();
    const started = await startServer(app);
    server = started.server;
    baseUrl = started.baseUrl;

    // Ensure at least two online riders exist for multi-rider dispatch, reassignment & concurrency tests
    const r1 = db.riders.get('rider_1');
    if (r1) {
      r1.online = true;
      r1.activeOrderId = null;
    }
    if (!db.riders.has('rider_2')) {
      db.users.set('u_rider_2', {
        id: 'u_rider_2',
        phoneE164: '+919900001122',
        name: 'Vikram Rider',
        email: 'vikram.rider@rasviyo.in',
        roles: ['RIDER'],
        outletIds: [],
        locale: 'en',
        marketingOptIn: false,
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
      });
      db.riders.set('rider_2', {
        id: 'rider_2',
        userId: 'u_rider_2',
        name: 'Vikram Rider',
        online: true,
        activeOrderId: null,
        earningsMinor: 0,
        cashCollectedMinor: 0,
        completedDeliveries: 2,
        lastLocation: { lat: 26.216, lng: 78.18, updatedAt: new Date().toISOString() },
      });
    }
    // Second customer for unauthorized tracking / cross-tenant tests
    if (!db.users.has('u_cust_other')) {
      db.users.set('u_cust_other', {
        id: 'u_cust_other',
        phoneE164: '+919900009999',
        name: 'Other Customer',
        email: 'other@rasviyo.in',
        roles: ['CUSTOMER'],
        outletIds: [],
        locale: 'en',
        marketingOptIn: false,
        status: 'ACTIVE',
        createdAt: new Date().toISOString(),
      });
    }
  });

  after(async () => {
    mapProviderStore.simulateProviderOutage.clear();
    await new Promise<void>((resolve) => server.close(() => resolve()));
  });

  it('1. Customer GPS detection, inaccurate GPS warning, invalid coords & consent privacy', async () => {
    // Valid GPS detection + reverse geocode + zone match
    const good = await reqJson(baseUrl, '/api/v1/location/detect', {
      method: 'POST',
      body: { lat: 26.2124, lng: 78.1772, accuracyMeters: 12 },
    });
    assert.equal(good.status, 200);
    assert.equal(good.json.data.serviceable, true);
    assert.equal(good.json.data.accurate, true);
    assert.ok(good.json.data.geocoded.formattedAddress.length > 5);

    // Inaccurate GPS (> 150m) produces clear manual pin adjustment warning
    const noisy = await reqJson(baseUrl, '/api/v1/location/detect', {
      method: 'POST',
      body: { lat: 26.2124, lng: 78.1772, accuracyMeters: 420 },
    });
    assert.equal(noisy.status, 200);
    assert.equal(noisy.json.data.accurate, false);
    assert.match(noisy.json.data.warning, /Low GPS accuracy/i);

    // Invalid coordinates rejected
    const bad = await reqJson(baseUrl, '/api/v1/location/detect', {
      method: 'POST',
      body: { lat: 999, lng: 0 },
    });
    assert.equal(bad.status, 400);

    // Consent recorded — customer never forced into continuous background tracking
    const consent = await reqJson(baseUrl, '/api/v1/location/consent', {
      method: 'POST',
      userId: 'u_cust_1',
      body: {
        purpose: 'CUSTOMER_DELIVERY_LOCATION',
        precisionLevel: 'APPROXIMATE',
        backgroundEnabled: true,
        granted: true,
      },
    });
    assert.equal(consent.status, 201);
    assert.equal(consent.json.data.backgroundEnabled, false);

    // Permission denied scenario recorded cleanly
    const denied = await reqJson(baseUrl, '/api/v1/location/consent', {
      method: 'POST',
      userId: 'u_cust_1',
      body: {
        purpose: 'CUSTOMER_DELIVERY_LOCATION',
        precisionLevel: 'DENIED',
        backgroundEnabled: false,
        granted: false,
      },
    });
    assert.equal(denied.status, 201);
    assert.equal(denied.json.data.granted, false);
  });

  it('2. Autocomplete, forward/reverse geocode, nearby discovery & out-of-zone filtering', async () => {
    const ac = await reqJson(baseUrl, '/api/v1/location/autocomplete?q=Gwalior');
    assert.equal(ac.status, 200);
    assert.ok(ac.json.data.suggestions.length > 0);

    const rev = await reqJson(baseUrl, '/api/v1/location/reverse?lat=26.2124&lng=78.1772');
    assert.equal(rev.status, 200);
    assert.equal(rev.json.data.serviceable, true);

    // Nearby discovery inside Gwalior returns road distance, ETA range & checkoutEnabled=true
    const near = await reqJson(baseUrl, '/api/v1/restaurants/discover', {
      method: 'POST',
      body: { lat: 26.215, lng: 78.179 },
    });
    assert.equal(near.status, 200);
    assert.ok(near.json.data.serviceableCount > 0);
    assert.equal(near.json.data.restaurants[0].checkoutEnabled, true);
    assert.ok(near.json.data.restaurants[0].roadDistanceMeters > 0);

    // Out-of-delivery-zone coordinates (far away) block checkout
    const far = await reqJson(baseUrl, '/api/v1/restaurants/discover', {
      method: 'POST',
      body: { lat: 28.6139, lng: 77.209, includeUnserviceable: true },
    });
    assert.equal(far.status, 200);
    assert.equal(far.json.data.serviceableCount, 0);
    assert.ok(far.json.data.restaurants.every((r: any) => r.checkoutEnabled === false));
  });

  it('3. Dynamic road-distance delivery fee quote, free-delivery threshold & self-pickup', async () => {
    const paidQuote = await reqJson(baseUrl, '/api/v1/delivery/quote', {
      method: 'POST',
      userId: 'u_cust_1',
      body: {
        outletId: 'r1',
        customerCoords: { lat: 26.225, lng: 78.192 },
        foodSubtotalMinor: 25000,
      },
    });
    assert.equal(paidQuote.status, 200);
    assert.equal(paidQuote.json.data.serviceable, true);
    assert.ok(paidQuote.json.data.deliveryFeeMinor >= 2000);
    assert.ok(paidQuote.json.data.roadDistanceMeters > 1000);

    // Above free delivery threshold (₹499+) -> ₹0 net delivery fee
    const freeQuote = await reqJson(baseUrl, '/api/v1/delivery/quote', {
      method: 'POST',
      userId: 'u_cust_1',
      body: {
        outletId: 'r1',
        customerCoords: { lat: 26.225, lng: 78.192 },
        foodSubtotalMinor: 60000,
      },
    });
    assert.equal(freeQuote.status, 200);
    assert.equal(freeQuote.json.data.deliveryFeeMinor, 0);

    // Self-pickup mode -> ₹0 delivery fee & 0m road distance
    const pickupQuote = await reqJson(baseUrl, '/api/v1/delivery/quote', {
      method: 'POST',
      userId: 'u_cust_1',
      body: {
        outletId: 'r1',
        foodSubtotalMinor: 22000,
        fulfillmentMode: 'CUSTOMER_SELF_PICKUP',
      },
    });
    assert.equal(pickupQuote.status, 200);
    assert.equal(pickupQuote.json.data.deliveryFeeMinor, 0);
  });

  it('4. Restaurant pickup pin config & cross-tenant update prevention', async () => {
    const okUpdate = await reqJson(baseUrl, '/api/v1/partner/locations/r1', {
      method: 'PUT',
      userId: 'u_partner_1',
      body: {
        pickupLat: 26.2131,
        pickupLng: 78.1778,
        pickupEntranceDetails: 'North Side Rider Gate #2',
        prepTimeMinutes: 16,
        fulfillmentMode: 'RASVIYO_FLEET',
        verified: true,
      },
    });
    assert.equal(okUpdate.status, 200);
    assert.equal(okUpdate.json.data.pickupEntranceDetails, 'North Side Rider Gate #2');

    // Cross-tenant attempt by customer or wrong partner is denied
    const denied = await reqJson(baseUrl, '/api/v1/partner/locations/r1', {
      method: 'PUT',
      userId: 'u_cust_1',
      body: { prepTimeMinutes: 5 },
    });
    assert.equal(denied.status, 403);
  });

  it('5. Full E2E lifecycle: Order -> Atomic Dispatch -> GPS Anti-Spoof & Reroute -> Pickup Switch -> OTP Delivery -> Privacy Cutoff', async () => {
    // Seed a realistic order directly via cart + checkout quote + order API
    await reqJson(baseUrl, '/api/v1/cart/items', {
      method: 'POST',
      userId: 'u_cust_1',
      body: { outletId: 'r1', itemId: 'm1', quantity: 2 },
    });
    const addrs = await reqJson(baseUrl, '/api/v1/me/addresses', { userId: 'u_cust_1' });
    const addrId = addrs.json.data[0].id;
    const qRes = await reqJson(baseUrl, '/api/v1/checkout/quote', {
      method: 'POST',
      userId: 'u_cust_1',
      body: { addressId: addrId, fulfillmentMode: 'DELIVERY', paymentMethod: 'UPI' },
    });
    assert.equal(qRes.status, 200);

    const ordRes = await reqJson(baseUrl, '/api/v1/orders', {
      method: 'POST',
      userId: 'u_cust_1',
      headers: { 'idempotency-key': `idem_live_map_${Date.now()}` },
      body: { quoteId: qRes.json.data.quoteId, paymentMethod: 'UPI' },
    });
    assert.equal(ordRes.status, 201);
    const order = ordRes.json.data;
    const delivery = await ensureDeliveryForOrder(order.id);
    assert.ok(delivery);

    // Partner accepts, prepares, marks ready
    await reqJson(baseUrl, `/api/v1/partner/orders/${order.id}/accept`, { method: 'POST', userId: 'u_partner_1' });
    await reqJson(baseUrl, `/api/v1/partner/orders/${order.id}/preparing`, { method: 'POST', userId: 'u_partner_1' });
    await reqJson(baseUrl, `/api/v1/partner/orders/${order.id}/ready`, { method: 'POST', userId: 'u_partner_1' });

    // Unauthorized customer MUST be blocked from tracking this order!
    const unauthTrack = await reqJson(baseUrl, `/api/v1/orders/${order.id}/tracking`, { userId: 'u_cust_other' });
    assert.equal(unauthTrack.status, 403);

    // Atomic auto-assignment picks best online rider
    const assigned = await reqJson(baseUrl, `/api/v1/ops/deliveries/${delivery!.id}/assign`, {
      method: 'POST',
      userId: 'u_ops_1',
      body: {},
    });
    assert.equal(assigned.status, 200);
    const assignedRiderId = assigned.json.data.riderId as string;
    const assignedRiderUser = db.riders.get(assignedRiderId)!.userId;

    // Concurrent stale-version assignment conflict prevented atomically!
    const conflict = await assignRiderAtomically({
      deliveryId: delivery!.id,
      riderId: assignedRiderId === 'rider_1' ? 'rider_2' : 'rider_1',
      actorId: 'u_rider_2',
      actorRole: 'RIDER',
      expectedVersion: 1,
    });
    assert.equal(conflict.ok, false);

    // Test timeout reassignment path -> assigns an online rider cleanly
    const timeoutOut = await handleRiderAcceptanceTimeout(delivery!.id);
    assert.equal(timeoutOut.reassigned, true);
    const activeRiderId = deliveryStore.deliveries.get(delivery!.id)!.riderId!;
    const activeRiderUserId = db.riders.get(activeRiderId)!.userId;

    // Rider accepts delivery & goes en route to pickup
    await reqJson(baseUrl, `/api/v1/rider/deliveries/${delivery!.id}/status`, {
      method: 'POST',
      userId: activeRiderUserId,
      body: { toStatus: 'ACCEPTED_BY_RIDER' },
    });
    await reqJson(baseUrl, `/api/v1/rider/deliveries/${delivery!.id}/status`, {
      method: 'POST',
      userId: activeRiderUserId,
      body: { toStatus: 'RIDER_EN_ROUTE_TO_PICKUP' },
    });

    // Offline buffered GPS replay + outdated event rejection + anti-spoof teleport rejection + route deviation reroute
    const t0 = Date.now() - 4000;
    const t1 = Date.now() - 2000;
    const t2 = Date.now();
    const gpsRes = await reqJson(baseUrl, '/api/v1/rider/location/live', {
      method: 'POST',
      userId: activeRiderUserId,
      body: {
        points: [
          { lat: 26.2135, lng: 78.178, accuracyMeters: 10, speedMps: 5.5, recordedAt: new Date(t0).toISOString() },
          // Deliberate >200m route deviation triggers automatic recalculation
          { lat: 26.2175, lng: 78.184, accuracyMeters: 12, speedMps: 6.2, recordedAt: new Date(t1).toISOString() },
          // Deliberate impossible 50km jump in 2 seconds -> rejected as suspicious GPS anomaly!
          { lat: 26.7175, lng: 78.684, accuracyMeters: 12, recordedAt: new Date(t2).toISOString() },
          // Outdated timestamp -> rejected
          { lat: 26.214, lng: 78.179, accuracyMeters: 12, recordedAt: new Date(t0 - 10_000).toISOString() },
        ],
      },
    });
    assert.equal(gpsRes.status, 200);
    assert.equal(gpsRes.json.data.acceptedCount, 2);
    assert.equal(gpsRes.json.data.suspiciousJumpsCount, 1);
    assert.equal(gpsRes.json.data.rejectedOutdatedCount, 1);
    assert.equal(gpsRes.json.data.rerouted, true);
    assert.ok(gpsRes.json.data.nextIntervalSec >= 3 && gpsRes.json.data.nextIntervalSec <= 5);

    // Authorized customer sees live rider location & ETA while active
    const liveTrack = await reqJson(baseUrl, `/api/v1/orders/${order.id}/tracking`, { userId: 'u_cust_1' });
    assert.equal(liveTrack.status, 200);
    assert.equal(liveTrack.json.data.trackingActive, true);
    assert.ok(liveTrack.json.data.riderLocation !== null);
    assert.equal(liveTrack.json.data.riderLocation.source, 'ACTUAL_GPS');

    // Pickup verification fails with wrong code, succeeds with correct code -> AUTO-SWITCHES to TO_DROPOFF!
    const badPickup = await reqJson(baseUrl, `/api/v1/rider/deliveries/${delivery!.id}/verify-pickup`, {
      method: 'POST',
      userId: activeRiderUserId,
      body: { method: 'PICKUP_CODE', pickupCode: '0000' },
    });
    assert.equal(badPickup.status, 422);

    const goodPickup = await reqJson(baseUrl, `/api/v1/rider/deliveries/${delivery!.id}/verify-pickup`, {
      method: 'POST',
      userId: activeRiderUserId,
      body: { method: 'PICKUP_CODE', pickupCode: order.pickupCode },
    });
    assert.equal(goodPickup.status, 200);
    assert.equal(goodPickup.json.data.delivery.activePhase, 'TO_DROPOFF');
    assert.equal(goodPickup.json.data.delivery.status, 'OUT_FOR_DELIVERY');

    // Rider navigation now points directly to Customer Drop-off with turn-by-turn steps
    const nav = await reqJson(baseUrl, `/api/v1/rider/deliveries/${delivery!.id}/navigation`, {
      userId: activeRiderUserId,
    });
    assert.equal(nav.status, 200);
    assert.equal(nav.json.data.activePhase, 'TO_DROPOFF');
    assert.ok(nav.json.data.route.instructions.length >= 2);

    // Delivery verification fails with wrong OTP, succeeds with customer OTP -> STOPS LIVE RIDER TRACKING!
    const badOtp = await reqJson(baseUrl, `/api/v1/rider/deliveries/${delivery!.id}/verify-delivery`, {
      method: 'POST',
      userId: activeRiderUserId,
      body: { method: 'CUSTOMER_OTP', otp: '111111' },
    });
    assert.equal(badOtp.status, 422);

    const goodOtp = await reqJson(baseUrl, `/api/v1/rider/deliveries/${delivery!.id}/verify-delivery`, {
      method: 'POST',
      userId: activeRiderUserId,
      body: { method: 'CUSTOMER_OTP', otp: order.deliveryOtp },
    });
    assert.equal(goodOtp.status, 200);
    assert.equal(goodOtp.json.data.delivery.status, 'DELIVERED');
    assert.equal(goodOtp.json.data.delivery.trackingActive, false);

    // Post-delivery privacy check: Customer can NO LONGER see live rider GPS location!
    const postTrack = await reqJson(baseUrl, `/api/v1/orders/${order.id}/tracking`, { userId: 'u_cust_1' });
    assert.equal(postTrack.status, 200);
    assert.equal(postTrack.json.data.trackingActive, false);
    assert.equal(postTrack.json.data.riderLocation, null);
  });

  it('6. Map provider outage automatic failover, encrypted API key vault & Super Admin Live Ops Map', async () => {
    // Configure encrypted key on Mapbox — API must NEVER return plaintext key!
    const updated = await reqJson(baseUrl, '/api/v1/ops/map-providers/mapbox', {
      method: 'PUT',
      userId: 'u_ops_1',
      body: { enabled: true, priority: 1, apiKey: 'pk.test_secret_never_leak' },
    });
    assert.equal(updated.status, 200);
    assert.equal(updated.json.data.hasApiKey, true);
    assert.equal(JSON.stringify(updated.json.data).includes('pk.test_secret_never_leak'), false);

    // Simulate outage on primary provider -> routing automatically falls back to healthy OSM/local engine!
    mapProviderStore.simulateProviderOutage.add('mapbox');
    const route = await calculateRoute({ lat: 26.2124, lng: 78.1772 }, { lat: 26.2245, lng: 78.2185 });
    assert.ok(route.distanceMeters > 0);
    assert.notEqual(route.providerUsed, 'mapbox');

    // Route matrix computes multi-origin x multi-destination cleanly
    const matrix = await calculateRouteMatrix(
      [{ lat: 26.2124, lng: 78.1772 }, { lat: 26.22, lng: 78.19 }],
      [{ lat: 26.2245, lng: 78.2185 }]
    );
    assert.equal(matrix.length, 2);

    // Super Admin Live Ops Map & Analytics
    const liveMap = await reqJson(baseUrl, '/api/v1/ops/live-map', { userId: 'u_ops_1' });
    assert.equal(liveMap.status, 200);
    assert.ok(liveMap.json.data.restaurants.length > 0);
    assert.ok(liveMap.json.data.zones.length >= 2);
    assert.ok(liveMap.json.data.mapProviders.length >= 4);

    // Resolve any open exceptions cleanly
    const exList = await reqJson(baseUrl, '/api/v1/ops/delivery-exceptions', { userId: 'u_ops_1' });
    assert.equal(exList.status, 200);
    if (exList.json.data.length > 0) {
      const resolved = await reqJson(baseUrl, `/api/v1/ops/delivery-exceptions/${exList.json.data[0].id}/resolve`, {
        method: 'POST',
        userId: 'u_ops_1',
        body: { resolutionNote: 'Verified and cleared in automated test' },
      });
      assert.equal(resolved.status, 200);
      assert.equal(resolved.json.data.status, 'RESOLVED');
    }
  });
});
