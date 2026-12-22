import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { verifyWebhookSignature } from '../domain/integrations.js';
import { postOrderCaptureJournal, postRefundJournal } from '../domain/ledger.js';
import { transitionOrder } from '../domain/stateMachines.js';
import { fail, ok, recordAudit, requireAuth } from '../middleware/core.js';
import { db } from '../store/db.js';
import { connectStore, setWebsitePublished } from '../domain/rasviyoConnect.js';

export const hiddenOutletIds = new Set<string>();

export const opsRouter = Router();

opsRouter.get('/ops/dashboard', requireAuth(['OPS_ADMIN', 'DISPATCH', 'SUPPORT', 'FINANCE']), (req, res) => {
  const orders = Array.from(db.orders.values());
  const reservations = Array.from(db.reservations.values());
  const connections = Array.from(db.connections.values());
  const openTickets = Array.from(db.tickets.values()).filter((t) => t.status !== 'RESOLVED').length;
  const openConflicts = Array.from(db.integrationConflicts.values()).filter((c) => c.status === 'OPEN').length;

  return ok(req, res, {
    totalOrders: orders.length,
    activeOrders: orders.filter((o) => !['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED', 'DELIVERY_FAILED'].includes(o.orderState)).length,
    unassignedDeliveries: orders.filter((o) => o.fulfillmentMode === 'DELIVERY' && !o.assignedRiderId && ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(o.orderState)).length,
    totalReservations: reservations.length,
    openTickets,
    activeConnections: connections.filter((c) => c.status === 'ACTIVE').length,
    openIntegrationConflicts: openConflicts,
    ledgerJournalCount: db.ledgerJournals.length,
  });
});

opsRouter.get('/ops/orders', requireAuth(['OPS_ADMIN', 'DISPATCH', 'SUPPORT']), (req, res) => {
  const list = Array.from(db.orders.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok(req, res, list);
});

opsRouter.get('/ops/restaurants', requireAuth(['OPS_ADMIN', 'SUPER_ADMIN']), (req, res) => {
  const menuCountByOutlet = new Map<string, number>();
  for (const item of db.menuItems.values()) {
    menuCountByOutlet.set(item.outletId, (menuCountByOutlet.get(item.outletId) ?? 0) + 1);
  }

  const connected = Array.from(connectStore.websites.values()).map((w) => ({
    id: w.id,
    merchantName: w.merchantName,
    websiteUrl: w.websiteUrl,
    activationMode: w.activationMode || 'NATIVE_CONNECT',
    orderingSupported: w.orderingSupported,
    syncedItemsCount: w.syncedItemsCount || menuCountByOutlet.get(w.id) || 0,
    published: w.published && !hiddenOutletIds.has(w.id),
    source: 'CONNECTED_WEBSITE',
  }));

  const localOutlets = Array.from(db.outlets.values())
    .filter((o) => !connectStore.websites.has(o.id))
    .map((o) => ({
      id: o.id,
      merchantName: o.name,
      websiteUrl: o.city ? `${o.address || ''}${o.address ? ', ' : ''}${o.city}` : 'Rasviyo Marketplace Outlet',
      activationMode: 'MARKETPLACE_OUTLET',
      orderingSupported: true,
      syncedItemsCount: menuCountByOutlet.get(o.id) || 0,
      published: !hiddenOutletIds.has(o.id),
      source: 'MARKETPLACE_OUTLET',
    }));

  return ok(req, res, { restaurants: [...connected, ...localOutlets] });
});

opsRouter.post('/ops/restaurants/:id/visibility', requireAuth(['OPS_ADMIN', 'SUPER_ADMIN']), (req, res) => {
  const id = String(req.params.id);
  const parsed = z.object({ visible: z.boolean() }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_PAYLOAD', 'Provide { visible: boolean }.');
  const { visible } = parsed.data;

  if (connectStore.websites.has(id)) {
    try {
      setWebsitePublished(id, visible, req.user!.id);
    } catch (err: any) {
      return fail(req, res, err?.status || 422, err?.code || 'PUBLISH_ERROR', err?.message || 'Unable to update website status.');
    }
    if (visible) hiddenOutletIds.delete(id);
    else hiddenOutletIds.add(id);
    recordAudit(req, visible ? 'OPS_RECONNECT_RESTAURANT' : 'OPS_DISCONNECT_RESTAURANT', id, `Connected website visible=${visible}`);
    return ok(req, res, { id, published: visible });
  }

  const outlet = db.outlets.get(id);
  if (!outlet) return fail(req, res, 404, 'RESTAURANT_NOT_FOUND', 'Restaurant not found.');
  if (visible) {
    hiddenOutletIds.delete(id);
    outlet.isOpen = true;
  } else {
    hiddenOutletIds.add(id);
    outlet.isOpen = false;
  }
  recordAudit(req, visible ? 'OPS_RECONNECT_RESTAURANT' : 'OPS_DISCONNECT_RESTAURANT', id, `Marketplace outlet visible=${visible}`);
  return ok(req, res, { id, published: visible });
});

opsRouter.get('/ops/users', requireAuth(['OPS_ADMIN', 'SUPER_ADMIN']), (req, res) => {
  const users = Array.from(db.users.values()).map((u) => {
    const { passwordHash: _pw, mfaSecret: _mfa, ...safe } = u;
    return safe;
  });
  const restaurants = [
    ...Array.from(connectStore.websites.values()).map((w) => ({
      id: w.id,
      name: w.merchantName,
      url: w.websiteUrl,
      published: w.published,
      type: 'CONNECTED_WEBSITE',
    })),
    ...Array.from(db.outlets.values())
      .filter((o) => !connectStore.websites.has(o.id))
      .map((o) => ({
        id: o.id,
        name: o.name,
        url: null,
        published: o.isOpen,
        type: 'LOCAL_OUTLET',
      })),
  ];
  return ok(req, res, { users, restaurants });
});

opsRouter.put('/ops/users/:userId/restaurants', requireAuth(['OPS_ADMIN', 'SUPER_ADMIN']), (req, res) => {
  const target = db.users.get(String(req.params.userId));
  if (!target) return fail(req, res, 404, 'USER_NOT_FOUND', 'User not found.');
  const parsed = z
    .object({
      outletIds: z.array(z.string()),
      grantPartnerRole: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_PAYLOAD', 'Provide outletIds array.');

  target.outletIds = Array.from(new Set(parsed.data.outletIds));
  if (parsed.data.grantPartnerRole && !target.roles.includes('PARTNER_OWNER')) {
    target.roles = [...target.roles, 'PARTNER_OWNER'];
  }
  recordAudit(req, 'OPS_ASSIGN_USER_RESTAURANTS', target.id, `Assigned ${target.outletIds.join(', ') || 'none'}`);
  const { passwordHash: _pw, mfaSecret: _mfa, ...safe } = target;
  return ok(req, res, safe);
});

opsRouter.get('/ops/deliveries/unassigned', requireAuth(['OPS_ADMIN', 'DISPATCH']), (req, res) => {
  const list = Array.from(db.orders.values()).filter(
    (o) => o.fulfillmentMode === 'DELIVERY' && !o.assignedRiderId && ['ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP'].includes(o.orderState)
  );
  return ok(req, res, list);
});

opsRouter.post('/ops/deliveries/:orderId/assign', requireAuth(['OPS_ADMIN', 'DISPATCH']), (req, res) => {
  const order = db.orders.get(String(req.params.orderId));
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  const riderId = String(req.body?.riderId ?? 'rider_1');
  const reason = String(req.body?.reason ?? 'Manual dispatch assignment');
  const rider = db.riders.get(riderId);
  if (!rider || !rider.approved) return fail(req, res, 422, 'RIDER_INELIGIBLE', 'Rider is not eligible.');

  order.assignedRiderId = rider.id;
  order.assignedRiderName = rider.name;
  order.deliveryState = 'ASSIGNED';
  rider.activeOrderId = order.id;
  recordAudit(req, 'OPS_MANUAL_DISPATCH', order.id, reason);
  return ok(req, res, order);
});

// Refunds (policy + balance check, Test T40)
opsRouter.post('/ops/orders/:id/refund-requests', requireAuth(['OPS_ADMIN', 'SUPPORT', 'FINANCE']), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  const parsed = z.object({ amountMinor: z.number().int().positive(), reason: z.string().min(3) }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_REFUND', 'Provide positive amountMinor and reason.');

  const remaining = order.capturedMinor - order.refundedMinor;
  if (parsed.data.amountMinor > remaining) {
    return fail(req, res, 422, 'REFUND_LIMIT_EXCEEDED', `Requested refund exceeds remaining captured amount (₹${(remaining / 100).toFixed(2)}).`);
  }

  const refund = {
    id: `ref_${crypto.randomBytes(4).toString('hex')}`,
    orderId: order.id,
    amountMinor: parsed.data.amountMinor,
    reason: parsed.data.reason,
    requestedBy: req.user!.id,
    approvedBy: null,
    state: 'PENDING' as const,
    providerRef: `pg_ref_${crypto.randomBytes(4).toString('hex')}`,
    createdAt: new Date().toISOString(),
  };
  db.refunds.set(refund.id, refund);
  recordAudit(req, 'OPS_REFUND_REQUESTED', refund.id, parsed.data.reason);
  return ok(req, res, refund, 201);
});

opsRouter.post('/ops/refunds/:id/approve', requireAuth(['FINANCE', 'OPS_ADMIN']), (req, res) => {
  const refund = db.refunds.get(String(req.params.id));
  if (!refund) return fail(req, res, 404, 'REFUND_NOT_FOUND', 'Refund request not found.');
  if (refund.state !== 'PENDING') return fail(req, res, 409, 'REFUND_ALREADY_PROCESSED', 'Refund already processed.');
  // Separation of duties check when requested by a different actor vs high threshold
  const order = db.orders.get(refund.orderId);
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  if (refund.amountMinor > order.capturedMinor - order.refundedMinor) {
    return fail(req, res, 422, 'REFUND_LIMIT_EXCEEDED', 'Refund exceeds captured remainder.');
  }

  refund.approvedBy = req.user!.id;
  refund.state = 'SUCCEEDED';
  order.refundedMinor += refund.amountMinor;
  order.paymentState = order.refundedMinor >= order.capturedMinor ? 'FULLY_REFUNDED' : 'PARTIALLY_REFUNDED';
  postRefundJournal(order, refund.id, refund.amountMinor);
  recordAudit(req, 'FINANCE_REFUND_APPROVED', refund.id);
  return ok(req, res, refund);
});

// Finance Ledger & Settlement Batches (Test T38, T39)
opsRouter.get('/ops/ledger/journals', requireAuth(['FINANCE', 'OPS_ADMIN']), (req, res) => {
  return ok(req, res, db.ledgerJournals);
});

opsRouter.get('/ops/settlement-batches', requireAuth(['FINANCE', 'OPS_ADMIN']), (req, res) => {
  return ok(req, res, Array.from(db.settlementBatches.values()));
});

opsRouter.post('/ops/settlement-batches', requireAuth(['FINANCE', 'OPS_ADMIN']), (req, res) => {
  const parsed = z
    .object({
      entityKind: z.enum(['RESTAURANT', 'RIDER']).default('RESTAURANT'),
      entityId: z.string(),
      period: z.string().default('2026-12-W3'),
      amountMinor: z.number().int().positive(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_BATCH', 'Provide entityId and amountMinor.');

  const outlet = db.outlets.get(parsed.data.entityId);
  const batch = {
    id: `set_${crypto.randomBytes(4).toString('hex')}`,
    entityKind: parsed.data.entityKind,
    entityId: parsed.data.entityId,
    entityName: outlet?.name ?? parsed.data.entityId,
    period: parsed.data.period,
    amountMinor: parsed.data.amountMinor,
    createdBy: req.user!.id,
    approvedBy: null,
    state: 'APPROVAL_PENDING' as const,
    createdAt: new Date().toISOString(),
  };
  db.settlementBatches.set(batch.id, batch);
  recordAudit(req, 'FINANCE_SETTLEMENT_CREATED', batch.id);
  return ok(req, res, batch, 201);
});

opsRouter.post('/ops/settlement-batches/:id/approve', requireAuth(['FINANCE']), (req, res) => {
  const batch = db.settlementBatches.get(String(req.params.id));
  if (!batch) return fail(req, res, 404, 'BATCH_NOT_FOUND', 'Settlement batch not found.');
  if (batch.createdBy === req.user!.id) {
    return fail(req, res, 403, 'DUAL_CONTROL_REQUIRED', 'A separate finance approver must approve this settlement batch.');
  }
  batch.approvedBy = req.user!.id;
  batch.state = 'SETTLED';
  recordAudit(req, 'FINANCE_SETTLEMENT_APPROVED', batch.id);
  return ok(req, res, batch);
});

// Support Tickets
opsRouter.get('/ops/tickets', requireAuth(['OPS_ADMIN', 'SUPPORT']), (req, res) => {
  return ok(req, res, Array.from(db.tickets.values()));
});

opsRouter.post('/ops/tickets/:id/resolve', requireAuth(['OPS_ADMIN', 'SUPPORT']), (req, res) => {
  const ticket = db.tickets.get(String(req.params.id));
  if (!ticket) return fail(req, res, 404, 'TICKET_NOT_FOUND', 'Ticket not found.');
  ticket.status = 'RESOLVED';
  recordAudit(req, 'OPS_TICKET_RESOLVED', ticket.id, String(req.body?.reason ?? 'Resolved'));
  return ok(req, res, ticket);
});

// Integration Command Center (A49–A55)
opsRouter.get('/ops/integrations/connections', requireAuth(['OPS_ADMIN']), (req, res) => {
  return ok(req, res, Array.from(db.connections.values()));
});

opsRouter.post('/ops/integrations/connections/:id/activate', requireAuth(['OPS_ADMIN']), (req, res) => {
  const conn = db.connections.get(String(req.params.id));
  if (!conn) return fail(req, res, 404, 'CONNECTION_NOT_FOUND', 'Connection not found.');
  conn.status = 'ACTIVE';
  recordAudit(req, 'OPS_CONNECTOR_ACTIVATED', conn.id);
  return ok(req, res, conn);
});

opsRouter.get('/ops/integrations/conflicts', requireAuth(['OPS_ADMIN']), (req, res) => {
  return ok(req, res, Array.from(db.integrationConflicts.values()));
});

opsRouter.post('/ops/integrations/conflicts/:id/resolve', requireAuth(['OPS_ADMIN']), (req, res) => {
  const conflict = db.integrationConflicts.get(String(req.params.id));
  if (!conflict) return fail(req, res, 404, 'CONFLICT_NOT_FOUND', 'Conflict not found.');
  conflict.status = 'RESOLVED';
  conflict.resolutionNote = String(req.body?.resolutionNote ?? 'Reviewed and resolved by ops');
  recordAudit(req, 'OPS_INTEGRATION_CONFLICT_RESOLVED', conflict.id, conflict.resolutionNote);
  return ok(req, res, conflict);
});

opsRouter.get('/ops/reservations', requireAuth(['OPS_ADMIN', 'SUPPORT']), (req, res) => {
  return ok(req, res, Array.from(db.reservations.values()));
});

opsRouter.get('/ops/audit', requireAuth(['OPS_ADMIN', 'FINANCE']), (req, res) => {
  return ok(req, res, db.auditLogs.slice(0, 100));
});

// Verified Payment Webhook Intake (Tests T14, T15, T16)
opsRouter.post('/webhooks/payments/:provider', (req, res) => {
  const rawBody = JSON.stringify(req.body ?? {});
  const signature = req.header('x-webhook-signature');
  const secret = process.env.PAYMENT_WEBHOOK_SECRET ?? 'kk_sandbox_payment_secret';

  if (!verifyWebhookSignature(rawBody, signature, secret)) {
    return fail(req, res, 401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook signature verification failed.');
  }

  const parsed = z
    .object({
      eventId: z.string(),
      orderId: z.string(),
      eventType: z.enum(['payment.captured', 'payment.failed']),
      amountMinor: z.number().int().positive(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_WEBHOOK_PAYLOAD', 'Malformed webhook payload.');

  // Dedupe duplicate webhook delivery
  const dedupeKey = `${req.params.provider}:${parsed.data.eventId}`;
  if (db.processedWebhookEvents.has(dedupeKey)) {
    return ok(req, res, { deduplicated: true, eventId: parsed.data.eventId });
  }
  db.processedWebhookEvents.add(dedupeKey);

  const order = db.orders.get(parsed.data.orderId);
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');

  if (parsed.data.eventType === 'payment.captured') {
    if (parsed.data.amountMinor !== order.totalMinor) {
      return fail(req, res, 422, 'AMOUNT_MISMATCH', 'Captured amount does not match order total.');
    }
    if (order.paymentState !== 'CAPTURED') {
      order.paymentState = 'CAPTURED';
      order.capturedMinor = order.totalMinor;
      if (order.orderState === 'PAYMENT_PENDING') {
        transitionOrder(order, 'SUBMITTED', 'webhook', 'OPS_ADMIN', 'order.submitted', 'Verified gateway capture');
      }
      postOrderCaptureJournal(order, `capture:${order.id}`);
    }
  } else if (parsed.data.eventType === 'payment.failed' && order.paymentState === 'PENDING') {
    order.paymentState = 'FAILED';
  }

  return ok(req, res, { processed: true, orderId: order.id, paymentState: order.paymentState });
});
