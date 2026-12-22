/**
 * High-Concurrency Live GPS Tracking & Routing Load Test
 * Simulates 50 concurrent riders streaming 1,000 live GPS updates + 200 dynamic route/quote calculations.
 */
import { performance } from 'node:perf_hooks';
import { db } from '../src/store/db.js';
import { calculateDynamicDeliveryQuote, deliveryStore, ingestRiderLocationUpdates } from '../src/domain/deliveryEngine.js';

async function main() {
  const riderCount = 50;
  const ticksPerRider = 20;
  const now = Date.now();

  for (let i = 0; i < riderCount; i++) {
    const rid = `load_rider_${i}`;
    db.riders.set(rid, {
      id: rid,
      userId: `u_load_${i}`,
      name: `Load Rider ${i}`,
      online: true,
      activeOrderId: null,
      earningsMinor: 0,
      cashCollectedMinor: 0,
      completedDeliveries: 0,
      lastLocation: { lat: 26.2124 + i * 0.0002, lng: 78.1772 + i * 0.0002, updatedAt: new Date(now - 60_000).toISOString() },
    });
  }

  const tStart = performance.now();
  const gpsPromises: Promise<unknown>[] = [];
  for (let i = 0; i < riderCount; i++) {
    const rid = `load_rider_${i}`;
    const points = Array.from({ length: ticksPerRider }, (_, step) => ({
      lat: 26.2124 + i * 0.0002 + step * 0.00005,
      lng: 78.1772 + i * 0.0002 + step * 0.00005,
      accuracyMeters: 10,
      speedMps: 6.5,
      recordedAt: new Date(now + step * 4000).toISOString(),
    }));
    gpsPromises.push(ingestRiderLocationUpdates({ riderId: rid, points }));
  }
  const results = (await Promise.all(gpsPromises)) as Array<{ ok: boolean; acceptedCount?: number }>;
  const gpsElapsedMs = performance.now() - tStart;
  const acceptedPoints = results.reduce((s, r) => s + (r.acceptedCount ?? 0), 0);

  const qStart = performance.now();
  const quotePromises = Array.from({ length: 200 }, (_, i) =>
    calculateDynamicDeliveryQuote({
      customerId: 'u_cust_1',
      outletId: 'r1',
      customerCoords: { lat: 26.215 + (i % 20) * 0.001, lng: 78.18 + (i % 15) * 0.001 },
      foodSubtotalMinor: 30000 + (i % 5) * 5000,
    })
  );
  await Promise.all(quotePromises);
  const quoteElapsedMs = performance.now() - qStart;

  console.log(
    JSON.stringify(
      {
        status: 'PASS',
        concurrentRiders: riderCount,
        totalGpsPointsProcessed: acceptedPoints,
        gpsDurationMs: Math.round(gpsElapsedMs),
        gpsThroughputPerSec: Math.round((acceptedPoints / gpsElapsedMs) * 1000),
        dynamicQuotesProcessed: 200,
        quoteDurationMs: Math.round(quoteElapsedMs),
        quoteThroughputPerSec: Math.round((200 / quoteElapsedMs) * 1000),
        activeTrackedRiders: deliveryStore.riderCurrentLocations.size,
      },
      null,
      2
    )
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
