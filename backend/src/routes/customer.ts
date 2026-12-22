import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { postOrderCaptureJournal, postRefundJournal } from '../domain/ledger.js';
import { autoDispatchConnectedOrder, connectStore } from '../domain/rasviyoConnect.js';
import {
  enqueueOrderSyncOutbox,
  orderSyncStore,
  processOrderSyncOutboxJob,
  type OrderSource,
} from '../domain/orderSyncEngine.js';
import { buildQuote } from '../domain/pricing.js';
import { emitNormalizedRealtimeEvent, ensureDeliveryForOrder } from '../domain/deliveryEngine.js';
import { transitionOrder } from '../domain/stateMachines.js';
import { checkIdempotency, fail, ok, recordAudit, requireAuth } from '../middleware/core.js';
import { db } from '../store/db.js';
import type { Cart, CartLine, Order } from '../types.js';

export const customerRouter = Router();

function getOrCreateCart(customerId: string): Cart {
  let cart = db.carts.get(customerId);
  if (!cart) {
    const firstAddr = Array.from(db.addresses.values()).find((a) => a.customerId === customerId && a.serviceable);
    cart = {
      id: `cart_${customerId}`,
      customerId,
      outletId: null,
      outletName: null,
      addressId: firstAddr?.id ?? null,
      couponCode: null,
      lines: [],
      subtotalMinor: 0,
      version: 1,
    };
    db.carts.set(customerId, cart);
  }
  return cart;
}

function recalcCart(cart: Cart) {
  cart.subtotalMinor = cart.lines.reduce((s, l) => s + l.lineTotalMinor, 0);
  if (cart.lines.length === 0) {
    cart.outletId = null;
    cart.outletName = null;
    cart.couponCode = null;
  }
  cart.version += 1;
}

// Profile & Preferences
customerRouter.get('/me', requireAuth(), (req, res) => {
  const { passwordHash: _ignored, ...safe } = req.user!;
  return ok(req, res, safe);
});

customerRouter.patch('/me', requireAuth(), (req, res) => {
  const parsed = z
    .object({ name: z.string().min(1).max(80).optional(), email: z.string().email().optional(), locale: z.enum(['en', 'hi']).optional() })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_PROFILE', 'Check your profile details.');
  const user = req.user!;
  if (parsed.data.name) user.name = parsed.data.name;
  if (parsed.data.email) user.email = parsed.data.email;
  if (parsed.data.locale) user.locale = parsed.data.locale;
  return ok(req, res, user);
});

customerRouter.get('/me/addresses', requireAuth(), (req, res) => {
  const list = Array.from(db.addresses.values()).filter((a) => a.customerId === req.user!.id);
  return ok(req, res, list);
});

customerRouter.post('/me/addresses', requireAuth(), (req, res) => {
  const parsed = z
    .object({
      label: z.enum(['Home', 'Work', 'Other']),
      line1: z.string().min(4),
      landmark: z.string().optional(),
      apartmentGate: z.string().optional(),
      city: z.string().default('Gwalior'),
      zoneId: z.string().default('zone_gwl_central'),
      lat: z.number().min(-90).max(90).default(26.2124),
      lng: z.number().min(-180).max(180).default(78.1772),
      instructions: z.string().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_ADDRESS', 'Enter a complete delivery address.');
  const zone = db.zones.get(parsed.data.zoneId);
  const addr = {
    id: `addr_${crypto.randomBytes(4).toString('hex')}`,
    customerId: req.user!.id,
    ...parsed.data,
    serviceable: Boolean(zone?.active),
    version: 1,
  };
  db.addresses.set(addr.id, addr);
  return ok(req, res, addr, 201);
});

customerRouter.delete('/me/addresses/:id', requireAuth(), (req, res) => {
  const addr = db.addresses.get(String(req.params.id));
  if (!addr || addr.customerId !== req.user!.id) return fail(req, res, 404, 'ADDRESS_NOT_FOUND', 'Address not found.');
  db.addresses.delete(addr.id);
  return ok(req, res, { deleted: true });
});

customerRouter.get('/me/favorites', requireAuth(), (req, res) => {
  const favSet = db.favorites.get(req.user!.id) ?? new Set<string>();
  const outlets = Array.from(favSet)
    .map((id) => db.outlets.get(id))
    .filter(Boolean);
  return ok(req, res, outlets);
});

customerRouter.post('/me/favorites', requireAuth(), (req, res) => {
  const parsed = z.object({ outletId: z.string() }).safeParse(req.body);
  if (!parsed.success || !db.outlets.has(parsed.data.outletId)) {
    return fail(req, res, 400, 'OUTLET_NOT_FOUND', 'Valid outletId required.');
  }
  const set = db.favorites.get(req.user!.id) ?? new Set<string>();
  if (set.has(parsed.data.outletId)) set.delete(parsed.data.outletId);
  else set.add(parsed.data.outletId);
  db.favorites.set(req.user!.id, set);
  return ok(req, res, { outletIds: Array.from(set) });
});

customerRouter.get('/me/notifications', requireAuth(), (req, res) => {
  return ok(req, res, db.notifications.get(req.user!.id) ?? []);
});

customerRouter.post('/me/privacy-requests', requireAuth(), (req, res) => {
  const parsed = z.object({ type: z.enum(['EXPORT', 'DELETE']) }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_REQUEST', 'Choose EXPORT or DELETE.');
  const pr = {
    id: `priv_${crypto.randomBytes(4).toString('hex')}`,
    userId: req.user!.id,
    type: parsed.data.type,
    status: 'RECEIVED_FOR_VERIFICATION',
    createdAt: new Date().toISOString(),
  };
  db.privacyRequests.set(pr.id, pr);
  if (parsed.data.type === 'DELETE') req.user!.status = 'DELETION_REQUESTED';
  recordAudit(req, `PRIVACY_${parsed.data.type}_REQUEST`, pr.id);
  return ok(req, res, pr, 201);
});

// Cart
customerRouter.get('/cart', requireAuth(), (req, res) => {
  return ok(req, res, getOrCreateCart(req.user!.id));
});

const addCartItemSchema = z.object({
  itemId: z.string(),
  quantity: z.number().int().min(1).max(20).default(1),
  variantId: z.string().optional(),
  modifierOptionIds: z.array(z.string()).default([]),
  notes: z.string().max(140).optional(),
  replaceExisting: z.boolean().optional(),
});

function buildCartLine(input: z.infer<typeof addCartItemSchema>): { ok: true; line: CartLine; outletId: string } | { ok: false; code: string; message: string } {
  const item = db.menuItems.get(input.itemId);
  if (!item || !item.available) {
    return { ok: false, code: 'ITEM_UNAVAILABLE', message: 'This item is currently unavailable.' };
  }

  let unitPrice = item.priceMinor;
  let variantLabel: string | undefined;
  if (item.variants.length > 0) {
    const selectedVar = input.variantId
      ? item.variants.find((v) => v.id === input.variantId && v.available)
      : item.variants.find((v) => v.available);
    if (!selectedVar) {
      return { ok: false, code: 'ITEM_UNAVAILABLE', message: 'Selected variant is unavailable.' };
    }
    unitPrice += selectedVar.priceDeltaMinor;
    variantLabel = selectedVar.label;
    input.variantId = selectedVar.id;
  }

  // Validate modifier group min/max rules (Test T06)
  const modifierLabels: string[] = [];
  for (const group of item.modifierGroups) {
    const groupOptionIds = new Set(group.options.map((o) => o.id));
    const chosen = input.modifierOptionIds.filter((id) => groupOptionIds.has(id));
    if (chosen.length < group.minSelect) {
      return {
        ok: false,
        code: 'REQUIRED_MODIFIER_MISSING',
        message: `Please select at least ${group.minSelect} option for "${group.label}".`,
      };
    }
    if (chosen.length > group.maxSelect) {
      return {
        ok: false,
        code: 'MODIFIER_LIMIT_EXCEEDED',
        message: `You can select at most ${group.maxSelect} options for "${group.label}".`,
      };
    }
    for (const optId of chosen) {
      const opt = group.options.find((o) => o.id === optId);
      if (!opt || !opt.available) {
        return { ok: false, code: 'ITEM_UNAVAILABLE', message: `Option in "${group.label}" is unavailable.` };
      }
      unitPrice += opt.priceDeltaMinor;
      modifierLabels.push(opt.label);
    }
  }

  return {
    ok: true,
    outletId: item.outletId,
    line: {
      id: `cl_${crypto.randomBytes(4).toString('hex')}`,
      itemId: item.id,
      name: item.name,
      dietLabel: item.dietLabel,
      variantId: input.variantId,
      variantLabel,
      modifierOptionIds: input.modifierOptionIds,
      modifierLabels,
      unitPriceMinor: unitPrice,
      quantity: input.quantity,
      lineTotalMinor: unitPrice * input.quantity,
      notes: input.notes,
    },
  };
}

customerRouter.post('/cart/items', requireAuth(), (req, res) => {
  const parsed = addCartItemSchema.safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_CART_ITEM', 'Invalid item selection.');

  const built = buildCartLine(parsed.data);
  if (!built.ok) return fail(req, res, 422, built.code, built.message);

  const cart = getOrCreateCart(req.user!.id);
  const outlet = db.outlets.get(built.outletId);
  if (!outlet || !outlet.isOpen) {
    return fail(req, res, 422, 'OUTLET_CLOSED', 'This restaurant is currently closed or paused.');
  }

  if (cart.outletId && cart.outletId !== built.outletId) {
    if (!parsed.data.replaceExisting) {
      return fail(
        req,
        res,
        409,
        'CART_OUTLET_CONFLICT',
        `Your cart contains items from ${cart.outletName}. Replace cart to add items from ${outlet.name}?`,
        false,
        { currentOutletId: cart.outletId, currentOutletName: cart.outletName, newOutletId: outlet.id, newOutletName: outlet.name }
      );
    }
    cart.lines = [];
    cart.couponCode = null;
  }

  cart.outletId = outlet.id;
  cart.outletName = outlet.name;

  const existing = cart.lines.find(
    (l) =>
      l.itemId === built.line.itemId &&
      l.variantId === built.line.variantId &&
      JSON.stringify(l.modifierOptionIds) === JSON.stringify(built.line.modifierOptionIds)
  );
  if (existing) {
    existing.quantity += built.line.quantity;
    existing.lineTotalMinor = existing.unitPriceMinor * existing.quantity;
  } else {
    cart.lines.push(built.line);
  }
  recalcCart(cart);
  return ok(req, res, cart, 201);
});

customerRouter.patch('/cart/items/:lineId', requireAuth(), (req, res) => {
  const parsed = z.object({ quantity: z.number().int().min(0).max(20) }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_QUANTITY', 'Quantity must be between 0 and 20.');
  const cart = getOrCreateCart(req.user!.id);
  const idx = cart.lines.findIndex((l) => l.id === req.params.lineId);
  if (idx === -1) return fail(req, res, 404, 'CART_LINE_NOT_FOUND', 'Cart item not found.');

  if (parsed.data.quantity === 0) {
    cart.lines.splice(idx, 1);
  } else {
    cart.lines[idx].quantity = parsed.data.quantity;
    cart.lines[idx].lineTotalMinor = cart.lines[idx].unitPriceMinor * parsed.data.quantity;
  }
  recalcCart(cart);
  return ok(req, res, cart);
});

customerRouter.delete('/cart/items/:lineId', requireAuth(), (req, res) => {
  const cart = getOrCreateCart(req.user!.id);
  cart.lines = cart.lines.filter((l) => l.id !== req.params.lineId);
  recalcCart(cart);
  return ok(req, res, cart);
});

customerRouter.put('/cart/address', requireAuth(), (req, res) => {
  const parsed = z.object({ addressId: z.string() }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_ADDRESS', 'Provide addressId.');
  const addr = db.addresses.get(parsed.data.addressId);
  if (!addr || addr.customerId !== req.user!.id) return fail(req, res, 404, 'ADDRESS_NOT_FOUND', 'Address not found.');
  const cart = getOrCreateCart(req.user!.id);
  cart.addressId = addr.id;
  cart.version += 1;
  return ok(req, res, cart);
});

customerRouter.get('/offers/eligible', requireAuth(), (req, res) => {
  const cart = getOrCreateCart(req.user!.id);
  const offers = Array.from(db.coupons.values())
    .filter((c) => c.active)
    .map((c) => {
      let eligible = true;
      let reason: string | null = null;
      if (cart.subtotalMinor < c.minSpendMinor) {
        eligible = false;
        reason = `Add ₹${Math.ceil((c.minSpendMinor - cart.subtotalMinor) / 100)} more to unlock`;
      } else if (c.outletIds && cart.outletId && !c.outletIds.includes(cart.outletId)) {
        eligible = false;
        reason = 'Valid only at selected restaurants';
      } else if (c.usedCount >= c.maxUses) {
        eligible = false;
        reason = 'Offer limit reached';
      }
      return { ...c, eligible, ineligibleReason: reason };
    });
  return ok(req, res, offers);
});

customerRouter.post('/cart/coupon', requireAuth(), (req, res) => {
  const parsed = z.object({ code: z.string().min(2) }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'COUPON_INELIGIBLE', 'Enter a valid coupon code.');
  const code = parsed.data.code.trim().toUpperCase();
  const coupon = db.coupons.get(code);
  const cart = getOrCreateCart(req.user!.id);
  if (!coupon || !coupon.active || coupon.usedCount >= coupon.maxUses) {
    return fail(req, res, 422, 'COUPON_INELIGIBLE', 'This coupon is invalid or no longer active.');
  }
  if (cart.subtotalMinor < coupon.minSpendMinor) {
    return fail(req, res, 422, 'COUPON_INELIGIBLE', `Minimum order value is ₹${Math.round(coupon.minSpendMinor / 100)}.`);
  }
  if (coupon.outletIds && cart.outletId && !coupon.outletIds.includes(cart.outletId)) {
    return fail(req, res, 422, 'COUPON_INELIGIBLE', 'This coupon is not valid for the selected restaurant.');
  }
  cart.couponCode = coupon.code;
  cart.version += 1;
  return ok(req, res, cart);
});

customerRouter.delete('/cart/coupon', requireAuth(), (req, res) => {
  const cart = getOrCreateCart(req.user!.id);
  cart.couponCode = null;
  cart.version += 1;
  return ok(req, res, cart);
});

// Checkout Quote
customerRouter.post('/checkout/quotes', requireAuth(), (req, res) => {
  const parsed = z
    .object({
      addressId: z.string().nullable().optional(),
      fulfillmentMode: z.enum(['DELIVERY', 'PICKUP']).default('DELIVERY'),
      paymentMethod: z.enum(['UPI', 'CARD', 'COD']).default('UPI'),
      couponCode: z.string().nullable().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_QUOTE_REQUEST', 'Check checkout details.');

  const cart = getOrCreateCart(req.user!.id);
  const addressId = parsed.data.addressId !== undefined ? parsed.data.addressId : cart.addressId;
  const result = buildQuote({
    cart,
    addressId,
    fulfillmentMode: parsed.data.fulfillmentMode,
    paymentMethod: parsed.data.paymentMethod,
    couponCode: parsed.data.couponCode,
  });
  if (!result.ok) return fail(req, res, result.status, result.code, result.message);
  return ok(req, res, result.quote, 201);
});

// Create Order (Idempotent, consumes quote once)
customerRouter.post('/orders', requireAuth(), (req, res) => {
  const idem = checkIdempotency(req, res, 'POST /orders');
  if (idem.handled) return;

  const parsed = z
    .object({
      quoteId: z.string(),
      paymentMethod: z.enum(['UPI', 'CARD', 'COD']),
      deliveryNotes: z.string().max(200).optional(),
      simulatePaymentPending: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_ORDER', 'Valid quoteId and paymentMethod required.');

  const quote = db.quotes.get(parsed.data.quoteId);
  if (!quote) return fail(req, res, 404, 'QUOTE_NOT_FOUND', 'Quote not found. Please refresh checkout.');
  if (quote.consumedByOrderId) {
    return fail(req, res, 409, 'QUOTE_ALREADY_USED', 'This quote was already used to place an order.');
  }
  if (new Date(quote.expiresAt).getTime() <= Date.now()) {
    return fail(req, res, 422, 'QUOTE_EXPIRED', 'Your cart needs a fresh price check.', true, { quoteId: quote.quoteId });
  }

  const cart = getOrCreateCart(req.user!.id);
  if (cart.version !== quote.cartVersion) {
    return fail(req, res, 409, 'QUOTE_CHANGED', 'Your cart changed since this quote was created. Please review the updated total.', true);
  }

  const outlet = db.outlets.get(quote.outletId);
  if (!outlet || !outlet.isOpen) {
    return fail(req, res, 422, 'OUTLET_CLOSED', 'Restaurant is currently closed.');
  }

  // Reserve coupon atomically if applied
  if (quote.couponApplied) {
    const coupon = db.coupons.get(quote.couponApplied);
    if (coupon) {
      if (coupon.usedCount >= coupon.maxUses) {
        return fail(req, res, 422, 'COUPON_INELIGIBLE', 'Coupon redemption limit just reached. Refresh quote.');
      }
      coupon.usedCount += 1;
    }
  }

  const addr = quote.addressId ? db.addresses.get(quote.addressId) : null;
  const now = new Date().toISOString();
  const id = `ord_${crypto.randomBytes(5).toString('hex')}`;
  const publicRef = `KK-${Math.floor(1000 + Math.random() * 9000)}`;
  const isCod = parsed.data.paymentMethod === 'COD';
  const isPendingPrepaid = !isCod && Boolean(parsed.data.simulatePaymentPending);

  const initialOrderState = isCod || !isPendingPrepaid ? 'SUBMITTED' : 'PAYMENT_PENDING';
  const initialPaymentState = isCod ? 'COD_DUE' : isPendingPrepaid ? 'PENDING' : 'CAPTURED';

  const order: Order = {
    id,
    publicRef,
    customerId: req.user!.id,
    outletId: outlet.id,
    outletName: outlet.name,
    quoteId: quote.quoteId,
    orderState: initialOrderState,
    paymentState: initialPaymentState,
    deliveryState: quote.fulfillmentMode === 'DELIVERY' ? 'UNASSIGNED' : 'NOT_REQUIRED',
    fulfillmentMode: quote.fulfillmentMode,
    paymentMethod: parsed.data.paymentMethod,
    currency: 'INR',
    lines: JSON.parse(JSON.stringify(cart.lines)),
    components: JSON.parse(JSON.stringify(quote.components)),
    totalMinor: quote.totalMinor,
    capturedMinor: initialPaymentState === 'CAPTURED' ? quote.totalMinor : 0,
    refundedMinor: 0,
    eta: quote.eta,
    addressSnapshot: addr
      ? {
          label: addr.label,
          line1: addr.line1,
          landmark: addr.landmark,
          instructions: parsed.data.deliveryNotes || addr.instructions,
          lat: addr.lat,
          lng: addr.lng,
          version: addr.version,
        }
      : null,
    deliveryNotes: parsed.data.deliveryNotes,
    deliveryOtp: String(Math.floor(100000 + Math.random() * 900000)),
    pickupCode: String(Math.floor(1000 + Math.random() * 9000)),
    assignedRiderId: null,
    assignedRiderName: null,
    riderLastLocation: null,
    connectorSyncState: outlet.sourceClass === 'FIRST_PARTY_POS' ? 'SYNCED' : 'ACK_PENDING',
    externalOrderId: outlet.sourceClass === 'FIRST_PARTY_POS' ? `KOT-${publicRef}` : null,
    sourceClass: outlet.sourceClass,
    events: [
      {
        id: `oe_${crypto.randomBytes(5).toString('hex')}`,
        sequence: 1,
        type: initialOrderState === 'SUBMITTED' ? 'order.submitted' : 'order.payment_pending',
        oldState: null,
        newState: initialOrderState,
        actorRole: 'CUSTOMER',
        actorId: req.user!.id,
        createdAt: now,
      },
    ],
    version: 1,
    createdAt: now,
    updatedAt: now,
  };

  quote.consumedByOrderId = order.id;
  db.orders.set(order.id, order);

  if (order.fulfillmentMode === 'DELIVERY') {
    ensureDeliveryForOrder(order.id)
      .then((del) => {
        if (del) {
          emitNormalizedRealtimeEvent({
            type: 'order.created',
            tenantId: del.tenantId,
            orderId: order.id,
            deliveryId: del.id,
            payload: { publicRef: order.publicRef, outletId: order.outletId, totalMinor: order.totalMinor },
          });
        }
      })
      .catch(() => undefined);
  }

  const connectedWebsite = order.outletId.startsWith('rcw_') ? connectStore.websites.get(order.outletId) : undefined;
  if (connectedWebsite) {
    const rawSource = String(req.headers['x-rasviyo-order-source'] ?? req.body?.orderSource ?? 'RASVIYO_WEB').toUpperCase();
    const orderSource: OrderSource =
      rawSource === 'RASVIYO_MOBILE' || rawSource === 'WEBSITE' || rawSource === 'POS' || rawSource === 'QR_MENU'
        ? rawSource
        : 'RASVIYO_WEB';
    const customerUser = db.users.get(req.user!.id);
    const { outboxJob } = enqueueOrderSyncOutbox({
      order,
      website: connectedWebsite,
      orderSource,
      customerName: customerUser?.name,
      customerPhone: customerUser?.phoneE164,
      deliveryAddress: order.addressSnapshot?.line1,
    });
    if (outboxJob) {
      processOrderSyncOutboxJob(outboxJob.id).catch(() => undefined);
    }
  } else {
    autoDispatchConnectedOrder(order);
  }

  if (initialPaymentState === 'CAPTURED') {
    postOrderCaptureJournal(order, `capture:${order.id}`);
  }

  // Clear customer cart after order creation
  cart.lines = [];
  recalcCart(cart);

  const responsePayload = { data: order, meta: { requestId: req.requestId } };
  idem.save?.(201, responsePayload);
  return res.status(201).json(responsePayload);
});

customerRouter.get('/orders/:id/stream', requireAuth(), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  if (order.customerId !== req.user!.id && !req.user!.roles.includes('OPS_ADMIN') && !req.user!.roles.includes('SUPER_ADMIN')) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'Cross-customer stream access denied.');
  }
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  const initialMapping = orderSyncStore.mappings.get(order.id) ?? null;
  res.write(`event: snapshot\ndata: ${JSON.stringify({ orderState: order.orderState, paymentState: order.paymentState, mapping: initialMapping })}\n\n`);
  const onUpdate = (evt: unknown) => {
    res.write(`event: order.update\ndata: ${JSON.stringify(evt)}\n\n`);
  };
  orderSyncStore.events.on(`order:${order.id}`, onUpdate);
  req.on('close', () => {
    orderSyncStore.events.off(`order:${order.id}`, onUpdate);
  });
});

customerRouter.post('/orders/:id/payment-attempts', requireAuth(), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || order.customerId !== req.user!.id) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  if (order.paymentState === 'CAPTURED') {
    return fail(req, res, 409, 'PAYMENT_ALREADY_CAPTURED', 'Payment has already been confirmed for this order.');
  }
  order.paymentState = 'CAPTURED';
  order.capturedMinor = order.totalMinor;
  if (order.orderState === 'PAYMENT_PENDING') {
    transitionOrder(order, 'SUBMITTED', req.user!.id, 'CUSTOMER', 'order.submitted', 'Verified payment capture');
  }
  postOrderCaptureJournal(order, `capture:${order.id}`);
  return ok(req, res, order);
});

customerRouter.get('/orders/:id/payment-status', requireAuth(), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || order.customerId !== req.user!.id) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  return ok(req, res, {
    orderId: order.id,
    paymentState: order.paymentState,
    orderState: order.orderState,
    capturedMinor: order.capturedMinor,
    refundedMinor: order.refundedMinor,
  });
});

customerRouter.get('/me/orders', requireAuth(), (req, res) => {
  const list = Array.from(db.orders.values())
    .filter((o) => o.customerId === req.user!.id)
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok(req, res, list);
});

customerRouter.get('/orders/:id', requireAuth(), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  const isOwner = order.customerId === req.user!.id;
  const isStaff = req.user!.roles.some((r) => ['OPS_ADMIN', 'SUPPORT', 'PARTNER_OWNER', 'PARTNER_KITCHEN', 'RIDER'].includes(r));
  if (!isOwner && !isStaff) return fail(req, res, 403, 'ACCESS_DENIED', 'Access denied.');
  return ok(req, res, order);
});

customerRouter.post('/orders/:id/cancel', requireAuth(), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || order.customerId !== req.user!.id) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  const reason = typeof req.body?.reason === 'string' ? req.body.reason : 'Customer requested cancellation';
  if (!['PAYMENT_PENDING', 'SUBMITTED', 'ACCEPTED'].includes(order.orderState)) {
    return fail(req, res, 422, 'ORDER_STATE_CONFLICT', 'Order is already being prepared or out for delivery and cannot be self-cancelled. Contact support.');
  }
  const tr = transitionOrder(order, 'CANCELLED', req.user!.id, 'CUSTOMER', 'order.cancelled', reason);
  if (!tr.ok) return fail(req, res, 409, 'ORDER_STATE_CONFLICT', tr.error);

  let refund = null;
  if (order.capturedMinor > order.refundedMinor) {
    const refundable = order.capturedMinor - order.refundedMinor;
    refund = {
      id: `ref_${crypto.randomBytes(4).toString('hex')}`,
      orderId: order.id,
      amountMinor: refundable,
      reason,
      requestedBy: req.user!.id,
      approvedBy: 'auto_policy',
      state: 'SUCCEEDED' as const,
      providerRef: `pg_ref_${crypto.randomBytes(4).toString('hex')}`,
      createdAt: new Date().toISOString(),
    };
    db.refunds.set(refund.id, refund);
    order.refundedMinor += refundable;
    order.paymentState = 'FULLY_REFUNDED';
    postRefundJournal(order, refund.id, refundable);
  }
  return ok(req, res, { order, refund });
});

customerRouter.post('/orders/:id/reorder', requireAuth(), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || order.customerId !== req.user!.id) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  const outlet = db.outlets.get(order.outletId);
  if (!outlet || !outlet.isOpen) return fail(req, res, 422, 'OUTLET_CLOSED', 'Restaurant is currently closed.');

  const cart = getOrCreateCart(req.user!.id);
  cart.outletId = outlet.id;
  cart.outletName = outlet.name;
  cart.lines = [];
  const unavailableNames: string[] = [];

  for (const oldLine of order.lines) {
    const currentItem = db.menuItems.get(oldLine.itemId);
    if (!currentItem || !currentItem.available) {
      unavailableNames.push(oldLine.name);
      continue;
    }
    cart.lines.push({
      ...oldLine,
      id: `cl_${crypto.randomBytes(4).toString('hex')}`,
      unitPriceMinor: currentItem.priceMinor,
      lineTotalMinor: currentItem.priceMinor * oldLine.quantity,
    });
  }
  recalcCart(cart);
  return ok(req, res, { cart, unavailableNames });
});

customerRouter.post('/orders/:id/reviews', requireAuth(), (req, res) => {
  const order = db.orders.get(String(req.params.id));
  if (!order || order.customerId !== req.user!.id) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Order not found.');
  if (order.orderState !== 'DELIVERED') {
    return fail(req, res, 422, 'REVIEW_NOT_ELIGIBLE', 'You can rate an order only after delivery.');
  }
  const parsed = z
    .object({
      foodRating: z.number().int().min(1).max(5),
      deliveryRating: z.number().int().min(1).max(5),
      comment: z.string().max(400).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_REVIEW', 'Provide ratings between 1 and 5.');

  const existing = db.reviews.find((r) => r.orderId === order.id);
  if (existing) return fail(req, res, 409, 'REVIEW_ALREADY_SUBMITTED', 'You have already rated this order.');

  const review = {
    id: `rev_${crypto.randomBytes(4).toString('hex')}`,
    orderId: order.id,
    outletId: order.outletId,
    customerId: req.user!.id,
    ...parsed.data,
    createdAt: new Date().toISOString(),
  };
  db.reviews.unshift(review);
  return ok(req, res, review, 201);
});

// Support Tickets
customerRouter.get('/support/tickets', requireAuth(), (req, res) => {
  const list = Array.from(db.tickets.values()).filter((t) => t.customerId === req.user!.id);
  return ok(req, res, list);
});

customerRouter.post('/support/tickets', requireAuth(), (req, res) => {
  const parsed = z
    .object({
      orderId: z.string().optional(),
      reservationId: z.string().optional(),
      category: z.string().min(2),
      message: z.string().min(4).max(600),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_TICKET', 'Select a category and describe your issue.');

  const now = new Date().toISOString();
  const ticket = {
    id: `tkt_${crypto.randomBytes(4).toString('hex')}`,
    customerId: req.user!.id,
    orderId: parsed.data.orderId,
    reservationId: parsed.data.reservationId,
    category: parsed.data.category,
    status: 'OPEN' as const,
    messages: [
      {
        id: `msg_${crypto.randomBytes(4).toString('hex')}`,
        authorId: req.user!.id,
        authorRole: 'CUSTOMER' as const,
        body: parsed.data.message,
        createdAt: now,
      },
    ],
    createdAt: now,
  };
  db.tickets.set(ticket.id, ticket);
  return ok(req, res, ticket, 201);
});

customerRouter.post('/support/tickets/:id/messages', requireAuth(), (req, res) => {
  const ticket = db.tickets.get(String(req.params.id));
  if (!ticket || (ticket.customerId !== req.user!.id && !req.user!.roles.includes('SUPPORT') && !req.user!.roles.includes('OPS_ADMIN'))) {
    return fail(req, res, 404, 'TICKET_NOT_FOUND', 'Support ticket not found.');
  }
  const body = String(req.body?.message ?? '').trim();
  if (!body) return fail(req, res, 400, 'EMPTY_MESSAGE', 'Enter a message.');
  ticket.messages.push({
    id: `msg_${crypto.randomBytes(4).toString('hex')}`,
    authorId: req.user!.id,
    authorRole: req.user!.roles[0],
    body,
    createdAt: new Date().toISOString(),
  });
  return ok(req, res, ticket);
});
