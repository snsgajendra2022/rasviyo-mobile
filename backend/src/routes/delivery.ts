import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { fail, ok, recordAudit, requireAuth } from '../middleware/core.js';
import { db } from '../store/db.js';
import { hiddenOutletIds } from './ops.js';
import { transitionOrder } from '../domain/stateMachines.js';
import { postCodCollectionJournal } from '../domain/ledger.js';
import {
  autocompletePlaces,
  calculateRoute,
  forwardGeocode,
  isValidCoord,
  listMapProviders,
  reverseGeocode,
  updateMapProviderConfig,
  type LatLng,
} from '../domain/mapProviderEngine.js';
import {
  assignRiderAtomically,
  autoAssignBestRider,
  buildAuthorizedTrackingSnapshot,
  calculateDynamicDeliveryQuote,
  createDeliveryException,
  deliveryStore,
  discoverServiceableRestaurants,
  emitNormalizedRealtimeEvent,
  ensureDeliveryForOrder,
  ensureRestaurantLocationConfig,
  findMatchingDeliveryZone,
  handleRiderAcceptanceTimeout,
  ingestRiderLocationUpdates,
  transitionDeliveryStatus,
  updateRestaurantLocationConfig,
  verifyDeliveryCompletion,
  verifyDeliveryPickup,
  type DeliveryFulfillmentMode,
  type DeliveryLifecycleStatus,
} from '../domain/deliveryEngine.js';

export const deliveryRouter = Router();

const ADMIN_ROLES = ['OPS_ADMIN', 'SUPER_ADMIN', 'DISPATCH', 'SUPPORT'] as const;
const PARTNER_ROLES = ['PARTNER_OWNER', 'PARTNER_MANAGER', 'PARTNER_KITCHEN', 'OPS_ADMIN', 'SUPER_ADMIN'] as const;
const RIDER_ROLES = ['RIDER', 'OPS_ADMIN', 'SUPER_ADMIN'] as const;

function getRiderForUser(userId: string) {
  return Array.from(db.riders.values()).find((r) => r.userId === userId) ?? null;
}

function hasPartnerOutletAccess(user: { roles: string[]; outletIds: string[] }, outletId: string): boolean {
  if (user.roles.includes('OPS_ADMIN') || user.roles.includes('SUPER_ADMIN')) return true;
  if (outletId.startsWith('rcw_') && user.outletIds.includes('r1')) return true;
  return user.outletIds.includes(outletId);
}

// ============================================================================
// 1. CUSTOMER LOCATION INTELLIGENCE, DISCOVERY & DYNAMIC QUOTE APIs
// ============================================================================

deliveryRouter.post('/location/detect', async (req, res) => {
  const parsed = z
    .object({
      lat: z.number(),
      lng: z.number(),
      accuracyMeters: z.number().min(0).max(5000).optional(),
      recordedAt: z.string().optional(),
      precisionLevel: z.enum(['PRECISE', 'APPROXIMATE']).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success || !isValidCoord(parsed.data.lat, parsed.data.lng)) {
    return fail(req, res, 400, 'INVALID_COORDINATES', 'Provide valid GPS latitude and longitude.');
  }

  const accuracyMeters = parsed.data.accuracyMeters ?? 15;
  const recordedMs = parsed.data.recordedAt ? Date.parse(parsed.data.recordedAt) : Date.now();
  const ageMs = Number.isNaN(recordedMs) ? 0 : Math.max(0, Date.now() - recordedMs);
  const fresh = ageMs <= 120_000;
  const accurate = accuracyMeters <= 150;

  try {
    const geocoded = await reverseGeocode(parsed.data.lat, parsed.data.lng);
    const zone = findMatchingDeliveryZone({ lat: parsed.data.lat, lng: parsed.data.lng });
    return ok(req, res, {
      lat: parsed.data.lat,
      lng: parsed.data.lng,
      accuracyMeters,
      precisionLevel: parsed.data.precisionLevel ?? (accuracyMeters <= 35 ? 'PRECISE' : 'APPROXIMATE'),
      fresh,
      accurate,
      warning: !accurate
        ? 'Low GPS accuracy detected. Please adjust your pin manually on the map.'
        : !fresh
          ? 'GPS reading may be stale. Refresh location for best accuracy.'
          : null,
      geocoded,
      serviceable: Boolean(zone),
      zone,
    });
  } catch (err) {
    return fail(req, res, 422, 'GEOCODE_FAILED', (err as Error).message);
  }
});

deliveryRouter.get('/location/autocomplete', async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const lat = req.query.lat !== undefined ? Number(req.query.lat) : undefined;
  const lng = req.query.lng !== undefined ? Number(req.query.lng) : undefined;
  const near = lat !== undefined && lng !== undefined && isValidCoord(lat, lng) ? { lat, lng } : undefined;
  const suggestions = await autocompletePlaces(q, near);
  return ok(req, res, { query: q, suggestions });
});

deliveryRouter.get('/location/geocode', async (req, res) => {
  const q = String(req.query.q ?? '').trim();
  if (q.length < 2) return fail(req, res, 400, 'INVALID_QUERY', 'Provide an address query of at least 2 characters.');
  const result = await forwardGeocode(q);
  if (!result) return fail(req, res, 404, 'ADDRESS_NOT_FOUND', 'No matching location found.');
  return ok(req, res, result);
});

deliveryRouter.get('/location/reverse', async (req, res) => {
  const lat = Number(req.query.lat);
  const lng = Number(req.query.lng);
  if (!isValidCoord(lat, lng)) return fail(req, res, 400, 'INVALID_COORDINATES', 'Provide valid lat and lng.');
  const result = await reverseGeocode(lat, lng);
  const zone = findMatchingDeliveryZone({ lat, lng });
  return ok(req, res, { ...result, serviceable: Boolean(zone), zone });
});

deliveryRouter.post('/location/consent', requireAuth(), (req, res) => {
  const parsed = z
    .object({
      purpose: z.enum(['CUSTOMER_DELIVERY_LOCATION', 'RIDER_FOREGROUND_GPS', 'RIDER_BACKGROUND_GPS']),
      precisionLevel: z.enum(['PRECISE', 'APPROXIMATE', 'DENIED']),
      backgroundEnabled: z.boolean().default(false),
      granted: z.boolean(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_CONSENT', 'Provide valid location consent details.');

  // Never require continuous background location tracking for customers
  const bg = req.user!.roles.includes('RIDER') ? parsed.data.backgroundEnabled : false;
  const now = new Date().toISOString();
  const rec = {
    id: `lc_${crypto.randomBytes(5).toString('hex')}`,
    userId: req.user!.id,
    role: req.user!.roles[0] ?? 'CUSTOMER',
    purpose: parsed.data.purpose,
    precisionLevel: parsed.data.precisionLevel,
    backgroundEnabled: bg,
    granted: parsed.data.granted,
    grantedAt: now,
    revokedAt: parsed.data.granted ? null : now,
  };
  const list = deliveryStore.consents.get(req.user!.id) ?? [];
  list.push(rec);
  deliveryStore.consents.set(req.user!.id, list);
  recordAudit(req, 'LOCATION_CONSENT_UPDATED', rec.id, `${rec.purpose} granted=${rec.granted} precision=${rec.precisionLevel}`);
  return ok(req, res, rec, 201);
});

deliveryRouter.get('/location/consent', requireAuth(), (req, res) => {
  return ok(req, res, deliveryStore.consents.get(req.user!.id) ?? []);
});

deliveryRouter.post('/restaurants/discover', async (req, res) => {
  const parsed = z
    .object({
      lat: z.number(),
      lng: z.number(),
      cuisine: z.string().optional(),
      vegOnly: z.boolean().optional(),
      includeUnserviceable: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success || !isValidCoord(parsed.data.lat, parsed.data.lng)) {
    return fail(req, res, 400, 'INVALID_COORDINATES', 'Provide valid customer lat and lng.');
  }
  try {
    const result = await discoverServiceableRestaurants({
      ...parsed.data,
      hiddenOutletIds,
    });
    return ok(req, res, result);
  } catch (err) {
    return fail(req, res, 422, 'DISCOVERY_ERROR', (err as Error).message);
  }
});

deliveryRouter.post('/delivery/quote', requireAuth(), async (req, res) => {
  const parsed = z
    .object({
      outletId: z.string().min(1),
      addressId: z.string().nullable().optional(),
      customerCoords: z.object({ lat: z.number(), lng: z.number() }).optional(),
      foodSubtotalMinor: z.number().int().min(0),
      discountMinor: z.number().int().min(0).optional(),
      fulfillmentMode: z
        .enum(['RASVIYO_FLEET', 'RESTAURANT_FLEET', 'THIRD_PARTY_DELIVERY', 'CUSTOMER_SELF_PICKUP', 'SCHEDULED_DELIVERY'])
        .optional(),
      scheduledFor: z.string().nullable().optional(),
      promoFreeDelivery: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_QUOTE_REQUEST', 'Provide outletId, coordinates/addressId, and foodSubtotalMinor.');
  try {
    const quote = await calculateDynamicDeliveryQuote({
      customerId: req.user!.id,
      ...parsed.data,
    });
    return ok(req, res, quote);
  } catch (err) {
    return fail(req, res, 422, 'QUOTE_ERROR', (err as Error).message);
  }
});

deliveryRouter.get('/orders/:id/tracking', requireAuth(), async (req, res) => {
  const result = await buildAuthorizedTrackingSnapshot({
    orderId: String(req.params.id),
    requesterId: req.user!.id,
    requesterRoles: req.user!.roles,
    requesterOutletIds: req.user!.outletIds,
  });
  if (!result.ok) return fail(req, res, result.status, result.code, result.message);
  return ok(req, res, result.snapshot);
});

deliveryRouter.get('/orders/:id/tracking/stream', requireAuth(), async (req, res) => {
  const orderId = String(req.params.id);
  const check = await buildAuthorizedTrackingSnapshot({
    orderId,
    requesterId: req.user!.id,
    requesterRoles: req.user!.roles,
    requesterOutletIds: req.user!.outletIds,
  });
  if (!check.ok) return fail(req, res, check.status, check.code, check.message);

  res.setHeader('Content-Type', 'text/event-stream');
  res.setHeader('Cache-Control', 'no-cache');
  res.setHeader('Connection', 'keep-alive');
  res.flushHeaders?.();

  res.write(`event: tracking.snapshot\ndata: ${JSON.stringify(check.snapshot)}\n\n`);

  const clientRole = req.user!.roles.includes('OPS_ADMIN') || req.user!.roles.includes('SUPER_ADMIN')
    ? 'ADMIN'
    : req.user!.roles.includes('RIDER')
      ? 'RIDER'
      : 'CUSTOMER';

  const set = deliveryStore.sseClientsByOrder.get(orderId) ?? new Set();
  const client = { res, userId: req.user!.id, role: clientRole };
  set.add(client);
  deliveryStore.sseClientsByOrder.set(orderId, set);

  const heartbeat = setInterval(() => {
    try {
      res.write(`: heartbeat ${Date.now()}\n\n`);
    } catch {
      clearInterval(heartbeat);
    }
  }, 20_000);

  req.on('close', () => {
    clearInterval(heartbeat);
    set.delete(client);
    if (set.size === 0) deliveryStore.sseClientsByOrder.delete(orderId);
  });
});

deliveryRouter.post('/orders/:id/address-change', requireAuth(), async (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');

  const isAdmin = req.user!.roles.some((r) => ['OPS_ADMIN', 'SUPER_ADMIN', 'SUPPORT'].includes(r));
  if (!isAdmin && order.customerId !== req.user!.id) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Only the order owner or Ops/Support can update delivery address.');
  }
  if (['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(order.orderState)) {
    return fail(req, res, 409, 'ORDER_CLOSED', 'Cannot modify delivery address on a closed order.');
  }

  const parsed = z
    .object({
      line1: z.string().min(4),
      landmark: z.string().optional(),
      instructions: z.string().optional(),
      lat: z.number(),
      lng: z.number(),
    })
    .safeParse(req.body);
  if (!parsed.success || !isValidCoord(parsed.data.lat, parsed.data.lng)) {
    return fail(req, res, 400, 'INVALID_ADDRESS', 'Provide valid new address and coordinates.');
  }

  const zone = findMatchingDeliveryZone({ lat: parsed.data.lat, lng: parsed.data.lng });
  if (!zone) {
    return fail(req, res, 422, 'OUT_OF_DELIVERY_ZONE', 'Updated address falls outside our serviceable delivery zones.');
  }

  // Freeze updated order-specific address snapshot & recalculate active delivery route
  order.addressSnapshot = {
    label: order.addressSnapshot?.label ?? 'Other',
    line1: parsed.data.line1,
    landmark: parsed.data.landmark ?? order.addressSnapshot?.landmark,
    instructions: parsed.data.instructions ?? order.addressSnapshot?.instructions,
    lat: parsed.data.lat,
    lng: parsed.data.lng,
    version: (order.addressSnapshot?.version ?? 1) + 1,
  };
  order.updatedAt = new Date().toISOString();

  const delivery = await ensureDeliveryForOrder(order.id);
  if (delivery) {
    delivery.dropoffLocation = { lat: parsed.data.lat, lng: parsed.data.lng };
    const start: LatLng =
      delivery.activePhase === 'TO_DROPOFF' && delivery.riderId && deliveryStore.riderCurrentLocations.has(delivery.riderId)
        ? {
            lat: deliveryStore.riderCurrentLocations.get(delivery.riderId)!.lat,
            lng: deliveryStore.riderCurrentLocations.get(delivery.riderId)!.lng,
          }
        : delivery.pickupLocation;
    const fresh = await calculateRoute(start, delivery.dropoffLocation);
    delivery.currentRoute = fresh;
    delivery.recalculationCount += 1;
    delivery.remainingDistanceMeters = fresh.distanceMeters;
    delivery.updatedAt = new Date().toISOString();

    emitNormalizedRealtimeEvent({
      type: 'delivery.route.updated',
      tenantId: delivery.tenantId,
      orderId: order.id,
      deliveryId: delivery.id,
      payload: {
        reason: 'AUTHORIZED_ADDRESS_UPDATE',
        dropoffLocation: delivery.dropoffLocation,
        distanceMeters: fresh.distanceMeters,
        polyline: fresh.polyline,
      },
    });
  }

  recordAudit(req, 'ORDER_ADDRESS_UPDATED', order.id, `New drop-off (${parsed.data.lat.toFixed(4)}, ${parsed.data.lng.toFixed(4)})`);
  return ok(req, res, { order, delivery });
});

// ============================================================================
// 2. DELIVERY PARTNER NAVIGATION, PROFILE, EARNINGS & LIVE GPS APIs
// ============================================================================

deliveryRouter.get('/rider/profile', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRiderForUser(req.user!.id) ?? db.riders.get('rider_1');
  if (!rider) return fail(req, res, 404, 'RIDER_NOT_FOUND', 'Rider profile not found.');
  const profile = deliveryStore.riderProfiles.get(rider.id) ?? null;
  const currentLocation = deliveryStore.riderCurrentLocations.get(rider.id) ?? null;
  return ok(req, res, { rider, profile, currentLocation });
});

deliveryRouter.put('/rider/profile', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRiderForUser(req.user!.id) ?? db.riders.get('rider_1');
  if (!rider) return fail(req, res, 404, 'RIDER_NOT_FOUND', 'Rider not found.');
  const parsed = z
    .object({
      vehicleType: z.enum(['BIKE', 'SCOOTER', 'BICYCLE', 'EV_SCOOTER']).optional(),
      vehicleNumber: z.string().min(4).max(24).optional(),
      serviceZoneIds: z.array(z.string()).optional(),
      batchingEnabled: z.boolean().optional(),
      onboardingStatus: z.enum(['PENDING', 'VERIFIED', 'SUSPENDED']).optional(),
      documentStatus: z.enum(['PENDING', 'VERIFIED', 'REJECTED']).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_PROFILE', 'Provide valid vehicle/profile fields.');

  const existing = deliveryStore.riderProfiles.get(rider.id) ?? {
    riderId: rider.id,
    userId: rider.userId,
    onboardingStatus: 'VERIFIED' as const,
    documentStatus: 'VERIFIED' as const,
    vehicleType: 'SCOOTER' as const,
    vehicleNumber: 'MP07-SV-4821',
    serviceZoneIds: ['zone_gwl_central'],
    maxActiveOrders: 1,
    batchingEnabled: false,
    eligibleForDelivery: true,
    completedDeliveries: 0,
    totalEarningsMinor: 0,
    rating: 4.9,
    updatedAt: new Date().toISOString(),
  };

  if (parsed.data.vehicleType) existing.vehicleType = parsed.data.vehicleType;
  if (parsed.data.vehicleNumber) existing.vehicleNumber = parsed.data.vehicleNumber.toUpperCase();
  if (parsed.data.serviceZoneIds) existing.serviceZoneIds = parsed.data.serviceZoneIds;
  if (typeof parsed.data.batchingEnabled === 'boolean') existing.batchingEnabled = parsed.data.batchingEnabled;
  const isAdmin = req.user!.roles.some((r) => ['OPS_ADMIN', 'SUPER_ADMIN'].includes(r));
  if (isAdmin && parsed.data.onboardingStatus) existing.onboardingStatus = parsed.data.onboardingStatus;
  if (isAdmin && parsed.data.documentStatus) existing.documentStatus = parsed.data.documentStatus;
  existing.eligibleForDelivery = existing.onboardingStatus === 'VERIFIED' && existing.documentStatus === 'VERIFIED';
  existing.updatedAt = new Date().toISOString();
  deliveryStore.riderProfiles.set(rider.id, existing);
  return ok(req, res, existing);
});

deliveryRouter.get('/rider/earnings', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRiderForUser(req.user!.id) ?? db.riders.get('rider_1');
  if (!rider) return fail(req, res, 404, 'RIDER_NOT_FOUND', 'Rider not found.');
  const profile = deliveryStore.riderProfiles.get(rider.id);
  const completedOrders = Array.from(db.orders.values()).filter(
    (o) => o.assignedRiderId === rider.id && o.orderState === 'DELIVERED'
  );
  return ok(req, res, {
    riderId: rider.id,
    completedDeliveries: profile?.completedDeliveries ?? completedOrders.length,
    totalEarningsMinor: profile?.totalEarningsMinor ?? completedOrders.length * 4500,
    todayEarningsMinor: completedOrders.length * 4500,
    rating: profile?.rating ?? 4.9,
    currency: 'INR',
  });
});

deliveryRouter.get('/rider/history', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRiderForUser(req.user!.id) ?? db.riders.get('rider_1');
  if (!rider) return fail(req, res, 404, 'RIDER_NOT_FOUND', 'Rider not found.');
  const list = Array.from(db.orders.values())
    .filter((o) => o.assignedRiderId === rider.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((o) => ({
      orderId: o.id,
      publicRef: o.publicRef,
      outletName: db.outlets.get(o.outletId)?.name ?? o.outletId,
      orderState: o.orderState,
      deliveryState: o.deliveryState,
      payoutMinor: o.orderState === 'DELIVERED' ? 4500 : 0,
      createdAt: o.createdAt,
      updatedAt: o.updatedAt,
    }));
  return ok(req, res, list);
});

deliveryRouter.post('/rider/location/live', requireAuth([...RIDER_ROLES]), async (req, res) => {
  const rider = getRiderForUser(req.user!.id) ?? (req.body?.riderId ? db.riders.get(String(req.body.riderId)) : db.riders.get('rider_1'));
  if (!rider) return fail(req, res, 404, 'RIDER_NOT_FOUND', 'Rider not found.');

  const isAdmin = req.user!.roles.some((r) => ['OPS_ADMIN', 'SUPER_ADMIN'].includes(r));
  if (!isAdmin && rider.userId !== req.user!.id) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Cannot submit GPS coordinates for another rider.');
  }

  const rawPoints = Array.isArray(req.body?.points)
    ? req.body.points
    : req.body?.lat !== undefined && req.body?.lng !== undefined
      ? [req.body]
      : [];

  if (rawPoints.length === 0 || rawPoints.length > 100) {
    return fail(req, res, 400, 'INVALID_LOCATION_BATCH', 'Provide 1 to 100 GPS location points.');
  }

  const result = await ingestRiderLocationUpdates({ riderId: rider.id, points: rawPoints });
  if (!result.ok) return fail(req, res, result.status, result.code, result.message);
  return ok(req, res, result);
});

deliveryRouter.get('/rider/deliveries/:deliveryId/navigation', requireAuth([...RIDER_ROLES]), async (req, res) => {
  const idParam = String(req.params.deliveryId);
  let delivery = deliveryStore.deliveries.get(idParam);
  if (!delivery) {
    const byOrder = deliveryStore.deliveryByOrderId.get(idParam);
    if (byOrder) delivery = deliveryStore.deliveries.get(byOrder);
    else if (db.orders.has(idParam)) delivery = (await ensureDeliveryForOrder(idParam)) ?? undefined;
  }
  if (!delivery) return fail(req, res, 404, 'DELIVERY_NOT_FOUND', 'Delivery not found.');

  const rider = getRiderForUser(req.user!.id);
  const isAdmin = req.user!.roles.some((r) => ['OPS_ADMIN', 'SUPER_ADMIN'].includes(r));
  if (!isAdmin && (!rider || delivery.riderId !== rider.id)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'You are not assigned to this delivery.');
  }

  const riderLoc = delivery.riderId ? deliveryStore.riderCurrentLocations.get(delivery.riderId) : null;
  const origin: LatLng = riderLoc ? { lat: riderLoc.lat, lng: riderLoc.lng } : delivery.pickupLocation;
  const destination =
    delivery.activePhase === 'TO_DROPOFF' ? delivery.dropoffLocation : delivery.pickupLocation;
  const route = await calculateRoute(origin, destination);
  delivery.currentRoute = route;
  delivery.remainingDistanceMeters = route.distanceMeters;

  const locCfg = ensureRestaurantLocationConfig(delivery.outletId);
  const order = db.orders.get(delivery.orderId);

  return ok(req, res, {
    deliveryId: delivery.id,
    orderId: delivery.orderId,
    publicRef: order?.publicRef ?? delivery.orderId,
    status: delivery.status,
    activePhase: delivery.activePhase,
    destinationLabel:
      delivery.activePhase === 'TO_DROPOFF'
        ? order?.addressSnapshot?.line1 ?? 'Customer Drop-off'
        : locCfg?.restaurantName ?? 'Restaurant Pickup',
    destinationInstructions:
      delivery.activePhase === 'TO_DROPOFF'
        ? order?.addressSnapshot?.instructions ?? order?.deliveryNotes ?? 'Verify customer OTP before handing over order.'
        : locCfg?.pickupInstructions ?? 'Collect order from restaurant pickup counter.',
    origin,
    destination,
    pickupLocation: delivery.pickupLocation,
    dropoffLocation: delivery.dropoffLocation,
    pickupGeofence: delivery.pickupGeofence,
    dropoffGeofence: delivery.dropoffGeofence,
    etaMinMinutes: delivery.etaMinMinutes,
    etaMaxMinutes: delivery.etaMaxMinutes,
    route,
    externalMapsUrl: `https://www.google.com/maps/dir/?api=1&destination=${destination.lat},${destination.lng}&travelmode=driving`,
  });
});

deliveryRouter.post('/rider/deliveries/:deliveryId/status', requireAuth([...RIDER_ROLES]), async (req, res) => {
  const idParam = String(req.params.deliveryId);
  const delivery =
    deliveryStore.deliveries.get(idParam) ??
    (deliveryStore.deliveryByOrderId.has(idParam)
      ? deliveryStore.deliveries.get(deliveryStore.deliveryByOrderId.get(idParam)!)
      : await ensureDeliveryForOrder(idParam));
  if (!delivery) return fail(req, res, 404, 'DELIVERY_NOT_FOUND', 'Delivery not found.');

  const rider = getRiderForUser(req.user!.id);
  const isAdmin = req.user!.roles.some((r) => ['OPS_ADMIN', 'SUPER_ADMIN'].includes(r));
  if (!isAdmin && (!rider || delivery.riderId !== rider.id)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Only the assigned rider or Ops Admin can update delivery status.');
  }

  const parsed = z
    .object({
      toStatus: z.enum([
        'ACCEPTED_BY_RIDER',
        'RIDER_EN_ROUTE_TO_PICKUP',
        'ARRIVED_AT_RESTAURANT',
        'WAITING_FOR_ORDER',
        'OUT_FOR_DELIVERY',
        'ARRIVED_AT_CUSTOMER',
        'DELIVERY_FAILED',
        'RETURN_REQUIRED',
      ]),
      eventId: z.string().optional(),
      note: z.string().max(400).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_STATUS', 'Provide a valid delivery lifecycle status.');

  const tr = transitionDeliveryStatus({
    deliveryId: delivery.id,
    toStatus: parsed.data.toStatus as DeliveryLifecycleStatus,
    actorId: req.user!.id,
    actorRole: isAdmin ? 'OPS_ADMIN' : 'RIDER',
    eventId: parsed.data.eventId,
    note: parsed.data.note,
  });
  if (!tr.ok) return fail(req, res, tr.status, tr.code, tr.message);

  if (parsed.data.toStatus === 'DELIVERY_FAILED' || parsed.data.toStatus === 'RETURN_REQUIRED') {
    createDeliveryException({
      deliveryId: delivery.id,
      orderId: delivery.orderId,
      exceptionType: parsed.data.toStatus,
      severity: 'HIGH',
      description: parsed.data.note || `Delivery marked ${parsed.data.toStatus} by rider.`,
    });
    const order = db.orders.get(delivery.orderId);
    if (order && !['DELIVERED', 'CANCELLED'].includes(order.orderState)) {
      transitionOrder(order, 'DELIVERY_FAILED', req.user!.id, 'RIDER', 'delivery.failed');
    }
    if (rider && rider.activeOrderId === delivery.orderId) rider.activeOrderId = null;
  }

  return ok(req, res, tr.delivery);
});

deliveryRouter.post('/rider/deliveries/:deliveryId/verify-pickup', requireAuth([...RIDER_ROLES]), async (req, res) => {
  const idParam = String(req.params.deliveryId);
  const delivery =
    deliveryStore.deliveries.get(idParam) ??
    (deliveryStore.deliveryByOrderId.has(idParam)
      ? deliveryStore.deliveries.get(deliveryStore.deliveryByOrderId.get(idParam)!)
      : await ensureDeliveryForOrder(idParam));
  if (!delivery) return fail(req, res, 404, 'DELIVERY_NOT_FOUND', 'Delivery not found.');

  const rider = getRiderForUser(req.user!.id);
  const isAdmin = req.user!.roles.some((r) => ['OPS_ADMIN', 'SUPER_ADMIN'].includes(r));
  if (!isAdmin && (!rider || delivery.riderId !== rider.id)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Only the assigned rider can verify pickup.');
  }

  const parsed = z
    .object({
      method: z.enum(['PICKUP_CODE', 'QR_CODE', 'ORDER_ID', 'ADMIN_FALLBACK']).default('PICKUP_CODE'),
      pickupCode: z.string().optional(),
      qrToken: z.string().optional(),
      orderIdConfirm: z.string().optional(),
      fallbackReason: z.string().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_PAYLOAD', 'Provide pickup verification payload.');

  const resPickup = await verifyDeliveryPickup({
    deliveryId: delivery.id,
    actorId: req.user!.id,
    actorRole: isAdmin ? 'OPS_ADMIN' : 'RIDER',
    ...parsed.data,
  });
  if (!resPickup.ok) return fail(req, res, resPickup.status, resPickup.code, resPickup.message);

  const order = db.orders.get(delivery.orderId);
  if (order && order.orderState === 'READY_FOR_PICKUP') {
    transitionOrder(order, 'PICKED_UP', req.user!.id, 'RIDER', 'order.picked_up');
  }
  return ok(req, res, { delivery: resPickup.delivery, dropoffRoute: resPickup.dropoffRoute });
});

deliveryRouter.post('/rider/deliveries/:deliveryId/verify-delivery', requireAuth([...RIDER_ROLES]), async (req, res) => {
  const idParam = String(req.params.deliveryId);
  const delivery =
    deliveryStore.deliveries.get(idParam) ??
    (deliveryStore.deliveryByOrderId.has(idParam)
      ? deliveryStore.deliveries.get(deliveryStore.deliveryByOrderId.get(idParam)!)
      : await ensureDeliveryForOrder(idParam));
  if (!delivery) return fail(req, res, 404, 'DELIVERY_NOT_FOUND', 'Delivery not found.');

  const rider = getRiderForUser(req.user!.id);
  const isAdmin = req.user!.roles.some((r) => ['OPS_ADMIN', 'SUPER_ADMIN'].includes(r));
  if (!isAdmin && (!rider || delivery.riderId !== rider.id)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Only the assigned rider can verify delivery.');
  }

  const parsed = z
    .object({
      method: z.enum(['CUSTOMER_OTP', 'CUSTOMER_ACK', 'POD_FALLBACK']).default('CUSTOMER_OTP'),
      otp: z.string().optional(),
      codCollected: z.boolean().optional(),
      fallbackReason: z.string().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_PAYLOAD', 'Provide delivery verification payload.');

  const order = db.orders.get(delivery.orderId);
  if (order && order.paymentMethod === 'COD' && parsed.data.codCollected === false) {
    return fail(req, res, 422, 'COD_NOT_COLLECTED', 'Confirm COD cash collection before completing delivery.');
  }

  const result = verifyDeliveryCompletion({
    deliveryId: delivery.id,
    actorId: req.user!.id,
    actorRole: isAdmin ? 'OPS_ADMIN' : 'RIDER',
    method: parsed.data.method,
    otp: parsed.data.otp,
    fallbackReason: parsed.data.fallbackReason,
  });
  if (!result.ok) return fail(req, res, result.status, result.code, result.message);

  if (order && order.orderState === 'PICKED_UP') {
    if (order.paymentMethod === 'COD') {
      order.paymentState = 'COD_COLLECTED';
      postCodCollectionJournal(order, delivery.riderId ?? 'rider_1', `cod:${order.id}`);
    }
    transitionOrder(order, 'DELIVERED', req.user!.id, 'RIDER', 'order.delivered');
  }
  return ok(req, res, { delivery: result.delivery, order });
});

// ============================================================================
// 3. RESTAURANT LOCATION CONFIGURATION & PICKUP SYNC APIs
// ============================================================================

deliveryRouter.get('/partner/locations', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const configs = Array.from(db.outlets.values())
    .filter((o) => hasPartnerOutletAccess(req.user!, o.id))
    .map((o) => ensureRestaurantLocationConfig(o.id))
    .filter(Boolean);
  return ok(req, res, configs);
});

deliveryRouter.put('/partner/locations/:outletId', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const outletId = String(req.params.outletId);
  if (!hasPartnerOutletAccess(req.user!, outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Cross-tenant restaurant location update denied.');
  }
  const parsed = z
    .object({
      address: z.string().min(4).optional(),
      lat: z.number().optional(),
      lng: z.number().optional(),
      pickupLat: z.number().optional(),
      pickupLng: z.number().optional(),
      pickupEntranceDetails: z.string().max(240).optional(),
      pickupInstructions: z.string().max(480).optional(),
      coverageRadiusKm: z.number().min(1).max(50).optional(),
      coveragePolygon: z.array(z.object({ lat: z.number(), lng: z.number() })).nullable().optional(),
      prepTimeMinutes: z.number().int().min(5).max(90).optional(),
      fulfillmentMode: z
        .enum(['RASVIYO_FLEET', 'RESTAURANT_FLEET', 'THIRD_PARTY_DELIVERY', 'CUSTOMER_SELF_PICKUP', 'SCHEDULED_DELIVERY'])
        .optional(),
      verified: z.boolean().optional(),
      branchId: z.string().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_LOCATION_CONFIG', 'Check restaurant location configuration fields.');

  const updated = updateRestaurantLocationConfig(outletId, parsed.data, req.user!.id);
  if (!updated) return fail(req, res, 404, 'OUTLET_NOT_FOUND', 'Restaurant outlet not found.');
  recordAudit(req, 'PARTNER_LOCATION_CONFIG_UPDATED', outletId, `pickup=(${updated.pickupLat},${updated.pickupLng}) mode=${updated.fulfillmentMode}`);
  return ok(req, res, updated);
});

deliveryRouter.post('/partner/orders/:id/confirm-pickup', requireAuth([...PARTNER_ROLES]), async (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || !hasPartnerOutletAccess(req.user!, order.outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Order not accessible for this restaurant.');
  }
  const delivery = await ensureDeliveryForOrder(order.id);
  if (!delivery) return fail(req, res, 404, 'DELIVERY_NOT_FOUND', 'Delivery not found.');
  const resPickup = await verifyDeliveryPickup({
    deliveryId: delivery.id,
    actorId: req.user!.id,
    actorRole: req.user!.roles[0] ?? 'PARTNER_OWNER',
    method: 'RESTAURANT_CONFIRMATION',
  });
  if (!resPickup.ok) return fail(req, res, resPickup.status, resPickup.code, resPickup.message);
  if (order.orderState === 'READY_FOR_PICKUP') {
    transitionOrder(order, 'PICKED_UP', req.user!.id, 'PARTNER_OWNER', 'order.picked_up');
  }
  return ok(req, res, { delivery: resPickup.delivery, order });
});

// ============================================================================
// 4. SUPER ADMIN LIVE OPERATIONS MAP, ZONES, FEES, EXCEPTIONS & MAP PROVIDERS
// ============================================================================

deliveryRouter.get('/ops/live-map', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const cityFilter = String(req.query.city ?? '').trim().toLowerCase();

  // Ensure every active order has a DeliveryRecord for live operations visibility
  for (const ord of db.orders.values()) {
    if (ord.fulfillmentMode === 'DELIVERY' && !deliveryStore.deliveryByOrderId.has(ord.id)) {
      await ensureDeliveryForOrder(ord.id);
    }
  }

  const restaurants = Array.from(db.outlets.values())
    .filter((o) => !hiddenOutletIds.has(o.id))
    .filter((o) => !cityFilter || o.city.toLowerCase() === cityFilter)
    .map((o) => {
      const cfg = ensureRestaurantLocationConfig(o.id)!;
      const activeOrdersCount = Array.from(db.orders.values()).filter(
        (ord) => ord.outletId === o.id && !['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(ord.orderState)
      ).length;
      return {
        outletId: o.id,
        name: o.name,
        city: o.city,
        isOpen: o.isOpen,
        lat: cfg.pickupLat,
        lng: cfg.pickupLng,
        verified: cfg.verified,
        fulfillmentMode: cfg.fulfillmentMode,
        prepTimeMinutes: cfg.prepTimeMinutes,
        coverageRadiusKm: cfg.coverageRadiusKm,
        activeOrdersCount,
        isHotspot: activeOrdersCount >= 2,
      };
    });

  const riders = Array.from(db.riders.values()).map((r) => {
    const loc = deliveryStore.riderCurrentLocations.get(r.id);
    const prof = deliveryStore.riderProfiles.get(r.id);
    const updatedAt = loc?.recordedAt ?? r.lastLocation?.updatedAt ?? null;
    const isStale = updatedAt ? Date.now() - Date.parse(updatedAt) > deliveryStore.config.staleLocationThresholdMs : true;
    const busy = Boolean(r.activeOrderId);
    return {
      riderId: r.id,
      name: r.name,
      online: r.online,
      status: !r.online ? 'OFFLINE' : busy ? 'BUSY' : 'AVAILABLE',
      activeOrderId: r.activeOrderId,
      vehicleType: prof?.vehicleType ?? 'SCOOTER',
      vehicleNumber: prof?.vehicleNumber ?? 'MP07-SV-4821',
      lat: loc?.lat ?? r.lastLocation?.lat ?? 26.214,
      lng: loc?.lng ?? r.lastLocation?.lng ?? 78.181,
      accuracyMeters: loc?.accuracyMeters ?? 15,
      speedMps: loc?.speedMps ?? 0,
      bearingDeg: loc?.bearingDeg ?? 0,
      isStale,
      updatedAt,
    };
  });

  const deliveries = Array.from(deliveryStore.deliveries.values()).map((d) => {
    const ord = db.orders.get(d.orderId);
    const ageMin = Math.round((Date.now() - Date.parse(d.createdAt)) / 60_000);
    const delayed = d.trackingActive && ageMin > d.etaMaxMinutes;
    return {
      ...d,
      publicRef: ord?.publicRef ?? d.orderId,
      orderState: ord?.orderState ?? 'SUBMITTED',
      outletName: db.outlets.get(d.outletId)?.name ?? d.outletId,
      delayed,
      ageMinutes: ageMin,
    };
  });

  const activeDeliveries = deliveries.filter((d) => d.trackingActive);
  const pendingAssignments = activeDeliveries.filter((d) => !d.riderId);
  const delayedOrders = activeDeliveries.filter((d) => d.delayed);
  const openExceptions = Array.from(deliveryStore.exceptions.values()).filter((e) => e.status !== 'RESOLVED');

  return ok(req, res, {
    timestamp: new Date().toISOString(),
    summary: {
      activeRestaurants: restaurants.filter((r) => r.isOpen).length,
      onlineRiders: riders.filter((r) => r.online).length,
      availableRiders: riders.filter((r) => r.status === 'AVAILABLE').length,
      busyRiders: riders.filter((r) => r.status === 'BUSY').length,
      activeDeliveries: activeDeliveries.length,
      pendingAssignments: pendingAssignments.length,
      delayedOrders: delayedOrders.length,
      openExceptions: openExceptions.length,
      pickupHotspots: restaurants.filter((r) => r.isHotspot).length,
    },
    restaurants,
    riders,
    activeDeliveries,
    pendingAssignments,
    delayedOrders,
    exceptions: openExceptions,
    zones: Array.from(deliveryStore.zonesGeo.values()),
    mapProviders: listMapProviders(),
  });
});

deliveryRouter.post('/ops/deliveries/:deliveryId/assign', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const idParam = String(req.params.deliveryId);
  const delivery =
    deliveryStore.deliveries.get(idParam) ??
    (deliveryStore.deliveryByOrderId.has(idParam)
      ? deliveryStore.deliveries.get(deliveryStore.deliveryByOrderId.get(idParam)!)
      : await ensureDeliveryForOrder(idParam));
  if (!delivery) return fail(req, res, 404, 'DELIVERY_NOT_FOUND', 'Delivery not found.');

  const riderId = typeof req.body?.riderId === 'string' && req.body.riderId.trim() ? req.body.riderId.trim() : null;
  const result = riderId
    ? await assignRiderAtomically({
        deliveryId: delivery.id,
        riderId,
        actorId: req.user!.id,
        actorRole: req.user!.roles[0] ?? 'OPS_ADMIN',
        autoAccept: Boolean(req.body?.autoAccept),
      })
    : await autoAssignBestRider(delivery.id, req.user!.id);

  if (!result.ok) return fail(req, res, result.status, result.code, result.message);
  recordAudit(req, 'OPS_DELIVERY_ASSIGNED', delivery.id, `Assigned rider=${result.delivery.riderId}`);
  return ok(req, res, result.delivery);
});

deliveryRouter.post('/ops/deliveries/:deliveryId/timeout-reassign', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const out = await handleRiderAcceptanceTimeout(String(req.params.deliveryId));
  return ok(req, res, out);
});

deliveryRouter.get('/ops/delivery-zones', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, Array.from(deliveryStore.zonesGeo.values()));
});

deliveryRouter.post('/ops/delivery-zones', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      id: z.string().optional(),
      city: z.string().min(2),
      name: z.string().min(2),
      zoneType: z.enum(['RADIUS', 'POLYGON', 'CITY_BOUNDARY']).default('RADIUS'),
      centerLat: z.number(),
      centerLng: z.number(),
      radiusKm: z.number().min(1).max(60).default(10),
      polygon: z.array(z.object({ lat: z.number(), lng: z.number() })).nullable().optional(),
      active: z.boolean().default(true),
      baseFeeMinor: z.number().int().min(0).default(2500),
      perKmFeeMinor: z.number().int().min(0).default(700),
      minFeeMinor: z.number().int().min(0).default(2000),
      freeDeliveryThresholdMinor: z.number().int().min(0).default(49900),
      surgeMultiplier: z.number().min(1).max(3).default(1),
    })
    .safeParse(req.body);
  if (!parsed.success || !isValidCoord(parsed.data.centerLat, parsed.data.centerLng)) {
    return fail(req, res, 400, 'INVALID_ZONE', 'Provide valid delivery zone details and coordinates.');
  }
  const id = parsed.data.id || `zone_${crypto.randomBytes(4).toString('hex')}`;
  const zone = {
    id,
    city: parsed.data.city,
    name: parsed.data.name,
    zoneType: parsed.data.zoneType,
    centerLat: parsed.data.centerLat,
    centerLng: parsed.data.centerLng,
    radiusKm: parsed.data.radiusKm,
    polygon: parsed.data.polygon ?? null,
    active: parsed.data.active,
    baseFeeMinor: parsed.data.baseFeeMinor,
    perKmFeeMinor: parsed.data.perKmFeeMinor,
    minFeeMinor: parsed.data.minFeeMinor,
    freeDeliveryThresholdMinor: parsed.data.freeDeliveryThresholdMinor,
    surgeMultiplier: parsed.data.surgeMultiplier,
    restrictions: { codAllowed: true, maxOrderDistanceKm: Math.max(parsed.data.radiusKm, 12), scheduledAllowed: true },
    updatedAt: new Date().toISOString(),
  };
  deliveryStore.zonesGeo.set(zone.id, zone);
  recordAudit(req, 'OPS_DELIVERY_ZONE_UPSERTED', zone.id, `${zone.name} (${zone.zoneType})`);
  return ok(req, res, zone, 201);
});

deliveryRouter.get('/ops/delivery-fee-rules', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, Array.from(deliveryStore.feeRules.values()));
});

deliveryRouter.put('/ops/delivery-fee-rules', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      scopeType: z.enum(['GLOBAL', 'ZONE', 'RESTAURANT']).default('GLOBAL'),
      scopeId: z.string().min(1).default('default'),
      baseFeeMinor: z.number().int().min(0),
      perKmFeeMinor: z.number().int().min(0),
      minFeeMinor: z.number().int().min(0),
      freeDeliveryThresholdMinor: z.number().int().min(0),
      packagingFeeMinor: z.number().int().min(0).default(1500),
      scheduledDeliverySurchargeMinor: z.number().int().min(0).default(1000),
      promoDeliveryDiscountMinor: z.number().int().min(0).default(0),
      active: z.boolean().default(true),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_FEE_RULE', 'Provide valid integer minor-unit fee rule fields.');

  const key = `${parsed.data.scopeType}:${parsed.data.scopeId}`;
  const rule = {
    id: `rule_${parsed.data.scopeType.toLowerCase()}_${parsed.data.scopeId}`,
    ...parsed.data,
    updatedAt: new Date().toISOString(),
  };
  deliveryStore.feeRules.set(key, rule);
  recordAudit(req, 'OPS_DELIVERY_FEE_RULE_UPDATED', key, `base=${rule.baseFeeMinor} perKm=${rule.perKmFeeMinor}`);
  return ok(req, res, rule);
});

deliveryRouter.get('/ops/delivery-exceptions', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, Array.from(deliveryStore.exceptions.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt)));
});

deliveryRouter.post('/ops/delivery-exceptions/:id/resolve', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const ex = deliveryStore.exceptions.get(String(req.params.id));
  if (!ex) return fail(req, res, 404, 'EXCEPTION_NOT_FOUND', 'Delivery exception not found.');
  ex.status = 'RESOLVED';
  ex.resolutionNote = String(req.body?.resolutionNote ?? 'Resolved by Ops Admin');
  ex.resolvedBy = req.user!.id;
  ex.updatedAt = new Date().toISOString();
  recordAudit(req, 'OPS_DELIVERY_EXCEPTION_RESOLVED', ex.id, ex.resolutionNote);
  return ok(req, res, ex);
});

deliveryRouter.get('/ops/map-providers', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, listMapProviders());
});

deliveryRouter.put('/ops/map-providers/:providerId', requireAuth(['OPS_ADMIN', 'SUPER_ADMIN']), (req, res) => {
  const parsed = z
    .object({
      enabled: z.boolean().optional(),
      priority: z.number().int().min(1).max(100).optional(),
      apiKey: z.string().nullable().optional(),
      baseUrl: z.string().url().nullable().optional(),
      rateLimitPerMin: z.number().int().min(10).max(5000).optional(),
      cacheTtlSec: z.number().int().min(0).max(3600).optional(),
      resetCircuit: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_PROVIDER_CONFIG', 'Provide valid map provider settings.');

  const updated = updateMapProviderConfig(String(req.params.providerId), parsed.data);
  if (!updated) return fail(req, res, 404, 'PROVIDER_NOT_FOUND', 'Map provider not found.');
  recordAudit(req, 'OPS_MAP_PROVIDER_UPDATED', updated.id, `enabled=${updated.enabled} priority=${updated.priority}`);
  return ok(req, res, updated);
});

deliveryRouter.get('/ops/delivery-analytics', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const all = Array.from(deliveryStore.deliveries.values());
  const delivered = all.filter((d) => d.status === 'DELIVERED');
  const failed = all.filter((d) => d.status === 'DELIVERY_FAILED' || d.status === 'RETURN_REQUIRED');
  const avgEta =
    all.length > 0 ? Math.round(all.reduce((s, d) => s + (d.etaMinMinutes + d.etaMaxMinutes) / 2, 0) / all.length) : 0;
  return ok(req, res, {
    totalDeliveries: all.length,
    activeDeliveries: all.filter((d) => d.trackingActive).length,
    deliveredCount: delivered.length,
    failedCount: failed.length,
    averageEtaMinutes: avgEta,
    reroutesCount: all.reduce((s, d) => s + d.recalculationCount, 0),
    openExceptionsCount: Array.from(deliveryStore.exceptions.values()).filter((e) => e.status !== 'RESOLVED').length,
    mapProviders: listMapProviders(),
  });
});
