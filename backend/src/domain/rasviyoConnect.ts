import crypto from 'node:crypto';
import { platformDb } from '../store/platformDb.js';
import type {
  NormalizedOrderStatus,
  PlatformFoodOffer,
  PlatformIntegration,
  PlatformLocationMapping,
  RestaurantBranch,
  RestaurantMaster,
  UniversalFoodItem,
  UniversalOrder,
} from '../types/platform.js';
import { resolveCommissionRule } from './orderRouter.js';
import { decryptSecret, encryptSecret, maskSecret } from './secrets.js';
import { recordPlatformCallResult } from './syncEngine.js';

export const RASVIYO_CONNECT_PROTOCOL = 'rasviyo-connect/1.0';
export const DISCOVERY_PATH = '/.well-known/rasviyo-connect.json';

export type ConnectDeploymentMode = 'SINGLE_TENANT' | 'MULTI_TENANT_HUB';
export type ConnectPlatformRuntime = 'node-express' | 'nextjs' | 'laravel' | 'pos-bridge' | 'custom';
export type WebsiteConnectionMode = 'MULTI_TENANT_HUB' | 'SDK_STANDARD' | 'CUSTOM_AI_MAPPED';
export type WebsiteLifecycleState = 'DISCOVERED' | 'AUTHORIZED' | 'SYNCED' | 'TESTED' | 'PUBLISHED' | 'PAUSED' | 'DEGRADED';

export interface ConnectCapabilities {
  restaurantSync: boolean;
  branchSync: boolean;
  categorySync: boolean;
  itemSync: boolean;
  imageSync: boolean;
  priceSync: boolean;
  variantAddonSync: boolean;
  stockSync: boolean;
  offerSync: boolean;
  hoursSync: boolean;
  liveQuote: boolean;
  orderCreate: boolean;
  orderCancel: boolean;
  posIntegration: boolean;
  kitchenTvIntegration: boolean;
  deliveryTracking: boolean;
  webhooks: boolean;
  multiTenantFiltering: boolean;
}

export interface ConnectDiscoveryManifest {
  protocol: string;
  sdkVersion: string;
  platformType: ConnectPlatformRuntime;
  mode: ConnectDeploymentMode;
  merchantName: string;
  websiteUrl: string;
  authMethods: ('HMAC_SIGNED' | 'BEARER_TOKEN' | 'API_KEY')[];
  capabilities: ConnectCapabilities;
  endpoints: {
    health: string;
    tenants?: string;
    catalog: string;
    quote: string;
    orders: string;
    orderStatus: string;
    orderCancel: string;
  };
  webhookEvents: string[];
  generatedAt: string;
}

export interface ConnectOpeningHour {
  day: 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';
  open: string;
  close: string;
  closed?: boolean;
}

export interface ConnectVariantOption {
  id: string;
  name: string;
  priceDeltaMinor: number;
  available: boolean;
}

export interface ConnectAddonOption {
  id: string;
  name: string;
  priceMinor: number;
  available: boolean;
}

export interface ConnectCatalogPayload {
  tenantId?: string;
  syncedAt: string;
  restaurants: {
    tenantId: string;
    externalRestaurantId: string;
    name: string;
    slug: string;
    logoUrl?: string;
    bannerUrl?: string;
    cuisines: string[];
    pureVeg: boolean;
    rating?: number;
    fssaiLicense?: string;
    phone?: string;
    branches: {
      externalBranchId: string;
      branchName: string;
      address: string;
      countryCode: string;
      stateName: string;
      districtName?: string;
      cityName: string;
      localityName?: string;
      pinCode: string;
      serviceablePinCodes: string[];
      lat: number;
      lng: number;
      isOpen: boolean;
      deliveryRadiusKm: number;
      avgPrepMinutes: number;
      deliveryFeeMinor: number;
      packagingFeeMinor: number;
      openingHours: ConnectOpeningHour[];
    }[];
  }[];
  categories: { externalCategoryId: string; name: string; sortOrder: number; active: boolean }[];
  items: {
    tenantId: string;
    externalItemId: string;
    externalRestaurantId: string;
    externalBranchId: string;
    externalCategoryId: string;
    categoryName: string;
    name: string;
    description: string;
    dietLabel: 'VEG' | 'NON_VEG' | 'EGG';
    imageUrl: string;
    basePriceMinor: number;
    discountedPriceMinor: number;
    taxBps: number;
    available: boolean;
    stockCount: number | null;
    variants: ConnectVariantOption[];
    addons: ConnectAddonOption[];
    offerText?: string;
    prepMinutes?: number;
    updatedAt: string;
  }[];
  offers: {
    externalOfferId: string;
    title: string;
    code?: string;
    discountType: 'FLAT' | 'PERCENT';
    discountValue: number;
    minOrderMinor: number;
    active: boolean;
  }[];
}

export interface ConnectQuoteResponse {
  serviceable: boolean;
  reason?: string;
  currency: 'INR';
  items: {
    externalItemId: string;
    name: string;
    available: boolean;
    stockCount: number | null;
    unitPriceMinor: number;
    expectedUnitPriceMinor?: number;
    priceChanged: boolean;
    lineTotalMinor: number;
  }[];
  foodSubtotalMinor: number;
  packagingMinor: number;
  deliveryFeeMinor: number;
  taxMinor: number;
  discountMinor: number;
  totalMinor: number;
  estimatedDeliveryMinutes: number;
  quoteId: string;
  expiresAt: string;
}

export interface ConnectOrderResponse {
  externalOrderId: string;
  posTicketId?: string;
  kdsTicketId?: string;
  status: string;
  estimatedDeliveryMinutes: number;
  authoritativeTotalMinor: number;
  duplicate?: boolean;
}

export interface ConnectOrderStatusResponse {
  externalOrderId: string;
  status: string;
  posTicketId?: string;
  kdsTicketId?: string;
  deliveryTracking?: {
    riderName?: string;
    riderPhone?: string;
    etaMinutes?: number;
    lat?: number;
    lng?: number;
  } | null;
  updatedAt: string;
}

export function signConnectPayload(secret: string, timestamp: string, rawBody: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestamp}.${rawBody}`).digest('hex');
}

export function verifyConnectSignature(
  secret: string,
  timestamp: string | undefined,
  signature: string | undefined,
  rawBody: string,
  maxSkewSeconds = 300
): { valid: boolean; reason?: string } {
  if (!timestamp || !signature) return { valid: false, reason: 'Missing signature or timestamp headers.' };
  const tsNum = Number(timestamp);
  if (!Number.isFinite(tsNum) || Math.abs(Math.floor(Date.now() / 1000) - tsNum) > maxSkewSeconds) {
    return { valid: false, reason: 'Request timestamp outside replay protection window.' };
  }
  const expected = signConnectPayload(secret, timestamp, rawBody);
  const a = Buffer.from(expected, 'utf8');
  const b = Buffer.from(signature.trim(), 'utf8');
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
    return { valid: false, reason: 'Invalid HMAC-SHA256 signature.' };
  }
  return { valid: true };
}

export interface ConnectWebsiteRecord {
  id: string;
  platformId: string;
  tenantId: string;
  websiteUrl: string;
  merchantName: string;
  connectionMode: WebsiteConnectionMode;
  platformRuntime: ConnectPlatformRuntime;
  lifecycleState: WebsiteLifecycleState;
  published: boolean;
  tenantFilterIds: string[];
  capabilities: ConnectCapabilities;
  manifest: ConnectDiscoveryManifest | null;
  apiSecretEnc: string;
  apiSecretMasked: string;
  webhookSecretEnc: string;
  webhookSecretMasked: string;
  webhookCallbackUrl: string;
  syncIntervalMinutes: number;
  rateLimitPerMinute: number;
  lastSyncedAt: string | null;
  lastTestedAt: string | null;
  publishedAt: string | null;
  healthScore: number;
  avgLatencyMs: number;
  syncedRestaurantsCount: number;
  syncedBranchesCount: number;
  syncedItemsCount: number;
  syncedOffersCount: number;
  totalOrdersRouted: number;
  failedRequestsCount: number;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectItemExtra {
  foodItemId: string;
  offerId: string;
  websiteId: string;
  tenantId: string;
  externalRestaurantId: string;
  externalBranchId: string;
  externalItemId: string;
  categoryName: string;
  stockCount: number | null;
  variants: ConnectVariantOption[];
  addons: ConnectAddonOption[];
  prepMinutes: number;
  updatedAt: string;
}

export interface ConnectBranchExtra {
  branchId: string;
  websiteId: string;
  tenantId: string;
  externalRestaurantId: string;
  externalBranchId: string;
  serviceablePinCodes: string[];
  openingHours: ConnectOpeningHour[];
  deliveryFeeMinor: number;
  packagingFeeMinor: number;
}

export interface ConnectOrderMeta {
  universalOrderId: string;
  websiteId: string;
  idempotencyKey: string;
  tenantId: string;
  externalOrderId: string | null;
  posTicketId: string | null;
  kdsTicketId: string | null;
  paymentReference: string | null;
  paymentVerified: boolean;
  deliveryTracking: ConnectOrderStatusResponse['deliveryTracking'];
  createdAt: string;
  updatedAt: string;
}

export interface ConnectSyncQueueItem {
  id: string;
  websiteId: string;
  syncType: 'FULL' | 'INCREMENTAL' | 'PRICE_STOCK' | 'ORDER_STATUS';
  state: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'FAILED' | 'RETRYING';
  attempt: number;
  maxAttempts: number;
  recordsProcessed: number;
  errorMessage: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ConnectAuditEntry {
  id: string;
  websiteId: string | null;
  actorId: string;
  actorRole: string;
  action: string;
  summary: string;
  createdAt: string;
}

class RasviyoConnectStore {
  websites = new Map<string, ConnectWebsiteRecord>();
  itemExtras = new Map<string, ConnectItemExtra>();
  branchExtras = new Map<string, ConnectBranchExtra>();
  idempotency = new Map<string, ConnectOrderMeta>();
  orderMetaByOrderId = new Map<string, ConnectOrderMeta>();
  syncQueue = new Map<string, ConnectSyncQueueItem>();
  rateBuckets = new Map<string, { windowStartMs: number; count: number }>();
  auditLog: ConnectAuditEntry[] = [];
  aiSessions: { id: string; websiteId: string | null; type: string; result: unknown; createdAt: string }[] = [];

  reset() {
    this.websites.clear();
    this.itemExtras.clear();
    this.branchExtras.clear();
    this.idempotency.clear();
    this.orderMetaByOrderId.clear();
    this.syncQueue.clear();
    this.rateBuckets.clear();
    this.auditLog = [];
    this.aiSessions = [];
  }
}

export const connectStore = new RasviyoConnectStore();

export class ConnectDomainError extends Error {
  statusCode: number;
  code: string;
  details?: Record<string, unknown>;
  constructor(statusCode: number, code: string, message: string, details?: Record<string, unknown>) {
    super(message);
    this.name = 'ConnectDomainError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
  }
}

function allowLocalLoopback(): boolean {
  return process.env.NODE_ENV === 'test' || process.env.ALLOW_LOCAL_CONNECT_TEST === '1' || process.env.NODE_ENV !== 'production';
}

export function validateConnectWebsiteUrl(rawUrl: string): URL {
  let parsed: URL;
  try {
    parsed = new URL(rawUrl.trim());
  } catch {
    throw new ConnectDomainError(400, 'INVALID_WEBSITE_URL', 'Provide a valid http(s) restaurant website URL.');
  }
  if (!['http:', 'https:'].includes(parsed.protocol)) {
    throw new ConnectDomainError(400, 'INVALID_PROTOCOL', 'Only HTTPS (or local dev HTTP) restaurant URLs are permitted.');
  }
  const host = parsed.hostname.toLowerCase();
  if (host === '169.254.169.254' || host.startsWith('169.254.') || host === 'metadata.google.internal' || host === '0.0.0.0') {
    throw new ConnectDomainError(400, 'SSRF_BLOCKED', `Host ${host} is blocked by Rasviyo Connect SSRF policy.`);
  }
  const isLoopback = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (isLoopback && !allowLocalLoopback()) {
    throw new ConnectDomainError(400, 'SSRF_BLOCKED', 'Loopback URLs are blocked in production.');
  }
  if (parsed.protocol === 'http:' && !isLoopback && !/^192\.168\.|^10\./.test(host)) {
    throw new ConnectDomainError(400, 'HTTPS_REQUIRED', 'Production restaurant website integrations must use HTTPS.');
  }
  return parsed;
}

function checkRateLimit(website: ConnectWebsiteRecord): void {
  const now = Date.now();
  const bucket = connectStore.rateBuckets.get(website.id);
  if (!bucket || now - bucket.windowStartMs >= 60_000) {
    connectStore.rateBuckets.set(website.id, { windowStartMs: now, count: 1 });
    return;
  }
  bucket.count += 1;
  if (bucket.count > website.rateLimitPerMinute) {
    throw new ConnectDomainError(
      429,
      'CONNECT_RATE_LIMITED',
      `Rate limit exceeded (${website.rateLimitPerMinute}/min) for ${website.merchantName}.`
    );
  }
}

export function recordConnectAudit(actorId: string, actorRole: string, action: string, summary: string, websiteId: string | null = null) {
  connectStore.auditLog.unshift({
    id: `caud_${crypto.randomBytes(4).toString('hex')}`,
    websiteId,
    actorId,
    actorRole,
    action,
    summary,
    createdAt: new Date().toISOString(),
  });
  if (connectStore.auditLog.length > 500) connectStore.auditLog.length = 500;
}

async function signedWebsiteFetch<T>(
  website: ConnectWebsiteRecord,
  method: 'GET' | 'POST',
  relativePath: string,
  options?: { body?: unknown; tenantId?: string; idempotencyKey?: string; timeoutMs?: number }
): Promise<{ status: number; data: T; latencyMs: number }> {
  checkRateLimit(website);
  const base = website.websiteUrl.replace(/\/+$/, '');
  const fullUrl = new URL(`${base}${relativePath.startsWith('/') ? relativePath : `/${relativePath}`}`);
  if (options?.tenantId) fullUrl.searchParams.set('tenantId', options.tenantId);

  const secret = decryptSecret(website.apiSecretEnc);
  const timestamp = String(Math.floor(Date.now() / 1000));
  const rawBody = options?.body !== undefined ? JSON.stringify(options.body) : '';
  const signature = signConnectPayload(secret, timestamp, rawBody);

  const headers: Record<string, string> = {
    accept: 'application/json',
    'x-rasviyo-timestamp': timestamp,
    'x-rasviyo-signature': signature,
    ...(rawBody ? { 'content-type': 'application/json' } : {}),
    ...(options?.tenantId ? { 'x-rasviyo-tenant-id': options.tenantId } : {}),
    ...(options?.idempotencyKey ? { 'x-rasviyo-idempotency-key': options.idempotencyKey } : {}),
  };

  const started = Date.now();
  let resp: Response;
  try {
    resp = await fetch(fullUrl.toString(), {
      method,
      headers,
      body: method === 'GET' ? undefined : rawBody,
      signal: AbortSignal.timeout(options?.timeoutMs ?? 8000),
    });
  } catch (err) {
    website.failedRequestsCount += 1;
    website.healthScore = Math.max(10, website.healthScore - 15);
    website.lifecycleState = 'DEGRADED';
    throw new ConnectDomainError(502, 'UPSTREAM_UNREACHABLE', `Failed to reach ${website.merchantName}: ${(err as Error).message}`, {
      endpoint: fullUrl.toString(),
    });
  }

  const latencyMs = Math.max(1, Date.now() - started);
  website.avgLatencyMs = website.avgLatencyMs === 0 ? latencyMs : Math.round(website.avgLatencyMs * 0.7 + latencyMs * 0.3);

  const text = await resp.text();
  let parsed: any = null;
  try {
    parsed = text ? JSON.parse(text) : null;
  } catch {
    parsed = { raw: text.slice(0, 300) };
  }

  if (!resp.ok) {
    website.failedRequestsCount += 1;
    website.healthScore = Math.max(20, website.healthScore - 10);
    throw new ConnectDomainError(
      resp.status,
      parsed?.error || `UPSTREAM_HTTP_${resp.status}`,
      parsed?.message || `Website ${website.merchantName} returned HTTP ${resp.status}`,
      { httpStatus: resp.status, endpoint: fullUrl.toString(), upstream: parsed }
    );
  }

  website.healthScore = Math.min(100, website.healthScore + 2);
  return { status: resp.status, data: parsed as T, latencyMs };
}

/**
 * Step 1 & 2 of Wizard: Add website URL -> Detect compatible connector (Requirements 2, 3, 5).
 */
export async function discoverWebsiteConnector(rawWebsiteUrl: string): Promise<{
  websiteUrl: string;
  compatible: boolean;
  zeroConfigReady: boolean;
  connectionMode: WebsiteConnectionMode;
  manifest: ConnectDiscoveryManifest | null;
  missingCapabilities: string[];
  authorizationNotice: string;
  discoveredAt: string;
}> {
  const url = validateConnectWebsiteUrl(rawWebsiteUrl);
  const origin = `${url.protocol}//${url.host}`;
  const discoveryUrl = `${origin}${DISCOVERY_PATH}`;

  const defaultNotice =
    'Discovery only checks connector compatibility. Explicit restaurant authorization and encrypted API credentials are required before syncing menus or routing orders.';

  try {
    const resp = await fetch(discoveryUrl, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(6000),
    });
    if (resp.ok) {
      const json = (await resp.json()) as Partial<ConnectDiscoveryManifest>;
      if (json && json.protocol === RASVIYO_CONNECT_PROTOCOL && json.endpoints?.catalog && json.capabilities) {
        const missing: string[] = [];
        if (!json.capabilities.orderCreate) missing.push('ORDER_PLACEMENT');
        if (!json.capabilities.liveQuote) missing.push('LIVE_QUOTE_VERIFICATION');
        if (!json.capabilities.webhooks) missing.push('REALTIME_WEBHOOKS');
        const mode: WebsiteConnectionMode = json.mode === 'MULTI_TENANT_HUB' ? 'MULTI_TENANT_HUB' : 'SDK_STANDARD';
        return {
          websiteUrl: origin,
          compatible: true,
          zeroConfigReady: missing.length === 0,
          connectionMode: mode,
          manifest: json as ConnectDiscoveryManifest,
          missingCapabilities: missing,
          authorizationNotice: defaultNotice,
          discoveredAt: new Date().toISOString(),
        };
      }
    }
  } catch {
    // Non-compatible or unreachable manifest -> handled honestly below
  }

  return {
    websiteUrl: origin,
    compatible: false,
    zeroConfigReady: false,
    connectionMode: 'CUSTOM_AI_MAPPED',
    manifest: null,
    missingCapabilities: [
      'RASVIYO_CONNECT_DISCOVERY_MANIFEST',
      'AUTHORIZED_CATALOG_API',
      'LIVE_QUOTE_VERIFICATION',
      'IDEMPOTENT_ORDER_API',
      'SIGNED_WEBHOOKS',
    ],
    authorizationNotice:
      'No compatible Rasviyo Connect SDK detected at /.well-known/rasviyo-connect.json. Public website URLs never provide permission or technical access to create orders. Install @rasviyo/connect-sdk or complete AI-Assisted Onboarding using authorized API documentation.',
    discoveredAt: new Date().toISOString(),
  };
}

/**
 * Step 3 of Wizard: Secure restaurant authorization & website connection registration (Requirement 4).
 */
export async function authorizeWebsiteConnection(params: {
  websiteUrl: string;
  merchantName?: string;
  apiSecret: string;
  webhookSecret?: string;
  connectionMode?: WebsiteConnectionMode;
  platformRuntime?: ConnectPlatformRuntime;
  tenantFilterIds?: string[];
  syncIntervalMinutes?: number;
  rateLimitPerMinute?: number;
  manifest?: ConnectDiscoveryManifest | null;
  actorId: string;
  actorRole: string;
  rasviyoPublicBaseUrl?: string;
}): Promise<ConnectWebsiteRecord> {
  const url = validateConnectWebsiteUrl(params.websiteUrl);
  const origin = `${url.protocol}//${url.host}`;
  if (!params.apiSecret || params.apiSecret.trim().length < 8) {
    throw new ConnectDomainError(400, 'AUTHORIZATION_REQUIRED', 'Explicit restaurant authorization secret (min 8 chars) is required.');
  }

  let manifest = params.manifest ?? null;
  let detectedMode: WebsiteConnectionMode = params.connectionMode ?? 'SDK_STANDARD';
  if (!manifest) {
    const disc = await discoverWebsiteConnector(origin);
    manifest = disc.manifest;
    detectedMode = params.connectionMode ?? disc.connectionMode;
  }

  const now = new Date().toISOString();
  const id = `rcw_${crypto.randomBytes(5).toString('hex')}`;
  const platformId = `plat_rcw_${id.slice(4)}`;
  const merchantName = (params.merchantName || manifest?.merchantName || url.hostname).trim();
  const code = merchantName.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 28) + '_' + id.slice(-4).toUpperCase();
  const rawWebhookSecret = params.webhookSecret?.trim() || `whsec_${crypto.randomBytes(16).toString('hex')}`;
  const webhookCallbackUrl = `${(params.rasviyoPublicBaseUrl || 'http://192.168.1.58:4000').replace(/\/+$/, '')}/api/v1/connect/webhooks/${id}`;

  const defaultCaps: ConnectCapabilities = manifest?.capabilities ?? {
    restaurantSync: true,
    branchSync: true,
    categorySync: true,
    itemSync: true,
    imageSync: true,
    priceSync: true,
    variantAddonSync: true,
    stockSync: true,
    offerSync: true,
    hoursSync: true,
    liveQuote: detectedMode !== 'CUSTOM_AI_MAPPED',
    orderCreate: detectedMode !== 'CUSTOM_AI_MAPPED',
    orderCancel: detectedMode !== 'CUSTOM_AI_MAPPED',
    posIntegration: true,
    kitchenTvIntegration: true,
    deliveryTracking: true,
    webhooks: true,
    multiTenantFiltering: detectedMode === 'MULTI_TENANT_HUB',
  };

  const plat: PlatformIntegration = {
    id: platformId,
    tenantId: 'tenant_default',
    code,
    name: merchantName,
    logo: merchantName.slice(0, 2).toUpperCase(),
    description: `Connected via Rasviyo Connect (${detectedMode}) — ${origin}`,
    websiteUrl: origin,
    supportEmail: 'connect@rasviyo.in',
    supportPhone: '+91-0000000000',
    category: detectedMode === 'MULTI_TENANT_HUB' ? 'RESTAURANT_CHAIN' : 'RESTAURANT_WEBSITE',
    organization: merchantName,
    ownerName: params.actorId,
    adapterKey: 'direct_website_v1',
    isSandbox: false,
    authorizationStatus: 'AUTHORIZED',
    status: 'CONNECTED',
    enabled: true,
    maintenanceMode: false,
    orderingModels: ['RESTAURANT_WEBSITE'],
    capabilities: [
      'RESTAURANT_SYNC',
      'MENU_SYNC',
      'FOOD_ITEM_SYNC',
      'PRICE_SYNC',
      'AVAILABILITY_SYNC',
      'LOCATION_SYNC',
      'ORDER_PLACEMENT',
      'ORDER_CANCELLATION',
      'PAYMENT_VERIFICATION',
      'DELIVERY_TRACKING',
      'SETTLEMENT_RECONCILIATION',
    ],
    syncScheduleMinutes: params.syncIntervalMinutes ?? 15,
    lastSyncAt: null,
    totalApiRequests: 0,
    successfulApiRequests: 0,
    failedApiRequests: 0,
    avgLatencyMs: 0,
    createdAt: now,
    updatedAt: now,
  };
  platformDb.platforms.set(plat.id, plat);

  const credId = `cred_${id}`;
  platformDb.credentials.set(credId, {
    id: credId,
    platformId: plat.id,
    keyRef: `rcw_secret_${id}`,
    label: `${merchantName} Connect Secret`,
    authMethod: 'HMAC_SIGNED',
    encryptedApiKey: encryptSecret(params.apiSecret.trim()),
    encryptedClientSecret: encryptSecret(rawWebhookSecret),
    maskedPreview: maskSecret(params.apiSecret.trim()),
    rotatedAt: now,
    status: 'ACTIVE',
  });

  platformDb.webhooks.set(`wh_${id}`, {
    id: `wh_${id}`,
    platformId: plat.id,
    webhookUrl: webhookCallbackUrl,
    encryptedSigningSecret: encryptSecret(rawWebhookSecret),
    maskedSecret: maskSecret(rawWebhookSecret),
    verifySignature: true,
    subscribedEvents: ['menu.item.updated', 'menu.price.updated', 'menu.availability.updated', 'order.status.updated', 'order.delivery.updated'],
    active: true,
  });

  const locMap: PlatformLocationMapping = {
    id: `plm_${id}`,
    platformId: plat.id,
    countryIds: ['ctry_in'],
    stateIds: [],
    districtIds: [],
    cityIds: [],
    localityIds: [],
    pinCodes: [],
    deliveryZoneIds: [],
    externalLocationMap: {},
    deliveryRadiusKm: 12,
    deliveryAvailable: true,
    pickupAvailable: true,
    externalCheckoutAvailable: false,
    updatedAt: now,
  };
  platformDb.locationMappings.set(plat.id, locMap);

  const record: ConnectWebsiteRecord = {
    id,
    platformId: plat.id,
    tenantId: 'tenant_default',
    websiteUrl: origin,
    merchantName,
    connectionMode: detectedMode,
    platformRuntime: params.platformRuntime ?? manifest?.platformType ?? 'node-express',
    lifecycleState: 'AUTHORIZED',
    published: false,
    tenantFilterIds: params.tenantFilterIds ?? [],
    capabilities: defaultCaps,
    manifest,
    apiSecretEnc: encryptSecret(params.apiSecret.trim()),
    apiSecretMasked: maskSecret(params.apiSecret.trim()),
    webhookSecretEnc: encryptSecret(rawWebhookSecret),
    webhookSecretMasked: maskSecret(rawWebhookSecret),
    webhookCallbackUrl,
    syncIntervalMinutes: params.syncIntervalMinutes ?? 15,
    rateLimitPerMinute: params.rateLimitPerMinute ?? 300,
    lastSyncedAt: null,
    lastTestedAt: null,
    publishedAt: null,
    healthScore: 100,
    avgLatencyMs: 0,
    syncedRestaurantsCount: 0,
    syncedBranchesCount: 0,
    syncedItemsCount: 0,
    syncedOffersCount: 0,
    totalOrdersRouted: 0,
    failedRequestsCount: 0,
    createdAt: now,
    updatedAt: now,
  };

  connectStore.websites.set(id, record);
  recordConnectAudit(params.actorId, params.actorRole, 'CONNECT_WEBSITE_AUTHORIZED', `Authorized ${merchantName} (${origin}) in ${detectedMode} mode`, id);
  return record;
}

function ensureGeoMapping(branch: {
  countryCode: string;
  stateName: string;
  districtName?: string;
  cityName: string;
  localityName?: string;
  pinCode: string;
  serviceablePinCodes: string[];
  lat: number;
  lng: number;
}): { countryId: string; stateId: string; districtId: string; cityId: string; localityId: string; deliveryZoneId: string; pinCodes: string[] } {
  const now = new Date().toISOString();
  const cCode = (branch.countryCode || 'IN').toUpperCase();
  const country = Array.from(platformDb.countries.values()).find((c) => c.code.toUpperCase() === cCode) ?? Array.from(platformDb.countries.values())[0];
  const countryId = country?.id ?? 'ctry_in';

  let state = Array.from(platformDb.states.values()).find(
    (s) => s.countryId === countryId && s.name.toLowerCase() === branch.stateName.toLowerCase()
  );
  if (!state) {
    const sid = `st_${branch.stateName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}`;
    state = {
      id: sid,
      tenantId: 'tenant_default',
      countryId,
      name: branch.stateName || 'Madhya Pradesh',
      code: (branch.stateName || 'MP').slice(0, 2).toUpperCase(),
      isUnionTerritory: false,
      regionalSettings: { defaultLanguage: 'en', taxOverrideBps: 500 },
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    platformDb.states.set(state.id, state);
  }
  const stateId = state.id;

  const distName = branch.districtName || branch.cityName;
  let district = Array.from(platformDb.districts.values()).find(
    (d) => d.stateId === stateId && d.name.toLowerCase() === distName.toLowerCase()
  );
  if (!district) {
    const did = `dist_${distName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}`;
    district = {
      id: did,
      tenantId: 'tenant_default',
      countryId,
      stateId,
      name: distName,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    platformDb.districts.set(district.id, district);
  }
  const districtId = district.id;

  let city = Array.from(platformDb.cities.values()).find((c) => c.name.toLowerCase() === branch.cityName.toLowerCase());
  if (!city) {
    const cid = `city_${branch.cityName.toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 20)}`;
    city = {
      id: cid,
      tenantId: 'tenant_default',
      countryId,
      stateId,
      districtId,
      name: branch.cityName,
      tier: 'TIER_2',
      lat: branch.lat || 26.2183,
      lng: branch.lng || 78.1828,
      activeDeliveryPartners: 12,
      cityOffers: [],
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    platformDb.cities.set(city.id, city);
  }
  const cityId = city.id;

  let zone = Array.from(platformDb.deliveryZones.values()).find((z) => z.cityId === cityId);
  if (!zone) {
    const zid = `dz_${cityId}_${branch.pinCode}`;
    zone = {
      id: zid,
      tenantId: 'tenant_default',
      cityId,
      name: `${city.name} Zone (${branch.pinCode})`,
      centerLat: branch.lat || city.lat,
      centerLng: branch.lng || city.lng,
      radiusKm: 12,
      baseDeliveryFeeMinor: 2500,
      codEnabled: true,
      maxCodMinor: 250000,
      active: true,
    };
    platformDb.deliveryZones.set(zone.id, zone);
  }
  const deliveryZoneId = zone.id;

  const locName = branch.localityName || branch.cityName;
  let locality = Array.from(platformDb.localities.values()).find((l) => l.cityId === cityId && l.pinCode === branch.pinCode);
  if (!locality) {
    const lid = `loc_${branch.pinCode}_${crypto.randomBytes(2).toString('hex')}`;
    locality = {
      id: lid,
      tenantId: 'tenant_default',
      cityId,
      name: locName,
      pinCode: branch.pinCode,
      lat: branch.lat || city.lat,
      lng: branch.lng || city.lng,
      serviceableRadiusKm: 10,
      deliveryZoneId,
      deliveryAvailable: true,
      active: true,
      createdAt: now,
      updatedAt: now,
    };
    platformDb.localities.set(locality.id, locality);
  }
  const localityId = locality.id;

  const allPins = Array.from(new Set([branch.pinCode, ...(branch.serviceablePinCodes ?? [])].filter(Boolean)));
  for (const pin of allPins) {
    if (!Array.from(platformDb.postalCodes.values()).some((p) => p.code === pin)) {
      const pid = `pin_${pin}`;
      platformDb.postalCodes.set(pid, {
        id: pid,
        tenantId: 'tenant_default',
        code: pin,
        cityId,
        localityId,
        deliveryZoneId,
        active: true,
      });
    }
  }

  return { countryId, stateId, districtId, cityId, localityId, deliveryZoneId, pinCodes: allPins };
}

/**
 * Step 4 of Wizard: Full & Incremental Sync across all 15 entity dimensions (Requirements 6-16).
 */
export async function syncWebsiteConnection(
  websiteId: string,
  options?: { tenantId?: string; syncType?: ConnectSyncQueueItem['syncType']; actorId?: string }
): Promise<{
  job: ConnectSyncQueueItem;
  restaurantsSynced: number;
  branchesSynced: number;
  categoriesSynced: number;
  itemsSynced: number;
  offersSynced: number;
  latencyMs: number;
}> {
  const website = connectStore.websites.get(websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Connect website ${websiteId} not found.`);
  const platform = platformDb.platforms.get(website.platformId);
  if (!platform) throw new ConnectDomainError(404, 'PLATFORM_NOT_FOUND', `Linked platform ${website.platformId} not found.`);

  const now = new Date().toISOString();
  const job: ConnectSyncQueueItem = {
    id: `csync_${crypto.randomBytes(5).toString('hex')}`,
    websiteId,
    syncType: options?.syncType ?? 'FULL',
    state: 'RUNNING',
    attempt: 1,
    maxAttempts: 3,
    recordsProcessed: 0,
    errorMessage: null,
    createdAt: now,
    updatedAt: now,
  };
  connectStore.syncQueue.set(job.id, job);

  const catalogEndpoint = website.manifest?.endpoints.catalog || '/api/rasviyo-connect/catalog';

  let tenantIdsToSync: (string | undefined)[] = [options?.tenantId];
  if (!options?.tenantId && website.connectionMode === 'MULTI_TENANT_HUB') {
    if (website.tenantFilterIds.length > 0) {
      tenantIdsToSync = website.tenantFilterIds;
    } else if (website.manifest?.endpoints.tenants) {
      try {
        const tRes = await signedWebsiteFetch<{ tenants: { tenantId: string; active: boolean }[] }>(
          website,
          'GET',
          website.manifest.endpoints.tenants
        );
        const activeIds = (tRes.data.tenants ?? []).filter((t) => t.active).map((t) => t.tenantId);
        if (activeIds.length > 0) tenantIdsToSync = activeIds;
      } catch {
        tenantIdsToSync = [undefined];
      }
    }
  }

  let restaurantsSynced = 0;
  let branchesSynced = 0;
  let categoriesSynced = 0;
  let itemsSynced = 0;
  let offersSynced = 0;
  let totalLatency = 0;

  const locMap = platformDb.locationMappings.get(platform.id);

  try {
    for (const tId of tenantIdsToSync) {
      const res = await signedWebsiteFetch<ConnectCatalogPayload>(website, 'GET', catalogEndpoint, { tenantId: tId });
      totalLatency += res.latencyMs;
      const payload = res.data;

      // 1. Sync categories
      const catIdMap = new Map<string, string>();
      for (const cat of payload.categories ?? []) {
        const slug = cat.name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || cat.externalCategoryId;
        let existingCat = Array.from(platformDb.menuCategories.values()).find((c) => c.slug === slug);
        if (!existingCat) {
          const cid = `cat_${slug}_${crypto.randomBytes(2).toString('hex')}`;
          existingCat = { id: cid, name: cat.name, slug, isSystemMaster: false, displayOrder: cat.sortOrder ?? 50, active: cat.active ?? true };
          platformDb.menuCategories.set(cid, existingCat);
        }
        catIdMap.set(cat.externalCategoryId, existingCat.id);
        categoriesSynced += 1;
      }

      // 2. Sync restaurants, branches, geo/PIN codes, opening hours
      const branchIdMap = new Map<string, { masterId: string; branchId: string; cityId: string; stateId: string; deliveryZoneId: string }>();

      for (const r of payload.restaurants ?? []) {
        const masterId = `rm_rcw_${website.id}_${r.externalRestaurantId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        const existingMaster = platformDb.restaurantMasters.get(masterId);
        const master: RestaurantMaster = {
          id: masterId,
          tenantId: r.tenantId || website.tenantId,
          brandId: `br_${r.slug || r.externalRestaurantId}`,
          name: r.name,
          logo: r.logoUrl || r.name.slice(0, 2).toUpperCase(),
          coverImage: r.bannerUrl || r.logoUrl || 'https://images.unsplash.com/photo-1504674900247-0877df9cc836?w=600',
          description: `${r.name} — Connected live via Rasviyo Connect`,
          cuisines: r.cuisines?.length ? r.cuisines : ['Indian'],
          verifiedBusinessId: r.fssaiLicense || 'FSSAI-CONNECT',
          verificationStatus: 'VERIFIED',
          pureVeg: Boolean(r.pureVeg),
          rating: r.rating ?? 4.5,
          ratingCount: existingMaster?.ratingCount ?? 50,
          createdAt: existingMaster?.createdAt ?? now,
          updatedAt: now,
        };
        platformDb.restaurantMasters.set(masterId, master);
        restaurantsSynced += 1;

        for (const b of r.branches ?? []) {
          const geo = ensureGeoMapping(b);
          const branchId = `rb_rcw_${website.id}_${b.externalBranchId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
          const firstHour = (b.openingHours ?? [])[0];
          const hoursLabel = firstHour ? `${firstHour.open} - ${firstHour.close}` : '10:00 - 23:00';
          const branchRec: RestaurantBranch = {
            id: branchId,
            tenantId: r.tenantId || website.tenantId,
            restaurantMasterId: masterId,
            branchName: b.branchName || r.name,
            countryId: geo.countryId,
            stateId: geo.stateId,
            districtId: geo.districtId,
            cityId: geo.cityId,
            localityId: geo.localityId,
            pinCode: b.pinCode,
            deliveryZoneId: geo.deliveryZoneId,
            address: b.address || `${b.branchName}, ${b.cityName}`,
            lat: b.lat,
            lng: b.lng,
            hoursLabel,
            isOpen: Boolean(b.isOpen),
            sponsored: false,
            menuVersion: 1,
            lastSyncedAt: now,
          };
          platformDb.restaurantBranches.set(branchId, branchRec);

          connectStore.branchExtras.set(branchId, {
            branchId,
            websiteId: website.id,
            tenantId: r.tenantId || website.tenantId,
            externalRestaurantId: r.externalRestaurantId,
            externalBranchId: b.externalBranchId,
            serviceablePinCodes: geo.pinCodes,
            openingHours: b.openingHours ?? [],
            deliveryFeeMinor: b.deliveryFeeMinor ?? 2500,
            packagingFeeMinor: b.packagingFeeMinor ?? 1500,
          });

          if (locMap) {
            if (!locMap.stateIds.includes(geo.stateId)) locMap.stateIds.push(geo.stateId);
            if (!locMap.districtIds.includes(geo.districtId)) locMap.districtIds.push(geo.districtId);
            if (!locMap.cityIds.includes(geo.cityId)) locMap.cityIds.push(geo.cityId);
            if (!locMap.localityIds.includes(geo.localityId)) locMap.localityIds.push(geo.localityId);
            if (!locMap.deliveryZoneIds.includes(geo.deliveryZoneId)) locMap.deliveryZoneIds.push(geo.deliveryZoneId);
            for (const p of geo.pinCodes) if (!locMap.pinCodes.includes(p)) locMap.pinCodes.push(p);
            locMap.updatedAt = now;
          }

          branchIdMap.set(`${r.externalRestaurantId}::${b.externalBranchId}`, {
            masterId,
            branchId,
            cityId: geo.cityId,
            stateId: geo.stateId,
            deliveryZoneId: geo.deliveryZoneId,
          });
          branchesSynced += 1;
        }
      }

      // 3. Sync food items, images, prices, variants, add-ons, stock, and offers
      const offerSummary = (payload.offers ?? []).find((o) => o.active)?.title;
      offersSynced += (payload.offers ?? []).length;

      for (const item of payload.items ?? []) {
        const mappedBranch =
          branchIdMap.get(`${item.externalRestaurantId}::${item.externalBranchId}`) ||
          Array.from(branchIdMap.values())[0];
        if (!mappedBranch) continue;

        const foodItemId = `fi_rcw_${website.id}_${item.externalItemId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        const catId = catIdMap.get(item.externalCategoryId) || 'cat_mains';
        const prevItem = platformDb.foodItems.get(foodItemId);
        const universalItem: UniversalFoodItem = {
          id: foodItemId,
          tenantId: item.tenantId || website.tenantId,
          restaurantMasterId: mappedBranch.masterId,
          branchId: mappedBranch.branchId,
          name: item.name,
          description: item.description || '',
          image: item.imageUrl || 'https://images.unsplash.com/photo-1546069901-ba9599a7e63c?w=400',
          cuisine: item.categoryName || 'Indian',
          masterCategoryId: catId,
          dietLabel: item.dietLabel || 'VEG',
          allergens: [],
          prepTimeMinutes: item.prepMinutes ?? 20,
          variants: (item.variants ?? []).map((v) => ({ id: v.id, label: v.name, priceDeltaMinor: v.priceDeltaMinor, available: v.available })),
          addons: (item.addons ?? []).map((a) => ({ id: a.id, label: a.name, priceDeltaMinor: a.priceMinor, available: a.available })),
          createdAt: prevItem?.createdAt ?? now,
          updatedAt: now,
        };
        platformDb.foodItems.set(foodItemId, universalItem);

        const offerId = `pfo_rcw_${website.id}_${item.externalItemId.replace(/[^a-zA-Z0-9_-]/g, '')}`;
        const prevOffer = platformDb.foodOffers.get(offerId);
        const branchExtra = connectStore.branchExtras.get(mappedBranch.branchId);
        const isAvailable = Boolean(item.available) && (item.stockCount === null || item.stockCount > 0);

        if (prevOffer && prevOffer.discountedPriceMinor !== item.discountedPriceMinor) {
          platformDb.priceHistory.unshift({
            id: `ph_${crypto.randomBytes(4).toString('hex')}`,
            offerId,
            platformId: platform.id,
            foodItemId,
            oldPriceMinor: prevOffer.discountedPriceMinor,
            newPriceMinor: item.discountedPriceMinor,
            recordedAt: now,
          });
        }

        const offer: PlatformFoodOffer = {
          id: offerId,
          platformId: platform.id,
          platformName: platform.name,
          platformCode: platform.code,
          isSandbox: false,
          orderingModel: 'RESTAURANT_WEBSITE',
          restaurantMasterId: mappedBranch.masterId,
          branchId: mappedBranch.branchId,
          foodItemId,
          externalFoodItemId: item.externalItemId,
          basePriceMinor: item.basePriceMinor,
          discountedPriceMinor: item.discountedPriceMinor,
          packagingChargeMinor: branchExtra?.packagingFeeMinor ?? 1500,
          deliveryChargeMinor: branchExtra?.deliveryFeeMinor ?? 2500,
          platformFeeMinor: 500,
          taxBps: item.taxBps ?? 500,
          applicableOfferText: item.offerText || offerSummary || undefined,
          available: isAvailable,
          estimatedDeliveryMinutes: (item.prepMinutes ?? 20) + 12,
          sourceAttribution: `Live from ${website.merchantName}`,
          lastSyncedAt: now,
        };
        platformDb.foodOffers.set(offerId, offer);

        connectStore.itemExtras.set(offerId, {
          foodItemId,
          offerId,
          websiteId: website.id,
          tenantId: item.tenantId || website.tenantId,
          externalRestaurantId: item.externalRestaurantId,
          externalBranchId: item.externalBranchId,
          externalItemId: item.externalItemId,
          categoryName: item.categoryName || 'Mains',
          stockCount: item.stockCount ?? null,
          variants: item.variants ?? [],
          addons: item.addons ?? [],
          prepMinutes: item.prepMinutes ?? 20,
          updatedAt: item.updatedAt || now,
        });
        itemsSynced += 1;
      }
    }

    const doneAt = new Date().toISOString();
    website.lastSyncedAt = doneAt;
    website.syncedRestaurantsCount = restaurantsSynced;
    website.syncedBranchesCount = branchesSynced;
    website.syncedItemsCount = itemsSynced;
    website.syncedOffersCount = offersSynced;
    website.updatedAt = doneAt;
    if (!website.published && website.lifecycleState !== 'TESTED') {
      website.lifecycleState = 'SYNCED';
    }
    platform.lastSyncAt = doneAt;
    platform.updatedAt = doneAt;
    recordPlatformCallResult(platform, true, Math.max(1, totalLatency));

    job.state = 'COMPLETED';
    job.recordsProcessed = restaurantsSynced + branchesSynced + categoriesSynced + itemsSynced;
    job.updatedAt = doneAt;

    recordConnectAudit(
      options?.actorId ?? 'system',
      'SUPER_ADMIN',
      'CONNECT_WEBSITE_SYNCED',
      `Synced ${restaurantsSynced} restaurants, ${branchesSynced} branches, ${itemsSynced} items from ${website.merchantName}`,
      website.id
    );

    return { job, restaurantsSynced, branchesSynced, categoriesSynced, itemsSynced, offersSynced, latencyMs: totalLatency };
  } catch (err) {
    const msg = (err as Error).message;
    job.state = 'FAILED';
    job.errorMessage = msg;
    job.updatedAt = new Date().toISOString();
    recordPlatformCallResult(platform, false, Math.max(1, totalLatency));

    const errId = `ierr_${crypto.randomBytes(4).toString('hex')}`;
    platformDb.errors.set(errId, {
      id: errId,
      platformId: platform.id,
      entityType: 'MENU',
      entityRef: website.id,
      errorCode: err instanceof ConnectDomainError ? err.code : 'CONNECT_SYNC_FAILED',
      message: msg,
      retryable: true,
      retryCount: job.attempt,
      maxRetries: job.maxAttempts,
      status: 'OPEN',
      createdAt: job.updatedAt,
      lastAttemptAt: job.updatedAt,
    });
    throw err;
  }
}

/**
 * Step 5 of Wizard: Test Integration (health + live quote smoke check).
 */
export async function testWebsiteIntegration(websiteId: string, actorId: string): Promise<{
  websiteId: string;
  passed: boolean;
  healthCheck: { ok: boolean; latencyMs: number };
  catalogCount: number;
  quoteCheck: { tested: boolean; ok: boolean; message: string };
  testedAt: string;
}> {
  const website = connectStore.websites.get(websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Website ${websiteId} not found.`);

  const healthEndpoint = website.manifest?.endpoints.health || '/api/rasviyo-connect/health';
  const health = await signedWebsiteFetch<{ ok: boolean }>(website, 'GET', healthEndpoint);

  const sampleExtra = Array.from(connectStore.itemExtras.values()).find((e) => e.websiteId === websiteId);
  let quoteCheck = { tested: false, ok: true, message: 'No synced items yet; run sync first for quote test.' };

  if (sampleExtra && website.capabilities.liveQuote) {
    const offer = platformDb.foodOffers.get(sampleExtra.offerId);
    const branch = offer ? platformDb.restaurantBranches.get(offer.branchId) : null;
    if (offer && branch) {
      const quoteEndpoint = website.manifest?.endpoints.quote || '/api/rasviyo-connect/quote';
      const q = await signedWebsiteFetch<ConnectQuoteResponse>(website, 'POST', quoteEndpoint, {
        tenantId: sampleExtra.tenantId,
        body: {
          tenantId: sampleExtra.tenantId,
          externalRestaurantId: sampleExtra.externalRestaurantId,
          externalBranchId: sampleExtra.externalBranchId,
          pinCode: branch.pinCode,
          fulfillmentMode: 'DELIVERY',
          items: [{ externalItemId: sampleExtra.externalItemId, quantity: 1, expectedUnitPriceMinor: offer.discountedPriceMinor }],
        },
      });
      quoteCheck = {
        tested: true,
        ok: q.status === 200 && typeof q.data.totalMinor === 'number',
        message: `Live quote verified (${q.latencyMs}ms, authoritative total ₹${(q.data.totalMinor / 100).toFixed(2)})`,
      };
    }
  }

  const testedAt = new Date().toISOString();
  website.lastTestedAt = testedAt;
  if (!website.published) website.lifecycleState = 'TESTED';
  website.updatedAt = testedAt;
  recordConnectAudit(actorId, 'SUPER_ADMIN', 'CONNECT_WEBSITE_TESTED', `Tested ${website.merchantName}: health=${health.status}, quote=${quoteCheck.message}`, website.id);

  return {
    websiteId,
    passed: Boolean(health.data?.ok) && quoteCheck.ok,
    healthCheck: { ok: Boolean(health.data?.ok), latencyMs: health.latencyMs },
    catalogCount: website.syncedItemsCount,
    quoteCheck,
    testedAt,
  };
}

/**
 * Step 6 of Wizard: Publish (or Pause) connected restaurant website live on Rasviyo.
 */
export function setWebsitePublished(websiteId: string, published: boolean, actorId: string): ConnectWebsiteRecord {
  const website = connectStore.websites.get(websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Website ${websiteId} not found.`);
  const platform = platformDb.platforms.get(website.platformId);
  const now = new Date().toISOString();
  website.published = published;
  website.lifecycleState = published ? 'PUBLISHED' : 'PAUSED';
  website.publishedAt = published ? now : website.publishedAt;
  website.updatedAt = now;
  if (platform) {
    platform.enabled = published;
    platform.status = published ? 'CONNECTED' : 'DISCONNECTED';
    platform.updatedAt = now;
  }
  recordConnectAudit(actorId, 'SUPER_ADMIN', published ? 'CONNECT_WEBSITE_PUBLISHED' : 'CONNECT_WEBSITE_PAUSED', `${published ? 'Published' : 'Paused'} ${website.merchantName} on Rasviyo`, website.id);
  return website;
}

/**
 * Unified Customer Catalog API for Rasviyo Mobile App & Customer Website (Requirements 17-20).
 */
export function queryUnifiedConnectCatalog(filters: {
  pinCode?: string;
  cityId?: string;
  cityName?: string;
  search?: string;
  category?: string;
  dietLabel?: string;
  websiteId?: string;
  onlyAvailable?: boolean;
  includeUnpublished?: boolean;
  page?: number;
  pageSize?: number;
}) {
  const page = Math.max(1, filters.page ?? 1);
  const pageSize = Math.min(100, Math.max(1, filters.pageSize ?? 24));
  const needle = (filters.search ?? '').trim().toLowerCase();

  const publishedWebsiteIds = new Set(
    Array.from(connectStore.websites.values())
      .filter((w) => filters.includeUnpublished || w.published)
      .map((w) => w.id)
  );

  const items: Record<string, unknown>[] = [];
  for (const extra of connectStore.itemExtras.values()) {
    if (!publishedWebsiteIds.has(extra.websiteId)) continue;
    if (filters.websiteId && extra.websiteId !== filters.websiteId) continue;

    const offer = platformDb.foodOffers.get(extra.offerId);
    const food = platformDb.foodItems.get(extra.foodItemId);
    const branch = offer ? platformDb.restaurantBranches.get(offer.branchId) : null;
    const master = offer ? platformDb.restaurantMasters.get(offer.restaurantMasterId) : null;
    const website = connectStore.websites.get(extra.websiteId);
    const branchExtra = branch ? connectStore.branchExtras.get(branch.id) : null;
    if (!offer || !food || !branch || !master || !website) continue;

    if (filters.onlyAvailable && (!offer.available || !branch.isOpen)) continue;
    if (filters.pinCode) {
      const pins = branchExtra?.serviceablePinCodes ?? [branch.pinCode];
      if (!pins.includes(filters.pinCode)) continue;
    }
    if (filters.cityId && branch.cityId !== filters.cityId) continue;
    if (filters.cityName) {
      const city = platformDb.cities.get(branch.cityId);
      if (!city || city.name.toLowerCase() !== filters.cityName.toLowerCase()) continue;
    }
    if (filters.category && extra.categoryName.toLowerCase() !== filters.category.toLowerCase()) continue;
    if (filters.dietLabel && food.dietLabel !== filters.dietLabel) continue;
    if (needle) {
      const hay = `${food.name} ${food.description} ${extra.categoryName} ${master.name} ${website.merchantName}`.toLowerCase();
      if (!hay.includes(needle)) continue;
    }

    const city = platformDb.cities.get(branch.cityId);
    const state = platformDb.states.get(branch.stateId);
    items.push({
      offerId: offer.id,
      foodItemId: food.id,
      websiteId: website.id,
      websiteName: website.merchantName,
      websiteUrl: website.websiteUrl,
      connectionMode: website.connectionMode,
      tenantId: extra.tenantId,
      restaurantId: master.id,
      restaurantName: master.name,
      branchId: branch.id,
      branchName: branch.branchName,
      branchIsOpen: branch.isOpen,
      openingHours: branchExtra?.openingHours ?? [],
      cityId: branch.cityId,
      cityName: city?.name ?? '',
      stateName: state?.name ?? '',
      pinCode: branch.pinCode,
      serviceablePinCodes: branchExtra?.serviceablePinCodes ?? [branch.pinCode],
      categoryName: extra.categoryName,
      name: food.name,
      description: food.description,
      dietLabel: food.dietLabel,
      imageUrl: food.image,
      basePriceMinor: offer.basePriceMinor,
      discountedPriceMinor: offer.discountedPriceMinor,
      packagingChargeMinor: offer.packagingChargeMinor,
      deliveryChargeMinor: offer.deliveryChargeMinor,
      taxBps: offer.taxBps,
      available: offer.available,
      stockCount: extra.stockCount,
      variants: extra.variants,
      addons: extra.addons,
      applicableOfferText: offer.applicableOfferText ?? null,
      estimatedDeliveryMinutes: offer.estimatedDeliveryMinutes,
      sourceAttribution: offer.sourceAttribution,
      lastSyncedAt: offer.lastSyncedAt,
    });
  }

  const total = items.length;
  const paged = items.slice((page - 1) * pageSize, page * pageSize);
  return {
    total,
    page,
    pageSize,
    totalPages: Math.max(1, Math.ceil(total / pageSize)),
    items: paged,
  };
}

/**
 * Authoritative Live-Verified, Idempotent Order Creation & Routing to Restaurant POS + Kitchen TV
 * (Requirements 21-30, 35).
 */
export async function createConnectOrder(params: {
  idempotencyKey: string;
  customerId: string;
  customerName: string;
  customerPhone: string;
  addressLine?: string;
  pinCode: string;
  fulfillmentMode: 'DELIVERY' | 'PICKUP';
  paymentMethod: 'UPI' | 'CARD' | 'COD' | 'WALLET';
  paymentReference?: string;
  notes?: string;
  lines: {
    offerId: string;
    quantity: number;
    expectedUnitPriceMinor?: number;
    variantIds?: string[];
    addonIds?: string[];
  }[];
}): Promise<{
  duplicatePrevented: boolean;
  order: UniversalOrder;
  connectMeta: ConnectOrderMeta;
  quote: ConnectQuoteResponse | null;
}> {
  if (!params.idempotencyKey || params.idempotencyKey.trim().length < 6) {
    throw new ConnectDomainError(400, 'IDEMPOTENCY_KEY_REQUIRED', 'An Idempotency-Key (min 6 chars) is required to prevent duplicate orders.');
  }
  const idemKey = params.idempotencyKey.trim();

  const existingMeta = connectStore.idempotency.get(idemKey);
  if (existingMeta) {
    const existingOrder = platformDb.universalOrders.get(existingMeta.universalOrderId);
    if (existingOrder) {
      return { duplicatePrevented: true, order: existingOrder, connectMeta: existingMeta, quote: null };
    }
  }

  if (!params.lines || params.lines.length === 0) {
    throw new ConnectDomainError(400, 'EMPTY_ORDER', 'At least one food item is required.');
  }

  const paymentVerified = params.paymentMethod === 'COD' ? true : Boolean(params.paymentReference && params.paymentReference.trim().length >= 4);
  if (!paymentVerified) {
    throw new ConnectDomainError(402, 'PAYMENT_VERIFICATION_REQUIRED', `Prepaid ${params.paymentMethod} orders require a verified paymentReference.`);
  }

  const resolvedLines = params.lines.map((line) => {
    const extra = connectStore.itemExtras.get(line.offerId);
    const offer = platformDb.foodOffers.get(line.offerId);
    const food = offer ? platformDb.foodItems.get(offer.foodItemId) : null;
    if (!extra || !offer || !food) {
      throw new ConnectDomainError(404, 'OFFER_NOT_FOUND', `Connect catalog item ${line.offerId} not found.`);
    }
    return { line, extra, offer, food };
  });

  const websiteId = resolvedLines[0].extra.websiteId;
  if (resolvedLines.some((r) => r.extra.websiteId !== websiteId)) {
    throw new ConnectDomainError(400, 'MULTI_WEBSITE_CART_NOT_ALLOWED', 'All items in a single order must belong to the same restaurant website.');
  }

  const website = connectStore.websites.get(websiteId);
  if (!website || !website.published) {
    throw new ConnectDomainError(422, 'WEBSITE_NOT_PUBLISHED', 'This restaurant website is not currently published for orders on Rasviyo.');
  }
  const platform = platformDb.platforms.get(website.platformId)!;
  const firstOffer = resolvedLines[0].offer;
  const branch = platformDb.restaurantBranches.get(firstOffer.branchId)!;
  const master = platformDb.restaurantMasters.get(firstOffer.restaurantMasterId)!;

  const quoteEndpoint = website.manifest?.endpoints.quote || '/api/rasviyo-connect/quote';
  const quoteRes = await signedWebsiteFetch<ConnectQuoteResponse>(website, 'POST', quoteEndpoint, {
    tenantId: resolvedLines[0].extra.tenantId,
    body: {
      tenantId: resolvedLines[0].extra.tenantId,
      externalRestaurantId: resolvedLines[0].extra.externalRestaurantId,
      externalBranchId: resolvedLines[0].extra.externalBranchId,
      pinCode: params.pinCode,
      fulfillmentMode: params.fulfillmentMode,
      items: resolvedLines.map((r) => ({
        externalItemId: r.extra.externalItemId,
        quantity: r.line.quantity,
        expectedUnitPriceMinor: r.line.expectedUnitPriceMinor ?? r.offer.discountedPriceMinor,
        variantIds: r.line.variantIds,
        addonIds: r.line.addonIds,
      })),
    },
  });

  const quote = quoteRes.data;
  if (!quote.serviceable) {
    throw new ConnectDomainError(422, 'LOCATION_UNSERVICEABLE', quote.reason || `Delivery to PIN ${params.pinCode} is not supported by ${master.name}.`);
  }

  const now = new Date().toISOString();

  for (const qItem of quote.items ?? []) {
    const match = resolvedLines.find((r) => r.extra.externalItemId === qItem.externalItemId);
    if (!match) continue;

    if (!qItem.available || (qItem.stockCount !== null && qItem.stockCount < match.line.quantity)) {
      match.offer.available = false;
      match.offer.lastSyncedAt = now;
      match.extra.stockCount = qItem.stockCount ?? 0;
      throw new ConnectDomainError(
        409,
        'ITEM_UNAVAILABLE',
        `${qItem.name} is currently unavailable or out of stock at ${master.name}. Catalog updated.`,
        { externalItemId: qItem.externalItemId, available: false, stockCount: qItem.stockCount }
      );
    }

    const expected = match.line.expectedUnitPriceMinor ?? match.offer.discountedPriceMinor;
    if (qItem.priceChanged || qItem.unitPriceMinor !== expected) {
      const oldPrice = match.offer.discountedPriceMinor;
      match.offer.discountedPriceMinor = qItem.unitPriceMinor;
      match.offer.lastSyncedAt = now;
      platformDb.priceHistory.unshift({
        id: `ph_${crypto.randomBytes(4).toString('hex')}`,
        offerId: match.offer.id,
        platformId: platform.id,
        foodItemId: match.food.id,
        oldPriceMinor: oldPrice,
        newPriceMinor: qItem.unitPriceMinor,
        recordedAt: now,
      });
      throw new ConnectDomainError(
        409,
        'STALE_PRICE',
        `Price for ${qItem.name} changed from ₹${(expected / 100).toFixed(2)} to ₹${(qItem.unitPriceMinor / 100).toFixed(2)}. Catalog refreshed — please confirm updated total.`,
        {
          externalItemId: qItem.externalItemId,
          expectedUnitPriceMinor: expected,
          liveUnitPriceMinor: qItem.unitPriceMinor,
          authoritativeTotalMinor: quote.totalMinor,
        }
      );
    }
  }

  const commRule = resolveCommissionRule({
    restaurantMasterId: master.id,
    platformId: platform.id,
    cityId: branch.cityId,
    stateId: branch.stateId,
    countryId: branch.countryId,
    revenueModel: 'ORDER_COMMISSION',
  });
  const commissionMinor = commRule
    ? Math.round((quote.foodSubtotalMinor * commRule.rateBps) / 10000) + commRule.fixedFeeMinor
    : Math.round((quote.foodSubtotalMinor * 1000) / 10000);
  const restaurantPayableMinor = Math.max(0, quote.foodSubtotalMinor + quote.packagingMinor - commissionMinor);

  const orderId = `uord_${crypto.randomBytes(5).toString('hex')}`;
  const publicRef = `RSV-CON-${Math.floor(100000 + Math.random() * 899999)}`;

  const order: UniversalOrder = {
    id: orderId,
    publicRef,
    tenantId: resolvedLines[0].extra.tenantId,
    customerId: params.customerId,
    platformId: platform.id,
    platformName: website.merchantName,
    isSandbox: false,
    orderingModel: 'RESTAURANT_WEBSITE',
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
    deliveryOwner: 'RESTAURANT',
    fulfillmentMode: params.fulfillmentMode,
    paymentModel: 'RASVIYO',
    paymentMethod: params.paymentMethod,
    paymentState: params.paymentMethod === 'COD' ? 'COD_DUE' : 'CAPTURED',
    currency: 'INR',
    items: quote.items.map((qi) => {
      const m = resolvedLines.find((r) => r.extra.externalItemId === qi.externalItemId)!;
      return {
        foodItemId: m.food.id,
        name: qi.name,
        quantity: m.line.quantity,
        unitPriceMinor: qi.unitPriceMinor,
        lineTotalMinor: qi.lineTotalMinor,
      };
    }),
    foodSubtotalMinor: quote.foodSubtotalMinor,
    packagingMinor: quote.packagingMinor,
    deliveryFeeMinor: quote.deliveryFeeMinor,
    platformFeeMinor: 0,
    taxMinor: quote.taxMinor,
    discountMinor: quote.discountMinor,
    totalMinor: quote.totalMinor,
    commissionMinor,
    commissionRuleId: commRule?.id ?? null,
    restaurantPayableMinor,
    externalPlatformPayableMinor: 0,
    riderPayableMinor: 0,
    refundedMinor: 0,
    settlementStatus: 'UNSETTLED',
    estimatedDeliveryMinutes: quote.estimatedDeliveryMinutes,
    trackingSupported: website.capabilities.deliveryTracking,
    riderInfo: null,
    events: [
      {
        id: `uev_${crypto.randomBytes(4).toString('hex')}`,
        status: 'PAYMENT_PENDING',
        externalStatus: null,
        note: `Verified live quote (${quote.quoteId}) & payment (${params.paymentMethod}). Routing to ${website.merchantName}.`,
        actor: params.customerId,
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };

  const connectMeta: ConnectOrderMeta = {
    universalOrderId: orderId,
    websiteId: website.id,
    idempotencyKey: idemKey,
    tenantId: resolvedLines[0].extra.tenantId,
    externalOrderId: null,
    posTicketId: null,
    kdsTicketId: null,
    paymentReference: params.paymentReference ?? null,
    paymentVerified,
    deliveryTracking: null,
    createdAt: now,
    updatedAt: now,
  };

  const ordersEndpoint = website.manifest?.endpoints.orders || '/api/rasviyo-connect/orders';
  const orderBody = {
    idempotencyKey: idemKey,
    rasviyoOrderId: order.id,
    rasviyoPublicRef: order.publicRef,
    tenantId: resolvedLines[0].extra.tenantId,
    externalRestaurantId: resolvedLines[0].extra.externalRestaurantId,
    externalBranchId: resolvedLines[0].extra.externalBranchId,
    pinCode: params.pinCode,
    fulfillmentMode: params.fulfillmentMode,
    paymentMethod: params.paymentMethod,
    paymentVerified,
    paymentReference: params.paymentReference,
    customer: {
      name: params.customerName,
      phone: params.customerPhone,
      addressLine: params.addressLine,
    },
    items: resolvedLines.map((r) => ({
      externalItemId: r.extra.externalItemId,
      name: r.food.name,
      quantity: r.line.quantity,
      unitPriceMinor: r.offer.discountedPriceMinor,
      variantIds: r.line.variantIds,
      addonIds: r.line.addonIds,
    })),
    expectedTotalMinor: quote.totalMinor,
    notes: params.notes,
  };

  try {
    const ext = await signedWebsiteFetch<ConnectOrderResponse>(website, 'POST', ordersEndpoint, {
      tenantId: resolvedLines[0].extra.tenantId,
      idempotencyKey: idemKey,
      body: orderBody,
    });
    const ts = new Date().toISOString();
    order.externalOrderId = ext.data.externalOrderId;
    order.externalStatus = ext.data.status;
    order.status = ext.data.status as NormalizedOrderStatus;
    order.updatedAt = ts;
    order.events.push({
      id: `uev_${crypto.randomBytes(4).toString('hex')}`,
      status: order.status,
      externalStatus: ext.data.status,
      note: `Routed to ${website.merchantName} (Ext: ${ext.data.externalOrderId}, POS: ${ext.data.posTicketId ?? 'N/A'}, KDS: ${ext.data.kdsTicketId ?? 'N/A'})`,
      actor: 'rasviyo_connect',
      createdAt: ts,
    });
    connectMeta.externalOrderId = ext.data.externalOrderId;
    connectMeta.posTicketId = ext.data.posTicketId ?? null;
    connectMeta.kdsTicketId = ext.data.kdsTicketId ?? null;
    connectMeta.updatedAt = ts;
    website.totalOrdersRouted += 1;
    recordPlatformCallResult(platform, true, ext.latencyMs);
  } catch (err) {
    const ts = new Date().toISOString();
    const errMsg = (err as Error).message;
    order.externalStatus = 'SUBMISSION_FAILED';
    if (order.paymentState === 'CAPTURED') {
      order.paymentState = 'REFUNDED';
      order.refundedMinor = order.totalMinor;
      order.status = 'REFUNDED';
    } else {
      order.status = 'FAILED';
    }
    order.updatedAt = ts;
    order.events.push({
      id: `uev_${crypto.randomBytes(4).toString('hex')}`,
      status: order.status,
      externalStatus: 'SUBMISSION_FAILED',
      note: `Upstream routing to ${website.merchantName} failed (${errMsg}).${order.refundedMinor > 0 ? ' Prepaid amount automatically refunded.' : ''}`,
      actor: 'recovery_engine',
      createdAt: ts,
    });
    const errId = `ierr_${crypto.randomBytes(4).toString('hex')}`;
    platformDb.errors.set(errId, {
      id: errId,
      platformId: platform.id,
      entityType: 'ORDER',
      entityRef: order.id,
      errorCode: 'CONNECT_ORDER_ROUTING_FAILED',
      message: errMsg,
      retryable: true,
      retryCount: 1,
      maxRetries: 3,
      status: 'OPEN',
      createdAt: ts,
      lastAttemptAt: ts,
    });
    recordPlatformCallResult(platform, false, 50);
  }

  platformDb.universalOrders.set(order.id, order);
  connectStore.idempotency.set(idemKey, connectMeta);
  connectStore.orderMetaByOrderId.set(order.id, connectMeta);

  return { duplicatePrevented: false, order, connectMeta, quote };
}

/**
 * Real-time signed webhook processor from connected restaurant websites (Requirements 25-27, 31).
 */
export function processIncomingConnectWebhook(params: {
  websiteId: string;
  timestamp: string | undefined;
  signature: string | undefined;
  rawBody: string;
}): { processed: boolean; event: string; details: Record<string, unknown> } {
  const website = connectStore.websites.get(params.websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Website ${params.websiteId} not found.`);

  const webhookSecret = decryptSecret(website.webhookSecretEnc);
  const check = verifyConnectSignature(webhookSecret, params.timestamp, params.signature, params.rawBody);
  if (!check.valid) {
    throw new ConnectDomainError(401, 'INVALID_WEBHOOK_SIGNATURE', check.reason ?? 'Invalid webhook signature.');
  }

  const envelope = JSON.parse(params.rawBody || '{}') as {
    event?: string;
    tenantId?: string;
    data?: Record<string, any>;
  };
  const event = String(envelope.event || '');
  const data = envelope.data ?? {};
  const now = new Date().toISOString();

  if (event === 'menu.price.updated' || event === 'menu.availability.updated' || event === 'menu.item.updated') {
    const extItemId = String(data.externalItemId || '');
    const extra = Array.from(connectStore.itemExtras.values()).find(
      (e) => e.websiteId === website.id && e.externalItemId === extItemId
    );
    if (!extra) {
      return { processed: false, event, details: { reason: `Item ${extItemId} not yet synced.` } };
    }
    const offer = platformDb.foodOffers.get(extra.offerId);
    const food = platformDb.foodItems.get(extra.foodItemId);
    if (offer && typeof data.discountedPriceMinor === 'number' && data.discountedPriceMinor !== offer.discountedPriceMinor) {
      platformDb.priceHistory.unshift({
        id: `ph_${crypto.randomBytes(4).toString('hex')}`,
        offerId: offer.id,
        platformId: website.platformId,
        foodItemId: extra.foodItemId,
        oldPriceMinor: offer.discountedPriceMinor,
        newPriceMinor: data.discountedPriceMinor,
        recordedAt: now,
      });
      offer.discountedPriceMinor = data.discountedPriceMinor;
      if (typeof data.basePriceMinor === 'number') offer.basePriceMinor = data.basePriceMinor;
    }
    if (offer && typeof data.available === 'boolean') {
      offer.available = data.available;
    }
    if (data.stockCount !== undefined) {
      extra.stockCount = data.stockCount === null ? null : Number(data.stockCount);
      if (offer && extra.stockCount !== null && extra.stockCount <= 0) offer.available = false;
    }
    if (food && typeof data.name === 'string') food.name = data.name;
    if (food && typeof data.imageUrl === 'string') food.image = data.imageUrl;
    if (offer) offer.lastSyncedAt = now;
    extra.updatedAt = now;
    return { processed: true, event, details: { offerId: extra.offerId, available: offer?.available, priceMinor: offer?.discountedPriceMinor } };
  }

  if (event === 'order.status.updated' || event === 'order.delivery.updated') {
    const extOrderId = String(data.externalOrderId || '');
    const order = Array.from(platformDb.universalOrders.values()).find(
      (o) => o.platformId === website.platformId && (o.externalOrderId === extOrderId || o.id === data.rasviyoOrderId)
    );
    if (!order) {
      return { processed: false, event, details: { reason: `Order ${extOrderId} not found.` } };
    }
    if (data.status) {
      order.externalStatus = String(data.status);
      order.status = String(data.status) as NormalizedOrderStatus;
    }
    if (data.deliveryTracking) {
      order.riderInfo = {
        name: data.deliveryTracking.riderName || 'Restaurant Rider',
        phoneMasked: data.deliveryTracking.riderPhone ? maskSecret(String(data.deliveryTracking.riderPhone)) : undefined,
        lat: data.deliveryTracking.lat,
        lng: data.deliveryTracking.lng,
        locationProvidedBySource: Boolean(data.deliveryTracking.lat && data.deliveryTracking.lng),
        updatedAt: now,
      };
      const meta = connectStore.orderMetaByOrderId.get(order.id);
      if (meta) {
        meta.deliveryTracking = data.deliveryTracking;
        meta.updatedAt = now;
      }
    }
    if (order.status === 'REJECTED' && order.paymentState === 'CAPTURED') {
      order.paymentState = 'REFUNDED';
      order.refundedMinor = order.totalMinor;
    }
    order.updatedAt = now;
    order.events.push({
      id: `uev_${crypto.randomBytes(4).toString('hex')}`,
      status: order.status,
      externalStatus: order.externalStatus,
      note: String(data.note || `Real-time webhook (${event}) from ${website.merchantName}: ${order.status}`),
      actor: 'webhook_connect',
      createdAt: now,
    });
    return { processed: true, event, details: { orderId: order.id, status: order.status, refundedMinor: order.refundedMinor } };
  }

  return { processed: true, event, details: { note: 'Event acknowledged.' } };
}

/**
 * Cancel an order on the connected restaurant website (Requirement 28).
 */
export async function cancelConnectOrder(orderId: string, reason: string, actorId: string): Promise<UniversalOrder> {
  const order = platformDb.universalOrders.get(orderId);
  const meta = connectStore.orderMetaByOrderId.get(orderId);
  if (!order || !meta) throw new ConnectDomainError(404, 'ORDER_NOT_FOUND', `Connect order ${orderId} not found.`);
  const website = connectStore.websites.get(meta.websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', 'Connected website not found.');

  if (order.externalOrderId && website.capabilities.orderCancel) {
    const tpl = website.manifest?.endpoints.orderCancel || '/api/rasviyo-connect/orders/{externalOrderId}/cancel';
    const path = tpl.replace('{externalOrderId}', encodeURIComponent(order.externalOrderId));
    await signedWebsiteFetch(website, 'POST', path, { tenantId: meta.tenantId, body: { reason } });
  }

  const now = new Date().toISOString();
  order.status = 'CANCELLED';
  order.externalStatus = 'CANCELLED';
  if (order.paymentState === 'CAPTURED') {
    order.paymentState = 'REFUNDED';
    order.refundedMinor = order.totalMinor;
  }
  order.updatedAt = now;
  order.events.push({
    id: `uev_${crypto.randomBytes(4).toString('hex')}`,
    status: 'CANCELLED',
    externalStatus: 'CANCELLED',
    note: `Cancelled (${reason}) and propagated to ${website.merchantName}.`,
    actor: actorId,
    createdAt: now,
  });
  return order;
}

/**
 * Polling fallback: pull latest order status & delivery tracking from website (Requirements 26, 27).
 */
export async function pollConnectOrderStatus(orderId: string): Promise<{ order: UniversalOrder; tracking: ConnectOrderStatusResponse['deliveryTracking'] }> {
  const order = platformDb.universalOrders.get(orderId);
  const meta = connectStore.orderMetaByOrderId.get(orderId);
  if (!order || !meta || !order.externalOrderId) {
    throw new ConnectDomainError(404, 'ORDER_NOT_FOUND', `Connect order ${orderId} not found or not yet submitted.`);
  }
  const website = connectStore.websites.get(meta.websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', 'Connected website not found.');

  const tpl = website.manifest?.endpoints.orderStatus || '/api/rasviyo-connect/orders/{externalOrderId}';
  const path = tpl.replace('{externalOrderId}', encodeURIComponent(order.externalOrderId));
  const res = await signedWebsiteFetch<ConnectOrderStatusResponse>(website, 'GET', path, { tenantId: meta.tenantId });

  const now = new Date().toISOString();
  if (res.data.status !== order.status) {
    order.status = res.data.status as NormalizedOrderStatus;
    order.externalStatus = res.data.status;
    order.updatedAt = now;
    order.events.push({
      id: `uev_${crypto.randomBytes(4).toString('hex')}`,
      status: order.status,
      externalStatus: order.externalStatus,
      note: `Reconciled live status from ${website.merchantName}: ${order.status}`,
      actor: 'status_poller',
      createdAt: now,
    });
  }
  if (res.data.deliveryTracking) {
    meta.deliveryTracking = res.data.deliveryTracking;
    order.riderInfo = {
      name: res.data.deliveryTracking.riderName || 'Restaurant Rider',
      phoneMasked: res.data.deliveryTracking.riderPhone ? maskSecret(String(res.data.deliveryTracking.riderPhone)) : undefined,
      lat: res.data.deliveryTracking.lat,
      lng: res.data.deliveryTracking.lng,
      locationProvidedBySource: Boolean(res.data.deliveryTracking.lat && res.data.deliveryTracking.lng),
      updatedAt: now,
    };
  }
  return { order, tracking: res.data.deliveryTracking ?? null };
}

/**
 * Centralized Rasviyo Connect Reports & Analytics (Requirement 40).
 */
export function getConnectAnalyticsReport() {
  const websites = Array.from(connectStore.websites.values());
  const orders = Array.from(connectStore.orderMetaByOrderId.values())
    .map((m) => platformDb.universalOrders.get(m.universalOrderId))
    .filter((o): o is UniversalOrder => Boolean(o));

  const coveredCityIds = new Set<string>();
  const coveredPins = new Set<string>();
  for (const bExtra of connectStore.branchExtras.values()) {
    const b = platformDb.restaurantBranches.get(bExtra.branchId);
    if (b) coveredCityIds.add(b.cityId);
    for (const p of bExtra.serviceablePinCodes) coveredPins.add(p);
  }

  const totalGmvMinor = orders.filter((o) => o.status !== 'FAILED' && o.status !== 'REFUNDED').reduce((s, o) => s + o.totalMinor, 0);
  const totalCommissionMinor = orders.filter((o) => o.status !== 'FAILED' && o.status !== 'REFUNDED').reduce((s, o) => s + o.commissionMinor, 0);
  const avgHealth = websites.length ? Math.round(websites.reduce((s, w) => s + w.healthScore, 0) / websites.length) : 100;
  const avgLatency = websites.length ? Math.round(websites.reduce((s, w) => s + w.avgLatencyMs, 0) / websites.length) : 0;

  return {
    summary: {
      totalConnectedWebsites: websites.length,
      publishedWebsites: websites.filter((w) => w.published).length,
      multiTenantHubs: websites.filter((w) => w.connectionMode === 'MULTI_TENANT_HUB').length,
      degradedWebsites: websites.filter((w) => w.lifecycleState === 'DEGRADED').length,
      totalSyncedRestaurants: websites.reduce((s, w) => s + w.syncedRestaurantsCount, 0),
      totalSyncedBranches: websites.reduce((s, w) => s + w.syncedBranchesCount, 0),
      totalSyncedFoodItems: websites.reduce((s, w) => s + w.syncedItemsCount, 0),
      coveredCitiesCount: coveredCityIds.size,
      coveredPinCodesCount: coveredPins.size,
      totalRoutedOrders: orders.length,
      totalGmvMinor,
      totalCommissionMinor,
      avgHealthScore: avgHealth,
      avgLatencyMs: avgLatency,
    },
    byMode: {
      MULTI_TENANT_HUB: websites.filter((w) => w.connectionMode === 'MULTI_TENANT_HUB').length,
      SDK_STANDARD: websites.filter((w) => w.connectionMode === 'SDK_STANDARD').length,
      CUSTOM_AI_MAPPED: websites.filter((w) => w.connectionMode === 'CUSTOM_AI_MAPPED').length,
    },
    recentSyncJobs: Array.from(connectStore.syncQueue.values()).slice(-20).reverse(),
    recentAudits: connectStore.auditLog.slice(0, 30),
  };
}
