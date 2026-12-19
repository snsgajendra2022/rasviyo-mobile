import crypto from 'node:crypto';
import { db } from '../store/db.js';
import type { Cart, CheckoutQuote, FulfillmentMode, MoneyComponent, PaymentMethod } from '../types.js';

export function buildQuote(params: {
  cart: Cart;
  addressId: string | null;
  fulfillmentMode: FulfillmentMode;
  paymentMethod: PaymentMethod;
  couponCode?: string | null;
}): { ok: true; quote: CheckoutQuote } | { ok: false; code: string; message: string; status: number } {
  const { cart, addressId, fulfillmentMode, paymentMethod } = params;
  if (!cart.outletId || cart.lines.length === 0) {
    return { ok: false, status: 422, code: 'CART_EMPTY', message: 'Add at least one item before requesting a quote.' };
  }

  const outlet = db.outlets.get(cart.outletId);
  if (!outlet || !outlet.isOpen) {
    return { ok: false, status: 422, code: 'OUTLET_CLOSED', message: 'This restaurant is currently closed or paused.' };
  }

  let zone = db.zones.get(outlet.zoneId);
  if (fulfillmentMode === 'DELIVERY') {
    const addr = addressId ? db.addresses.get(addressId) : null;
    if (!addr || !addr.serviceable) {
      return {
        ok: false,
        status: 422,
        code: 'LOCATION_UNSERVICEABLE',
        message: 'Selected delivery address is outside our active service zone.',
      };
    }
    zone = db.zones.get(addr.zoneId);
    if (!zone || !zone.active) {
      return {
        ok: false,
        status: 422,
        code: 'LOCATION_UNSERVICEABLE',
        message: 'Delivery zone is currently paused.',
      };
    }
  }

  // Revalidate every cart line against authoritative menu item & stock
  let itemsSubtotalMinor = 0;
  for (const line of cart.lines) {
    const item = db.menuItems.get(line.itemId);
    if (!item || !item.available) {
      return {
        ok: false,
        status: 422,
        code: 'ITEM_UNAVAILABLE',
        message: `${line.name} is currently out of stock. Please update your cart.`,
      };
    }
    let unitPrice = item.priceMinor;
    if (line.variantId) {
      const variant = item.variants.find((v) => v.id === line.variantId);
      if (!variant || !variant.available) {
        return {
          ok: false,
          status: 422,
          code: 'ITEM_UNAVAILABLE',
          message: `Selected option for ${item.name} is unavailable.`,
        };
      }
      unitPrice += variant.priceDeltaMinor;
    }
    for (const optId of line.modifierOptionIds) {
      const opt = item.modifierGroups.flatMap((g) => g.options).find((o) => o.id === optId);
      if (!opt || !opt.available) {
        return {
          ok: false,
          status: 422,
          code: 'MENU_CHANGED',
          message: `Add-on for ${item.name} is no longer available.`,
        };
      }
      unitPrice += opt.priceDeltaMinor;
    }
    itemsSubtotalMinor += unitPrice * line.quantity;
  }

  const packagingMinor = outlet.packagingFeeMinor;
  const deliveryMinor = fulfillmentMode === 'DELIVERY' ? outlet.deliveryFeeMinor : 0;

  // Coupon calculation
  const requestedCode = (params.couponCode ?? cart.couponCode)?.trim().toUpperCase() || null;
  let discountMinor = 0;
  let appliedCoupon: string | null = null;
  let discountFunding: 'PLATFORM' | 'RESTAURANT' = 'PLATFORM';

  if (requestedCode) {
    const coupon = db.coupons.get(requestedCode);
    if (
      coupon &&
      coupon.active &&
      coupon.usedCount < coupon.maxUses &&
      new Date(coupon.expiresAt).getTime() > Date.now() &&
      itemsSubtotalMinor >= coupon.minSpendMinor &&
      (!coupon.outletIds || coupon.outletIds.includes(outlet.id))
    ) {
      const raw =
        coupon.discountType === 'FLAT'
          ? coupon.discountValue
          : Math.round((itemsSubtotalMinor * coupon.discountValue) / 100);
      discountMinor = Math.min(raw, coupon.maxDiscountMinor, itemsSubtotalMinor);
      appliedCoupon = coupon.code;
      discountFunding = coupon.fundingParty;
    }
  }

  // Illustrative GST component (5% on food + packaging; configurable rule version)
  const taxableMinor = Math.max(0, itemsSubtotalMinor + packagingMinor - discountMinor);
  const taxMinor = Math.round(taxableMinor * 0.05);

  const components: MoneyComponent[] = [
    { kind: 'ITEMS', label: 'Item total', amountMinor: itemsSubtotalMinor },
  ];
  if (packagingMinor > 0) {
    components.push({ kind: 'PACKAGING', label: 'Restaurant packaging', amountMinor: packagingMinor });
  }
  if (fulfillmentMode === 'DELIVERY') {
    components.push({
      kind: 'DELIVERY',
      label: deliveryMinor === 0 ? 'Delivery fee (Free)' : 'Delivery fee',
      amountMinor: deliveryMinor,
    });
  }
  components.push({ kind: 'TAX', label: 'Estimated GST & taxes', amountMinor: taxMinor });
  if (discountMinor > 0 && appliedCoupon) {
    components.push({
      kind: 'DISCOUNT',
      label: `Coupon (${appliedCoupon})`,
      amountMinor: -discountMinor,
      fundingParty: discountFunding,
    });
  }

  const totalMinor = components.reduce((sum, c) => sum + c.amountMinor, 0);

  // COD eligibility check
  const codEnabled = zone?.codEnabled ?? true;
  const maxCod = zone?.maxCodMinor ?? 150000;
  let codEligible = codEnabled && totalMinor <= maxCod;
  let codIneligibleReason: string | undefined;
  if (!codEnabled) {
    codEligible = false;
    codIneligibleReason = 'Cash on delivery is disabled in this delivery zone.';
  } else if (totalMinor > maxCod) {
    codEligible = false;
    codIneligibleReason = `Cash on delivery is available for orders up to ₹${Math.round(maxCod / 100)}.`;
  }

  if (paymentMethod === 'COD' && !codEligible) {
    return {
      ok: false,
      status: 422,
      code: 'COD_INELIGIBLE',
      message: codIneligibleReason ?? 'Cash on delivery is not eligible for this order.',
    };
  }

  const quoteId = `q_${crypto.randomBytes(6).toString('hex')}`;
  const expiresAt = new Date(Date.now() + 5 * 60_000).toISOString();
  const fingerprint = crypto
    .createHash('sha256')
    .update(JSON.stringify({ outletId: outlet.id, itemsSubtotalMinor, deliveryMinor, discountMinor, totalMinor }))
    .digest('hex');

  const quote: CheckoutQuote = {
    quoteId,
    cartId: cart.id,
    cartVersion: cart.version,
    outletId: outlet.id,
    addressId,
    fulfillmentMode,
    paymentMethod,
    currency: 'INR',
    components,
    totalMinor,
    expiresAt,
    eta: outlet.eta,
    rulesVersion: 'pricing-v1.1-gwl',
    codEligible,
    codIneligibleReason,
    couponApplied: appliedCoupon,
    fingerprint,
  };

  db.quotes.set(quote.quoteId, quote);
  return { ok: true, quote };
}
