import { platformDb } from '../store/platformDb.js';
import type { City, Country, District, Locality, PlatformIntegration, RestaurantBranch, StateRegion } from '../types/platform.js';

export function haversineKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
}

export interface ResolvedLocation {
  serviceable: boolean;
  reason: string | null;
  country: Country | null;
  state: StateRegion | null;
  district: District | null;
  city: City | null;
  locality: Locality | null;
  pinCode: string | null;
  deliveryZoneId: string | null;
  eligiblePlatforms: PlatformIntegration[];
  serviceableBranchIds: string[];
}

/**
 * Checks whether a given platform is actively enabled and covers the target location.
 * Country selection alone is NEVER sufficient for delivery serviceability.
 */
export function isPlatformServingLocation(
  platform: PlatformIntegration,
  params: { cityId?: string | null; pinCode?: string | null; deliveryZoneId?: string | null }
): boolean {
  if (!platform.enabled || platform.maintenanceMode) return false;
  if (platform.status === 'DISCONNECTED' || platform.status === 'FAILED' || platform.status === 'AUTH_EXPIRED') {
    return false;
  }
  const mapping = Array.from(platformDb.locationMappings.values()).find((m) => m.platformId === platform.id);
  if (!mapping) return false;
  if (params.pinCode && mapping.pinCodes.length > 0 && mapping.pinCodes.includes(params.pinCode)) return true;
  if (params.deliveryZoneId && mapping.deliveryZoneIds.includes(params.deliveryZoneId)) return true;
  if (params.cityId && mapping.cityIds.includes(params.cityId)) return true;
  return false;
}

/**
 * Resolves customer location from PIN code, cityId/localityId, or GPS coordinates
 * and enforces full geographical hierarchy activation + eligible platform & open branch check.
 */
export function resolveCustomerLocation(input: {
  pinCode?: string;
  cityId?: string;
  localityId?: string;
  countryId?: string;
  lat?: number;
  lng?: number;
}): ResolvedLocation {
  let locality: Locality | null = null;
  let city: City | null = null;

  if (input.localityId) {
    locality = platformDb.localities.get(input.localityId) ?? null;
    if (locality) city = platformDb.cities.get(locality.cityId) ?? null;
  } else if (input.pinCode) {
    const cleanPin = input.pinCode.trim();
    const postal = Array.from(platformDb.postalCodes.values()).find((p) => p.code === cleanPin);
    if (postal) {
      locality = platformDb.localities.get(postal.localityId) ?? null;
      city = platformDb.cities.get(postal.cityId) ?? null;
    }
  } else if (input.cityId) {
    city = platformDb.cities.get(input.cityId) ?? null;
    if (city) {
      locality = Array.from(platformDb.localities.values()).find((l) => l.cityId === city!.id && l.active) ?? null;
    }
  } else if (typeof input.lat === 'number' && typeof input.lng === 'number') {
    let bestDist = Infinity;
    for (const loc of platformDb.localities.values()) {
      const dist = haversineKm(input.lat, input.lng, loc.lat, loc.lng);
      if (dist < bestDist && dist <= Math.max(loc.serviceableRadiusKm, 15)) {
        bestDist = dist;
        locality = loc;
        city = platformDb.cities.get(loc.cityId) ?? null;
      }
    }
  }

  // Country alone is explicitly NOT sufficient for delivery serviceability
  if (!city) {
    const country = input.countryId ? platformDb.countries.get(input.countryId) ?? null : null;
    return {
      serviceable: false,
      reason: country
        ? `Select a specific city, locality, or PIN code in ${country.name}. Country selection alone is not sufficient for delivery.`
        : 'Location not found in our active delivery network. Select a serviceable city or PIN code.',
      country,
      state: null,
      district: null,
      city: null,
      locality: null,
      pinCode: input.pinCode ?? null,
      deliveryZoneId: null,
      eligiblePlatforms: [],
      serviceableBranchIds: [],
    };
  }

  const country = platformDb.countries.get(city.countryId) ?? null;
  const state = platformDb.states.get(city.stateId) ?? null;
  const district = platformDb.districts.get(city.districtId) ?? null;
  const zone = locality ? platformDb.deliveryZones.get(locality.deliveryZoneId) ?? null : null;

  // Enforce activation at every geographical level
  if (!country?.active) {
    return {
      serviceable: false,
      reason: `Marketplace services are currently inactive in ${country?.name ?? 'this country'}.`,
      country,
      state,
      district,
      city,
      locality,
      pinCode: locality?.pinCode ?? input.pinCode ?? null,
      deliveryZoneId: locality?.deliveryZoneId ?? null,
      eligiblePlatforms: [],
      serviceableBranchIds: [],
    };
  }
  if (!state?.active) {
    return {
      serviceable: false,
      reason: `Marketplace services are not active in ${state?.name ?? 'this state'}.`,
      country,
      state,
      district,
      city,
      locality,
      pinCode: locality?.pinCode ?? input.pinCode ?? null,
      deliveryZoneId: locality?.deliveryZoneId ?? null,
      eligiblePlatforms: [],
      serviceableBranchIds: [],
    };
  }
  if (!district?.active || !city.active) {
    return {
      serviceable: false,
      reason: `Service is currently paused in ${city.name}.`,
      country,
      state,
      district,
      city,
      locality,
      pinCode: locality?.pinCode ?? input.pinCode ?? null,
      deliveryZoneId: locality?.deliveryZoneId ?? null,
      eligiblePlatforms: [],
      serviceableBranchIds: [],
    };
  }
  if (locality && (!locality.active || !locality.deliveryAvailable || (zone && !zone.active))) {
    return {
      serviceable: false,
      reason: `Delivery is currently unavailable in ${locality.name} (${locality.pinCode}).`,
      country,
      state,
      district,
      city,
      locality,
      pinCode: locality.pinCode,
      deliveryZoneId: locality.deliveryZoneId,
      eligiblePlatforms: [],
      serviceableBranchIds: [],
    };
  }

  const pinCode = locality?.pinCode ?? input.pinCode ?? null;
  const deliveryZoneId = locality?.deliveryZoneId ?? null;

  const eligiblePlatforms = Array.from(platformDb.platforms.values()).filter((p) =>
    isPlatformServingLocation(p, { cityId: city!.id, pinCode, deliveryZoneId })
  );

  // Find branches in this city/zone that have at least one eligible platform offer
  const eligiblePlatformIds = new Set(eligiblePlatforms.map((p) => p.id));
  const branchesInCity: RestaurantBranch[] = Array.from(platformDb.restaurantBranches.values()).filter(
    (b) => b.cityId === city!.id && b.isOpen
  );

  const serviceableBranches = branchesInCity.filter((branch) =>
    Array.from(platformDb.foodOffers.values()).some(
      (offer) => offer.branchId === branch.id && offer.available && eligiblePlatformIds.has(offer.platformId)
    )
  );

  if (eligiblePlatforms.length === 0 || serviceableBranches.length === 0) {
    return {
      serviceable: false,
      reason: `No enabled platforms or open restaurants currently serve ${locality?.name ?? city.name}${pinCode ? ` (${pinCode})` : ''}.`,
      country,
      state,
      district,
      city,
      locality,
      pinCode,
      deliveryZoneId,
      eligiblePlatforms,
      serviceableBranchIds: [],
    };
  }

  return {
    serviceable: true,
    reason: null,
    country,
    state,
    district,
    city,
    locality,
    pinCode,
    deliveryZoneId,
    eligiblePlatforms,
    serviceableBranchIds: serviceableBranches.map((b) => b.id),
  };
}
