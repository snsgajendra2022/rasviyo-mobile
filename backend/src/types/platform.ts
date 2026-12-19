import type { CurrencyCode, DietLabel, FulfillmentMode, UserRole } from '../types.js';

export type PlatformStatus =
  | 'CONNECTED'
  | 'DISCONNECTED'
  | 'SYNCHRONIZING'
  | 'AUTH_EXPIRED'
  | 'CONFIG_REQUIRED'
  | 'RATE_LIMITED'
  | 'MAINTENANCE'
  | 'FAILED';

export type PlatformCategory =
  | 'DIRECT_KHANA_KHAJANA'
  | 'AGGREGATOR_MARKETPLACE'
  | 'ONDC_NETWORK'
  | 'RESTAURANT_WEBSITE'
  | 'RESTAURANT_CHAIN'
  | 'CLOUD_KITCHEN'
  | 'INDEPENDENT_DELIVERY_APP'
  | 'POS_SYSTEM'
  | 'ERP_SYSTEM'
  | 'HOTEL_RESTAURANT'
  | 'QR_ORDERING'
  | 'CUSTOM_API';

export type OrderingModel =
  | 'DIRECT'
  | 'INTEGRATED_EXTERNAL'
  | 'RESTAURANT_WEBSITE'
  | 'REFERRAL_EXTERNAL'
  | 'ONDC';

export type AuthMethod = 'API_KEY' | 'OAUTH2_CLIENT_CREDENTIALS' | 'BEARER_TOKEN' | 'HMAC_SIGNED' | 'MTLS' | 'NONE';

export type PlatformCapabilityKey =
  | 'RESTAURANT_SYNC'
  | 'MENU_SYNC'
  | 'FOOD_ITEM_SYNC'
  | 'PRICE_SYNC'
  | 'AVAILABILITY_SYNC'
  | 'LOCATION_SYNC'
  | 'ORDER_PLACEMENT'
  | 'ORDER_CANCELLATION'
  | 'PAYMENT_VERIFICATION'
  | 'REFUND_PROCESSING'
  | 'DELIVERY_TRACKING'
  | 'CUSTOMER_SUPPORT'
  | 'SETTLEMENT_RECONCILIATION'
  | 'EXTERNAL_CHECKOUT'
  | 'REFERRAL_REDIRECTION';

export type AuthorizationStatus = 'AUTHORIZED' | 'SANDBOX_DEMO' | 'PENDING_AUTHORIZATION' | 'REVOKED';

export type DeliveryOwner = 'KHANA_KHAJANA' | 'RESTAURANT' | 'EXTERNAL_PLATFORM';

export type NormalizedOrderStatus =
  | 'PAYMENT_PENDING'
  | 'ORDER_PLACED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'RIDER_ASSIGNED'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'REJECTED'
  | 'CANCELLED'
  | 'FAILED'
  | 'REFUNDED';

export type SyncType =
  | 'FULL'
  | 'INCREMENTAL'
  | 'SCHEDULED'
  | 'MANUAL'
  | 'WEBHOOK'
  | 'LOCATION'
  | 'RESTAURANT'
  | 'MENU'
  | 'PRICE_ONLY'
  | 'AVAILABILITY_ONLY'
  | 'ORDER_STATUS';

export type SyncJobState = 'QUEUED' | 'RUNNING' | 'PAUSED' | 'COMPLETED' | 'FAILED' | 'CANCELLED';

export type IntegrationPermission =
  | 'PLATFORM_INTEGRATION_MANAGE'
  | 'CREDENTIAL_MANAGE'
  | 'INTEGRATION_TEST'
  | 'LOCATION_MANAGE'
  | 'RESTAURANT_APPROVE'
  | 'RESTAURANT_MAPPING'
  | 'MENU_MAPPING'
  | 'SYNC_MANAGE'
  | 'ORDER_MANAGE'
  | 'PAYMENT_MANAGE'
  | 'COMMISSION_MANAGE'
  | 'SETTLEMENT_MANAGE'
  | 'REFUND_MANAGE'
  | 'REPORTING_VIEW'
  | 'AUDIT_VIEW';

// ==================== GEOGRAPHY HIERARCHY ====================
// Country -> State -> District -> City -> Locality -> PIN Code -> Delivery Zone -> Restaurant -> Branch

export interface Country {
  id: string;
  tenantId: string;
  name: string;
  code: string; // ISO-3166-1 alpha-2 e.g. IN
  currency: string;
  currencySymbol: string;
  callingCode: string;
  defaultLanguage: string;
  supportedLanguages: string[];
  timezone: string;
  taxRateBps: number; // e.g. 500 = 5% GST
  taxLabel: string;
  active: boolean;
  enabledPlatformIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface StateRegion {
  id: string;
  tenantId: string;
  countryId: string;
  name: string;
  code: string;
  isUnionTerritory: boolean;
  regionalSettings: { defaultLanguage: string; taxOverrideBps?: number };
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface District {
  id: string;
  tenantId: string;
  countryId: string;
  stateId: string;
  name: string;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface City {
  id: string;
  tenantId: string;
  countryId: string;
  stateId: string;
  districtId: string;
  name: string;
  tier: 'METRO' | 'TIER_1' | 'TIER_2' | 'TIER_3' | 'TOWN' | 'VILLAGE';
  lat: number;
  lng: number;
  activeDeliveryPartners: number;
  pricingRule?: { baseDeliveryFeeMinor: number; minOrderMinor: number };
  commissionOverrideBps?: number | null;
  cityOffers: string[];
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface Locality {
  id: string;
  tenantId: string;
  cityId: string;
  name: string;
  lat: number;
  lng: number;
  pinCode: string;
  serviceableRadiusKm: number;
  deliveryZoneId: string;
  deliveryAvailable: boolean;
  active: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface PostalCode {
  id: string;
  tenantId: string;
  code: string;
  cityId: string;
  localityId: string;
  deliveryZoneId: string;
  active: boolean;
}

export interface GeoDeliveryZone {
  id: string;
  tenantId: string;
  cityId: string;
  name: string;
  centerLat: number;
  centerLng: number;
  radiusKm: number;
  baseDeliveryFeeMinor: number;
  codEnabled: boolean;
  maxCodMinor: number;
  active: boolean;
}

// ==================== PLATFORM INTEGRATIONS ====================

export interface PlatformCredential {
  id: string;
  platformId: string;
  keyRef: string;
  label: string;
  authMethod: AuthMethod;
  clientId?: string;
  encryptedApiKey?: string;
  encryptedClientSecret?: string;
  encryptedAccessToken?: string;
  encryptedRefreshToken?: string;
  maskedPreview: string;
  tokenExpiresAt?: string;
  oauthTokenUrl?: string;
  oauthScope?: string;
  rotatedAt: string;
  revokedAt?: string;
  status: 'ACTIVE' | 'EXPIRED' | 'REVOKED';
}

export interface PlatformApiConfig {
  platformId: string;
  baseUrl: string;
  apiVersion: string;
  authMethod: AuthMethod;
  timeoutMs: number;
  rateLimitPerMinute: number;
  retryMaxAttempts: number;
  retryBackoffMs: number;
  endpoints: {
    health?: string;
    restaurants?: string;
    menus?: string;
    prices?: string;
    availability?: string;
    quote?: string;
    orders?: string;
    tracking?: string;
  };
}

export interface PlatformWebhookConfig {
  id: string;
  platformId: string;
  webhookUrl: string;
  encryptedSigningSecret: string;
  maskedSecret: string;
  verifySignature: boolean;
  subscribedEvents: string[];
  lastReceivedAt?: string;
  lastVerifiedOk?: boolean;
  active: boolean;
}

export interface PlatformRateLimitState {
  platformId: string;
  limitPerMinute: number;
  usedThisMinute: number;
  windowStartedAt: string;
  throttledCount: number;
  circuitBreakerState: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  consecutiveFailures: number;
  circuitOpenedAt?: string;
}

export interface PlatformLocationMapping {
  id: string;
  platformId: string;
  countryIds: string[];
  stateIds: string[];
  districtIds: string[];
  cityIds: string[];
  localityIds: string[];
  pinCodes: string[];
  deliveryZoneIds: string[];
  externalLocationMap: Record<string, string>; // internalCityId/pin -> external location ID
  deliveryRadiusKm: number;
  deliveryAvailable: boolean;
  pickupAvailable: boolean;
  externalCheckoutAvailable: boolean;
  updatedAt: string;
}

export interface FieldMappingRule {
  id: string;
  platformId: string;
  entityType: 'RESTAURANT' | 'MENU_ITEM' | 'CATEGORY' | 'ORDER' | 'PRICE';
  sourceField: string;
  targetField: string;
  transform: 'DIRECT' | 'MINOR_UNITS_X100' | 'UPPERCASE' | 'DIET_ENUM' | 'STATUS_ENUM';
  required: boolean;
}

export interface PlatformIntegration {
  id: string;
  tenantId: string;
  code: string;
  name: string;
  logo: string;
  description: string;
  websiteUrl: string;
  supportEmail: string;
  supportPhone: string;
  category: PlatformCategory;
  organization: string;
  ownerName: string;
  adapterKey: string;
  isSandbox: boolean;
  authorizationStatus: AuthorizationStatus;
  status: PlatformStatus;
  enabled: boolean;
  maintenanceMode: boolean;
  maintenanceMessage?: string;
  orderingModels: OrderingModel[];
  capabilities: PlatformCapabilityKey[];
  syncScheduleMinutes: number;
  lastSyncAt: string | null;
  totalApiRequests: number;
  successfulApiRequests: number;
  failedApiRequests: number;
  avgLatencyMs: number;
  createdAt: string;
  updatedAt: string;
}

export interface AvailableIntegrationTemplate {
  code: string;
  name: string;
  logo: string;
  category: PlatformCategory;
  adapterKey: string;
  authorizationStatus: AuthorizationStatus;
  isSandbox: boolean;
  supportedOrderingModels: OrderingModel[];
  defaultCapabilities: PlatformCapabilityKey[];
  description: string;
  commercialNote: string;
  defaultBaseUrl: string;
}

// ==================== UNIVERSAL RESTAURANT MASTER & CATALOG ====================

export interface RestaurantMaster {
  id: string;
  tenantId: string;
  brandId: string;
  name: string;
  logo: string;
  coverImage: string;
  description: string;
  cuisines: string[];
  verifiedBusinessId: string; // FSSAI / GSTIN
  verificationStatus: 'VERIFIED' | 'PENDING_REVIEW' | 'FLAGGED';
  pureVeg: boolean;
  rating: number;
  ratingCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface RestaurantBranch {
  id: string;
  tenantId: string;
  restaurantMasterId: string;
  legacyOutletId?: string;
  branchName: string;
  countryId: string;
  stateId: string;
  districtId: string;
  cityId: string;
  localityId: string;
  pinCode: string;
  deliveryZoneId: string;
  address: string;
  lat: number;
  lng: number;
  hoursLabel: string;
  isOpen: boolean;
  sponsored: boolean;
  menuVersion: number;
  lastSyncedAt: string;
}

export interface PlatformRestaurantMapping {
  id: string;
  platformId: string;
  restaurantMasterId: string;
  branchId: string;
  externalRestaurantId: string;
  externalBranchId: string;
  matchConfidence: number; // 0-100
  matchSignals: string[];
  status: 'APPROVED' | 'PENDING_MANUAL_REVIEW' | 'REJECTED';
  lastSyncedAt: string;
}

export interface MenuCategory {
  id: string;
  name: string;
  slug: string;
  isSystemMaster: boolean;
  displayOrder: number;
  active: boolean;
}

export interface PlatformCategoryMapping {
  id: string;
  platformId: string;
  externalCategoryName: string;
  sourceClassification: string;
  masterCategoryId: string | null;
  suggestedMasterCategoryId: string | null;
  confidence: number;
  status: 'APPROVED' | 'SUGGESTED' | 'UNMAPPED';
  updatedAt: string;
}

export interface UniversalFoodItem {
  id: string;
  tenantId: string;
  restaurantMasterId: string;
  branchId: string;
  name: string;
  description: string;
  image: string;
  cuisine: string;
  masterCategoryId: string;
  subcategory?: string;
  dietLabel: DietLabel;
  allergens: string[];
  prepTimeMinutes: number;
  variants: { id: string; label: string; priceDeltaMinor: number; available: boolean }[];
  addons: { id: string; label: string; priceDeltaMinor: number; available: boolean }[];
  createdAt: string;
  updatedAt: string;
}

export interface PlatformFoodOffer {
  id: string;
  platformId: string;
  platformName: string;
  platformCode: string;
  isSandbox: boolean;
  orderingModel: OrderingModel;
  foodItemId: string;
  restaurantMasterId: string;
  branchId: string;
  externalFoodItemId: string;
  available: boolean;
  basePriceMinor: number;
  discountedPriceMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  platformFeeMinor: number;
  taxBps: number;
  applicableOfferText?: string;
  estimatedDeliveryMinutes: number;
  referralCheckoutUrl?: string;
  sourceAttribution: string;
  lastSyncedAt: string;
}

export interface PlatformPriceHistoryEntry {
  id: string;
  offerId: string;
  platformId: string;
  foodItemId: string;
  oldPriceMinor: number;
  newPriceMinor: number;
  recordedAt: string;
}

// ==================== SYNC, HEALTH, ERRORS ====================

export interface IntegrationSyncJob {
  id: string;
  platformId: string;
  syncType: SyncType;
  trigger: 'MANUAL' | 'SCHEDULED' | 'WEBHOOK' | 'RETRY';
  state: SyncJobState;
  progressPercent: number;
  recordsProcessed: number;
  recordsCreated: number;
  recordsUpdated: number;
  recordsFailed: number;
  locationScope?: string;
  startedAt: string;
  completedAt?: string;
  triggeredBy: string;
  summary?: string;
}

export interface IntegrationSyncLog {
  id: string;
  jobId?: string;
  platformId: string;
  level: 'INFO' | 'WARN' | 'ERROR';
  operation: string;
  message: string;
  httpStatus?: number;
  latencyMs?: number;
  createdAt: string;
}

export interface IntegrationErrorRecord {
  id: string;
  platformId: string;
  jobId?: string;
  entityType: 'RESTAURANT' | 'MENU' | 'PRICE' | 'AVAILABILITY' | 'ORDER' | 'PAYMENT' | 'WEBHOOK' | 'AUTH';
  entityRef: string;
  errorCode: string;
  message: string;
  retryable: boolean;
  retryCount: number;
  maxRetries: number;
  status: 'OPEN' | 'RETRYING' | 'RESOLVED' | 'DEAD_LETTER';
  payloadSnapshot?: Record<string, unknown>;
  createdAt: string;
  lastAttemptAt: string;
}

export interface IntegrationHealthCheck {
  id: string;
  platformId: string;
  status: PlatformStatus;
  latencyMs: number;
  httpStatus: number;
  authValid: boolean;
  message: string;
  checkedAt: string;
}

// ==================== UNIVERSAL ORDERS, COMMISSIONS, SETTLEMENTS ====================

export interface UniversalOrder {
  id: string;
  publicRef: string;
  tenantId: string;
  customerId: string;
  platformId: string;
  platformName: string;
  isSandbox: boolean;
  orderingModel: OrderingModel;
  restaurantMasterId: string;
  restaurantName: string;
  branchId: string;
  branchName: string;
  countryId: string;
  stateId: string;
  districtId: string;
  cityId: string;
  pinCode: string;
  externalOrderId: string | null;
  status: NormalizedOrderStatus;
  externalStatus: string | null;
  deliveryOwner: DeliveryOwner;
  fulfillmentMode: FulfillmentMode;
  paymentModel: 'KHANA_KHAJANA' | 'DIRECT_RESTAURANT' | 'EXTERNAL_PLATFORM' | 'EXTERNAL_CHECKOUT';
  paymentMethod: 'UPI' | 'CARD' | 'COD' | 'WALLET' | 'EXTERNAL';
  paymentState: 'PENDING' | 'CAPTURED' | 'COD_DUE' | 'COD_COLLECTED' | 'FAILED' | 'REFUNDED';
  currency: CurrencyCode;
  items: {
    foodItemId: string;
    name: string;
    quantity: number;
    unitPriceMinor: number;
    lineTotalMinor: number;
  }[];
  foodSubtotalMinor: number;
  packagingMinor: number;
  deliveryFeeMinor: number;
  platformFeeMinor: number;
  taxMinor: number;
  discountMinor: number;
  totalMinor: number;
  commissionMinor: number;
  commissionRuleId: string | null;
  restaurantPayableMinor: number;
  externalPlatformPayableMinor: number;
  riderPayableMinor: number;
  refundedMinor: number;
  settlementStatus: 'UNSETTLED' | 'PENDING_BATCH' | 'SETTLED';
  estimatedDeliveryMinutes: number;
  trackingSupported: boolean;
  riderInfo: {
    name?: string;
    phoneMasked?: string;
    lat?: number;
    lng?: number;
    locationProvidedBySource: boolean;
    updatedAt?: string;
  } | null;
  deliveryProof?: string;
  events: {
    id: string;
    status: NormalizedOrderStatus;
    externalStatus?: string | null;
    note: string;
    actor: string;
    createdAt: string;
  }[];
  createdAt: string;
  updatedAt: string;
}

export interface ReferralTransaction {
  id: string;
  customerId: string;
  platformId: string;
  platformName: string;
  restaurantMasterId: string;
  branchId: string;
  foodItemId?: string;
  referralUrl: string;
  estimatedAmountMinor?: number;
  status: 'CLICKED' | 'CONFIRMED_EXTERNAL' | 'SETTLED';
  commissionMinor: number;
  createdAt: string;
}

export interface CommissionRule {
  id: string;
  name: string;
  revenueModel: 'ORDER_COMMISSION' | 'SUBSCRIPTION' | 'FIXED_INTEGRATION_FEE' | 'REFERRAL_COMMISSION' | 'PROMOTIONAL';
  scopeLevel: 'RESTAURANT' | 'PLATFORM' | 'CITY' | 'STATE' | 'COUNTRY';
  scopeId: string;
  scopeLabel: string;
  rateBps: number; // e.g. 1200 = 12%
  fixedFeeMinor: number;
  effectiveFrom: string;
  effectiveTo: string | null;
  agreementRef?: string;
  active: boolean;
  version: number;
  createdBy: string;
  createdAt: string;
  history: { version: number; rateBps: number; fixedFeeMinor: number; changedAt: string; changedBy: string; note: string }[];
}

export interface PlatformSettlement {
  id: string;
  platformId: string;
  platformName: string;
  periodStart: string;
  periodEnd: string;
  orderCount: number;
  grossOrderValueMinor: number;
  commissionMinor: number;
  refundsMinor: number;
  netPayableMinor: number;
  currency: CurrencyCode;
  status: 'DRAFT' | 'APPROVED' | 'SETTLED' | 'RECONCILIATION_REQUIRED';
  reconciledBy?: string;
  settledAt?: string;
  createdAt: string;
}

export interface IntegrationAuditLog {
  id: string;
  actorId: string;
  actorRole: UserRole;
  platformId?: string;
  action: string;
  resourceType: string;
  resourceId: string;
  details?: string;
  requestId: string;
  createdAt: string;
}

export interface PermissionMatrixEntry {
  role: UserRole;
  permissions: IntegrationPermission[];
}
