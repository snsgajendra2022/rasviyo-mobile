import crypto from 'node:crypto';
import { Router } from 'express';
import { z } from 'zod';
import { getAdapter, UnsupportedCapabilityError } from '../domain/adapters.js';
import { haversineKm, resolveCustomerLocation } from '../domain/geo.js';
import { buildOfferComparison, routeUniversalOrder } from '../domain/orderRouter.js';
import { fail, ok, requireAuth } from '../middleware/core.js';
import { platformDb } from '../store/platformDb.js';

export const marketplaceRouter = Router();

function fuzzyMatch(haystack: string, needle: string): boolean {
  const h = haystack.toLowerCase();
  const n = needle.toLowerCase().trim();
  if (!n) return true;
  if (h.includes(n)) return true;
  // Simple typo tolerance: allow 1 character edit distance on words >= 4 chars
  if (n.length < 4) return false;
  const words = h.split(/\s+/);
  for (const w of words) {
    if (Math.abs(w.length - n.length) > 1) continue;
    let diffs = 0;
    let i = 0;
    let j = 0;
    while (i < w.length && j < n.length) {
      if (w[i] === n[j]) {
        i++;
        j++;
      } else {
        diffs++;
        if (diffs > 1) break;
        if (w.length > n.length) i++;
        else if (n.length > w.length) j++;
        else {
          i++;
          j++;
        }
      }
    }
    diffs += w.length - i + (n.length - j);
    if (diffs <= 1) return true;
  }
  return false;
}

// Public geography catalog for mobile/web location selector (Country -> State -> City -> Locality -> PIN)
marketplaceRouter.get('/marketplace/geography', (req, res) => {
  const countryId = req.query.countryId ? String(req.query.countryId) : null;
  const stateId = req.query.stateId ? String(req.query.stateId) : null;
  const cityId = req.query.cityId ? String(req.query.cityId) : null;

  return ok(req, res, {
    countries: Array.from(platformDb.countries.values()).filter((c) => c.active),
    states: Array.from(platformDb.states.values()).filter((s) => (!countryId || s.countryId === countryId)),
    cities: Array.from(platformDb.cities.values()).filter(
      (c) => (!stateId || c.stateId === stateId) && (!countryId || c.countryId === countryId)
    ),
    localities: Array.from(platformDb.localities.values()).filter((l) => (!cityId || l.cityId === cityId)),
    categories: Array.from(platformDb.menuCategories.values()).filter((c) => c.active),
    platforms: Array.from(platformDb.platforms.values())
      .filter((p) => p.enabled && !p.maintenanceMode)
      .map((p) => ({
        id: p.id,
        code: p.code,
        name: p.name,
        logo: p.logo,
        isSandbox: p.isSandbox,
        orderingModels: p.orderingModels,
      })),
  });
});

// Resolve customer location (PIN, cityId, localityId, or GPS lat/lng) + strict serviceability check
marketplaceRouter.post('/marketplace/resolve-location', (req, res) => {
  const parsed = z
    .object({
      pinCode: z.string().optional(),
      cityId: z.string().optional(),
      localityId: z.string().optional(),
      countryId: z.string().optional(),
      lat: z.number().optional(),
      lng: z.number().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_LOCATION', 'Provide pinCode, cityId, localityId, or lat/lng.');

  const resolved = resolveCustomerLocation(parsed.data);
  const alternatives = resolved.serviceable
    ? []
    : Array.from(platformDb.cities.values())
        .filter((c) => c.active)
        .slice(0, 5)
        .map((c) => {
          const loc = Array.from(platformDb.localities.values()).find((l) => l.cityId === c.id);
          return { cityId: c.id, cityName: c.name, pinCode: loc?.pinCode ?? null };
        });

  return ok(req, res, {
    serviceable: resolved.serviceable,
    reason: resolved.reason,
    country: resolved.country ? { id: resolved.country.id, name: resolved.country.name, code: resolved.country.code, currencySymbol: resolved.country.currencySymbol } : null,
    state: resolved.state ? { id: resolved.state.id, name: resolved.state.name, code: resolved.state.code } : null,
    district: resolved.district ? { id: resolved.district.id, name: resolved.district.name } : null,
    city: resolved.city ? { id: resolved.city.id, name: resolved.city.name, tier: resolved.city.tier } : null,
    locality: resolved.locality ? { id: resolved.locality.id, name: resolved.locality.name, pinCode: resolved.locality.pinCode } : null,
    pinCode: resolved.pinCode,
    deliveryZoneId: resolved.deliveryZoneId,
    eligiblePlatforms: resolved.eligiblePlatforms.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      isSandbox: p.isSandbox,
      orderingModels: p.orderingModels,
    })),
    serviceableBranchCount: resolved.serviceableBranchIds.length,
    suggestedAlternatives: alternatives,
  });
});

// Unified Marketplace Discovery API (Section 15): filters, pagination, typo tolerance, transparent ranking
marketplaceRouter.get('/marketplace/discover', (req, res) => {
  const q = String(req.query.q ?? '').trim();
  const pinCode = req.query.pinCode ? String(req.query.pinCode).trim() : undefined;
  const cityId = req.query.cityId ? String(req.query.cityId).trim() : undefined;
  const platformId = req.query.platformId ? String(req.query.platformId).trim() : undefined;
  const cuisine = req.query.cuisine ? String(req.query.cuisine).trim() : undefined;
  const categoryId = req.query.categoryId ? String(req.query.categoryId).trim() : undefined;
  const vegOnly = req.query.vegOnly === 'true';
  const discountOnly = req.query.discountOnly === 'true';
  const minRating = req.query.minRating ? Number(req.query.minRating) : 0;
  const maxPriceMinor = req.query.maxPriceMinor ? Number(req.query.maxPriceMinor) : Infinity;
  const maxEta = req.query.maxEta ? Number(req.query.maxEta) : Infinity;
  const userLat = req.query.lat ? Number(req.query.lat) : undefined;
  const userLng = req.query.lng ? Number(req.query.lng) : undefined;
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(50, Math.max(1, Number(req.query.pageSize ?? 20)));

  const loc = resolveCustomerLocation({
    pinCode,
    cityId: !pinCode && !cityId && userLat === undefined ? 'city_gwalior' : cityId,
    lat: userLat,
    lng: userLng,
  });

  if (!loc.serviceable) {
    return ok(req, res, {
      serviceable: false,
      reason: loc.reason,
      location: {
        city: loc.city?.name ?? null,
        pinCode: loc.pinCode,
      },
      eligiblePlatforms: [],
      restaurants: [],
      total: 0,
      page,
      pageSize,
    });
  }

  const eligiblePlatformIds = new Set(loc.eligiblePlatforms.map((p) => p.id));
  const serviceableBranchSet = new Set(loc.serviceableBranchIds);

  const cards = [];
  for (const branchId of serviceableBranchSet) {
    const branch = platformDb.restaurantBranches.get(branchId);
    if (!branch || !branch.isOpen) continue;
    const master = platformDb.restaurantMasters.get(branch.restaurantMasterId);
    if (!master) continue;
    if (vegOnly && !master.pureVeg) continue;
    if (minRating > 0 && master.rating < minRating) continue;
    if (cuisine && cuisine !== 'All' && !master.cuisines.some((c) => c.toLowerCase() === cuisine.toLowerCase())) continue;

    // Gather eligible available offers for this branch
    let branchOffers = Array.from(platformDb.foodOffers.values()).filter(
      (o) => o.branchId === branch.id && o.available && eligiblePlatformIds.has(o.platformId)
    );
    if (platformId) branchOffers = branchOffers.filter((o) => o.platformId === platformId);
    if (discountOnly) branchOffers = branchOffers.filter((o) => o.discountedPriceMinor < o.basePriceMinor);
    if (maxPriceMinor < Infinity) branchOffers = branchOffers.filter((o) => o.discountedPriceMinor <= maxPriceMinor);
    if (maxEta < Infinity) branchOffers = branchOffers.filter((o) => o.estimatedDeliveryMinutes <= maxEta);

    // Filter by category or search query
    const branchItems = Array.from(platformDb.foodItems.values()).filter((fi) => fi.branchId === branch.id);
    if (categoryId) {
      const catItemIds = new Set(branchItems.filter((fi) => fi.masterCategoryId === categoryId).map((fi) => fi.id));
      branchOffers = branchOffers.filter((o) => catItemIds.has(o.foodItemId));
    }

    if (branchOffers.length === 0) continue;

    if (q) {
      const restMatches =
        fuzzyMatch(master.name, q) ||
        master.cuisines.some((c) => fuzzyMatch(c, q)) ||
        fuzzyMatch(branch.branchName, q);
      const itemMatches = branchItems.some((fi) => fuzzyMatch(fi.name, q) || fuzzyMatch(fi.description, q));
      if (!restMatches && !itemMatches) continue;
    }

    const platformSummaries = Array.from(new Set(branchOffers.map((o) => o.platformId))).map((pid) => {
      const p = platformDb.platforms.get(pid)!;
      return { id: p.id, code: p.code, name: p.name, isSandbox: p.isSandbox, orderingModels: p.orderingModels };
    });

    const minItemPriceMinor = Math.min(...branchOffers.map((o) => o.discountedPriceMinor));
    const minEtaMinutes = Math.min(...branchOffers.map((o) => o.estimatedDeliveryMinutes));
    const distanceKm =
      typeof userLat === 'number' && typeof userLng === 'number'
        ? Math.round(haversineKm(userLat, userLng, branch.lat, branch.lng) * 10) / 10
        : 1.4;

    cards.push({
      restaurantMasterId: master.id,
      branchId: branch.id,
      legacyOutletId: branch.legacyOutletId ?? null,
      name: master.name,
      branchName: branch.branchName,
      description: master.description,
      logo: master.logo,
      coverImage: master.coverImage,
      cuisines: master.cuisines,
      pureVeg: master.pureVeg,
      rating: master.rating,
      ratingCount: master.ratingCount,
      address: branch.address,
      pinCode: branch.pinCode,
      cityName: platformDb.cities.get(branch.cityId)?.name ?? '',
      hoursLabel: branch.hoursLabel,
      sponsored: branch.sponsored,
      distanceKm,
      minItemPriceMinor,
      minEtaMinutes,
      offerCount: branchOffers.length,
      platforms: platformSummaries,
      sampleItems: branchItems.slice(0, 3).map((fi) => ({
        id: fi.id,
        name: fi.name,
        dietLabel: fi.dietLabel,
        image: fi.image,
      })),
    });
  }

  // Transparent ranking: rating + relevance; sponsored clearly marked
  cards.sort((a, b) => b.rating - a.rating || a.minEtaMinutes - b.minEtaMinutes);
  const start = (page - 1) * pageSize;

  return ok(req, res, {
    serviceable: true,
    location: {
      country: loc.country?.name,
      state: loc.state?.name,
      city: loc.city?.name,
      cityId: loc.city?.id,
      locality: loc.locality?.name,
      pinCode: loc.pinCode,
    },
    eligiblePlatforms: loc.eligiblePlatforms.map((p) => ({
      id: p.id,
      code: p.code,
      name: p.name,
      isSandbox: p.isSandbox,
      orderingModels: p.orderingModels,
    })),
    total: cards.length,
    page,
    pageSize,
    restaurants: cards.slice(start, start + pageSize),
  });
});

marketplaceRouter.get('/marketplace/autocomplete', (req, res) => {
  const q = String(req.query.q ?? '').trim();
  if (!q) return ok(req, res, { suggestions: [] });
  const suggestions: { type: string; id: string; label: string }[] = [];
  for (const m of platformDb.restaurantMasters.values()) {
    if (fuzzyMatch(m.name, q)) suggestions.push({ type: 'RESTAURANT', id: m.id, label: m.name });
  }
  for (const fi of platformDb.foodItems.values()) {
    if (fuzzyMatch(fi.name, q)) suggestions.push({ type: 'FOOD_ITEM', id: fi.id, label: fi.name });
  }
  for (const c of platformDb.cities.values()) {
    if (fuzzyMatch(c.name, q)) suggestions.push({ type: 'CITY', id: c.id, label: c.name });
  }
  return ok(req, res, { suggestions: suggestions.slice(0, 10) });
});

// Restaurant detail + multi-platform price comparison for every item
marketplaceRouter.get('/marketplace/restaurants/:masterId', (req, res) => {
  const masterId = String(req.params.masterId);
  const pinCode = req.query.pinCode ? String(req.query.pinCode) : undefined;
  // Support lookup by masterId OR legacyOutletId (r1..r5)
  let master = platformDb.restaurantMasters.get(masterId);
  if (!master) {
    const branchByLegacy = Array.from(platformDb.restaurantBranches.values()).find((b) => b.legacyOutletId === masterId);
    if (branchByLegacy) master = platformDb.restaurantMasters.get(branchByLegacy.restaurantMasterId);
  }
  if (!master) return fail(req, res, 404, 'RESTAURANT_NOT_FOUND', 'Universal restaurant master record not found.');

  const branches = Array.from(platformDb.restaurantBranches.values()).filter((b) => b.restaurantMasterId === master!.id);
  const items = Array.from(platformDb.foodItems.values())
    .filter((fi) => fi.restaurantMasterId === master!.id)
    .map((fi) => ({
      ...fi,
      categoryName: platformDb.menuCategories.get(fi.masterCategoryId)?.name ?? fi.cuisine,
      offers: buildOfferComparison(fi.id, 1, pinCode),
    }));

  return ok(req, res, {
    restaurant: master,
    branches,
    items,
  });
});

// Multi-platform price comparison endpoint for a specific food item
marketplaceRouter.get('/marketplace/items/:foodItemId/compare', (req, res) => {
  const foodItemId = String(req.params.foodItemId);
  const quantity = Math.max(1, Number(req.query.quantity ?? 1));
  const pinCode = req.query.pinCode ? String(req.query.pinCode) : undefined;
  const item = platformDb.foodItems.get(foodItemId);
  if (!item) return fail(req, res, 404, 'FOOD_ITEM_NOT_FOUND', 'Food item not found.');

  return ok(req, res, {
    foodItem: item,
    quantity,
    offers: buildOfferComparison(foodItemId, quantity, pinCode),
  });
});

// Authoritative fresh quote before confirming an integrated order
marketplaceRouter.post('/marketplace/quotes', requireAuth(), async (req, res) => {
  const parsed = z
    .object({
      offerId: z.string(),
      quantity: z.number().int().min(1).max(20).default(1),
      fulfillmentMode: z.enum(['DELIVERY', 'PICKUP']).default('DELIVERY'),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_QUOTE_REQUEST', 'Provide offerId and quantity.');

  const offer = platformDb.foodOffers.get(parsed.data.offerId);
  if (!offer) return fail(req, res, 404, 'OFFER_NOT_FOUND', 'Offer not found.');
  const platform = platformDb.platforms.get(offer.platformId);
  if (!platform) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Platform not found.');

  if (offer.orderingModel === 'REFERRAL_EXTERNAL') {
    return ok(req, res, {
      orderingModel: 'REFERRAL_EXTERNAL',
      authoritative: false,
      referralCheckoutUrl: offer.referralCheckoutUrl,
      disclaimer: 'Final payable pricing is confirmed on the external platform checkout.',
    });
  }

  try {
    const adapter = getAdapter(platform.adapterKey);
    const quote = await adapter.execute('requestQuote', platform, {
      foodSubtotalMinor: offer.discountedPriceMinor * parsed.data.quantity,
      packagingMinor: offer.packagingChargeMinor,
      deliveryFeeMinor: parsed.data.fulfillmentMode === 'PICKUP' ? 0 : offer.deliveryChargeMinor,
      platformFeeMinor: offer.platformFeeMinor,
      taxBps: offer.taxBps,
      estimatedDeliveryMinutes: offer.estimatedDeliveryMinutes,
    });
    return ok(req, res, { orderingModel: offer.orderingModel, platformName: platform.name, ...quote });
  } catch (err) {
    if (err instanceof UnsupportedCapabilityError) {
      return fail(req, res, 422, 'UNSUPPORTED_CAPABILITY', err.message);
    }
    return fail(req, res, 502, 'QUOTE_FAILED', (err as Error).message, true);
  }
});

// Universal Order Routing Engine (Models A-E) with idempotency protection
marketplaceRouter.post('/marketplace/orders', requireAuth(), async (req, res) => {
  const parsed = z
    .object({
      offerId: z.string(),
      quantity: z.number().int().min(1).max(20).default(1),
      pinCode: z.string().min(4).max(12),
      fulfillmentMode: z.enum(['DELIVERY', 'PICKUP']).default('DELIVERY'),
      paymentMethod: z.enum(['UPI', 'CARD', 'COD', 'WALLET']).default('UPI'),
      simulateUpstreamFailure: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_ORDER', 'Provide offerId, quantity, pinCode, and paymentMethod.');

  const idemKey = req.header('idempotency-key');
  const reqHash = crypto.createHash('sha256').update(JSON.stringify(parsed.data)).digest('hex');
  if (idemKey) {
    const lookup = `${req.user!.id}:universal_order:${idemKey}`;
    const existing = platformDb.idempotency.get(lookup);
    if (existing) {
      if (existing.requestHash !== reqHash) {
        return fail(req, res, 409, 'IDEMPOTENCY_CONFLICT', 'Idempotency-Key reused with different payload.');
      }
      return res.status(existing.statusCode).json(existing.body);
    }
  }

  try {
    const result = await routeUniversalOrder({
      customerId: req.user!.id,
      ...parsed.data,
    });
    const statusCode = result.kind === 'ORDER' ? 201 : 200;
    const responseBody = { data: result, meta: { requestId: req.requestId } };
    if (idemKey) {
      platformDb.idempotency.set(`${req.user!.id}:universal_order:${idemKey}`, {
        requestHash: reqHash,
        statusCode,
        body: responseBody,
      });
    }
    return res.status(statusCode).json(responseBody);
  } catch (err) {
    if (err instanceof UnsupportedCapabilityError) {
      return fail(req, res, 422, 'UNSUPPORTED_CAPABILITY', err.message);
    }
    return fail(req, res, 422, 'ORDER_ROUTING_ERROR', (err as Error).message);
  }
});

// Universal Delivery Tracking (Honest: never fabricates GPS when source doesn't provide it)
marketplaceRouter.get('/marketplace/orders/:orderId/tracking', requireAuth(), async (req, res) => {
  const order = platformDb.universalOrders.get(String(req.params.orderId));
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Universal order not found.');
  const isAdmin = req.user!.roles.some((r) => ['SUPER_ADMIN', 'OPS_ADMIN', 'SUPPORT', 'DISPATCH'].includes(r));
  if (order.customerId !== req.user!.id && !isAdmin) {
    return fail(req, res, 403, 'ACCESS_DENIED', 'You cannot view tracking for another customer order.');
  }

  const platform = platformDb.platforms.get(order.platformId);
  const branch = platformDb.restaurantBranches.get(order.branchId);
  let liveTelemetry: Record<string, unknown> | null = null;
  if (platform && order.trackingSupported) {
    const adapter = getAdapter(platform.adapterKey);
    try {
      liveTelemetry = await adapter.execute('retrieveDeliveryStatus', platform, {
        externalOrderId: order.externalOrderId,
        externalStatus: order.externalStatus ?? order.status,
        branchLat: branch?.lat,
        branchLng: branch?.lng,
      });
    } catch {
      liveTelemetry = null;
    }
  }

  return ok(req, res, {
    orderId: order.id,
    publicRef: order.publicRef,
    platformName: order.platformName,
    deliveryOwner: order.deliveryOwner,
    normalizedStatus: order.status,
    externalStatus: order.externalStatus,
    estimatedDeliveryMinutes: order.estimatedDeliveryMinutes,
    trackingSupported: order.trackingSupported,
    liveGpsAvailable: Boolean(liveTelemetry?.gpsLocation),
    gpsLocation: liveTelemetry?.gpsLocation ?? null,
    riderName: liveTelemetry?.riderName ?? order.riderInfo?.name ?? null,
    riderPhoneMasked: liveTelemetry?.riderPhoneMasked ?? order.riderInfo?.phoneMasked ?? null,
    restaurantLocation: branch ? { name: order.restaurantName, address: branch.address, lat: branch.lat, lng: branch.lng } : null,
    timeline: order.events,
  });
});
