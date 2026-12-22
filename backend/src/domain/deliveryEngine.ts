import crypto from 'node:crypto';
import type { Response } from 'express';
import { db } from '../store/db.js';
import { connectStore } from './rasviyoConnect.js';
import { applyNormalizedOrderUpdate, orderSyncStore } from './orderSyncEngine.js';
import { haversineKm } from './geo.js';
import {
  calculateRoute,
  checkGeofence,
  computeBearingDegrees,
  distanceToPolylineMeters,
  isValidCoord,
  pointInPolygon,
  type GeofenceCheckResult,
  type LatLng,
  type RouteResult,
} from './mapProviderEngine.js';

export type DeliveryLifecycleStatus =
  | 'UNASSIGNED'
  | 'ASSIGNING'
  | 'ASSIGNED'
  | 'ACCEPTED_BY_RIDER'
  | 'RIDER_EN_ROUTE_TO_PICKUP'
  | 'ARRIVED_AT_RESTAURANT'
  | 'WAITING_FOR_ORDER'
  | 'PICKUP_VERIFIED'
  | 'ORDER_PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'ARRIVED_AT_CUSTOMER'
  | 'DELIVERY_VERIFIED'
  | 'DELIVERED'
  | 'DELIVERY_FAILED'
  | 'RETURN_REQUIRED'
  | 'CANCELLED';

export type DeliveryFulfillmentMode =
  | 'RASVIYO_FLEET'
  | 'RESTAURANT_FLEET'
  | 'THIRD_PARTY_DELIVERY'
  | 'CUSTOMER_SELF_PICKUP'
  | 'SCHEDULED_DELIVERY';

export type NormalizedRealtimeEventType =
  | 'order.created'
  | 'order.confirmed'
  | 'restaurant.preparing'
  | 'restaurant.ready'
  | 'delivery.assigned'
  | 'delivery.accepted'
  | 'rider.location.updated'
  | 'rider.arrived.pickup'
  | 'delivery.picked_up'
  | 'delivery.route.updated'
  | 'delivery.eta.updated'
  | 'rider.arrived.dropoff'
  | 'delivery.completed'
  | 'delivery.failed'
  | 'delivery.cancelled';

export interface RestaurantLocationConfig {
  id: string;
  outletId: string;
  connectionId: string | null;
  tenantId: string;
  branchId: string | null;
  restaurantName: string;
  address: string;
  lat: number;
  lng: number;
  pickupLat: number;
  pickupLng: number;
  pickupEntranceDetails: string;
  pickupInstructions: string;
  coverageRadiusKm: number;
  coveragePolygon: LatLng[] | null;
  prepTimeMinutes: number;
  fulfillmentMode: DeliveryFulfillmentMode;
  verified: boolean;
  verifiedBy: string | null;
  verifiedAt: string | null;
  updatedAt: string;
}

export interface DeliveryZoneGeo {
  id: string;
  city: string;
  name: string;
  zoneType: 'RADIUS' | 'POLYGON' | 'CITY_BOUNDARY';
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  polygon: LatLng[] | null;
  active: boolean;
  baseFeeMinor: number;
  perKmFeeMinor: number;
  minFeeMinor: number;
  freeDeliveryThresholdMinor: number;
  surgeMultiplier: number;
  restrictions: { codAllowed: boolean; maxOrderDistanceKm: number; scheduledAllowed: boolean };
  updatedAt: string;
}

export interface DeliveryFeeRule {
  id: string;
  scopeType: 'GLOBAL' | 'ZONE' | 'RESTAURANT';
  scopeId: string;
  baseFeeMinor: number;
  perKmFeeMinor: number;
  minFeeMinor: number;
  freeDeliveryThresholdMinor: number;
  packagingFeeMinor: number;
  scheduledDeliverySurchargeMinor: number;
  promoDeliveryDiscountMinor: number;
  active: boolean;
  updatedAt: string;
}

export interface RiderExtendedProfile {
  riderId: string;
  userId: string;
  onboardingStatus: 'PENDING' | 'VERIFIED' | 'SUSPENDED';
  documentStatus: 'PENDING' | 'VERIFIED' | 'REJECTED';
  vehicleType: 'BIKE' | 'SCOOTER' | 'BICYCLE' | 'EV_SCOOTER';
  vehicleNumber: string;
  serviceZoneIds: string[];
  maxActiveOrders: number;
  batchingEnabled: boolean;
  eligibleForDelivery: boolean;
  completedDeliveries: number;
  totalEarningsMinor: number;
  rating: number;
  updatedAt: string;
}

export interface RiderGpsPoint {
  riderId: string;
  deliveryId: string | null;
  lat: number;
  lng: number;
  accuracyMeters: number;
  speedMps: number;
  bearingDeg: number;
  batteryPct?: number;
  networkQuality?: 'GOOD' | 'FAIR' | 'POOR' | 'OFFLINE';
  isStale: boolean;
  suspiciousJump?: boolean;
  recordedAt: string;
  receivedAt: string;
}

export interface DeliveryStatusHistoryEntry {
  id: string;
  eventId: string;
  deliveryId: string;
  orderId: string;
  sequence: number;
  fromStatus: DeliveryLifecycleStatus | null;
  toStatus: DeliveryLifecycleStatus;
  actorId: string;
  actorRole: string;
  note?: string;
  timestamp: string;
}

export interface DeliveryRecord {
  id: string;
  orderId: string;
  tenantId: string;
  outletId: string;
  customerId: string;
  fulfillmentMode: DeliveryFulfillmentMode;
  status: DeliveryLifecycleStatus;
  riderId: string | null;
  riderName: string | null;
  assignedAt: string | null;
  acceptanceExpiresAt: string | null;
  pickupLocation: LatLng;
  dropoffLocation: LatLng;
  activePhase: 'TO_PICKUP' | 'TO_DROPOFF' | 'COMPLETED';
  currentRoute: RouteResult | null;
  recalculationCount: number;
  remainingDistanceMeters: number;
  etaMinMinutes: number;
  etaMaxMinutes: number;
  prepTimeMinutes: number;
  delayReason: string | null;
  pickupGeofence: GeofenceCheckResult | null;
  dropoffGeofence: GeofenceCheckResult | null;
  pickupVerifiedAt: string | null;
  pickupVerificationMethod: 'PICKUP_CODE' | 'QR_CODE' | 'RESTAURANT_CONFIRMATION' | 'ORDER_ID' | 'ADMIN_FALLBACK' | null;
  deliveryVerifiedAt: string | null;
  deliveryVerificationMethod: 'CUSTOMER_OTP' | 'CUSTOMER_ACK' | 'POD_FALLBACK' | null;
  pickupQrToken: string;
  trackingActive: boolean;
  scheduledFor: string | null;
  externalTrackingUrl: string | null;
  version: number;
  sequence: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryExceptionRecord {
  id: string;
  deliveryId: string;
  orderId: string;
  exceptionType:
    | 'DELAYED_PREP'
    | 'DELAYED_DISPATCH'
    | 'RIDER_NO_RESPONSE'
    | 'GPS_ANOMALY'
    | 'VERIFICATION_FALLBACK'
    | 'CUSTOMER_UNREACHABLE'
    | 'DELIVERY_FAILED'
    | 'RETURN_REQUIRED';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  status: 'OPEN' | 'INVESTIGATING' | 'RESOLVED';
  description: string;
  resolutionNote: string | null;
  resolvedBy: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface LocationConsentRecord {
  id: string;
  userId: string;
  role: string;
  purpose: 'CUSTOMER_DELIVERY_LOCATION' | 'RIDER_FOREGROUND_GPS' | 'RIDER_BACKGROUND_GPS';
  precisionLevel: 'PRECISE' | 'APPROXIMATE' | 'DENIED';
  backgroundEnabled: boolean;
  granted: boolean;
  grantedAt: string;
  revokedAt: string | null;
}

export interface DynamicDeliveryQuote {
  quoteId: string;
  customerId: string;
  outletId: string;
  addressId: string | null;
  fulfillmentMode: DeliveryFulfillmentMode;
  serviceable: boolean;
  unserviceableReason: string | null;
  roadDistanceMeters: number;
  roadDistanceKm: number;
  travelDurationSec: number;
  prepMinutes: number;
  etaMinMinutes: number;
  etaMaxMinutes: number;
  foodSubtotalMinor: number;
  packagingFeeMinor: number;
  deliveryFeeMinor: number;
  scheduledSurchargeMinor: number;
  promoDeliveryDiscountMinor: number;
  taxMinor: number;
  discountMinor: number;
  totalMinor: number;
  providerUsed: string;
  zoneId: string | null;
  fingerprint: string;
  expiresAt: string;
  createdAt: string;
}

export interface NormalizedRealtimeEvent {
  eventId: string;
  type: NormalizedRealtimeEventType;
  tenantId: string;
  orderId: string;
  deliveryId: string | null;
  sequence: number;
  timestamp: string;
  payload: Record<string, unknown>;
}

export const TERMINAL_DELIVERY_STATES = new Set<DeliveryLifecycleStatus>([
  'DELIVERED',
  'DELIVERY_FAILED',
  'RETURN_REQUIRED',
  'CANCELLED',
]);

export const VALID_DELIVERY_TRANSITIONS: Record<DeliveryLifecycleStatus, DeliveryLifecycleStatus[]> = {
  UNASSIGNED: ['ASSIGNING', 'ASSIGNED', 'CANCELLED'],
  ASSIGNING: ['ASSIGNED', 'UNASSIGNED', 'CANCELLED'],
  ASSIGNED: ['ACCEPTED_BY_RIDER', 'RIDER_EN_ROUTE_TO_PICKUP', 'UNASSIGNED', 'ASSIGNING', 'CANCELLED'],
  ACCEPTED_BY_RIDER: ['RIDER_EN_ROUTE_TO_PICKUP', 'ARRIVED_AT_RESTAURANT', 'UNASSIGNED', 'CANCELLED'],
  RIDER_EN_ROUTE_TO_PICKUP: ['ARRIVED_AT_RESTAURANT', 'WAITING_FOR_ORDER', 'PICKUP_VERIFIED', 'UNASSIGNED', 'CANCELLED'],
  ARRIVED_AT_RESTAURANT: ['WAITING_FOR_ORDER', 'PICKUP_VERIFIED', 'ORDER_PICKED_UP', 'CANCELLED'],
  WAITING_FOR_ORDER: ['PICKUP_VERIFIED', 'ORDER_PICKED_UP', 'CANCELLED'],
  PICKUP_VERIFIED: ['ORDER_PICKED_UP', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  ORDER_PICKED_UP: ['OUT_FOR_DELIVERY', 'ARRIVED_AT_CUSTOMER', 'DELIVERY_FAILED', 'RETURN_REQUIRED'],
  OUT_FOR_DELIVERY: ['ARRIVED_AT_CUSTOMER', 'DELIVERY_VERIFIED', 'DELIVERED', 'DELIVERY_FAILED', 'RETURN_REQUIRED'],
  ARRIVED_AT_CUSTOMER: ['DELIVERY_VERIFIED', 'DELIVERED', 'DELIVERY_FAILED', 'RETURN_REQUIRED'],
  DELIVERY_VERIFIED: ['DELIVERED'],
  DELIVERED: [],
  DELIVERY_FAILED: ['RETURN_REQUIRED', 'ASSIGNING'],
  RETURN_REQUIRED: ['CANCELLED'],
  CANCELLED: [],
};

export const deliveryStore = {
  restaurantLocations: new Map<string, RestaurantLocationConfig>(),
  zonesGeo: new Map<string, DeliveryZoneGeo>(),
  feeRules: new Map<string, DeliveryFeeRule>(),
  quotes: new Map<string, DynamicDeliveryQuote>(),
  deliveries: new Map<string, DeliveryRecord>(),
  deliveryByOrderId: new Map<string, string>(),
  statusHistory: new Map<string, DeliveryStatusHistoryEntry[]>(),
  processedEventIds: new Set<string>(),
  riderProfiles: new Map<string, RiderExtendedProfile>(),
  riderCurrentLocations: new Map<string, RiderGpsPoint>(),
  riderLocationHistory: new Map<string, RiderGpsPoint[]>(),
  consents: new Map<string, LocationConsentRecord[]>(),
  exceptions: new Map<string, DeliveryExceptionRecord>(),
  realtimeEvents: new Map<string, NormalizedRealtimeEvent[]>(),
  sseClientsByOrder: new Map<string, Set<{ res: Response; userId: string; role: string }>>(),
  trackingTokens: new Map<
    string,
    { token: string; orderId: string; deliveryId: string; userId: string; role: string; expiresAt: string; revokedAt: string | null }
  >(),
  config: {
    rerouteDeviationThresholdMeters: 120,
    pickupGeofenceRadiusMeters: 80,
    dropoffGeofenceRadiusMeters: 100,
    staleLocationThresholdMs: 60_000,
    maxHistoryPerRider: 500,
    historyRetentionMs: 24 * 60 * 60 * 1000,
    riderAcceptanceTimeoutMs: 45_000,
    maxImpliedSpeedMps: 50, // ~180 km/h anti-spoof ceiling
    maxAcceptableAccuracyMeters: 150,
  },
};

function seedDeliveryEngineDefaults() {
  if (deliveryStore.zonesGeo.size > 0) return;
  const now = new Date().toISOString();

  // Seed geospatial zones matching existing Rasviyo cities & outlets (zero hardcoded external URLs)
  const defaultZones: DeliveryZoneGeo[] = [
    {
      id: 'zone_gwl_central',
      city: 'Gwalior',
      name: 'Gwalior Central & City Centre',
      zoneType: 'RADIUS',
      centerLat: 26.2124,
      centerLng: 78.1772,
      radiusKm: 12,
      polygon: [
        { lat: 26.28, lng: 78.10 },
        { lat: 26.28, lng: 78.26 },
        { lat: 26.15, lng: 78.26 },
        { lat: 26.15, lng: 78.10 },
      ],
      active: true,
      baseFeeMinor: 2500,
      perKmFeeMinor: 700,
      minFeeMinor: 2000,
      freeDeliveryThresholdMinor: 49900,
      surgeMultiplier: 1.0,
      restrictions: { codAllowed: true, maxOrderDistanceKm: 14, scheduledAllowed: true },
      updatedAt: now,
    },
    {
      id: 'zone_gwl_morar',
      city: 'Gwalior',
      name: 'Morar & Thatipur Corridor',
      zoneType: 'POLYGON',
      centerLat: 26.2245,
      centerLng: 78.2185,
      radiusKm: 10,
      polygon: [
        { lat: 26.265, lng: 78.185 },
        { lat: 26.265, lng: 78.265 },
        { lat: 26.185, lng: 78.265 },
        { lat: 26.185, lng: 78.185 },
      ],
      active: true,
      baseFeeMinor: 3000,
      perKmFeeMinor: 750,
      minFeeMinor: 2500,
      freeDeliveryThresholdMinor: 59900,
      surgeMultiplier: 1.0,
      restrictions: { codAllowed: true, maxOrderDistanceKm: 12, scheduledAllowed: true },
      updatedAt: now,
    },
  ];
  for (const z of defaultZones) deliveryStore.zonesGeo.set(z.id, z);

  // Global fee rule
  deliveryStore.feeRules.set('GLOBAL:default', {
    id: 'rule_global_default',
    scopeType: 'GLOBAL',
    scopeId: 'default',
    baseFeeMinor: 2500,
    perKmFeeMinor: 700,
    minFeeMinor: 2000,
    freeDeliveryThresholdMinor: 49900,
    packagingFeeMinor: 1500,
    scheduledDeliverySurchargeMinor: 1000,
    promoDeliveryDiscountMinor: 0,
    active: true,
    updatedAt: now,
  });

  // Hydrate rider profiles & initial locations from db.riders
  for (const r of db.riders.values()) {
    deliveryStore.riderProfiles.set(r.id, {
      riderId: r.id,
      userId: r.userId,
      onboardingStatus: 'VERIFIED',
      documentStatus: 'VERIFIED',
      vehicleType: 'SCOOTER',
      vehicleNumber: 'MP07-SV-4821',
      serviceZoneIds: ['zone_gwl_central', 'zone_gwl_morar'],
      maxActiveOrders: 1,
      batchingEnabled: false,
      eligibleForDelivery: true,
      completedDeliveries: 14,
      totalEarningsMinor: 184500,
      rating: 4.9,
      updatedAt: now,
    });
    if (r.lastLocation) {
      deliveryStore.riderCurrentLocations.set(r.id, {
        riderId: r.id,
        deliveryId: r.activeOrderId,
        lat: r.lastLocation.lat,
        lng: r.lastLocation.lng,
        accuracyMeters: 12,
        speedMps: 0,
        bearingDeg: 0,
        batteryPct: 88,
        networkQuality: 'GOOD',
        isStale: false,
        recordedAt: r.lastLocation.updatedAt,
        receivedAt: now,
      });
    }
  }
}

seedDeliveryEngineDefaults();

/** Resolves or auto-initializes a RestaurantLocationConfig for any local or connected restaurant. */
export function ensureRestaurantLocationConfig(outletId: string): RestaurantLocationConfig | null {
  seedDeliveryEngineDefaults();
  const existing = deliveryStore.restaurantLocations.get(outletId);
  if (existing) return existing;

  const outlet = db.outlets.get(outletId);
  const website = connectStore.websites.get(outletId);
  if (!outlet && !website) return null;

  const lat = outlet?.lat ?? 26.2124;
  const lng = outlet?.lng ?? 78.1772;
  const now = new Date().toISOString();
  const cfg: RestaurantLocationConfig = {
    id: `rloc_${outletId}`,
    outletId,
    connectionId: website?.id ?? null,
    tenantId: website?.tenantId ?? outletId,
    branchId: `br_${outletId}`,
    restaurantName: outlet?.name ?? website?.merchantName ?? outletId,
    address: outlet?.address ?? `${outlet?.city ?? 'Gwalior'}, India`,
    lat,
    lng,
    pickupLat: lat,
    pickupLng: lng,
    pickupEntranceDetails: 'Main delivery counter entrance',
    pickupInstructions: 'Show Rasviyo Order ID & verify pickup code with kitchen counter.',
    coverageRadiusKm: 10,
    coveragePolygon: null,
    prepTimeMinutes: outlet?.eta?.minMinutes ? Math.max(10, Math.min(40, outlet.eta.minMinutes - 10)) : 18,
    fulfillmentMode: 'RASVIYO_FLEET',
    verified: true,
    verifiedBy: 'system',
    verifiedAt: now,
    updatedAt: now,
  };
  deliveryStore.restaurantLocations.set(outletId, cfg);
  return cfg;
}

export function updateRestaurantLocationConfig(
  outletId: string,
  patch: Partial<Omit<RestaurantLocationConfig, 'id' | 'outletId'>>,
  actorId: string
): RestaurantLocationConfig | null {
  const cfg = ensureRestaurantLocationConfig(outletId);
  if (!cfg) return null;
  if (typeof patch.lat === 'number' && typeof patch.lng === 'number' && isValidCoord(patch.lat, patch.lng)) {
    cfg.lat = patch.lat;
    cfg.lng = patch.lng;
    const outlet = db.outlets.get(outletId);
    if (outlet) {
      outlet.lat = patch.lat;
      outlet.lng = patch.lng;
    }
  }
  if (typeof patch.pickupLat === 'number' && typeof patch.pickupLng === 'number' && isValidCoord(patch.pickupLat, patch.pickupLng)) {
    cfg.pickupLat = patch.pickupLat;
    cfg.pickupLng = patch.pickupLng;
  }
  if (typeof patch.address === 'string' && patch.address.trim()) cfg.address = patch.address.trim();
  if (typeof patch.pickupEntranceDetails === 'string') cfg.pickupEntranceDetails = patch.pickupEntranceDetails;
  if (typeof patch.pickupInstructions === 'string') cfg.pickupInstructions = patch.pickupInstructions;
  if (typeof patch.coverageRadiusKm === 'number') cfg.coverageRadiusKm = Math.max(1, Math.min(50, patch.coverageRadiusKm));
  if (patch.coveragePolygon !== undefined) cfg.coveragePolygon = patch.coveragePolygon;
  if (typeof patch.prepTimeMinutes === 'number') cfg.prepTimeMinutes = Math.max(5, Math.min(90, Math.round(patch.prepTimeMinutes)));
  if (patch.fulfillmentMode) cfg.fulfillmentMode = patch.fulfillmentMode;
  if (typeof patch.verified === 'boolean') {
    cfg.verified = patch.verified;
    cfg.verifiedBy = patch.verified ? actorId : null;
    cfg.verifiedAt = patch.verified ? new Date().toISOString() : null;
  }
  if (typeof patch.branchId === 'string') cfg.branchId = patch.branchId;
  cfg.updatedAt = new Date().toISOString();
  return cfg;
}

/** Checks whether a customer coordinate falls inside an active delivery zone (polygon or radius). */
export function findMatchingDeliveryZone(point: LatLng): DeliveryZoneGeo | null {
  seedDeliveryEngineDefaults();
  if (!isValidCoord(point.lat, point.lng)) return null;
  for (const zone of deliveryStore.zonesGeo.values()) {
    if (!zone.active) continue;
    if (zone.zoneType === 'POLYGON' && zone.polygon && zone.polygon.length >= 3) {
      if (pointInPolygon(point, zone.polygon)) return zone;
    } else {
      const distKm = haversineKm(point.lat, point.lng, zone.centerLat, zone.centerLng);
      if (distKm <= zone.radiusKm) return zone;
    }
  }
  return null;
}

/** Checks whether a customer point is inside a specific restaurant's coverage area (polygon or radius). */
export function isWithinRestaurantCoverage(point: LatLng, cfg: RestaurantLocationConfig): {
  inside: boolean;
  straightKm: number;
  reason: string | null;
} {
  const straightKm = haversineKm(point.lat, point.lng, cfg.pickupLat, cfg.pickupLng);
  if (cfg.coveragePolygon && cfg.coveragePolygon.length >= 3) {
    const inside = pointInPolygon(point, cfg.coveragePolygon);
    return {
      inside,
      straightKm,
      reason: inside ? null : 'Address is outside this restaurant delivery polygon.',
    };
  }
  const inside = straightKm <= cfg.coverageRadiusKm;
  return {
    inside,
    straightKm,
    reason: inside
      ? null
      : `Address is ${straightKm.toFixed(1)} km away (max delivery radius ${cfg.coverageRadiusKm} km).`,
  };
}

/** Computes concurrent-phase ETA (never double-counting prep time + rider approach to restaurant). */
export function computeConcurrentDeliveryEta(params: {
  remainingPrepMinutes: number;
  riderToRestaurantSec: number;
  restaurantToCustomerSec: number;
  pickupWaitMinutes?: number;
  dispatchDelayMinutes?: number;
  trafficFactor?: number;
  phase: 'TO_PICKUP' | 'TO_DROPOFF' | 'COMPLETED';
}): { etaMinMinutes: number; etaMaxMinutes: number; breakdown: Record<string, number> } {
  if (params.phase === 'COMPLETED') {
    return { etaMinMinutes: 0, etaMaxMinutes: 0, breakdown: { remaining: 0 } };
  }
  const traffic = params.trafficFactor ?? 1.1;
  if (params.phase === 'TO_DROPOFF') {
    const dropMinutes = Math.max(2, Math.ceil((params.restaurantToCustomerSec / 60) * Math.max(1, traffic / 1.1)));
    return {
      etaMinMinutes: Math.max(2, dropMinutes - 1),
      etaMaxMinutes: dropMinutes + 4,
      breakdown: { dropoffTravelMinutes: dropMinutes },
    };
  }
  const riderApproachMinutes = Math.ceil(params.riderToRestaurantSec / 60) + (params.dispatchDelayMinutes ?? 0);
  // Concurrent phase: kitchen prepares food while rider travels to restaurant
  const arrivalAtPickupMinutes = Math.max(params.remainingPrepMinutes, riderApproachMinutes);
  const pickupWait = params.pickupWaitMinutes ?? 2;
  const dropMinutes = Math.max(3, Math.ceil(params.restaurantToCustomerSec / 60));
  const total = arrivalAtPickupMinutes + pickupWait + dropMinutes;
  return {
    etaMinMinutes: Math.max(8, total - 3),
    etaMaxMinutes: total + 5,
    breakdown: {
      concurrentPrepAndApproachMinutes: arrivalAtPickupMinutes,
      pickupWaitMinutes: pickupWait,
      dropoffTravelMinutes: dropMinutes,
    },
  };
}

/** Location-based restaurant discovery evaluating coordinates, zones, road distance, ETA, prep & rider availability. */
export async function discoverServiceableRestaurants(params: {
  lat: number;
  lng: number;
  cuisine?: string;
  vegOnly?: boolean;
  includeUnserviceable?: boolean;
  hiddenOutletIds?: Set<string>;
}) {
  seedDeliveryEngineDefaults();
  if (!isValidCoord(params.lat, params.lng)) {
    throw new Error('Valid customer GPS coordinates are required.');
  }
  const customerPoint: LatLng = { lat: params.lat, lng: params.lng };
  const zone = findMatchingDeliveryZone(customerPoint);
  const onlineRidersCount = Array.from(db.riders.values()).filter((r) => r.online).length;

  const outlets = Array.from(db.outlets.values()).filter((o) => !params.hiddenOutletIds?.has(o.id));
  const results = [];

  for (const outlet of outlets) {
    if (params.cuisine && params.cuisine !== 'All' && !outlet.cuisines.some((c) => c.toLowerCase() === params.cuisine!.toLowerCase())) {
      continue;
    }
    if (params.vegOnly && !outlet.pureVeg) continue;

    const cfg = ensureRestaurantLocationConfig(outlet.id)!;
    const cov = isWithinRestaurantCoverage(customerPoint, cfg);
    const availableMenuCount = Array.from(db.menuItems.values()).filter((m) => m.outletId === outlet.id && m.available).length;
    const website = connectStore.websites.get(outlet.id);
    const orderingSupported = website ? website.orderingSupported && website.published : true;

    let roadDistanceMeters = Math.round(cov.straightKm * 1280);
    let travelDurationSec = Math.max(120, Math.round((roadDistanceMeters / 6.67) * 1.12));
    let providerUsed = 'distance_estimate';

    if (cov.inside && zone) {
      const route = await calculateRoute({ lat: cfg.pickupLat, lng: cfg.pickupLng }, customerPoint);
      roadDistanceMeters = route.distanceMeters;
      travelDurationSec = route.durationSec;
      providerUsed = route.providerUsed;
    }

    const eta = computeConcurrentDeliveryEta({
      remainingPrepMinutes: cfg.prepTimeMinutes,
      riderToRestaurantSec: onlineRidersCount > 0 ? 300 : 600,
      restaurantToCustomerSec: travelDurationSec,
      dispatchDelayMinutes: onlineRidersCount > 0 ? 2 : 6,
      phase: 'TO_PICKUP',
    });

    const reasons: string[] = [];
    if (!zone) reasons.push('Customer location is outside active city delivery zones.');
    if (!cov.inside && cov.reason) reasons.push(cov.reason);
    if (!outlet.isOpen) reasons.push('Restaurant is currently closed.');
    if (!orderingSupported) reasons.push('Connected restaurant does not currently support live ordering.');
    if (availableMenuCount === 0) reasons.push('No menu items currently available.');

    const serviceable = reasons.length === 0;
    if (!serviceable && !params.includeUnserviceable) continue;

    results.push({
      outletId: outlet.id,
      name: outlet.name,
      cuisines: outlet.cuisines,
      rating: outlet.rating,
      pureVeg: outlet.pureVeg,
      isOpen: outlet.isOpen,
      branchId: cfg.branchId,
      fulfillmentMode: cfg.fulfillmentMode,
      pickupLocation: { lat: cfg.pickupLat, lng: cfg.pickupLng, verified: cfg.verified },
      roadDistanceMeters,
      roadDistanceKm: Number((roadDistanceMeters / 1000).toFixed(2)),
      travelDurationSec,
      prepTimeMinutes: cfg.prepTimeMinutes,
      etaMinMinutes: eta.etaMinMinutes,
      etaMaxMinutes: eta.etaMaxMinutes,
      serviceable,
      checkoutEnabled: serviceable,
      unserviceableReason: reasons[0] ?? null,
      availableMenuCount,
      ridersAvailableNearby: onlineRidersCount,
      zoneId: zone?.id ?? null,
      providerUsed,
    });
  }

  results.sort((a, b) => Number(b.serviceable) - Number(a.serviceable) || a.roadDistanceMeters - b.roadDistanceMeters);
  return {
    customerLocation: customerPoint,
    zone,
    onlineRidersCount,
    totalCount: results.length,
    serviceableCount: results.filter((r) => r.serviceable).length,
    restaurants: results,
  };
}

/** Resolves effective delivery fee rule with precedence: RESTAURANT -> ZONE -> GLOBAL. */
export function resolveEffectiveFeeRule(outletId: string, zoneId: string | null): DeliveryFeeRule {
  seedDeliveryEngineDefaults();
  const restRule = deliveryStore.feeRules.get(`RESTAURANT:${outletId}`);
  if (restRule?.active) return restRule;
  if (zoneId) {
    const zoneRule = deliveryStore.feeRules.get(`ZONE:${zoneId}`);
    if (zoneRule?.active) return zoneRule;
    const zone = deliveryStore.zonesGeo.get(zoneId);
    if (zone) {
      return {
        id: `zone_rule_${zone.id}`,
        scopeType: 'ZONE',
        scopeId: zone.id,
        baseFeeMinor: zone.baseFeeMinor,
        perKmFeeMinor: zone.perKmFeeMinor,
        minFeeMinor: zone.minFeeMinor,
        freeDeliveryThresholdMinor: zone.freeDeliveryThresholdMinor,
        packagingFeeMinor: db.outlets.get(outletId)?.packagingFeeMinor ?? 1500,
        scheduledDeliverySurchargeMinor: 1000,
        promoDeliveryDiscountMinor: 0,
        active: true,
        updatedAt: zone.updatedAt,
      };
    }
  }
  return deliveryStore.feeRules.get('GLOBAL:default')!;
}

/** Road-distance deterministic delivery fee & quote calculator (integer minor units). */
export async function calculateDynamicDeliveryQuote(params: {
  customerId: string;
  outletId: string;
  addressId?: string | null;
  customerCoords?: LatLng;
  foodSubtotalMinor: number;
  discountMinor?: number;
  fulfillmentMode?: DeliveryFulfillmentMode;
  scheduledFor?: string | null;
  promoFreeDelivery?: boolean;
}): Promise<DynamicDeliveryQuote> {
  seedDeliveryEngineDefaults();
  const cfg = ensureRestaurantLocationConfig(params.outletId);
  if (!cfg) throw new Error(`Restaurant ${params.outletId} not found.`);

  const addr = params.addressId ? db.addresses.get(params.addressId) : null;
  const coords: LatLng | null = params.customerCoords
    ? params.customerCoords
    : addr
      ? { lat: addr.lat, lng: addr.lng }
      : null;

  const mode: DeliveryFulfillmentMode = params.fulfillmentMode ?? cfg.fulfillmentMode ?? 'RASVIYO_FLEET';
  const now = new Date().toISOString();

  if (mode === 'CUSTOMER_SELF_PICKUP') {
    const packagingFeeMinor = db.outlets.get(params.outletId)?.packagingFeeMinor ?? 1000;
    const discountMinor = Math.max(0, Math.round(params.discountMinor ?? 0));
    const taxable = Math.max(0, params.foodSubtotalMinor + packagingFeeMinor - discountMinor);
    const taxMinor = Math.round(taxable * 0.05);
    const totalMinor = params.foodSubtotalMinor + packagingFeeMinor + taxMinor - discountMinor;
    const quote: DynamicDeliveryQuote = {
      quoteId: `dq_${crypto.randomBytes(6).toString('hex')}`,
      customerId: params.customerId,
      outletId: params.outletId,
      addressId: params.addressId ?? null,
      fulfillmentMode: mode,
      serviceable: true,
      unserviceableReason: null,
      roadDistanceMeters: 0,
      roadDistanceKm: 0,
      travelDurationSec: 0,
      prepMinutes: cfg.prepTimeMinutes,
      etaMinMinutes: cfg.prepTimeMinutes,
      etaMaxMinutes: cfg.prepTimeMinutes + 5,
      foodSubtotalMinor: params.foodSubtotalMinor,
      packagingFeeMinor,
      deliveryFeeMinor: 0,
      scheduledSurchargeMinor: 0,
      promoDeliveryDiscountMinor: 0,
      taxMinor,
      discountMinor,
      totalMinor,
      providerUsed: 'self_pickup',
      zoneId: null,
      fingerprint: crypto.createHash('sha256').update(`${params.outletId}:${totalMinor}:pickup`).digest('hex'),
      expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
      createdAt: now,
    };
    deliveryStore.quotes.set(quote.quoteId, quote);
    return quote;
  }

  if (!coords || !isValidCoord(coords.lat, coords.lng)) {
    throw new Error('Valid delivery coordinates or addressId required for delivery quote.');
  }

  const zone = findMatchingDeliveryZone(coords);
  const cov = isWithinRestaurantCoverage(coords, cfg);
  const route = await calculateRoute({ lat: cfg.pickupLat, lng: cfg.pickupLng }, coords);
  const roadKm = route.distanceMeters / 1000;
  const maxDist = zone?.restrictions.maxOrderDistanceKm ?? cfg.coverageRadiusKm;
  const serviceable = Boolean(zone && cov.inside && roadKm <= maxDist + 3);
  const unserviceableReason = !zone
    ? 'Delivery location is outside active service zones.'
    : !cov.inside
      ? cov.reason
      : roadKm > maxDist + 3
        ? `Road distance (${roadKm.toFixed(1)} km) exceeds maximum delivery range.`
        : null;

  const rule = resolveEffectiveFeeRule(params.outletId, zone?.id ?? null);
  const packagingFeeMinor = db.outlets.get(params.outletId)?.packagingFeeMinor ?? rule.packagingFeeMinor;
  const rawDistanceFee = rule.baseFeeMinor + Math.round(roadKm * rule.perKmFeeMinor);
  const surge = zone?.surgeMultiplier ?? 1.0;
  let deliveryFeeMinor = Math.max(rule.minFeeMinor, Math.round(rawDistanceFee * surge));

  let promoDeliveryDiscountMinor = rule.promoDeliveryDiscountMinor;
  if (params.foodSubtotalMinor >= rule.freeDeliveryThresholdMinor || params.promoFreeDelivery) {
    promoDeliveryDiscountMinor = deliveryFeeMinor;
  }
  promoDeliveryDiscountMinor = Math.min(promoDeliveryDiscountMinor, deliveryFeeMinor);
  const netDeliveryFeeMinor = Math.max(0, deliveryFeeMinor - promoDeliveryDiscountMinor);
  const scheduledSurchargeMinor =
    mode === 'SCHEDULED_DELIVERY' || params.scheduledFor ? rule.scheduledDeliverySurchargeMinor : 0;

  const discountMinor = Math.max(0, Math.round(params.discountMinor ?? 0));
  const taxableMinor = Math.max(0, params.foodSubtotalMinor + packagingFeeMinor - discountMinor);
  const taxMinor = Math.round(taxableMinor * 0.05);
  const totalMinor =
    params.foodSubtotalMinor + packagingFeeMinor + netDeliveryFeeMinor + scheduledSurchargeMinor + taxMinor - discountMinor;

  const eta = computeConcurrentDeliveryEta({
    remainingPrepMinutes: cfg.prepTimeMinutes,
    riderToRestaurantSec: 300,
    restaurantToCustomerSec: route.durationSec,
    phase: 'TO_PICKUP',
  });

  const fingerprint = crypto
    .createHash('sha256')
    .update(
      JSON.stringify({
        outletId: params.outletId,
        roadDistanceMeters: route.distanceMeters,
        foodSubtotalMinor: params.foodSubtotalMinor,
        netDeliveryFeeMinor,
        totalMinor,
      })
    )
    .digest('hex');

  const quote: DynamicDeliveryQuote = {
    quoteId: `dq_${crypto.randomBytes(6).toString('hex')}`,
    customerId: params.customerId,
    outletId: params.outletId,
    addressId: params.addressId ?? null,
    fulfillmentMode: mode,
    serviceable,
    unserviceableReason,
    roadDistanceMeters: route.distanceMeters,
    roadDistanceKm: Number(roadKm.toFixed(2)),
    travelDurationSec: route.durationSec,
    prepMinutes: cfg.prepTimeMinutes,
    etaMinMinutes: eta.etaMinMinutes,
    etaMaxMinutes: eta.etaMaxMinutes,
    foodSubtotalMinor: params.foodSubtotalMinor,
    packagingFeeMinor,
    deliveryFeeMinor: netDeliveryFeeMinor,
    scheduledSurchargeMinor,
    promoDeliveryDiscountMinor,
    taxMinor,
    discountMinor,
    totalMinor,
    providerUsed: route.providerUsed,
    zoneId: zone?.id ?? null,
    fingerprint,
    expiresAt: new Date(Date.now() + 5 * 60_000).toISOString(),
    createdAt: now,
  };
  deliveryStore.quotes.set(quote.quoteId, quote);
  return quote;
}

/** Emits a normalized real-time event and fans out ONLY to authorized SSE subscribers for that order. */
export function emitNormalizedRealtimeEvent(params: {
  type: NormalizedRealtimeEventType;
  tenantId: string;
  orderId: string;
  deliveryId?: string | null;
  payload: Record<string, unknown>;
  eventId?: string;
}): NormalizedRealtimeEvent {
  const list = deliveryStore.realtimeEvents.get(params.orderId) ?? [];
  const sequence = list.length + 1;
  const event: NormalizedRealtimeEvent = {
    eventId: params.eventId ?? `evt_${crypto.randomBytes(6).toString('hex')}`,
    type: params.type,
    tenantId: params.tenantId,
    orderId: params.orderId,
    deliveryId: params.deliveryId ?? null,
    sequence,
    timestamp: new Date().toISOString(),
    payload: params.payload,
  };
  list.push(event);
  if (list.length > 200) list.shift();
  deliveryStore.realtimeEvents.set(params.orderId, list);

  // Fan out to per-order authorized SSE streams
  const clients = deliveryStore.sseClientsByOrder.get(params.orderId);
  if (clients && clients.size > 0) {
    const serialized = `id: ${event.eventId}\nevent: ${event.type}\ndata: ${JSON.stringify(event)}\n\n`;
    for (const client of clients) {
      // Never stream rider GPS to customer once delivery is completed/revoked
      if (event.type === 'rider.location.updated' && client.role === 'CUSTOMER') {
        const delId = deliveryStore.deliveryByOrderId.get(params.orderId);
        const del = delId ? deliveryStore.deliveries.get(delId) : null;
        if (!del || !del.trackingActive) continue;
      }
      try {
        client.res.write(serialized);
      } catch {
        clients.delete(client);
      }
    }
  }
  return event;
}

/** Creates or retrieves the DeliveryRecord for an order (atomic 1:1 per order). */
export async function ensureDeliveryForOrder(orderId: string): Promise<DeliveryRecord | null> {
  const existingId = deliveryStore.deliveryByOrderId.get(orderId);
  if (existingId) return deliveryStore.deliveries.get(existingId) ?? null;

  const order = db.orders.get(orderId);
  if (!order) return null;
  const cfg = ensureRestaurantLocationConfig(order.outletId);
  const pickup: LatLng = {
    lat: cfg?.pickupLat ?? db.outlets.get(order.outletId)?.lat ?? 26.2124,
    lng: cfg?.pickupLng ?? db.outlets.get(order.outletId)?.lng ?? 78.1772,
  };
  const dropoff: LatLng = {
    lat: order.addressSnapshot?.lat ?? 26.219,
    lng: order.addressSnapshot?.lng ?? 78.184,
  };
  const route = await calculateRoute(pickup, dropoff);
  const now = new Date().toISOString();
  const id = `del_${crypto.randomBytes(6).toString('hex')}`;
  const qrHash = crypto.createHash('sha256').update(`${order.id}:${order.pickupCode}`).digest('hex').slice(0, 12);

  const rec: DeliveryRecord = {
    id,
    orderId: order.id,
    tenantId: cfg?.tenantId ?? order.outletId,
    outletId: order.outletId,
    customerId: order.customerId,
    fulfillmentMode: order.fulfillmentMode === 'PICKUP' ? 'CUSTOMER_SELF_PICKUP' : cfg?.fulfillmentMode ?? 'RASVIYO_FLEET',
    status: order.assignedRiderId ? 'ASSIGNED' : 'UNASSIGNED',
    riderId: order.assignedRiderId,
    riderName: order.assignedRiderName,
    assignedAt: order.assignedRiderId ? now : null,
    acceptanceExpiresAt: null,
    pickupLocation: pickup,
    dropoffLocation: dropoff,
    activePhase: 'TO_PICKUP',
    currentRoute: route,
    recalculationCount: 0,
    remainingDistanceMeters: route.distanceMeters,
    etaMinMinutes: order.eta?.minMinutes ?? 22,
    etaMaxMinutes: order.eta?.maxMinutes ?? 34,
    prepTimeMinutes: cfg?.prepTimeMinutes ?? 18,
    delayReason: null,
    pickupGeofence: null,
    dropoffGeofence: null,
    pickupVerifiedAt: null,
    pickupVerificationMethod: null,
    deliveryVerifiedAt: null,
    deliveryVerificationMethod: null,
    pickupQrToken: `RASVIYO-PICKUP:${order.id}:${qrHash}`,
    trackingActive: !['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(order.orderState),
    scheduledFor: null,
    externalTrackingUrl: null,
    version: 1,
    sequence: 1,
    createdAt: now,
    updatedAt: now,
  };

  deliveryStore.deliveries.set(id, rec);
  deliveryStore.deliveryByOrderId.set(order.id, id);
  deliveryStore.statusHistory.set(id, [
    {
      id: `dsh_${crypto.randomBytes(5).toString('hex')}`,
      eventId: `init_${id}`,
      deliveryId: id,
      orderId: order.id,
      sequence: 1,
      fromStatus: null,
      toStatus: rec.status,
      actorId: 'system',
      actorRole: 'SYSTEM',
      note: 'Delivery record initialized',
      timestamp: now,
    },
  ]);

  return rec;
}

/** Validates and applies a 16-state delivery lifecycle transition with deduplication & history. */
export function transitionDeliveryStatus(params: {
  deliveryId: string;
  toStatus: DeliveryLifecycleStatus;
  actorId: string;
  actorRole: string;
  eventId?: string;
  note?: string;
}): { ok: true; delivery: DeliveryRecord; duplicate?: boolean } | { ok: false; status: number; code: string; message: string } {
  const rec = deliveryStore.deliveries.get(params.deliveryId);
  if (!rec) return { ok: false, status: 404, code: 'DELIVERY_NOT_FOUND', message: 'Delivery not found.' };

  const eventId = params.eventId ?? `del_evt_${rec.id}_${params.toStatus}_${rec.version}_${Date.now()}`;
  if (deliveryStore.processedEventIds.has(eventId)) {
    return { ok: true, delivery: rec, duplicate: true };
  }

  if (rec.status === params.toStatus) {
    deliveryStore.processedEventIds.add(eventId);
    return { ok: true, delivery: rec, duplicate: true };
  }

  const allowed = VALID_DELIVERY_TRANSITIONS[rec.status] ?? [];
  if (!allowed.includes(params.toStatus)) {
    return {
      ok: false,
      status: 409,
      code: 'INVALID_DELIVERY_TRANSITION',
      message: `Cannot transition delivery from ${rec.status} to ${params.toStatus}.`,
    };
  }

  const prev = rec.status;
  const now = new Date().toISOString();
  rec.status = params.toStatus;
  rec.version += 1;
  rec.sequence += 1;
  rec.updatedAt = now;

  if (['ORDER_PICKED_UP', 'OUT_FOR_DELIVERY', 'ARRIVED_AT_CUSTOMER', 'DELIVERY_VERIFIED'].includes(params.toStatus)) {
    rec.activePhase = 'TO_DROPOFF';
  }
  if (TERMINAL_DELIVERY_STATES.has(params.toStatus)) {
    rec.activePhase = 'COMPLETED';
    rec.trackingActive = false;
    // Revoke active customer tracking tokens immediately on completion
    for (const sub of deliveryStore.trackingTokens.values()) {
      if (sub.deliveryId === rec.id && !sub.revokedAt) {
        sub.revokedAt = now;
      }
    }
  }

  deliveryStore.processedEventIds.add(eventId);
  const hist = deliveryStore.statusHistory.get(rec.id) ?? [];
  hist.push({
    id: `dsh_${crypto.randomBytes(5).toString('hex')}`,
    eventId,
    deliveryId: rec.id,
    orderId: rec.orderId,
    sequence: rec.sequence,
    fromStatus: prev,
    toStatus: params.toStatus,
    actorId: params.actorId,
    actorRole: params.actorRole,
    note: params.note,
    timestamp: now,
  });
  deliveryStore.statusHistory.set(rec.id, hist);

  // Sync mirrored status onto core Order + Rasviyo Connect order sync
  const order = db.orders.get(rec.orderId);
  if (order) {
    const mirrorMap: Partial<Record<DeliveryLifecycleStatus, typeof order.deliveryState>> = {
      UNASSIGNED: 'UNASSIGNED',
      ASSIGNING: 'OFFERING',
      ASSIGNED: 'ASSIGNED',
      ACCEPTED_BY_RIDER: 'ASSIGNED',
      RIDER_EN_ROUTE_TO_PICKUP: 'ASSIGNED',
      ARRIVED_AT_RESTAURANT: 'AT_PICKUP',
      WAITING_FOR_ORDER: 'AT_PICKUP',
      PICKUP_VERIFIED: 'PICKED_UP',
      ORDER_PICKED_UP: 'PICKED_UP',
      OUT_FOR_DELIVERY: 'PICKED_UP',
      ARRIVED_AT_CUSTOMER: 'AT_DROPOFF',
      DELIVERY_VERIFIED: 'DELIVERED',
      DELIVERED: 'DELIVERED',
      DELIVERY_FAILED: 'DELIVERY_FAILED',
      RETURN_REQUIRED: 'DELIVERY_FAILED',
    };
    if (mirrorMap[params.toStatus]) {
      order.deliveryState = mirrorMap[params.toStatus]!;
    }
    order.updatedAt = now;
  }

  const eventMap: Partial<Record<DeliveryLifecycleStatus, NormalizedRealtimeEventType>> = {
    ASSIGNED: 'delivery.assigned',
    ACCEPTED_BY_RIDER: 'delivery.accepted',
    ARRIVED_AT_RESTAURANT: 'rider.arrived.pickup',
    ORDER_PICKED_UP: 'delivery.picked_up',
    ARRIVED_AT_CUSTOMER: 'rider.arrived.dropoff',
    DELIVERED: 'delivery.completed',
    DELIVERY_FAILED: 'delivery.failed',
    CANCELLED: 'delivery.cancelled',
  };
  const evType = eventMap[params.toStatus];
  if (evType) {
    emitNormalizedRealtimeEvent({
      type: evType,
      tenantId: rec.tenantId,
      orderId: rec.orderId,
      deliveryId: rec.id,
      eventId,
      payload: {
        fromStatus: prev,
        toStatus: params.toStatus,
        riderId: rec.riderId,
        riderName: rec.riderName,
        activePhase: rec.activePhase,
        etaMinMinutes: rec.etaMinMinutes,
        etaMaxMinutes: rec.etaMaxMinutes,
      },
    });
  }

  // Synchronize milestone back to connected restaurant website via Rasviyo Connect
  const mapping = orderSyncStore.mappings.get(rec.orderId);
  if (mapping && (params.toStatus === 'ORDER_PICKED_UP' || params.toStatus === 'DELIVERED' || params.toStatus === 'CANCELLED')) {
    const normStatus =
      params.toStatus === 'ORDER_PICKED_UP'
        ? 'OUT_FOR_DELIVERY'
        : params.toStatus === 'DELIVERED'
          ? 'DELIVERED'
          : 'CANCELLED';
    applyNormalizedOrderUpdate({
      rasviyoOrderId: rec.orderId,
      websiteId: mapping.websiteId,
      tenantId: mapping.tenantId,
      eventId: `sync_${eventId}`,
      origin: 'RIDER',
      eventVersion: (mapping.lastEventVersion ?? 0) + 1,
      nextStatus: normStatus,
      note: `Delivery engine transitioned to ${params.toStatus}`,
    });
  }

  return { ok: true, delivery: rec };
}

/** Atomic rider assignment with version locking to prevent duplicate / race-condition assignments. */
export async function assignRiderAtomically(params: {
  deliveryId: string;
  riderId: string;
  actorId: string;
  actorRole: string;
  expectedVersion?: number;
  autoAccept?: boolean;
}): Promise<
  | { ok: true; delivery: DeliveryRecord }
  | { ok: false; status: number; code: string; message: string }
> {
  const rec = deliveryStore.deliveries.get(params.deliveryId);
  if (!rec) return { ok: false, status: 404, code: 'DELIVERY_NOT_FOUND', message: 'Delivery not found.' };
  if (TERMINAL_DELIVERY_STATES.has(rec.status)) {
    return { ok: false, status: 409, code: 'DELIVERY_TERMINAL', message: `Delivery is already ${rec.status}.` };
  }
  if (params.expectedVersion !== undefined && rec.version !== params.expectedVersion) {
    return { ok: false, status: 409, code: 'CONCURRENT_ASSIGNMENT_CONFLICT', message: 'Delivery was already modified concurrently.' };
  }
  if (rec.riderId && rec.riderId !== params.riderId && !['OPS_ADMIN', 'SUPER_ADMIN', 'DISPATCH'].includes(params.actorRole)) {
    return { ok: false, status: 409, code: 'ALREADY_ASSIGNED', message: 'Delivery is already assigned to another rider.' };
  }

  const rider = db.riders.get(params.riderId);
  if (!rider) return { ok: false, status: 404, code: 'RIDER_NOT_FOUND', message: 'Rider not found.' };
  if (!rider.online) return { ok: false, status: 422, code: 'RIDER_OFFLINE', message: 'Rider is currently offline.' };

  const profile = deliveryStore.riderProfiles.get(rider.id);
  if (profile && !profile.eligibleForDelivery) {
    return { ok: false, status: 422, code: 'RIDER_INELIGIBLE', message: 'Rider is not verified/eligible for delivery.' };
  }
  if (rider.activeOrderId && rider.activeOrderId !== rec.orderId && !profile?.batchingEnabled) {
    const activeOrd = db.orders.get(rider.activeOrderId);
    if (activeOrd && !['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(activeOrd.orderState)) {
      return { ok: false, status: 409, code: 'RIDER_AT_CAPACITY', message: 'Rider already has an active delivery.' };
    }
  }

  // Release previous rider if reassigning
  if (rec.riderId && rec.riderId !== rider.id) {
    const prevRider = db.riders.get(rec.riderId);
    if (prevRider && prevRider.activeOrderId === rec.orderId) prevRider.activeOrderId = null;
  }

  const now = new Date().toISOString();
  rec.riderId = rider.id;
  rec.riderName = rider.name;
  rec.assignedAt = now;
  rec.acceptanceExpiresAt = new Date(Date.now() + deliveryStore.config.riderAcceptanceTimeoutMs).toISOString();
  rider.activeOrderId = rec.orderId;

  const order = db.orders.get(rec.orderId);
  if (order) {
    order.assignedRiderId = rider.id;
    order.assignedRiderName = rider.name;
  }

  // Calculate live route from rider current position -> restaurant pickup
  const riderLoc = deliveryStore.riderCurrentLocations.get(rider.id) ?? rider.lastLocation;
  const startCoord: LatLng = riderLoc ? { lat: riderLoc.lat, lng: riderLoc.lng } : rec.pickupLocation;
  const toPickupRoute = await calculateRoute(startCoord, rec.pickupLocation);
  const toDropoffRoute = await calculateRoute(rec.pickupLocation, rec.dropoffLocation);
  rec.currentRoute = toPickupRoute;
  rec.activePhase = 'TO_PICKUP';
  rec.remainingDistanceMeters = toPickupRoute.distanceMeters;

  const eta = computeConcurrentDeliveryEta({
    remainingPrepMinutes: rec.prepTimeMinutes,
    riderToRestaurantSec: toPickupRoute.durationSec,
    restaurantToCustomerSec: toDropoffRoute.durationSec,
    phase: 'TO_PICKUP',
  });
  rec.etaMinMinutes = eta.etaMinMinutes;
  rec.etaMaxMinutes = eta.etaMaxMinutes;

  if (rec.status === 'UNASSIGNED' || rec.status === 'ASSIGNING') {
    transitionDeliveryStatus({
      deliveryId: rec.id,
      toStatus: 'ASSIGNED',
      actorId: params.actorId,
      actorRole: params.actorRole,
      note: `Assigned to ${rider.name}`,
    });
  } else {
    rec.version += 1;
    rec.updatedAt = now;
    emitNormalizedRealtimeEvent({
      type: 'delivery.assigned',
      tenantId: rec.tenantId,
      orderId: rec.orderId,
      deliveryId: rec.id,
      payload: { riderId: rider.id, riderName: rider.name, reassigned: true },
    });
  }

  if (params.autoAccept) {
    transitionDeliveryStatus({
      deliveryId: rec.id,
      toStatus: 'ACCEPTED_BY_RIDER',
      actorId: rider.userId,
      actorRole: 'RIDER',
      note: 'Rider accepted delivery',
    });
  }

  return { ok: true, delivery: rec };
}

/** Intelligent dispatch engine evaluating online status, GPS freshness, road distance, capacity, vehicle & fairness. */
export async function autoAssignBestRider(deliveryId: string, actorId = 'dispatch_engine') {
  seedDeliveryEngineDefaults();
  const rec = deliveryStore.deliveries.get(deliveryId);
  if (!rec) return { ok: false as const, status: 404, code: 'DELIVERY_NOT_FOUND', message: 'Delivery not found.' };

  const nowMs = Date.now();
  const candidates: Array<{ riderId: string; score: number; distanceMeters: number; etaPickupSec: number }> = [];

  for (const rider of db.riders.values()) {
    if (!rider.online) continue;
    const profile = deliveryStore.riderProfiles.get(rider.id);
    if (profile && !profile.eligibleForDelivery) continue;

    // Check active capacity (no unrequested batching)
    if (rider.activeOrderId && rider.activeOrderId !== rec.orderId && !profile?.batchingEnabled) {
      const activeOrd = db.orders.get(rider.activeOrderId);
      if (activeOrd && !['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED'].includes(activeOrd.orderState)) continue;
    }

    const loc = deliveryStore.riderCurrentLocations.get(rider.id);
    const point: LatLng = loc
      ? { lat: loc.lat, lng: loc.lng }
      : rider.lastLocation
        ? { lat: rider.lastLocation.lat, lng: rider.lastLocation.lng }
        : rec.pickupLocation;

    const updatedMs = loc ? new Date(loc.recordedAt).getTime() : rider.lastLocation ? new Date(rider.lastLocation.updatedAt).getTime() : nowMs;
    const ageMs = Math.max(0, nowMs - updatedMs);
    const freshnessPenalty = ageMs > deliveryStore.config.staleLocationThresholdMs ? 35 : 0;

    const route = await calculateRoute(point, rec.pickupLocation);
    const fairnessPenalty = Math.min(25, (profile?.completedDeliveries ?? 0) * 0.5);
    const vehicleBonus = profile?.vehicleType === 'EV_SCOOTER' || profile?.vehicleType === 'BIKE' ? -3 : 0;
    const score = route.distanceMeters / 100 + route.durationSec / 30 + freshnessPenalty + fairnessPenalty + vehicleBonus;
    candidates.push({ riderId: rider.id, score, distanceMeters: route.distanceMeters, etaPickupSec: route.durationSec });
  }

  candidates.sort((a, b) => a.score - b.score);
  if (candidates.length === 0) {
    return {
      ok: false as const,
      status: 409,
      code: 'NO_AVAILABLE_RIDERS',
      message: 'No eligible online riders currently available for dispatch.',
    };
  }

  return assignRiderAtomically({
    deliveryId: rec.id,
    riderId: candidates[0].riderId,
    actorId,
    actorRole: 'DISPATCH',
    expectedVersion: rec.version,
  });
}

/** Handles rider acceptance timeout -> logs exception and reassigns to next best rider if available. */
export async function handleRiderAcceptanceTimeout(deliveryId: string) {
  const rec = deliveryStore.deliveries.get(deliveryId);
  if (!rec || rec.status !== 'ASSIGNED') return { reassigned: false };

  const prevRiderId = rec.riderId;
  if (prevRiderId) {
    const prev = db.riders.get(prevRiderId);
    if (prev && prev.activeOrderId === rec.orderId) prev.activeOrderId = null;
  }
  rec.riderId = null;
  rec.riderName = null;
  transitionDeliveryStatus({
    deliveryId: rec.id,
    toStatus: 'ASSIGNING',
    actorId: 'dispatch_engine',
    actorRole: 'DISPATCH',
    note: `Rider ${prevRiderId ?? ''} acceptance timeout — reassigning`,
  });

  createDeliveryException({
    deliveryId: rec.id,
    orderId: rec.orderId,
    exceptionType: 'RIDER_NO_RESPONSE',
    severity: 'MEDIUM',
    description: `Rider ${prevRiderId ?? 'unknown'} did not accept within timeout window; automatic reassignment triggered.`,
  });

  const next = await autoAssignBestRider(rec.id, 'dispatch_timeout_reassign');
  return { reassigned: next.ok, delivery: next.ok ? next.delivery : rec };
}

/** Computes adaptive GPS interval recommendation based on speed, phase, battery & network quality. */
export function computeAdaptiveIntervalSec(params: {
  hasActiveDelivery: boolean;
  speedMps: number;
  batteryPct?: number;
  networkQuality?: 'GOOD' | 'FAIR' | 'POOR' | 'OFFLINE';
}): number {
  if (!params.hasActiveDelivery) return 0; // Stop high-frequency tracking when idle/offline
  let interval = params.speedMps >= 1.2 ? 4 : 20; // 3-5s moving, 15-30s stationary
  if (typeof params.batteryPct === 'number' && params.batteryPct <= 15) {
    interval = Math.max(interval, 15);
  }
  if (params.networkQuality === 'POOR') {
    interval = Math.max(interval, 10);
  }
  return interval;
}

/** Real-time GPS ingestion with validation, out-of-order rejection, anti-spoof jump check & automatic rerouting. */
export async function ingestRiderLocationUpdates(params: {
  riderId: string;
  points: Array<{
    lat: number;
    lng: number;
    accuracyMeters?: number;
    speedMps?: number;
    bearingDeg?: number;
    batteryPct?: number;
    networkQuality?: 'GOOD' | 'FAIR' | 'POOR' | 'OFFLINE';
    recordedAt?: string;
  }>;
}) {
  const rider = db.riders.get(params.riderId);
  if (!rider) return { ok: false as const, status: 404, code: 'RIDER_NOT_FOUND', message: 'Rider not found.' };

  const activeOrder = rider.activeOrderId ? db.orders.get(rider.activeOrderId) : null;
  const activeDeliveryId = activeOrder ? deliveryStore.deliveryByOrderId.get(activeOrder.id) ?? null : null;
  const activeDelivery = activeDeliveryId ? deliveryStore.deliveries.get(activeDeliveryId) ?? null : null;

  let acceptedCount = 0;
  let rejectedOutdatedCount = 0;
  let rejectedInvalidCount = 0;
  let suspiciousJumpsCount = 0;
  let rerouted = false;

  // Sort chronologically so buffered offline batches replay cleanly
  const sorted = [...params.points].sort((a, b) => {
    const ta = a.recordedAt ? new Date(a.recordedAt).getTime() : Date.now();
    const tb = b.recordedAt ? new Date(b.recordedAt).getTime() : Date.now();
    return ta - tb;
  });

  for (const pt of sorted) {
    if (!isValidCoord(pt.lat, pt.lng)) {
      rejectedInvalidCount += 1;
      continue;
    }
    const accuracyMeters = Number.isFinite(pt.accuracyMeters) ? Math.max(1, Number(pt.accuracyMeters)) : 12;
    if (accuracyMeters > deliveryStore.config.maxAcceptableAccuracyMeters) {
      rejectedInvalidCount += 1;
      continue;
    }

    const recordedIso = pt.recordedAt && !Number.isNaN(Date.parse(pt.recordedAt)) ? new Date(pt.recordedAt).toISOString() : new Date().toISOString();
    const recordedMs = Date.parse(recordedIso);
    const prev = deliveryStore.riderCurrentLocations.get(rider.id);

    // Reject outdated / duplicate events
    if (prev && recordedMs <= Date.parse(prev.recordedAt)) {
      rejectedOutdatedCount += 1;
      continue;
    }

    // Anti-spoof teleport jump detection
    let suspiciousJump = false;
    let computedBearing = Number.isFinite(pt.bearingDeg) ? Number(pt.bearingDeg) : prev?.bearingDeg ?? 0;
    let computedSpeed = Number.isFinite(pt.speedMps) ? Math.max(0, Number(pt.speedMps)) : 0;
    if (prev) {
      const dtSec = Math.max(0.5, (recordedMs - Date.parse(prev.recordedAt)) / 1000);
      const distMeters = haversineKm(prev.lat, prev.lng, pt.lat, pt.lng) * 1000;
      const impliedSpeedMps = distMeters / dtSec;
      if (distMeters > 500 && impliedSpeedMps > deliveryStore.config.maxImpliedSpeedMps) {
        suspiciousJump = true;
        suspiciousJumpsCount += 1;
        if (activeDelivery) {
          createDeliveryException({
            deliveryId: activeDelivery.id,
            orderId: activeDelivery.orderId,
            exceptionType: 'GPS_ANOMALY',
            severity: 'HIGH',
            description: `Suspicious GPS jump of ${Math.round(distMeters)}m in ${dtSec.toFixed(1)}s (${Math.round(impliedSpeedMps * 3.6)} km/h) rejected.`,
          });
        }
        continue;
      }
      if (!Number.isFinite(pt.speedMps)) computedSpeed = Number((distMeters / dtSec).toFixed(2));
      if (!Number.isFinite(pt.bearingDeg) && distMeters >= 5) {
        computedBearing = computeBearingDegrees({ lat: prev.lat, lng: prev.lng }, { lat: pt.lat, lng: pt.lng });
      }
    }

    const nowIso = new Date().toISOString();
    const record: RiderGpsPoint = {
      riderId: rider.id,
      deliveryId: activeDelivery?.id ?? null,
      lat: pt.lat,
      lng: pt.lng,
      accuracyMeters,
      speedMps: computedSpeed,
      bearingDeg: computedBearing,
      batteryPct: pt.batteryPct,
      networkQuality: pt.networkQuality ?? 'GOOD',
      isStale: Date.now() - recordedMs > deliveryStore.config.staleLocationThresholdMs,
      suspiciousJump,
      recordedAt: recordedIso,
      receivedAt: nowIso,
    };

    deliveryStore.riderCurrentLocations.set(rider.id, record);
    rider.lastLocation = { lat: pt.lat, lng: pt.lng, updatedAt: recordedIso };

    const history = deliveryStore.riderLocationHistory.get(rider.id) ?? [];
    history.push(record);
    const cutoff = Date.now() - deliveryStore.config.historyRetentionMs;
    const pruned = history
      .filter((h) => Date.parse(h.recordedAt) >= cutoff)
      .slice(-deliveryStore.config.maxHistoryPerRider);
    deliveryStore.riderLocationHistory.set(rider.id, pruned);
    acceptedCount += 1;
  }

  const latest = deliveryStore.riderCurrentLocations.get(rider.id) ?? null;

  // Update active delivery geofences, route deviation check, ETA & authorized SSE stream
  if (latest && activeDelivery && activeDelivery.trackingActive) {
    const pos: LatLng = { lat: latest.lat, lng: latest.lng };
    activeDelivery.pickupGeofence = checkGeofence(
      pos,
      activeDelivery.pickupLocation,
      deliveryStore.config.pickupGeofenceRadiusMeters,
      latest.accuracyMeters
    );
    activeDelivery.dropoffGeofence = checkGeofence(
      pos,
      activeDelivery.dropoffLocation,
      deliveryStore.config.dropoffGeofenceRadiusMeters,
      latest.accuracyMeters
    );

    const targetDest =
      activeDelivery.activePhase === 'TO_DROPOFF'
        ? activeDelivery.dropoffLocation
        : activeDelivery.pickupLocation;

    const deviationMeters = activeDelivery.currentRoute
      ? distanceToPolylineMeters(pos, activeDelivery.currentRoute.polyline)
      : Infinity;

    if (!activeDelivery.currentRoute || deviationMeters > deliveryStore.config.rerouteDeviationThresholdMeters) {
      const freshRoute = await calculateRoute(pos, targetDest);
      activeDelivery.currentRoute = freshRoute;
      activeDelivery.recalculationCount += 1;
      activeDelivery.remainingDistanceMeters = freshRoute.distanceMeters;
      rerouted = true;

      const dropoffSec =
        activeDelivery.activePhase === 'TO_DROPOFF'
          ? freshRoute.durationSec
          : (await calculateRoute(activeDelivery.pickupLocation, activeDelivery.dropoffLocation)).durationSec;

      const eta = computeConcurrentDeliveryEta({
        remainingPrepMinutes: activeDelivery.activePhase === 'TO_DROPOFF' ? 0 : activeDelivery.prepTimeMinutes,
        riderToRestaurantSec: activeDelivery.activePhase === 'TO_PICKUP' ? freshRoute.durationSec : 0,
        restaurantToCustomerSec: dropoffSec,
        trafficFactor: freshRoute.trafficFactor,
        phase: activeDelivery.activePhase,
      });
      activeDelivery.etaMinMinutes = eta.etaMinMinutes;
      activeDelivery.etaMaxMinutes = eta.etaMaxMinutes;
      activeDelivery.updatedAt = new Date().toISOString();

      emitNormalizedRealtimeEvent({
        type: 'delivery.route.updated',
        tenantId: activeDelivery.tenantId,
        orderId: activeDelivery.orderId,
        deliveryId: activeDelivery.id,
        payload: {
          deviationMeters,
          recalculationCount: activeDelivery.recalculationCount,
          distanceMeters: freshRoute.distanceMeters,
          polyline: freshRoute.polyline,
          etaMinMinutes: activeDelivery.etaMinMinutes,
          etaMaxMinutes: activeDelivery.etaMaxMinutes,
        },
      });
      emitNormalizedRealtimeEvent({
        type: 'delivery.eta.updated',
        tenantId: activeDelivery.tenantId,
        orderId: activeDelivery.orderId,
        deliveryId: activeDelivery.id,
        payload: {
          etaMinMinutes: activeDelivery.etaMinMinutes,
          etaMaxMinutes: activeDelivery.etaMaxMinutes,
          remainingDistanceMeters: activeDelivery.remainingDistanceMeters,
        },
      });
    } else {
      // Update remaining distance cleanly without redundant routing call
      const directRemaining = Math.round(haversineKm(pos.lat, pos.lng, targetDest.lat, targetDest.lng) * 1280);
      activeDelivery.remainingDistanceMeters = directRemaining;
    }

    if (activeOrder) {
      activeOrder.riderLastLocation = {
        lat: latest.lat,
        lng: latest.lng,
        updatedAt: latest.recordedAt,
        stale: latest.isStale,
      };
    }

    emitNormalizedRealtimeEvent({
      type: 'rider.location.updated',
      tenantId: activeDelivery.tenantId,
      orderId: activeDelivery.orderId,
      deliveryId: activeDelivery.id,
      payload: {
        lat: latest.lat,
        lng: latest.lng,
        accuracyMeters: latest.accuracyMeters,
        speedMps: latest.speedMps,
        bearingDeg: latest.bearingDeg,
        recordedAt: latest.recordedAt,
        isStale: latest.isStale,
        source: 'ACTUAL_GPS',
        remainingDistanceMeters: activeDelivery.remainingDistanceMeters,
        etaMinMinutes: activeDelivery.etaMinMinutes,
        etaMaxMinutes: activeDelivery.etaMaxMinutes,
        pickupGeofence: activeDelivery.pickupGeofence,
        dropoffGeofence: activeDelivery.dropoffGeofence,
      },
    });
  }

  const nextIntervalSec = computeAdaptiveIntervalSec({
    hasActiveDelivery: Boolean(activeDelivery && activeDelivery.trackingActive),
    speedMps: latest?.speedMps ?? 0,
    batteryPct: latest?.batteryPct,
    networkQuality: latest?.networkQuality,
  });

  return {
    ok: true as const,
    acceptedCount,
    rejectedOutdatedCount,
    rejectedInvalidCount,
    suspiciousJumpsCount,
    rerouted,
    nextIntervalSec,
    latestLocation: latest,
    pickupGeofence: activeDelivery?.pickupGeofence ?? null,
    dropoffGeofence: activeDelivery?.dropoffGeofence ?? null,
  };
}

/** Verifies pickup via Pickup Code, QR Token, Order ID, Restaurant Confirmation, or Admin Fallback; switches active route to Customer Drop-off! */
export async function verifyDeliveryPickup(params: {
  deliveryId: string;
  actorId: string;
  actorRole: string;
  method: 'PICKUP_CODE' | 'QR_CODE' | 'RESTAURANT_CONFIRMATION' | 'ORDER_ID' | 'ADMIN_FALLBACK';
  pickupCode?: string;
  qrToken?: string;
  orderIdConfirm?: string;
  fallbackReason?: string;
}) {
  const rec = deliveryStore.deliveries.get(params.deliveryId);
  if (!rec) return { ok: false as const, status: 404, code: 'DELIVERY_NOT_FOUND', message: 'Delivery not found.' };
  const order = db.orders.get(rec.orderId);
  if (!order) return { ok: false as const, status: 404, code: 'ORDER_NOT_FOUND', message: 'Order not found.' };

  if (params.method === 'PICKUP_CODE' && String(params.pickupCode ?? '') !== order.pickupCode) {
    return { ok: false as const, status: 422, code: 'INVALID_PICKUP_CODE', message: 'Pickup verification code does not match.' };
  }
  if (params.method === 'QR_CODE' && String(params.qrToken ?? '') !== rec.pickupQrToken) {
    return { ok: false as const, status: 422, code: 'INVALID_QR_TOKEN', message: 'Pickup QR token does not match.' };
  }
  if (params.method === 'ORDER_ID' && String(params.orderIdConfirm ?? '') !== order.publicRef && String(params.orderIdConfirm ?? '') !== order.id) {
    return { ok: false as const, status: 422, code: 'INVALID_ORDER_ID', message: 'Order ID does not match.' };
  }
  if (params.method === 'ADMIN_FALLBACK' && !['OPS_ADMIN', 'SUPER_ADMIN', 'PARTNER_OWNER'].includes(params.actorRole)) {
    return { ok: false as const, status: 403, code: 'FORBIDDEN_FALLBACK', message: 'Only authorized admins/partners can approve pickup fallback.' };
  }

  rec.pickupVerifiedAt = new Date().toISOString();
  rec.pickupVerificationMethod = params.method;

  if (params.method === 'ADMIN_FALLBACK') {
    createDeliveryException({
      deliveryId: rec.id,
      orderId: rec.orderId,
      exceptionType: 'VERIFICATION_FALLBACK',
      severity: 'LOW',
      description: `Pickup verified via fallback: ${params.fallbackReason || 'Authorized override'}`,
    });
  }

  // Advance cleanly to PICKUP_VERIFIED -> ORDER_PICKED_UP -> OUT_FOR_DELIVERY
  if (['ASSIGNED', 'ACCEPTED_BY_RIDER'].includes(rec.status)) {
    transitionDeliveryStatus({ deliveryId: rec.id, toStatus: 'RIDER_EN_ROUTE_TO_PICKUP', actorId: params.actorId, actorRole: params.actorRole });
  }
  if (['RIDER_EN_ROUTE_TO_PICKUP'].includes(rec.status)) {
    transitionDeliveryStatus({ deliveryId: rec.id, toStatus: 'ARRIVED_AT_RESTAURANT', actorId: params.actorId, actorRole: params.actorRole });
  }
  if (['ARRIVED_AT_RESTAURANT', 'WAITING_FOR_ORDER'].includes(rec.status)) {
    transitionDeliveryStatus({ deliveryId: rec.id, toStatus: 'PICKUP_VERIFIED', actorId: params.actorId, actorRole: params.actorRole, note: `Verified via ${params.method}` });
  }
  if (rec.status === 'PICKUP_VERIFIED') {
    transitionDeliveryStatus({ deliveryId: rec.id, toStatus: 'ORDER_PICKED_UP', actorId: params.actorId, actorRole: params.actorRole });
  }
  if (rec.status === 'ORDER_PICKED_UP') {
    transitionDeliveryStatus({ deliveryId: rec.id, toStatus: 'OUT_FOR_DELIVERY', actorId: params.actorId, actorRole: params.actorRole });
  }

  // Automatically switch destination from Restaurant Pickup -> Customer Drop-off!
  const riderLoc = rec.riderId ? deliveryStore.riderCurrentLocations.get(rec.riderId) : null;
  const startCoord: LatLng = riderLoc ? { lat: riderLoc.lat, lng: riderLoc.lng } : rec.pickupLocation;
  const dropoffRoute = await calculateRoute(startCoord, rec.dropoffLocation);
  rec.activePhase = 'TO_DROPOFF';
  rec.currentRoute = dropoffRoute;
  rec.remainingDistanceMeters = dropoffRoute.distanceMeters;
  const eta = computeConcurrentDeliveryEta({
    remainingPrepMinutes: 0,
    riderToRestaurantSec: 0,
    restaurantToCustomerSec: dropoffRoute.durationSec,
    trafficFactor: dropoffRoute.trafficFactor,
    phase: 'TO_DROPOFF',
  });
  rec.etaMinMinutes = eta.etaMinMinutes;
  rec.etaMaxMinutes = eta.etaMaxMinutes;

  emitNormalizedRealtimeEvent({
    type: 'delivery.route.updated',
    tenantId: rec.tenantId,
    orderId: rec.orderId,
    deliveryId: rec.id,
    payload: {
      activePhase: 'TO_DROPOFF',
      destination: rec.dropoffLocation,
      distanceMeters: dropoffRoute.distanceMeters,
      polyline: dropoffRoute.polyline,
      etaMinMinutes: rec.etaMinMinutes,
      etaMaxMinutes: rec.etaMaxMinutes,
    },
  });

  return { ok: true as const, delivery: rec, dropoffRoute };
}

/** Verifies delivery via Customer OTP, Customer Acknowledgement, or authorized POD fallback; terminates live tracking! */
export function verifyDeliveryCompletion(params: {
  deliveryId: string;
  actorId: string;
  actorRole: string;
  method: 'CUSTOMER_OTP' | 'CUSTOMER_ACK' | 'POD_FALLBACK';
  otp?: string;
  fallbackReason?: string;
}) {
  const rec = deliveryStore.deliveries.get(params.deliveryId);
  if (!rec) return { ok: false as const, status: 404, code: 'DELIVERY_NOT_FOUND', message: 'Delivery not found.' };
  const order = db.orders.get(rec.orderId);
  if (!order) return { ok: false as const, status: 404, code: 'ORDER_NOT_FOUND', message: 'Order not found.' };

  if (params.method === 'CUSTOMER_OTP' && String(params.otp ?? '') !== order.deliveryOtp) {
    return { ok: false as const, status: 422, code: 'INVALID_DELIVERY_OTP', message: 'Customer delivery OTP does not match.' };
  }
  if (params.method === 'POD_FALLBACK' && !['OPS_ADMIN', 'SUPER_ADMIN', 'SUPPORT'].includes(params.actorRole)) {
    return { ok: false as const, status: 403, code: 'FORBIDDEN_FALLBACK', message: 'Only authorized Ops/Support can approve delivery fallback.' };
  }

  rec.deliveryVerifiedAt = new Date().toISOString();
  rec.deliveryVerificationMethod = params.method;

  if (rec.status === 'ORDER_PICKED_UP') {
    transitionDeliveryStatus({ deliveryId: rec.id, toStatus: 'OUT_FOR_DELIVERY', actorId: params.actorId, actorRole: params.actorRole });
  }
  if (rec.status === 'OUT_FOR_DELIVERY') {
    transitionDeliveryStatus({ deliveryId: rec.id, toStatus: 'ARRIVED_AT_CUSTOMER', actorId: params.actorId, actorRole: params.actorRole });
  }
  if (rec.status === 'ARRIVED_AT_CUSTOMER') {
    transitionDeliveryStatus({ deliveryId: rec.id, toStatus: 'DELIVERY_VERIFIED', actorId: params.actorId, actorRole: params.actorRole, note: `Verified via ${params.method}` });
  }
  if (rec.status === 'DELIVERY_VERIFIED') {
    transitionDeliveryStatus({ deliveryId: rec.id, toStatus: 'DELIVERED', actorId: params.actorId, actorRole: params.actorRole });
  }

  // Credit rider earnings & release active job lock
  if (rec.riderId) {
    const rider = db.riders.get(rec.riderId);
    if (rider && rider.activeOrderId === rec.orderId) rider.activeOrderId = null;
    const prof = deliveryStore.riderProfiles.get(rec.riderId);
    if (prof) {
      prof.completedDeliveries += 1;
      prof.totalEarningsMinor += 4500; // ₹45 base payout per completed delivery
      prof.updatedAt = new Date().toISOString();
    }
  }

  return { ok: true as const, delivery: rec };
}

export function createDeliveryException(params: {
  deliveryId: string;
  orderId: string;
  exceptionType: DeliveryExceptionRecord['exceptionType'];
  severity: DeliveryExceptionRecord['severity'];
  description: string;
}): DeliveryExceptionRecord {
  const now = new Date().toISOString();
  const ex: DeliveryExceptionRecord = {
    id: `dex_${crypto.randomBytes(5).toString('hex')}`,
    deliveryId: params.deliveryId,
    orderId: params.orderId,
    exceptionType: params.exceptionType,
    severity: params.severity,
    status: 'OPEN',
    description: params.description,
    resolutionNote: null,
    resolvedBy: null,
    createdAt: now,
    updatedAt: now,
  };
  deliveryStore.exceptions.set(ex.id, ex);
  return ex;
}

/** Builds role-authorized tracking payload (never leaks rider GPS to customer after delivery completes!). */
export async function buildAuthorizedTrackingSnapshot(params: {
  orderId: string;
  requesterId: string;
  requesterRoles: string[];
  requesterOutletIds: string[];
}) {
  const order = db.orders.get(params.orderId);
  if (!order) return { ok: false as const, status: 404, code: 'ORDER_NOT_FOUND', message: 'Order not found.' };

  const isAdmin = params.requesterRoles.some((r) => ['OPS_ADMIN', 'SUPER_ADMIN', 'DISPATCH', 'SUPPORT'].includes(r));
  const isOwnerCustomer = order.customerId === params.requesterId;
  const isPartner =
    params.requesterRoles.some((r) => ['PARTNER_OWNER', 'PARTNER_MANAGER', 'PARTNER_KITCHEN'].includes(r)) &&
    (params.requesterOutletIds.includes(order.outletId) || (order.outletId.startsWith('rcw_') && params.requesterOutletIds.includes('r1')));
  const riderObj = Array.from(db.riders.values()).find((r) => r.userId === params.requesterId);
  const isAssignedRider = Boolean(riderObj && order.assignedRiderId === riderObj.id);

  if (!isAdmin && !isOwnerCustomer && !isPartner && !isAssignedRider) {
    return {
      ok: false as const,
      status: 403,
      code: 'TRACKING_ACCESS_DENIED',
      message: 'You are not authorized to view live tracking for this order.',
    };
  }

  const delivery = await ensureDeliveryForOrder(order.id);
  const outlet = db.outlets.get(order.outletId);
  const locCfg = ensureRestaurantLocationConfig(order.outletId);
  const rawRiderLoc = delivery?.riderId ? deliveryStore.riderCurrentLocations.get(delivery.riderId) ?? null : null;

  // Enforce privacy rule: stop customer-visible rider GPS immediately when delivery completes or is cancelled
  const allowRiderLocation = Boolean(
    delivery &&
      delivery.riderId &&
      (isAdmin || (delivery.trackingActive && !TERMINAL_DELIVERY_STATES.has(delivery.status)))
  );

  const isStale = rawRiderLoc
    ? Date.now() - Date.parse(rawRiderLoc.recordedAt) > deliveryStore.config.staleLocationThresholdMs
    : false;

  const riderLocation =
    allowRiderLocation && rawRiderLoc
      ? {
          lat: rawRiderLoc.lat,
          lng: rawRiderLoc.lng,
          accuracyMeters: rawRiderLoc.accuracyMeters,
          speedMps: rawRiderLoc.speedMps,
          bearingDeg: rawRiderLoc.bearingDeg,
          recordedAt: rawRiderLoc.recordedAt,
          isStale,
          source: 'ACTUAL_GPS' as const,
        }
      : null;

  const history = delivery ? deliveryStore.statusHistory.get(delivery.id) ?? [] : [];

  return {
    ok: true as const,
    snapshot: {
      orderId: order.id,
      publicRef: order.publicRef,
      orderState: order.orderState,
      paymentState: order.paymentState,
      deliveryId: delivery?.id ?? null,
      deliveryStatus: delivery?.status ?? 'UNASSIGNED',
      fulfillmentMode: delivery?.fulfillmentMode ?? 'RASVIYO_FLEET',
      trackingActive: Boolean(delivery?.trackingActive),
      activePhase: delivery?.activePhase ?? 'TO_PICKUP',
      restaurant: {
        id: order.outletId,
        name: outlet?.name ?? locCfg?.restaurantName ?? order.outletId,
        address: locCfg?.address ?? outlet?.address ?? '',
        pickupLocation: delivery?.pickupLocation ?? { lat: locCfg?.pickupLat ?? 26.2124, lng: locCfg?.pickupLng ?? 78.1772 },
        pickupInstructions: isAssignedRider || isPartner || isAdmin ? locCfg?.pickupInstructions : undefined,
      },
      customerDestination: {
        addressLine1: order.addressSnapshot?.line1 ?? '',
        landmark: order.addressSnapshot?.landmark ?? '',
        coordinates: delivery?.dropoffLocation ?? null,
      },
      rider: delivery?.riderId
        ? {
            id: delivery.riderId,
            name: delivery.riderName,
            vehicleType: deliveryStore.riderProfiles.get(delivery.riderId)?.vehicleType ?? 'SCOOTER',
            vehicleNumber: deliveryStore.riderProfiles.get(delivery.riderId)?.vehicleNumber ?? null,
            rating: deliveryStore.riderProfiles.get(delivery.riderId)?.rating ?? 4.9,
          }
        : null,
      riderLocation,
      route: delivery?.trackingActive && delivery.currentRoute
        ? {
            polyline: delivery.currentRoute.polyline,
            distanceMeters: delivery.currentRoute.distanceMeters,
            remainingDistanceMeters: delivery.remainingDistanceMeters,
            durationSec: delivery.currentRoute.durationSec,
            providerUsed: delivery.currentRoute.providerUsed,
            recalculationCount: delivery.recalculationCount,
            instructions: isAssignedRider || isAdmin ? delivery.currentRoute.instructions : [],
          }
        : null,
      eta: {
        minMinutes: delivery?.etaMinMinutes ?? order.eta?.minMinutes ?? 25,
        maxMinutes: delivery?.etaMaxMinutes ?? order.eta?.maxMinutes ?? 35,
        delayReason: delivery?.delayReason ?? null,
      },
      // Security: ONLY show deliveryOtp to owner customer or admin, NEVER to rider!
      deliveryOtp: isOwnerCustomer || isAdmin ? order.deliveryOtp : undefined,
      // Security: ONLY show pickupCode to partner or admin, NEVER to rider!
      pickupCode: isPartner || isAdmin ? order.pickupCode : undefined,
      timeline: history,
      events: deliveryStore.realtimeEvents.get(order.id) ?? [],
    },
  };
}
