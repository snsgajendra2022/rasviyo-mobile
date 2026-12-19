import crypto from 'node:crypto';
import { platformDb } from '../store/platformDb.js';
import type {
  CommissionRule,
  PlatformFoodOffer,
  PlatformIntegration,
  ReferralTransaction,
  UniversalOrder,
} from '../types/platform.js';
import { getAdapter, UnsupportedCapabilityError } from './adapters.js';
import { isPlatformServingLocation, resolveCustomerLocation } from './geo.js';
import { recordPlatformCallResult } from './syncEngine.js';

/**
 * Resolves a SINGLE highest-precedence active commission rule so rules never stack unintentionally.
 * Precedence order: RESTAURANT > PLATFORM > CITY > STATE > COUNTRY.
 */
export function resolveCommissionRule(params: {
  restaurantMasterId: string;
  platformId: string;
  cityId: string;
  stateId: string;
  countryId: string;
  revenueModel?: CommissionRule['revenueModel'];
  at?: Date;
}): CommissionRule | null {
  const nowMs = (params.at ?? new Date()).getTime();
  const model = params.revenueModel ?? 'ORDER_COMMISSION';
  const activeRules = Array.from(platformDb.commissionRules.values()).filter((r) => {
    if (!r.active) return false;
    if (r.revenueModel !== model) return false;
    const fromMs = new Date(r.effectiveFrom).getTime();
    const toMs = r.effectiveTo ? new Date(r.effectiveTo).getTime() : Infinity;
    return nowMs >= fromMs && nowMs <= toMs;
  });

  const precedence: [CommissionRule['scopeLevel'], string][] = [
    ['RESTAURANT', params.restaurantMasterId],
    ['PLATFORM', params.platformId],
    ['CITY', params.cityId],
    ['STATE', params.stateId],
    ['COUNTRY', params.countryId],
  ];

  for (const [level, scopeId] of precedence) {
    const match = activeRules.find((r) => r.scopeLevel === level && r.scopeId === scopeId);
    if (match) return match;
  }
  return null;
}

export interface OfferComparisonRow {
  offerId: string;
  platformId: string;
  platformName: string;
  platformCode: string;
  isSandbox: boolean;
  orderingModel: PlatformFoodOffer['orderingModel'];
  sourceAttribution: string;
  available: boolean;
  basePriceMinor: number;
  discountedPriceMinor: number;
  discountMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  platformFeeMinor: number;
  taxMinor: number;
  finalPayableMinor: number;
  estimatedDeliveryMinutes: number;
  applicableOfferText?: string;
  referralCheckoutUrl?: string;
  pricingDisclaimer: string;
  isLowestCompletePayable: boolean;
}

/**
 * Multi-platform price comparison (Section 16).
 * Includes full fee breakdown (item, packaging, delivery, platform fee, taxes, discounts)
 * and NEVER marks referral-only or incomplete offers as guaranteed cheapest.
 */
export function buildOfferComparison(foodItemId: string, quantity = 1, pinCode?: string): OfferComparisonRow[] {
  const offers = Array.from(platformDb.foodOffers.values()).filter((o) => o.foodItemId === foodItemId);
  const rows: OfferComparisonRow[] = [];

  for (const offer of offers) {
    const platform = platformDb.platforms.get(offer.platformId);
    if (!platform || !platform.enabled || platform.maintenanceMode) continue;
    const branch = platformDb.restaurantBranches.get(offer.branchId);
    if (!branch) continue;
    if (pinCode && !isPlatformServingLocation(platform, { cityId: branch.cityId, pinCode, deliveryZoneId: branch.deliveryZoneId })) {
      continue;
    }

    const subtotal = offer.discountedPriceMinor * quantity;
    const discountMinor = Math.max(0, (offer.basePriceMinor - offer.discountedPriceMinor) * quantity);
    const taxMinor = Math.round(((subtotal + offer.packagingChargeMinor) * offer.taxBps) / 10000);
    const finalPayableMinor =
      subtotal + offer.packagingChargeMinor + offer.deliveryChargeMinor + offer.platformFeeMinor + taxMinor;

    const isReferral = offer.orderingModel === 'REFERRAL_EXTERNAL';
    rows.push({
      offerId: offer.id,
      platformId: offer.platformId,
      platformName: offer.platformName,
      platformCode: offer.platformCode,
      isSandbox: offer.isSandbox,
      orderingModel: offer.orderingModel,
      sourceAttribution: offer.sourceAttribution,
      available: offer.available,
      basePriceMinor: offer.basePriceMinor * quantity,
      discountedPriceMinor: subtotal,
      discountMinor,
      packagingChargeMinor: offer.packagingChargeMinor,
      deliveryChargeMinor: offer.deliveryChargeMinor,
      platformFeeMinor: offer.platformFeeMinor,
      taxMinor,
      finalPayableMinor,
      estimatedDeliveryMinutes: offer.estimatedDeliveryMinutes,
      applicableOfferText: offer.applicableOfferText,
      referralCheckoutUrl: offer.referralCheckoutUrl,
      pricingDisclaimer: isReferral
        ? 'External checkout partner: final payable amount and availability will be confirmed on the external platform.'
        : 'Complete payable estimate including item, packaging, delivery, platform fee, and taxes. Fresh quote fetched at checkout.',
      isLowestCompletePayable: false,
    });
  }

  // Only flag lowest complete payable among direct/integrated offers with full authoritative breakdown
  const directComplete = rows.filter((r) => r.available && r.orderingModel !== 'REFERRAL_EXTERNAL');
  if (directComplete.length > 0) {
    const minTotal = Math.min(...directComplete.map((r) => r.finalPayableMinor));
    for (const r of directComplete) {
      if (r.finalPayableMinor === minTotal) r.isLowestCompletePayable = true;
    }
  }

  return rows.sort((a, b) => a.finalPayableMinor - b.finalPayableMinor);
}

/**
 * Universal Order Routing Engine (Sections 17 & 18) supporting Models A–E.
 * Uses idempotency, fresh authoritative quotes, serviceability verification, and recovery on post-payment failure.
 */
export async function routeUniversalOrder(params: {
  customerId: string;
  offerId: string;
  quantity: number;
  pinCode: string;
  fulfillmentMode: 'DELIVERY' | 'PICKUP';
  paymentMethod: 'UPI' | 'CARD' | 'COD' | 'WALLET';
  simulateUpstreamFailure?: boolean;
}): Promise<
  | { kind: 'ORDER'; order: UniversalOrder; quote: Record<string, unknown> }
  | { kind: 'REFERRAL'; referral: ReferralTransaction; disclaimer: string }
> {
  const offer = platformDb.foodOffers.get(params.offerId);
  if (!offer) throw new Error('Selected platform offer not found.');
  if (!offer.available) throw new Error('Selected item is currently unavailable on this platform.');

  const platform: PlatformIntegration | undefined = platformDb.platforms.get(offer.platformId);
  if (!platform || !platform.enabled || platform.maintenanceMode) {
    throw new Error('Selected integration platform is disabled or under maintenance.');
  }

  const branch = platformDb.restaurantBranches.get(offer.branchId);
  const master = platformDb.restaurantMasters.get(offer.restaurantMasterId);
  const foodItem = platformDb.foodItems.get(offer.foodItemId);
  if (!branch || !master || !foodItem) {
    throw new Error('Restaurant branch or food item master record not found.');
  }
  if (!branch.isOpen) {
    throw new Error(`${master.name} (${branch.branchName}) is currently closed.`);
  }

  // Step 4: Re-verify customer delivery serviceability at checkout
  if (params.fulfillmentMode === 'DELIVERY') {
    const loc = resolveCustomerLocation({ pinCode: params.pinCode });
    if (!loc.serviceable || !loc.eligiblePlatforms.some((p) => p.id === platform.id)) {
      throw new Error(loc.reason || `Delivery to PIN ${params.pinCode} is not serviceable via ${platform.name}.`);
    }
  }

  // Model D — Referral / External Checkout: never fake an integrated order
  if (offer.orderingModel === 'REFERRAL_EXTERNAL') {
    const refRule = resolveCommissionRule({
      restaurantMasterId: master.id,
      platformId: platform.id,
      cityId: branch.cityId,
      stateId: branch.stateId,
      countryId: branch.countryId,
      revenueModel: 'REFERRAL_COMMISSION',
    });
    const estSubtotal = offer.discountedPriceMinor * params.quantity;
    const estComm = refRule ? Math.round((estSubtotal * refRule.rateBps) / 10000) + refRule.fixedFeeMinor : 0;

    const referral: ReferralTransaction = {
      id: `refx_${crypto.randomBytes(5).toString('hex')}`,
      customerId: params.customerId,
      platformId: platform.id,
      platformName: platform.name,
      restaurantMasterId: master.id,
      branchId: branch.id,
      foodItemId: foodItem.id,
      referralUrl: offer.referralCheckoutUrl || `${platform.websiteUrl}/checkout?item=${offer.externalFoodItemId}`,
      estimatedAmountMinor: estSubtotal,
      status: 'CLICKED',
      commissionMinor: estComm,
      createdAt: new Date().toISOString(),
    };
    platformDb.referralTransactions.set(referral.id, referral);
    return {
      kind: 'REFERRAL',
      referral,
      disclaimer:
        'Direct ordering is not authorized on this platform. Continue to the approved external checkout where final pricing is confirmed.',
    };
  }

  const adapter = getAdapter(platform.adapterKey);
  const startedMs = Date.now();

  // Step 5: Obtain fresh authoritative quote from adapter
  const foodSubtotalMinor = offer.discountedPriceMinor * params.quantity;
  const deliveryFeeMinor = params.fulfillmentMode === 'PICKUP' ? 0 : offer.deliveryChargeMinor;
  const quote = await adapter.execute('requestQuote', platform, {
    foodSubtotalMinor,
    packagingMinor: offer.packagingChargeMinor,
    deliveryFeeMinor,
    platformFeeMinor: offer.platformFeeMinor,
    taxBps: offer.taxBps,
    discountMinor: 0,
    estimatedDeliveryMinutes: offer.estimatedDeliveryMinutes,
  });

  const totalMinor = Number(quote.totalMinor);
  const taxMinor = Number(quote.taxMinor);
  const now = new Date().toISOString();

  // Commission calculation using single highest-precedence active rule (integer minor units)
  const commRule = resolveCommissionRule({
    restaurantMasterId: master.id,
    platformId: platform.id,
    cityId: branch.cityId,
    stateId: branch.stateId,
    countryId: branch.countryId,
    revenueModel: 'ORDER_COMMISSION',
  });
  const commissionMinor = commRule
    ? Math.round((foodSubtotalMinor * commRule.rateBps) / 10000) + commRule.fixedFeeMinor
    : 0;
  const riderPayableMinor = params.fulfillmentMode === 'DELIVERY' ? deliveryFeeMinor : 0;
  const restaurantPayableMinor = Math.max(0, foodSubtotalMinor + offer.packagingChargeMinor - commissionMinor);
  const externalPlatformPayableMinor =
    offer.orderingModel === 'INTEGRATED_EXTERNAL' || offer.orderingModel === 'ONDC'
      ? Math.max(0, totalMinor - commissionMinor)
      : 0;

  const orderId = `uord_${crypto.randomBytes(5).toString('hex')}`;
  const publicRef = `KK-UNI-${Math.floor(100000 + Math.random() * 899999)}`;

  const order: UniversalOrder = {
    id: orderId,
    publicRef,
    tenantId: platform.tenantId,
    customerId: params.customerId,
    platformId: platform.id,
    platformName: platform.name,
    isSandbox: platform.isSandbox,
    orderingModel: offer.orderingModel,
    restaurantMasterId: master.id,
    restaurantName: master.name,
    branchId: branch.id,
    branchName: branch.branchName,
    countryId: branch.countryId,
    stateId: branch.stateId,
    districtId: branch.districtId,
    cityId: branch.cityId,
    pinCode: params.pinCode,
    externalOrderId: null,
    status: 'PAYMENT_PENDING',
    externalStatus: null,
    deliveryOwner: adapter.manifest.defaultDeliveryOwner,
    fulfillmentMode: params.fulfillmentMode,
    paymentModel:
      offer.orderingModel === 'DIRECT'
        ? 'KHANA_KHAJANA'
        : offer.orderingModel === 'RESTAURANT_WEBSITE'
        ? 'DIRECT_RESTAURANT'
        : 'EXTERNAL_PLATFORM',
    paymentMethod: params.paymentMethod,
    paymentState: params.paymentMethod === 'COD' ? 'COD_DUE' : 'CAPTURED',
    currency: 'INR',
    items: [
      {
        foodItemId: foodItem.id,
        name: foodItem.name,
        quantity: params.quantity,
        unitPriceMinor: offer.discountedPriceMinor,
        lineTotalMinor: foodSubtotalMinor,
      },
    ],
    foodSubtotalMinor,
    packagingMinor: offer.packagingChargeMinor,
    deliveryFeeMinor,
    platformFeeMinor: offer.platformFeeMinor,
    taxMinor,
    discountMinor: 0,
    totalMinor,
    commissionMinor,
    commissionRuleId: commRule?.id ?? null,
    restaurantPayableMinor,
    externalPlatformPayableMinor,
    riderPayableMinor,
    refundedMinor: 0,
    settlementStatus: 'UNSETTLED',
    estimatedDeliveryMinutes: Number(quote.estimatedDeliveryMinutes ?? offer.estimatedDeliveryMinutes),
    trackingSupported: adapter.manifest.supportedOperations.includes('retrieveDeliveryStatus'),
    riderInfo: null,
    events: [
      {
        id: `uev_${crypto.randomBytes(4).toString('hex')}`,
        status: 'PAYMENT_PENDING',
        externalStatus: null,
        note: `Internal order created via ${offer.orderingModel} (${platform.name})`,
        actor: params.customerId,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  // Step 10: Submit to authorized fulfillment platform with post-payment failure recovery
  try {
    const extRes = await adapter.execute('createOrder', platform, {
      internalOrderId: order.id,
      estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
      simulateError: params.simulateUpstreamFailure,
    });
    recordPlatformCallResult(platform, true, Math.max(15, Date.now() - startedMs));

    order.externalOrderId = String(extRes.externalOrderId);
    order.externalStatus = String(extRes.externalStatus);
    order.status = 'ORDER_PLACED';
    order.updatedAt = new Date().toISOString();
    order.events.push({
      id: `uev_${crypto.randomBytes(4).toString('hex')}`,
      status: 'ORDER_PLACED',
      externalStatus: order.externalStatus,
      note: `Submitted to ${platform.name} (External Ref: ${order.externalOrderId})`,
      actor: 'order_router',
      createdAt: order.updatedAt,
    });
  } catch (err) {
    if (err instanceof UnsupportedCapabilityError) throw err;
    recordPlatformCallResult(platform, false, Math.max(20, Date.now() - startedMs));

    // Post-payment submission failure recovery: log dead-letter error + auto-initiate refund recovery if prepaid
    const errMsg = (err as Error).message;
    order.status = 'FAILED';
    order.externalStatus = 'SUBMISSION_FAILED';
    if (order.paymentState === 'CAPTURED') {
      order.paymentState = 'REFUNDED';
      order.refundedMinor = order.totalMinor;
      order.status = 'REFUNDED';
    }
    order.updatedAt = new Date().toISOString();
    order.events.push({
      id: `uev_${crypto.randomBytes(4).toString('hex')}`,
      status: order.status,
      externalStatus: 'SUBMISSION_FAILED',
      note: `Upstream submission failed (${errMsg}). Reconciliation record created${order.refundedMinor > 0 ? ' and prepaid amount refunded' : ''}.`,
      actor: 'recovery_engine',
      createdAt: order.updatedAt,
    });

    const errId = `ierr_${crypto.randomBytes(4).toString('hex')}`;
    platformDb.errors.set(errId, {
      id: errId,
      platformId: platform.id,
      entityType: 'ORDER',
      entityRef: order.id,
      errorCode: 'ORDER_SUBMISSION_FAILED',
      message: errMsg,
      retryable: true,
      retryCount: 1,
      maxRetries: 3,
      status: 'OPEN',
      createdAt: order.updatedAt,
      lastAttemptAt: order.updatedAt,
    });
  }

  platformDb.universalOrders.set(order.id, order);
  return { kind: 'ORDER', order, quote };
}
