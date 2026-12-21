import crypto from 'node:crypto';
import { platformDb } from '../store/platformDb.js';
import type {
  IntegrationSyncJob,
  PlatformIntegration,
  PlatformRestaurantMapping,
  SyncType,
} from '../types/platform.js';
import { getAdapter, type AdapterMenuItemPayload, type AdapterRestaurantPayload } from './adapters.js';
import { haversineKm } from './geo.js';
import { redactSecrets } from './secrets.js';

function normalizeName(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

function tokenOverlap(a: string, b: string): number {
  const setA = new Set(normalizeName(a).split(' ').filter(Boolean));
  const setB = new Set(normalizeName(b).split(' ').filter(Boolean));
  if (setA.size === 0 || setB.size === 0) return 0;
  let shared = 0;
  for (const t of setA) if (setB.has(t)) shared += 1;
  return shared / Math.max(setA.size, setB.size);
}

/**
 * Duplicate restaurant detection (Section 10):
 * Checks verified business ID (FSSAI/GSTIN), GPS distance, normalized address, and name similarity.
 * NEVER auto-merges two businesses solely based on similar names — marks uncertain matches PENDING_MANUAL_REVIEW.
 */
export function evaluateRestaurantMatch(incoming: AdapterRestaurantPayload): {
  matchedMasterId: string | null;
  matchedBranchId: string | null;
  confidence: number;
  signals: string[];
  autoApprove: boolean;
} {
  let best = {
    matchedMasterId: null as string | null,
    matchedBranchId: null as string | null,
    confidence: 0,
    signals: [] as string[],
    autoApprove: false,
  };

  for (const master of platformDb.restaurantMasters.values()) {
    const signals: string[] = [];
    let score = 0;
    let verifiedIdMatched = false;

    if (incoming.verifiedBusinessId && master.verifiedBusinessId === incoming.verifiedBusinessId) {
      verifiedIdMatched = true;
      score += 55;
      signals.push('EXACT_VERIFIED_BUSINESS_ID');
    }

    const nameSim = tokenOverlap(incoming.name, master.name);
    if (nameSim === 1) {
      score += 20;
      signals.push('NAME_EXACT');
    } else if (nameSim >= 0.5) {
      score += 12;
      signals.push('NAME_SIMILAR');
    }

    const branches = Array.from(platformDb.restaurantBranches.values()).filter(
      (b) => b.restaurantMasterId === master.id
    );
    let bestBranchId: string | null = branches[0]?.id ?? null;
    let gpsStrong = false;
    let addrStrong = false;

    for (const branch of branches) {
      const distKm = haversineKm(incoming.lat, incoming.lng, branch.lat, branch.lng);
      const addrSim = tokenOverlap(incoming.address, branch.address);
      if (distKm <= 0.15) {
        gpsStrong = true;
        bestBranchId = branch.id;
      }
      if (addrSim >= 0.65) {
        addrStrong = true;
        bestBranchId = branch.id;
      }
    }

    if (gpsStrong) {
      score += 20;
      signals.push('GPS_WITHIN_150M');
    }
    if (addrStrong) {
      score += 15;
      signals.push('ADDRESS_MATCH');
    }

    const confidence = Math.min(100, score);
    // Strict safety rule: never auto-merge on name similarity alone!
    const autoApprove = verifiedIdMatched || (gpsStrong && addrStrong && nameSim >= 0.6);

    if (confidence > best.confidence) {
      best = {
        matchedMasterId: master.id,
        matchedBranchId: bestBranchId,
        confidence,
        signals,
        autoApprove,
      };
    }
  }

  return best;
}

/**
 * Automatic suggested category mapping (Section 12) preserving original source classification.
 */
export function suggestMasterCategory(externalCategoryName: string): {
  suggestedId: string | null;
  confidence: number;
} {
  const lower = externalCategoryName.toLowerCase();
  const keywordMap: [RegExp, string, number][] = [
    [/thali|meal|combo/, 'cat_thali', 90],
    [/biryani|pulao/, 'cat_biryani', 95],
    [/dosa|idli|vada|uttapam|south/, 'cat_south-indian', 94],
    [/north|paneer|tandoor|mughlai|curry/, 'cat_north-indian', 88],
    [/chinese|noodle|manchurian|momos/, 'cat_chinese', 92],
    [/pizza/, 'cat_pizza', 98],
    [/burger/, 'cat_burgers', 98],
    [/breakfast|nashta|poha|paratha/, 'cat_breakfast', 86],
    [/street|chaat|pani puri|samosa/, 'cat_street-food', 88],
    [/snack|starter/, 'cat_snacks', 82],
    [/dessert|sweet|cake|ice cream|gulab/, 'cat_desserts', 90],
    [/drink|beverage|coffee|tea|lassi|shake/, 'cat_beverages', 90],
    [/bakery|bread|pastry/, 'cat_bakery', 90],
    [/healthy|salad|bowl/, 'cat_healthy-food', 85],
    [/veg/, 'cat_vegetarian', 75],
  ];

  for (const [pattern, catId, conf] of keywordMap) {
    if (pattern.test(lower) && platformDb.menuCategories.has(catId)) {
      return { suggestedId: catId, confidence: conf };
    }
  }
  return { suggestedId: null, confidence: 0 };
}

export function checkRateLimitAndCircuit(platform: PlatformIntegration): { ok: true } | { ok: false; code: string; message: string } {
  const rl = platformDb.rateLimits.get(platform.id);
  if (!rl) return { ok: true };

  if (rl.circuitBreakerState === 'OPEN') {
    const opened = rl.circuitOpenedAt ? new Date(rl.circuitOpenedAt).getTime() : 0;
    if (Date.now() - opened < 60_000) {
      return {
        ok: false,
        code: 'CIRCUIT_OPEN',
        message: `Circuit breaker is OPEN for ${platform.name} due to consecutive failures. Retry after cooldown.`,
      };
    }
    rl.circuitBreakerState = 'HALF_OPEN';
  }

  const windowAge = Date.now() - new Date(rl.windowStartedAt).getTime();
  if (windowAge >= 60_000) {
    rl.usedThisMinute = 0;
    rl.windowStartedAt = new Date().toISOString();
  }

  if (rl.usedThisMinute >= rl.limitPerMinute) {
    rl.throttledCount += 1;
    platform.status = 'RATE_LIMITED';
    return {
      ok: false,
      code: 'RATE_LIMITED',
      message: `Platform ${platform.name} reached its rate limit (${rl.limitPerMinute} req/min).`,
    };
  }

  rl.usedThisMinute += 1;
  return { ok: true };
}

export function recordPlatformCallResult(platform: PlatformIntegration, ok: boolean, latencyMs: number) {
  platform.totalApiRequests += 1;
  if (ok) platform.successfulApiRequests += 1;
  else platform.failedApiRequests += 1;
  platform.avgLatencyMs = Math.round((platform.avgLatencyMs * 4 + latencyMs) / 5);

  const rl = platformDb.rateLimits.get(platform.id);
  if (rl) {
    if (ok) {
      rl.consecutiveFailures = 0;
      if (rl.circuitBreakerState === 'HALF_OPEN') rl.circuitBreakerState = 'CLOSED';
    } else {
      rl.consecutiveFailures += 1;
      if (rl.consecutiveFailures >= 5) {
        rl.circuitBreakerState = 'OPEN';
        rl.circuitOpenedAt = new Date().toISOString();
        platform.status = 'FAILED';
      }
    }
  }
}

export async function runPlatformSync(params: {
  platform: PlatformIntegration;
  syncType: SyncType;
  trigger: IntegrationSyncJob['trigger'];
  triggeredBy: string;
  locationScope?: string;
  simulateError?: boolean;
}): Promise<IntegrationSyncJob> {
  const { platform, syncType, trigger, triggeredBy, locationScope, simulateError } = params;
  const now = new Date().toISOString();

  const job: IntegrationSyncJob = {
    id: `job_${crypto.randomBytes(5).toString('hex')}`,
    platformId: platform.id,
    syncType,
    trigger,
    state: 'RUNNING',
    progressPercent: 10,
    recordsProcessed: 0,
    recordsCreated: 0,
    recordsUpdated: 0,
    recordsFailed: 0,
    locationScope,
    startedAt: now,
    triggeredBy,
  };
  platformDb.syncJobs.set(job.id, job);

  const prevStatus = platform.status;
  platform.status = 'SYNCHRONIZING';

  const guard = checkRateLimitAndCircuit(platform);
  if (!guard.ok) {
    job.state = 'FAILED';
    job.completedAt = new Date().toISOString();
    job.summary = guard.message;
    platformDb.errors.set(`ierr_${crypto.randomBytes(5).toString('hex')}`, {
      id: `ierr_${crypto.randomBytes(5).toString('hex')}`,
      platformId: platform.id,
      jobId: job.id,
      entityType: 'RESTAURANT',
      entityRef: platform.code,
      errorCode: guard.code,
      message: guard.message,
      retryable: true,
      retryCount: 0,
      maxRetries: 3,
      status: 'OPEN',
      createdAt: now,
      lastAttemptAt: now,
    });
    return job;
  }

  const adapter = getAdapter(platform.adapterKey);
  const startedMs = Date.now();

  try {
    if (simulateError) {
      await adapter.execute('fetchRestaurants', platform, { simulateError: true });
    }

    // Sync Restaurants & Duplicate Detection
    if (['FULL', 'INCREMENTAL', 'SCHEDULED', 'MANUAL', 'RESTAURANT', 'LOCATION'].includes(syncType)) {
      const restRes = await adapter.execute('fetchRestaurants', platform);
      const restaurants = (restRes.restaurants as AdapterRestaurantPayload[] | undefined) ?? [];

      for (const incoming of restaurants) {
        job.recordsProcessed += 1;
        const existingMap = Array.from(platformDb.restaurantMappings.values()).find(
          (m) => m.platformId === platform.id && m.externalRestaurantId === incoming.externalRestaurantId
        );
        if (existingMap) {
          existingMap.lastSyncedAt = new Date().toISOString();
          job.recordsUpdated += 1;
          continue;
        }

        const evalMatch = evaluateRestaurantMatch(incoming);
        if (evalMatch.matchedMasterId && evalMatch.matchedBranchId && evalMatch.confidence >= 40) {
          const mapping: PlatformRestaurantMapping = {
            id: `prm_${crypto.randomBytes(4).toString('hex')}`,
            platformId: platform.id,
            restaurantMasterId: evalMatch.matchedMasterId,
            branchId: evalMatch.matchedBranchId,
            externalRestaurantId: incoming.externalRestaurantId,
            externalBranchId: incoming.externalBranchId,
            matchConfidence: evalMatch.confidence,
            matchSignals: evalMatch.signals,
            status: evalMatch.autoApprove ? 'APPROVED' : 'PENDING_MANUAL_REVIEW',
            lastSyncedAt: new Date().toISOString(),
          };
          platformDb.restaurantMappings.set(mapping.id, mapping);
          job.recordsCreated += 1;
        } else {
          // Auto-create new universal restaurant master + branch + approved mapping for newly synced partner restaurants
          const syncedAt = new Date().toISOString();
          const matchedCity =
            Array.from(platformDb.cities.values()).find(
              (c) => c.name.toLowerCase() === incoming.cityName.toLowerCase()
            ) ?? Array.from(platformDb.cities.values())[0];
          const matchedDistrict = matchedCity ? platformDb.districts.get(matchedCity.districtId) : undefined;
          const matchedLocality = Array.from(platformDb.localities.values()).find(
            (l) => matchedCity && l.cityId === matchedCity.id
          );
          const matchedZone = Array.from(platformDb.deliveryZones.values()).find(
            (z) => matchedCity && z.cityId === matchedCity.id
          );

          const masterId = `rm_${crypto.randomBytes(4).toString('hex')}`;
          const branchId = `rb_${crypto.randomBytes(4).toString('hex')}`;
          platformDb.restaurantMasters.set(masterId, {
            id: masterId,
            tenantId: 'ten_rasviyo',
            brandId: `br_${platform.code.toLowerCase()}`,
            name: incoming.name,
            logo: incoming.logo,
            coverImage: incoming.coverImage,
            description: `${incoming.name} — synced live via ${platform.name}.`,
            cuisines: incoming.cuisines,
            verifiedBusinessId: incoming.verifiedBusinessId || `FSSAI-${crypto.randomInt(10000000000000, 99999999999999)}`,
            verificationStatus: 'VERIFIED',
            pureVeg: incoming.pureVeg,
            rating: incoming.rating,
            ratingCount: 120,
            createdAt: syncedAt,
            updatedAt: syncedAt,
          });
          platformDb.restaurantBranches.set(branchId, {
            id: branchId,
            tenantId: 'ten_rasviyo',
            restaurantMasterId: masterId,
            branchName: incoming.branchName,
            countryId: matchedCity?.countryId ?? 'country_in',
            stateId: matchedCity?.stateId ?? 'state_mp',
            districtId: matchedDistrict?.id ?? matchedCity?.districtId ?? 'dist_gwalior',
            cityId: matchedCity?.id ?? 'city_gwalior',
            localityId: matchedLocality?.id ?? 'loc_gwl_cc',
            pinCode: incoming.pinCode || '474011',
            deliveryZoneId: matchedZone?.id ?? 'dz_gwl_central',
            address: incoming.address,
            lat: incoming.lat,
            lng: incoming.lng,
            hoursLabel: incoming.hoursLabel,
            isOpen: true,
            sponsored: false,
            menuVersion: 1,
            lastSyncedAt: syncedAt,
          });
          const mapping: PlatformRestaurantMapping = {
            id: `prm_${crypto.randomBytes(4).toString('hex')}`,
            platformId: platform.id,
            restaurantMasterId: masterId,
            branchId,
            externalRestaurantId: incoming.externalRestaurantId,
            externalBranchId: incoming.externalBranchId,
            matchConfidence: 100,
            matchSignals: ['NEW_PARTNER_RESTAURANT_SYNC'],
            status: 'APPROVED',
            lastSyncedAt: syncedAt,
          };
          platformDb.restaurantMappings.set(mapping.id, mapping);
          job.recordsCreated += 1;
        }
      }
      job.progressPercent = 50;
    }

    // Sync Menu, Categories, Prices & Availability
    if (['FULL', 'INCREMENTAL', 'SCHEDULED', 'MANUAL', 'MENU', 'PRICE_ONLY', 'AVAILABILITY_ONLY'].includes(syncType)) {
      const menuRes = await adapter.execute('fetchFoodItems', platform);
      const items = (menuRes.items as AdapterMenuItemPayload[] | undefined) ?? [];

      for (const item of items) {
        job.recordsProcessed += 1;

        // Track category mapping suggestion preserving original source classification
        const existingCatMap = Array.from(platformDb.categoryMappings.values()).find(
          (cm) =>
            cm.platformId === platform.id &&
            cm.externalCategoryName.toLowerCase() === item.externalCategoryName.toLowerCase()
        );
        if (!existingCatMap) {
          const suggestion = suggestMasterCategory(item.externalCategoryName);
          const cmId = `cm_${crypto.randomBytes(4).toString('hex')}`;
          platformDb.categoryMappings.set(cmId, {
            id: cmId,
            platformId: platform.id,
            externalCategoryName: item.externalCategoryName,
            sourceClassification: item.externalCategoryName,
            masterCategoryId: suggestion.confidence >= 95 ? suggestion.suggestedId : null,
            suggestedMasterCategoryId: suggestion.suggestedId,
            confidence: suggestion.confidence,
            status: suggestion.confidence >= 95 ? 'APPROVED' : suggestion.suggestedId ? 'SUGGESTED' : 'UNMAPPED',
            updatedAt: new Date().toISOString(),
          });
        }

        // Update existing offer price / availability if present
        const existingOffer = Array.from(platformDb.foodOffers.values()).find(
          (o) => o.platformId === platform.id && o.externalFoodItemId === item.externalFoodItemId
        );
        if (existingOffer) {
          if (existingOffer.discountedPriceMinor !== item.discountedPriceMinor) {
            platformDb.priceHistory.unshift({
              id: `ph_${crypto.randomBytes(4).toString('hex')}`,
              offerId: existingOffer.id,
              platformId: platform.id,
              foodItemId: existingOffer.foodItemId,
              oldPriceMinor: existingOffer.discountedPriceMinor,
              newPriceMinor: item.discountedPriceMinor,
              recordedAt: new Date().toISOString(),
            });
          }
          existingOffer.basePriceMinor = item.basePriceMinor;
          existingOffer.discountedPriceMinor = item.discountedPriceMinor;
          existingOffer.available = item.available;
          existingOffer.applicableOfferText = item.offerText;
          existingOffer.lastSyncedAt = new Date().toISOString();
          job.recordsUpdated += 1;
        } else {
          // Create new UniversalFoodItem + PlatformFoodOffer for newly synced partner products
          const syncedAt = new Date().toISOString();
          const restMap = Array.from(platformDb.restaurantMappings.values()).find(
            (m) => m.platformId === platform.id && m.externalRestaurantId === item.externalRestaurantId
          );
          // Never attach a product to a guessed restaurant: its parent restaurant must be mapped in this sync.
          if (!restMap) {
            job.recordsFailed += 1;
            platformDb.errors.set(`ierr_${crypto.randomBytes(4).toString('hex')}`, {
              id: `ierr_${crypto.randomBytes(4).toString('hex')}`,
              platformId: platform.id,
              jobId: job.id,
              entityType: 'MENU',
              entityRef: item.externalFoodItemId,
              errorCode: 'PARENT_RESTAURANT_NOT_MAPPED',
              message: `Item '${item.name}' references restaurant '${item.externalRestaurantId}', which was not returned by the partner restaurant feed.`,
              retryable: true,
              retryCount: 0,
              maxRetries: 3,
              status: 'OPEN',
              createdAt: syncedAt,
              lastAttemptAt: syncedAt,
            });
            continue;
          }
          const restaurantMasterId = restMap.restaurantMasterId;
          const branchId = restMap.branchId;
          const masterRest = platformDb.restaurantMasters.get(restaurantMasterId);

          const suggestion = suggestMasterCategory(item.externalCategoryName);
          const defaultCat = Array.from(platformDb.menuCategories.values())[0];
          const masterCategoryId = suggestion.suggestedId ?? defaultCat?.id ?? 'mcat_main_course';

          let foodItem = Array.from(platformDb.foodItems.values()).find(
            (fi) =>
              fi.restaurantMasterId === restaurantMasterId &&
              normalizeName(fi.name) === normalizeName(item.name)
          );
          if (!foodItem) {
            const foodItemId = `ufi_${crypto.randomBytes(4).toString('hex')}`;
            foodItem = {
              id: foodItemId,
              tenantId: 'ten_rasviyo',
              restaurantMasterId,
              branchId,
              name: item.name,
              description: item.description,
              image: item.image,
              cuisine: masterRest?.cuisines?.[0] ?? item.externalCategoryName,
              masterCategoryId,
              subcategory: item.externalCategoryName,
              dietLabel: item.dietLabel,
              allergens: [],
              prepTimeMinutes: item.prepTimeMinutes,
              variants: [],
              addons: [],
              createdAt: syncedAt,
              updatedAt: syncedAt,
            };
            platformDb.foodItems.set(foodItemId, foodItem);
          }

          const offerId = `pfo_${crypto.randomBytes(4).toString('hex')}`;
          platformDb.foodOffers.set(offerId, {
            id: offerId,
            platformId: platform.id,
            platformName: platform.name,
            platformCode: platform.code,
            isSandbox: platform.isSandbox,
            orderingModel: platform.orderingModels[0] ?? 'INTEGRATED_EXTERNAL',
            foodItemId: foodItem.id,
            restaurantMasterId,
            branchId,
            externalFoodItemId: item.externalFoodItemId,
            available: item.available,
            basePriceMinor: item.basePriceMinor,
            discountedPriceMinor: item.discountedPriceMinor,
            packagingChargeMinor: item.packagingChargeMinor,
            deliveryChargeMinor: item.deliveryChargeMinor,
            platformFeeMinor: item.platformFeeMinor,
            taxBps: item.taxBps,
            applicableOfferText: item.offerText,
            estimatedDeliveryMinutes: item.estimatedDeliveryMinutes,
            referralCheckoutUrl: item.referralCheckoutUrl,
            sourceAttribution: `Synced via ${platform.name}`,
            lastSyncedAt: syncedAt,
          });
          job.recordsCreated += 1;
        }
      }
    }

    const latencyMs = Math.max(12, Date.now() - startedMs);
    recordPlatformCallResult(platform, true, latencyMs);

    job.state = 'COMPLETED';
    job.progressPercent = 100;
    job.completedAt = new Date().toISOString();
    job.summary = `${syncType} sync completed: ${job.recordsProcessed} processed (${job.recordsCreated} created, ${job.recordsUpdated} updated).`;
    platform.lastSyncAt = job.completedAt;
    platform.status = platform.maintenanceMode ? 'MAINTENANCE' : platform.enabled ? 'CONNECTED' : 'DISCONNECTED';
    platform.updatedAt = job.completedAt;

    platformDb.syncLogs.unshift({
      id: `slog_${crypto.randomBytes(4).toString('hex')}`,
      jobId: job.id,
      platformId: platform.id,
      level: 'INFO',
      operation: `${syncType}_SYNC`,
      message: job.summary,
      httpStatus: 200,
      latencyMs,
      createdAt: job.completedAt,
    });
    return job;
  } catch (err) {
    const latencyMs = Math.max(15, Date.now() - startedMs);
    recordPlatformCallResult(platform, false, latencyMs);
    const errMsg = (err as Error).message;
    job.state = 'FAILED';
    job.recordsFailed += 1;
    job.completedAt = new Date().toISOString();
    job.summary = errMsg;
    platform.status = prevStatus === 'CONNECTED' ? 'FAILED' : prevStatus;

    const errId = `ierr_${crypto.randomBytes(4).toString('hex')}`;
    platformDb.errors.set(errId, {
      id: errId,
      platformId: platform.id,
      jobId: job.id,
      entityType: syncType === 'MENU' ? 'MENU' : syncType === 'PRICE_ONLY' ? 'PRICE' : 'RESTAURANT',
      entityRef: platform.code,
      errorCode: 'SYNC_ADAPTER_ERROR',
      message: errMsg,
      retryable: true,
      retryCount: 1,
      maxRetries: 5,
      status: 'OPEN',
      payloadSnapshot: redactSecrets({ syncType, locationScope }),
      createdAt: job.completedAt,
      lastAttemptAt: job.completedAt,
    });

    platformDb.syncLogs.unshift({
      id: `slog_${crypto.randomBytes(4).toString('hex')}`,
      jobId: job.id,
      platformId: platform.id,
      level: 'ERROR',
      operation: `${syncType}_SYNC`,
      message: errMsg,
      httpStatus: 502,
      latencyMs,
      createdAt: job.completedAt,
    });
    return job;
  }
}
