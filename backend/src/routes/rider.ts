import { Router } from 'express';
import { z } from 'zod';
import { postCodCollectionJournal } from '../domain/ledger.js';
import { transitionOrder } from '../domain/stateMachines.js';
import { fail, ok, recordAudit, requireAuth } from '../middleware/core.js';
import { db } from '../store/db.js';
import { orderSyncStore } from '../domain/orderSyncEngine.js';
import {
  assignRiderAtomically,
  deliveryStore,
  ensureDeliveryForOrder,
  ingestRiderLocationUpdates,
  verifyDeliveryCompletion,
  verifyDeliveryPickup,
} from '../domain/deliveryEngine.js';

export const riderRouter = Router();

const RIDER_ROLES = ['RIDER', 'OPS_ADMIN'] as const;

const TERMINAL_ORDER_STATES = new Set(['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED', 'DELIVERY_FAILED']);

function getRider(userId: string) {
  return Array.from(db.riders.values()).find((r) => r.userId === userId) ?? db.riders.get('rider_1')!;
}

function cleanStaleActiveOrder(rider: ReturnType<typeof getRider>) {
  if (!rider.activeOrderId) return null;
  const active = db.orders.get(rider.activeOrderId);
  if (!active || TERMINAL_ORDER_STATES.has(active.orderState)) {
    rider.activeOrderId = null;
    return null;
  }
  return active;
}

riderRouter.get('/rider/me', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  cleanStaleActiveOrder(rider);
  return ok(req, res, rider);
});

riderRouter.post('/rider/availability', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  cleanStaleActiveOrder(rider);
  const online = Boolean(req.body?.online);
  if (!online && rider.activeOrderId) {
    return fail(req, res, 422, 'ACTIVE_JOB_EXISTS', 'Complete or escalate your active delivery before going offline.');
  }
  rider.online = online;
  return ok(req, res, rider);
});

riderRouter.get('/rider/offers', requireAuth([...RIDER_ROLES]), (req, res) => {
  const now = Date.now();
  const list = Array.from(db.deliveryOffers.values()).filter((o) => {
    if (o.state !== 'OPEN') return false;
    const ord = db.orders.get(o.orderId);
    if (!ord || TERMINAL_ORDER_STATES.has(ord.orderState) || ord.assignedRiderId) {
      o.state = ord?.assignedRiderId ? 'ACCEPTED' : 'EXPIRED';
      return false;
    }
    if (new Date(o.expiresAt).getTime() <= now) {
      o.state = 'EXPIRED';
      return false;
    }
    return true;
  });
  return ok(req, res, list);
});

riderRouter.post('/rider/offers/:id/accept', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  if (!rider.online) return fail(req, res, 422, 'RIDER_OFFLINE', 'Go online before accepting delivery offers.');

  const offer = db.deliveryOffers.get(String(req.params.id));
  if (!offer) return fail(req, res, 404, 'OFFER_NOT_FOUND', 'Offer not found.');

  // Idempotent double-tap support if this rider already accepted this exact offer
  if (offer.state === 'ACCEPTED' && offer.riderId === rider.id) {
    const existingOrder = db.orders.get(offer.orderId);
    if (existingOrder) return ok(req, res, { offer, order: existingOrder });
  }

  const existingActive = cleanStaleActiveOrder(rider);
  if (existingActive && existingActive.id !== offer.orderId) {
    return fail(
      req,
      res,
      409,
      'ACTIVE_JOB_EXISTS',
      `You already have an active delivery (${existingActive.publicRef}). Complete it before accepting another offer.`
    );
  }

  if (new Date(offer.expiresAt).getTime() <= Date.now()) {
    offer.state = 'EXPIRED';
    return fail(req, res, 409, 'OFFER_EXPIRED', 'This delivery offer has expired.');
  }
  if (offer.state !== 'OPEN') {
    return fail(req, res, 409, 'OFFER_ALREADY_TAKEN', 'This delivery offer was already claimed by another rider.');
  }

  const order = db.orders.get(offer.orderId);
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  if (TERMINAL_ORDER_STATES.has(order.orderState)) {
    offer.state = 'EXPIRED';
    return fail(req, res, 409, 'ORDER_ALREADY_CLOSED', `Order ${order.publicRef} is already ${order.orderState}.`);
  }

  offer.state = 'ACCEPTED';
  offer.riderId = rider.id;
  rider.activeOrderId = order.id;
  order.assignedRiderId = rider.id;
  order.assignedRiderName = rider.name;
  order.deliveryState = 'ASSIGNED';
  order.riderLastLocation = rider.lastLocation
    ? { ...rider.lastLocation, stale: false }
    : { lat: 26.214, lng: 78.181, updatedAt: new Date().toISOString(), stale: false };
  order.version += 1;

  ensureDeliveryForOrder(order.id)
    .then((del) => {
      if (del) {
        return assignRiderAtomically({
          deliveryId: del.id,
          riderId: rider.id,
          actorId: req.user!.id,
          actorRole: 'RIDER',
          autoAccept: true,
        });
      }
    })
    .catch(() => undefined);

  return ok(req, res, { offer, order });
});

riderRouter.post('/rider/offers/:id/decline', requireAuth([...RIDER_ROLES]), (req, res) => {
  const offer = db.deliveryOffers.get(String(req.params.id));
  if (!offer) return fail(req, res, 404, 'OFFER_NOT_FOUND', 'Offer not found.');
  offer.state = 'DECLINED';
  return ok(req, res, offer);
});

riderRouter.get('/rider/jobs/active', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  const order = cleanStaleActiveOrder(rider);
  if (!order) return ok(req, res, null);
  // Never leak secret pickupCode or customer deliveryOtp to the rider — rider must verify them manually.
  const { pickupCode: _p, deliveryOtp: _d, ...riderSafeOrder } = order;
  return ok(req, res, riderSafeOrder);
});

riderRouter.post('/rider/jobs/:orderId/arrive-pickup', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  const order = db.orders.get(String(req.params.orderId));
  if (!order || order.assignedRiderId !== rider.id) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'You are not assigned to this delivery.');
  }
  order.deliveryState = 'AT_PICKUP';
  order.updatedAt = new Date().toISOString();
  return ok(req, res, order);
});

riderRouter.post('/rider/jobs/:orderId/verify-pickup', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  const order = db.orders.get(String(req.params.orderId));
  if (!order || order.assignedRiderId !== rider.id) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Wrong rider attempting pickup.');
  }
  const code = String(req.body?.pickupCode ?? '');
  if (code !== order.pickupCode) {
    return fail(req, res, 422, 'INVALID_PICKUP_CODE', 'Pickup verification code does not match.');
  }
  // If kitchen forgot to tap Ready, allow transition only from READY_FOR_PICKUP
  if (order.orderState !== 'READY_FOR_PICKUP') {
    return fail(req, res, 409, 'ORDER_STATE_CONFLICT', 'Order is not marked Ready for Pickup by the restaurant yet.');
  }
  const tr = transitionOrder(order, 'PICKED_UP', req.user!.id, 'RIDER', 'order.picked_up');
  if (!tr.ok) return fail(req, res, 409, 'ORDER_STATE_CONFLICT', tr.error);
  order.deliveryState = 'PICKED_UP';
  const delId = deliveryStore.deliveryByOrderId.get(order.id);
  if (delId) {
    verifyDeliveryPickup({
      deliveryId: delId,
      actorId: req.user!.id,
      actorRole: 'RIDER',
      method: 'PICKUP_CODE',
      pickupCode: code,
    }).catch(() => undefined);
  }
  return ok(req, res, order);
});

riderRouter.post('/rider/jobs/:orderId/arrive-dropoff', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  const order = db.orders.get(String(req.params.orderId));
  if (!order || order.assignedRiderId !== rider.id) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'You are not assigned to this delivery.');
  }
  order.deliveryState = 'AT_DROPOFF';
  order.updatedAt = new Date().toISOString();
  return ok(req, res, order);
});

riderRouter.post('/rider/jobs/:orderId/complete', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  const order = db.orders.get(String(req.params.orderId));
  if (!order || order.assignedRiderId !== rider.id) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'You are not assigned to this delivery.');
  }
  const parsed = z
    .object({ otp: z.string().length(6), cashCollectedMinor: z.number().int().min(0).default(0) })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'DELIVERY_PROOF_REQUIRED', 'Enter the 6-digit customer delivery OTP.');

  if (parsed.data.otp !== order.deliveryOtp) {
    return fail(req, res, 422, 'OTP_INVALID', 'Invalid delivery OTP. Please verify with the customer.');
  }

  if (order.paymentMethod === 'COD' && parsed.data.cashCollectedMinor !== order.totalMinor) {
    return fail(
      req,
      res,
      422,
      'COD_AMOUNT_MISMATCH',
      `Cash collected must match exact due amount ₹${(order.totalMinor / 100).toFixed(2)}.`
    );
  }

  const tr = transitionOrder(order, 'DELIVERED', req.user!.id, 'RIDER', 'order.delivered');
  if (!tr.ok) return fail(req, res, 409, 'ORDER_STATE_CONFLICT', tr.error);

  order.deliveryState = 'DELIVERED';
  if (order.paymentMethod === 'COD') {
    order.paymentState = 'COD_COLLECTED';
    rider.cashCollectedMinor += order.totalMinor;
    postCodCollectionJournal(order, rider.id, `cod:${order.id}`);
  }
  rider.earningsMinor += 4500;
  rider.completedDeliveries += 1;
  rider.activeOrderId = null;

  const delId = deliveryStore.deliveryByOrderId.get(order.id);
  if (delId) {
    verifyDeliveryCompletion({
      deliveryId: delId,
      actorId: req.user!.id,
      actorRole: 'RIDER',
      method: 'CUSTOMER_OTP',
      otp: parsed.data.otp,
    });
  }

  return ok(req, res, { order, rider });
});

riderRouter.post('/rider/jobs/:orderId/issue', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  const order = db.orders.get(String(req.params.orderId));
  if (!order || order.assignedRiderId !== rider.id) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Not assigned to this job.');
  }
  const reason = String(req.body?.reason ?? 'Customer unreachable / issue escalated to ops');
  recordAudit(req, 'RIDER_DELIVERY_ISSUE', order.id, reason);
  return ok(req, res, { escalated: true, orderId: order.id, reason });
});

riderRouter.post('/rider/location/batch', requireAuth([...RIDER_ROLES]), (req, res) => {
  const rider = getRider(req.user!.id);
  if (!rider.online) {
    return fail(req, res, 422, 'TRACKING_NOT_AUTHORIZED', 'Location updates are not accepted while offline.');
  }
  const parsed = z.object({ lat: z.number().min(-90).max(90), lng: z.number().min(-180).max(180) }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_COORDS', 'Provide valid lat/lng.');
  const now = new Date().toISOString();
  rider.lastLocation = { lat: parsed.data.lat, lng: parsed.data.lng, updatedAt: now };
  const active = cleanStaleActiveOrder(rider);
  if (active) {
    active.riderLastLocation = { ...rider.lastLocation, stale: false };
    active.updatedAt = now;
    orderSyncStore.events.emit(`order:${active.id}`, {
      type: 'rider.location',
      rasviyoOrderId: active.id,
      riderLastLocation: active.riderLastLocation,
      deliveryState: active.deliveryState,
      occurredAt: now,
    });
  }
  ingestRiderLocationUpdates({
    riderId: rider.id,
    points: [
      {
        lat: parsed.data.lat,
        lng: parsed.data.lng,
        accuracyMeters: Number(req.body?.accuracyMeters ?? 12),
        speedMps: req.body?.speedMps !== undefined ? Number(req.body.speedMps) : undefined,
        bearingDeg: req.body?.bearingDeg !== undefined ? Number(req.body.bearingDeg) : undefined,
        recordedAt: now,
      },
    ],
  }).catch(() => undefined);
  return ok(req, res, { recordedAt: now, location: rider.lastLocation, activeOrderId: active?.id ?? null });
});
