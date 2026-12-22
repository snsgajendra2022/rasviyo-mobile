import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { validateConnectorEndpoint } from '../domain/integrations.js';
import { postRefundJournal } from '../domain/ledger.js';
import { getBookedSeatsForSlot } from '../domain/reservations.js';
import { transitionOrder, transitionReservation } from '../domain/stateMachines.js';
import { emitNormalizedRealtimeEvent, deliveryStore } from '../domain/deliveryEngine.js';
import { emitKhanaKhajanaOrderStatusWebhook } from './khanaKhajanaConnect.js';
import {
  getKhanaKhajanaMarketplaceSettings,
  updateKhanaKhajanaMarketplaceSettings,
} from '../domain/enterpriseConnectEngine.js';
import { fail, ok, recordAudit, requireAuth } from '../middleware/core.js';
import { db } from '../store/db.js';
import {
  applyNormalizedOrderUpdate,
  orderSyncStore,
  type NormalizedOrderStatus,
  type NormalizedPaymentStatus,
} from '../domain/orderSyncEngine.js';

function syncPartnerTransitionToOrderSync(
  order: { id: string; outletId: string; externalOrderId: string | null },
  nextStatus: NormalizedOrderStatus,
  opts?: {
    prepTimeMinutes?: number;
    reason?: string;
    paymentStatus?: NormalizedPaymentStatus;
    refundStatus?: Parameters<typeof applyNormalizedOrderUpdate>[0]['refundStatus'];
  },
): void {
  const existing = orderSyncStore.mappings.get(order.id);
  const websiteId = existing?.websiteId ?? order.outletId;
  const tenantId = existing?.tenantId ?? websiteId;
  applyNormalizedOrderUpdate({
    rasviyoOrderId: order.id,
    websiteId,
    tenantId,
    eventId: `pos_${order.id}_${nextStatus}_${Date.now()}`,
    origin: 'PARTNER_POS',
    eventVersion: (existing?.lastEventVersion ?? 0) + 1,
    nextStatus,
    prepTimeMinutes: opts?.prepTimeMinutes,
    reason: opts?.reason,
    paymentStatus: opts?.paymentStatus,
    refundStatus: opts?.refundStatus,
    note: `Partner POS transitioned order to ${nextStatus}`,
  });
}

export const partnerRouter = Router();

const PARTNER_ROLES = ['PARTNER_OWNER', 'PARTNER_MANAGER', 'PARTNER_KITCHEN', 'OPS_ADMIN'] as const;

function hasOutletScope(user: { roles: string[]; outletIds: string[] }, outletId: string): boolean {
  if (user.roles.includes('OPS_ADMIN') || user.roles.includes('SUPER_ADMIN')) return true;
  if (outletId.startsWith('rcw_') && user.outletIds.includes('r1')) return true;
  return user.outletIds.includes(outletId);
}

partnerRouter.get('/partner/outlets', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const list = Array.from(db.outlets.values()).filter((o) => hasOutletScope(req.user!, o.id));
  return ok(req, res, list);
});

partnerRouter.post('/partner/outlets/:outletId/availability', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const outlet = db.outlets.get(String(req.params.outletId));
  if (!outlet || !hasOutletScope(req.user!, outlet.id)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Outlet access denied.');
  }
  const parsed = z.object({ isOpen: z.boolean(), pausedReason: z.string().optional() }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_PAYLOAD', 'Provide isOpen boolean.');
  outlet.isOpen = parsed.data.isOpen;
  outlet.pausedReason = parsed.data.isOpen ? undefined : parsed.data.pausedReason || 'Paused by restaurant';
  recordAudit(req, 'PARTNER_OUTLET_AVAILABILITY', outlet.id, outlet.pausedReason);
  return ok(req, res, outlet);
});

partnerRouter.get('/partner/orders', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const filterOutletId = typeof req.query.outletId === 'string' && req.query.outletId !== 'ALL' ? req.query.outletId : null;
  const filterSource = typeof req.query.source === 'string' && req.query.source !== 'ALL' ? req.query.source.toUpperCase() : null;
  const list = Array.from(db.orders.values())
    .filter((o) => hasOutletScope(req.user!, o.outletId) && (!filterOutletId || o.outletId === filterOutletId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((o) => {
      const mapping = orderSyncStore.mappings.get(o.id);
      const customer = db.users.get(o.customerId);
      const orderSource = mapping?.orderSource ?? 'RASVIYO_WEB';
      const lastReject = [...o.events].reverse().find((e) => e.newState === 'REJECTED' || e.newState === 'CANCELLED');
      return {
        ...o,
        outletName: db.outlets.get(o.outletId)?.name ?? o.outletId,
        orderSource,
        syncStatus: mapping?.syncStatus ?? o.connectorSyncState,
        externalOrderId: mapping?.externalOrderId ?? o.externalOrderId,
        prepTimeMinutes: mapping?.prepTimeMinutes ?? o.eta?.minMinutes ?? 20,
        customerName: customer?.name ?? 'Rasviyo Customer',
        customerPhone: customer?.phoneE164 ?? '',
        specialInstructions: o.deliveryNotes ?? o.addressSnapshot?.instructions ?? '',
        cancellationReason: lastReject ? `${lastReject.type}` : null,
      };
    })
    .filter((o) => !filterSource || o.orderSource === filterSource);
  return ok(req, res, list);
});

partnerRouter.get('/partner/outlets/:outletId/orders', requireAuth([...PARTNER_ROLES]), (req, res) => {
  if (!hasOutletScope(req.user!, String(req.params.outletId))) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Cross-outlet access denied.');
  }
  const list = Array.from(db.orders.values())
    .filter((o) => o.outletId === String(req.params.outletId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok(req, res, list);
});

partnerRouter.post('/partner/orders/:id/accept', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || !hasOutletScope(req.user!, order.outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Order not accessible for this outlet.');
  }
  const prepMin = Number(req.body?.estimatedPrepMin ?? 18);
  const prepMax = Number(req.body?.estimatedPrepMax ?? 25);
  const tr = transitionOrder(order, 'ACCEPTED', req.user!.id, req.user!.roles[0], 'order.accepted');
  if (!tr.ok) return fail(req, res, 409, 'ORDER_STATE_CONFLICT', tr.error);

  order.eta = { minMinutes: prepMin + 10, maxMinutes: prepMax + 15 };
  order.connectorSyncState = 'SYNCED';
  if (!order.externalOrderId) order.externalOrderId = `KOT-${order.publicRef}`;

  // Create a delivery offer if delivery fulfillment is required
  if (order.fulfillmentMode === 'DELIVERY') {
    order.deliveryState = 'OFFERING';
    const outlet = db.outlets.get(order.outletId);
    const offerId = `off_${crypto.randomBytes(4).toString('hex')}`;
    db.deliveryOffers.set(offerId, {
      id: offerId,
      orderId: order.id,
      publicRef: order.publicRef,
      outletName: order.outletName,
      pickupArea: outlet?.address ?? 'Outlet',
      dropArea: order.addressSnapshot?.label ?? 'Customer zone',
      distanceKm: 3.4,
      payoutMinor: 4500,
      riderId: null,
      state: 'OPEN',
      expiresAt: new Date(Date.now() + 60 * 60_000).toISOString(),
      createdAt: new Date().toISOString(),
    });
  }
  if (order.externalOrderId) {
    emitKhanaKhajanaOrderStatusWebhook(order.id, 'ACCEPTED').catch(() => undefined);
  }
  syncPartnerTransitionToOrderSync(order, 'ACCEPTED', { prepTimeMinutes: prepMin });
  return ok(req, res, order);
});

partnerRouter.post('/partner/orders/:id/reject', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || !hasOutletScope(req.user!, order.outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Order not accessible.');
  }
  const reason = String(req.body?.reason ?? 'Item unavailable in kitchen');
  const tr = transitionOrder(order, 'REJECTED', req.user!.id, req.user!.roles[0], 'order.rejected', reason);
  if (!tr.ok) return fail(req, res, 409, 'ORDER_STATE_CONFLICT', tr.error);

  order.deliveryState = 'DELIVERY_FAILED';
  for (const r of db.riders.values()) {
    if (r.activeOrderId === order.id) r.activeOrderId = null;
  }
  for (const off of db.deliveryOffers.values()) {
    if (off.orderId === order.id && off.state === 'OPEN') off.state = 'EXPIRED';
  }

  let didRefund = false;
  if (order.capturedMinor > order.refundedMinor) {
    const amount = order.capturedMinor - order.refundedMinor;
    const refundId = `ref_${crypto.randomBytes(4).toString('hex')}`;
    db.refunds.set(refundId, {
      id: refundId,
      orderId: order.id,
      amountMinor: amount,
      reason: `Restaurant rejected: ${reason}`,
      requestedBy: req.user!.id,
      approvedBy: 'auto_rejection_policy',
      state: 'SUCCEEDED',
      providerRef: `pg_ref_${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
    });
    order.refundedMinor += amount;
    order.paymentState = 'FULLY_REFUNDED';
    postRefundJournal(order, refundId, amount);
    didRefund = true;
  }
  syncPartnerTransitionToOrderSync(order, 'REJECTED', {
    reason,
    paymentStatus: didRefund ? 'REFUNDED' : undefined,
    refundStatus: didRefund ? 'REFUNDED' : undefined,
  });
  return ok(req, res, order);
});

partnerRouter.post('/partner/orders/:id/start-preparation', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || !hasOutletScope(req.user!, order.outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Order not accessible.');
  }
  const tr = transitionOrder(order, 'PREPARING', req.user!.id, req.user!.roles[0], 'order.preparing');
  if (!tr.ok) return fail(req, res, 409, 'ORDER_STATE_CONFLICT', tr.error);
  if (order.externalOrderId) {
    emitKhanaKhajanaOrderStatusWebhook(order.id, 'PREPARING').catch(() => undefined);
  }
  syncPartnerTransitionToOrderSync(order, 'PREPARING');
  return ok(req, res, order);
});

partnerRouter.post('/partner/orders/:id/ready', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || !hasOutletScope(req.user!, order.outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Order not accessible.');
  }
  const tr = transitionOrder(order, 'READY_FOR_PICKUP', req.user!.id, req.user!.roles[0], 'order.ready');
  if (!tr.ok) return fail(req, res, 409, 'ORDER_STATE_CONFLICT', tr.error);
  if (order.externalOrderId) {
    emitKhanaKhajanaOrderStatusWebhook(order.id, 'READY_FOR_PICKUP').catch(() => undefined);
  }
  syncPartnerTransitionToOrderSync(order, 'READY');
  emitNormalizedRealtimeEvent({
    type: 'restaurant.ready',
    tenantId: order.outletId,
    orderId: order.id,
    deliveryId: deliveryStore.deliveryByOrderId.get(order.id) ?? null,
    payload: { orderState: 'READY_FOR_PICKUP', publicRef: order.publicRef },
  });
  return ok(req, res, order);
});

partnerRouter.post('/partner/orders/:id/dispatch', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || !hasOutletScope(req.user!, order.outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Order not accessible.');
  }
  const tr = transitionOrder(order, 'PICKED_UP', req.user!.id, req.user!.roles[0], 'order.dispatched');
  if (!tr.ok) return fail(req, res, 409, 'ORDER_STATE_CONFLICT', tr.error);
  if (order.externalOrderId) {
    emitKhanaKhajanaOrderStatusWebhook(order.id, 'OUT_FOR_DELIVERY').catch(() => undefined);
  }
  syncPartnerTransitionToOrderSync(order, 'OUT_FOR_DELIVERY');
  return ok(req, res, order);
});

partnerRouter.post('/partner/orders/:id/deliver', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || !hasOutletScope(req.user!, order.outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Order not accessible.');
  }
  const tr = transitionOrder(order, 'DELIVERED', req.user!.id, req.user!.roles[0], 'order.delivered');
  if (!tr.ok) return fail(req, res, 409, 'ORDER_STATE_CONFLICT', tr.error);
  order.deliveryState = 'DELIVERED';
  for (const r of db.riders.values()) {
    if (r.activeOrderId === order.id) r.activeOrderId = null;
  }
  for (const off of db.deliveryOffers.values()) {
    if (off.orderId === order.id && off.state === 'OPEN') off.state = 'EXPIRED';
  }
  if (order.externalOrderId) {
    emitKhanaKhajanaOrderStatusWebhook(order.id, 'DELIVERED').catch(() => undefined);
  }
  syncPartnerTransitionToOrderSync(order, 'DELIVERED');
  return ok(req, res, order);
});

partnerRouter.post('/partner/items/:itemId/availability', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const item = db.menuItems.get(String(req.params.itemId));
  if (!item || !hasOutletScope(req.user!, item.outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Menu item not accessible.');
  }
  const available = Boolean(req.body?.available);
  item.available = available;
  item.version += 1;
  return ok(req, res, item);
});

// Partner Table Reservations & Walk-ins
partnerRouter.get('/partner/outlets/:outletId/reservations', requireAuth([...PARTNER_ROLES]), (req, res) => {
  if (!hasOutletScope(req.user!, String(req.params.outletId))) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Cross-outlet access denied.');
  }
  const reservations = Array.from(db.reservations.values())
    .filter((r) => r.outletId === String(req.params.outletId))
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const walkIns = db.walkIns.filter((w) => w.outletId === String(req.params.outletId));
  return ok(req, res, { reservations, walkIns });
});

partnerRouter.post('/partner/outlets/:outletId/walk-ins', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const outlet = db.outlets.get(String(req.params.outletId));
  if (!outlet || !hasOutletScope(req.user!, outlet.id)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Outlet access denied.');
  }
  const parsed = z
    .object({
      date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      slotLabel: z.string(),
      partySize: z.number().int().min(1).max(16),
      guestLabel: z.string().default('Walk-in Guest'),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_WALKIN', 'Provide date, slotLabel and partySize.');

  const used = getBookedSeatsForSlot(outlet.id, parsed.data.date, parsed.data.slotLabel);
  if (used + parsed.data.partySize > outlet.totalTableSeats) {
    return fail(req, res, 409, 'SLOT_UNAVAILABLE', 'Insufficient remaining capacity for this walk-in party.');
  }

  const entry = {
    id: `wi_${crypto.randomBytes(4).toString('hex')}`,
    outletId: outlet.id,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  db.walkIns.unshift(entry);
  return ok(req, res, entry, 201);
});

partnerRouter.post('/partner/reservations/:id/status', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const reservation = db.reservations.get(String(req.params.id));
  if (!reservation || !hasOutletScope(req.user!, reservation.outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Reservation not accessible.');
  }
  const parsed = z
    .object({ status: z.enum(['CONFIRMED', 'DECLINED', 'ARRIVED', 'SEATED', 'COMPLETED', 'NO_SHOW', 'CANCELLED']) })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_STATUS', 'Provide a valid booking status.');

  const tr = transitionReservation(reservation, parsed.data.status, `reservation.${parsed.data.status.toLowerCase()}`);
  if (!tr.ok) return fail(req, res, 409, 'BOOKING_STATE_CONFLICT', tr.error);
  if (parsed.data.status === 'CONFIRMED' && !reservation.confirmationCode) {
    reservation.confirmationCode = `TBL-${Math.floor(1000 + Math.random() * 9000)}`;
  }
  return ok(req, res, reservation);
});

// Partner Integrations (R32–R33)
partnerRouter.get('/partner/integrations/connections', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const list = Array.from(db.connections.values()).filter((c) => hasOutletScope(req.user!, c.outletId));
  return ok(req, res, list);
});

partnerRouter.post('/partner/integrations/connections', requireAuth(['PARTNER_OWNER', 'OPS_ADMIN']), (req, res) => {
  const parsed = z
    .object({
      outletId: z.string(),
      providerKey: z.string().min(2),
      providerName: z.string().min(2),
      connectorClass: z.enum(['FIRST_PARTY_POS', 'INDEPENDENT_WEBSITE', 'THIRD_PARTY_PLATFORM']),
      endpointUrl: z.string().url(),
      capabilities: z.array(z.string()).default(['catalog_read']),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_CONNECTION', 'Provide valid connector details.');
  if (!hasOutletScope(req.user!, parsed.data.outletId)) {
    return fail(req, res, 403, 'CONNECTOR_NOT_AUTHORIZED', 'You can only link your own authorized outlets.');
  }
  const ssrfCheck = validateConnectorEndpoint(parsed.data.endpointUrl);
  if (!ssrfCheck.ok) {
    return fail(req, res, 422, 'FORBIDDEN_ENDPOINT', ssrfCheck.message);
  }
  const outlet = db.outlets.get(parsed.data.outletId);
  if (!outlet) return fail(req, res, 404, 'OUTLET_NOT_FOUND', 'Outlet not found.');

  const conn = {
    id: `conn_${crypto.randomBytes(4).toString('hex')}`,
    providerKey: parsed.data.providerKey,
    providerName: parsed.data.providerName,
    connectorClass: parsed.data.connectorClass,
    outletId: outlet.id,
    outletName: outlet.name,
    endpointHost: ssrfCheck.host,
    status: 'PAUSED' as const,
    capabilities: parsed.data.capabilities,
    lastSyncAt: new Date().toISOString(),
    syncLagSeconds: 0,
    errorCount: 0,
    pendingOrders: 0,
    webhookSecretHash: crypto.createHash('sha256').update(crypto.randomBytes(16)).digest('hex'),
  };
  db.connections.set(conn.id, conn);
  recordAudit(req, 'PARTNER_CONNECTOR_CREATED', conn.id);
  return ok(req, res, conn, 201);
});

partnerRouter.post('/partner/integrations/connections/:id/sync', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const conn = db.connections.get(String(req.params.id));
  if (!conn || !hasOutletScope(req.user!, conn.outletId)) {
    return fail(req, res, 403, 'CONNECTOR_NOT_AUTHORIZED', 'Connector access denied.');
  }
  if (conn.status === 'REVOKED') {
    return fail(req, res, 422, 'CONNECTOR_REVOKED', 'Revoked connector cannot sync.');
  }
  conn.lastSyncAt = new Date().toISOString();
  conn.syncLagSeconds = 1;
  const outlet = db.outlets.get(conn.outletId);
  if (outlet) outlet.lastSyncedAt = conn.lastSyncAt;
  return ok(req, res, { connection: conn, syncedItems: Array.from(db.menuItems.values()).filter((m) => m.outletId === conn.outletId).length });
});

partnerRouter.post('/partner/integrations/connections/:id/revoke', requireAuth(['PARTNER_OWNER', 'OPS_ADMIN']), (req, res) => {
  const conn = db.connections.get(String(req.params.id));
  if (!conn || !hasOutletScope(req.user!, conn.outletId)) {
    return fail(req, res, 403, 'CONNECTOR_NOT_AUTHORIZED', 'Connector access denied.');
  }
  conn.status = 'REVOKED';
  recordAudit(req, 'CONNECTOR_REVOKED', conn.id, String(req.body?.reason ?? 'Revoked by owner'));
  return ok(req, res, conn);
});

partnerRouter.get('/partner/settlements', requireAuth([...PARTNER_ROLES]), (req, res) => {
  const batches = Array.from(db.settlementBatches.values()).filter(
    (b) => b.entityKind === 'RESTAURANT' && hasOutletScope(req.user!, b.entityId)
  );
  return ok(req, res, batches);
});

// ==================== KHANA KHAJANA — RASVIYO MARKETPLACE MODULE (Section 7) ====================

partnerRouter.get('/partner/marketplace/settings', requireAuth([...PARTNER_ROLES, 'SUPER_ADMIN']), (req, res) => {
  const outlets = Array.from(db.outlets.values()).filter(
    (o) => req.user!.roles.includes('SUPER_ADMIN') || hasOutletScope(req.user!, o.id)
  );
  const data = outlets.map((outlet) => {
    const items = Array.from(db.menuItems.values()).filter((m) => m.outletId === outlet.id);
    const categories = Array.from(new Map(items.map((m) => [m.categoryId, { id: m.categoryId, name: m.categoryName }])).values());
    return {
      outletId: outlet.id,
      outletName: outlet.name,
      city: outlet.city,
      settings: getKhanaKhajanaMarketplaceSettings(outlet.id),
      categories,
      items: items.map((m) => ({
        id: m.id,
        name: m.name,
        categoryId: m.categoryId,
        categoryName: m.categoryName,
        posPriceMinor: m.priceMinor,
        available: m.available,
      })),
    };
  });
  return ok(req, res, data);
});

partnerRouter.put('/partner/marketplace/settings/:outletId', requireAuth(['PARTNER_OWNER', 'PARTNER_MANAGER', 'OPS_ADMIN', 'SUPER_ADMIN']), (req, res) => {
  const outletId = String(req.params.outletId);
  const outlet = db.outlets.get(outletId);
  if (!outlet) return fail(req, res, 404, 'OUTLET_NOT_FOUND', 'Outlet not found.');
  if (!req.user!.roles.includes('SUPER_ADMIN') && !hasOutletScope(req.user!, outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Cross-tenant/outlet access denied.');
  }
  const parsed = z
    .object({
      marketplaceEnabled: z.boolean().optional(),
      publishRestaurantProfile: z.boolean().optional(),
      publishFoodCategories: z.boolean().optional(),
      selectedCategoryIds: z.array(z.string()).optional(),
      selectedItemIds: z.array(z.string()).optional(),
      syncFoodImages: z.boolean().optional(),
      syncMenuPrices: z.boolean().optional(),
      syncStockAvailability: z.boolean().optional(),
      syncVariantsAddons: z.boolean().optional(),
      acceptRasviyoOrders: z.boolean().optional(),
      forwardToPos: z.boolean().optional(),
      forwardToKitchenTv: z.boolean().optional(),
      enableOrderStatusSync: z.boolean().optional(),
      deliveryAvailable: z.boolean().optional(),
      priceOverridesMinor: z.record(z.number().int().min(100)).optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_MARKETPLACE_SETTINGS', parsed.error.issues.map((i) => i.message).join('; '));
  }
  const updated = updateKhanaKhajanaMarketplaceSettings(outletId, parsed.data, req.user!.id);
  recordAudit(req, 'KHANA_KHAJANA_MARKETPLACE_SETTINGS_UPDATED', outletId, `enabled=${updated.marketplaceEnabled}`);
  return ok(req, res, updated);
});

partnerRouter.put('/partner/marketplace/price-overrides/:outletId', requireAuth(['PARTNER_OWNER', 'PARTNER_MANAGER', 'OPS_ADMIN', 'SUPER_ADMIN']), (req, res) => {
  const outletId = String(req.params.outletId);
  if (!db.outlets.get(outletId)) return fail(req, res, 404, 'OUTLET_NOT_FOUND', 'Outlet not found.');
  if (!req.user!.roles.includes('SUPER_ADMIN') && !hasOutletScope(req.user!, outletId)) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Cross-tenant/outlet access denied.');
  }
  const parsed = z.object({ priceOverridesMinor: z.record(z.number().int().min(100)) }).safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_PRICE_OVERRIDES', 'Provide priceOverridesMinor map with positive integer minor units.');
  const updated = updateKhanaKhajanaMarketplaceSettings(outletId, { priceOverridesMinor: parsed.data.priceOverridesMinor }, req.user!.id);
  recordAudit(req, 'KHANA_KHAJANA_PRICE_OVERRIDES_UPDATED', outletId, `${Object.keys(parsed.data.priceOverridesMinor).length} overrides`);
  return ok(req, res, updated);
});
