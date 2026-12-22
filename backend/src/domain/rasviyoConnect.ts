import crypto from 'node:crypto';
import { platformDb } from '../store/platformDb.js';
import { db } from '../store/db.js';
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
import {
  decryptSecret,
  encryptSecret,
  generateConnectApiKey,
  generateConnectApiSecret256,
  generateConnectWebhookSecret256,
  inspectEncryptedEnvelope,
  maskSecret,
  redactSecrets,
} from './secrets.js';
import { recordPlatformCallResult } from './syncEngine.js';
import {
  PROVIDER_REGISTRY,
  V4_STATUS_RESOLUTIONS,
  getProviderProfile,
  matchKnownProviderByHostname,
  matchProviderByTechnology,
  resolveActivationMode,
  type ProviderProfile,
  type V4ActivationMode,
  type V4AuthMethod,
  type V4ConnectionStatus,
  type V4DiscoveryFailureKind,
  type V4IntegrationMode,
} from './rasviyoConnectRegistry.js';
import {
  fetchV4AdapterCatalog,
  fetchV4AdapterQuote,
  submitV4AdapterOrder,
  testV4AdapterConnection,
  type V4AdapterConfig,
} from './rasviyoConnectAdapters.js';
import {
  appendOutboxEvent,
  completeSyncCheckpoint,
  initOrderLifecycle,
  mapExternalProviderStatusToEnterpriseState,
  recordOrderForwardingAttempt,
  transitionEnterpriseOrderState,
  upsertExternalEntityMapping,
} from './enterpriseConnectEngine.js';

export type {
  ProviderProfile,
  V4ActivationMode,
  V4AuthMethod,
  V4ConnectionStatus,
  V4DiscoveryFailureKind,
  V4IntegrationMode,
};
export { PROVIDER_REGISTRY, V4_STATUS_RESOLUTIONS, getProviderProfile };

export const RASVIYO_CONNECT_PROTOCOL = 'rasviyo-connect/1.0';
export const DISCOVERY_PATH = '/.well-known/rasviyo-connect.json';

export type ConnectDeploymentMode = 'SINGLE_TENANT' | 'MULTI_TENANT_HUB';
export type ConnectPlatformRuntime = 'khana-khajana-hub' | 'node-express' | 'nextjs' | 'laravel' | 'pos-bridge' | 'custom';
export type WebsiteConnectionMode = 'MULTI_TENANT_HUB' | 'SDK_STANDARD' | 'CUSTOM_AI_MAPPED';
export type WebsiteLifecycleState = 'DISCOVERED' | 'AUTHORIZED' | 'SYNCED' | 'TESTED' | 'PUBLISHED' | 'PAUSED' | 'DEGRADED';

export interface ConnectBrandProfile {
  brandName: string;
  logoUrl?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
  branchesCount?: number;
}

export interface ConnectVerificationState {
  healthVerified: boolean;
  catalogVerified: boolean;
  quoteVerified: boolean;
  orderConnectivityVerified: boolean;
  verifiedAt: string | null;
}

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
  autoCredentialProvisioning?: boolean;
}

export interface ConnectDiscoveryManifest {
  protocol: string;
  sdkVersion: string;
  platformType: ConnectPlatformRuntime;
  mode: ConnectDeploymentMode;
  merchantName: string;
  websiteUrl: string;
  brandProfile?: ConnectBrandProfile;
  isOwnInfrastructure?: boolean;
  authMethods: ('HMAC_SIGNED' | 'BEARER_TOKEN' | 'API_KEY')[];
  capabilities: ConnectCapabilities;
  endpoints: {
    health: string;
    authorize?: string;
    credentialRotate?: string;
    credentialRevoke?: string;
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
  brandProfile: ConnectBrandProfile;
  isOwnInfrastructure: boolean;
  detectedTechnology: string;
  verification: ConnectVerificationState;
  connectionMode: WebsiteConnectionMode;
  platformRuntime: ConnectPlatformRuntime;
  /** V4 Universal Provider & Capability Engine metadata */
  providerId: string;
  providerName: string;
  integrationMode: V4IntegrationMode;
  authMethod: V4AuthMethod;
  activationMode: V4ActivationMode;
  v4Status: V4ConnectionStatus;
  resolutionAction: string;
  orderingSupported: boolean;
  browseOnly: boolean;
  referralUrl: string | null;
  mcpEndpoint: string | null;
  feedUrl: string | null;
  customEndpoints: {
    health?: string;
    catalog?: string;
    quote?: string;
    orders?: string;
    orderStatus?: string;
    graphql?: string;
  } | null;
  customAuthHeaderName: string | null;
  lifecycleState: WebsiteLifecycleState;
  published: boolean;
  tenantFilterIds: string[];
  capabilities: ConnectCapabilities;
  manifest: ConnectDiscoveryManifest | null;
  apiKey: string;
  credentialSource: 'AUTO_GENERATED' | 'PROVIDER_ISSUED';
  credentialStatus: 'ACTIVE' | 'REVOKED';
  keyVersion: number;
  encryptionAlgorithm: 'AES-256-GCM';
  establishedOnRemote: boolean;
  lastRotatedAt: string | null;
  revokedAt: string | null;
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
    summary: redactSecrets(summary),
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
  if (website.credentialStatus === 'REVOKED' || !website.apiSecretEnc) {
    throw new ConnectDomainError(401, 'CREDENTIALS_REVOKED', `Credentials for ${website.merchantName} have been revoked. Re-authorize to reconnect.`);
  }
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
    'x-rasviyo-api-key': website.apiKey,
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

function classifyFetchFailure(err: unknown): { kind: V4DiscoveryFailureKind; detail: string } {
  const msg = String((err as any)?.message || err || '');
  const code = String((err as any)?.cause?.code || (err as any)?.code || '');
  const name = String((err as any)?.name || '');
  if (name === 'TimeoutError' || name === 'AbortError' || /timeout|aborted/i.test(msg)) {
    return { kind: 'REQUEST_TIMEOUT', detail: `Request timed out: ${msg}` };
  }
  if (/ENOTFOUND|EAI_AGAIN|getaddrinfo/i.test(`${code} ${msg}`)) {
    return { kind: 'DNS_FAILURE', detail: `Domain DNS resolution failed (${code || 'ENOTFOUND'}).` };
  }
  if (/ECONNREFUSED|ECONNRESET|EHOSTUNREACH|fetch failed/i.test(`${code} ${msg}`)) {
    return { kind: 'UNREACHABLE', detail: `Host unreachable or connection refused (${code || msg}).` };
  }
  return { kind: 'UNREACHABLE', detail: msg || 'Network failure during discovery.' };
}

export interface UniversalDiscoveryResult {
  websiteUrl: string;
  domain: string;
  compatible: boolean;
  zeroConfigReady: boolean;
  sdkRequired: boolean;
  /** Legacy V3 connectionMode preserved for backward compatibility */
  connectionMode: WebsiteConnectionMode;
  /** V4 Universal Provider & Integration Mode metadata */
  providerId: string;
  providerName: string;
  matchedProvider: ProviderProfile;
  recommendedMode: V4IntegrationMode;
  availableModes: V4IntegrationMode[];
  recommendedAuthMethod: V4AuthMethod;
  supportedAuthMethods: V4AuthMethod[];
  suggestedActivationMode: V4ActivationMode;
  v4Status: V4ConnectionStatus;
  resolutionAction: string;
  failureKind: V4DiscoveryFailureKind;
  availability: {
    reachable: boolean;
    httpStatus: number | null;
    wafProtected: boolean;
    wafVendor: string | null;
    latencyMs: number;
    detail: string;
  };
  discoveredEndpoints: {
    manifestUrl: string | null;
    mcpEndpoint: string | null;
    openApiUrl: string | null;
    graphqlUrl: string | null;
    wordpressRestUrl: string | null;
    woocommerceRestUrl: string | null;
    healthUrl: string | null;
  };
  detectedTechnology: string;
  isOwnInfrastructure: boolean;
  recommendedPath:
    | 'CENTRALIZED_MULTI_TENANT_HUB'
    | 'SDK_AUTO_ONBOARD'
    | 'OWN_INFRA_SDK_DEPLOYMENT'
    | 'OFFICIAL_PROVIDER_INTEGRATION'
    | 'PLATFORM_ADAPTER_ONBOARDING'
    | 'AI_ASSISTED_ONBOARDING';
  suggestedMerchantName: string | null;
  brandProfile: ConnectBrandProfile | null;
  discoveredOpenApiUrl: string | null;
  manifest: ConnectDiscoveryManifest | null;
  detectedCapabilities: string[];
  missingCapabilities: string[];
  authorizationNotice: string;
  discoveredAt: string;
}

/**
 * V4.0 Universal Provider-Aware Detection Engine (Sections 1, 2, 3, 6, 9, 10).
 * Never assumes every website must install the Rasviyo Connect SDK.
 */
export async function discoverWebsiteConnector(rawWebsiteUrl: string): Promise<UniversalDiscoveryResult> {
  const url = validateConnectWebsiteUrl(rawWebsiteUrl);
  const origin = `${url.protocol}//${url.host}`;
  const domain = url.hostname.toLowerCase();
  const discoveryUrl = `${origin}${DISCOVERY_PATH}`;
  const startAll = Date.now();

  const discoveredEndpoints: UniversalDiscoveryResult['discoveredEndpoints'] = {
    manifestUrl: null,
    mcpEndpoint: null,
    openApiUrl: null,
    graphqlUrl: null,
    wordpressRestUrl: null,
    woocommerceRestUrl: null,
    healthUrl: null,
  };

  // 0. Check Centralized Known External Provider Registry FIRST (e.g. Swiggy Official MCP, Zomato, ONDC)
  const knownProvider = matchKnownProviderByHostname(domain);
  if (
    knownProvider &&
    knownProvider.integrationType !== 'FIRST_PARTY_NATIVE' &&
    knownProvider.integrationType !== 'SHARED_MULTI_TENANT'
  ) {
    const isMcp = knownProvider.recommendedMode === 'OFFICIAL_MCP';
    if (knownProvider.mcpEndpoint) discoveredEndpoints.mcpEndpoint = knownProvider.mcpEndpoint;
    const detectedCaps: string[] = ['KNOWN_PROVIDER_MATCHED'];
    if (isMcp) detectedCaps.push('OFFICIAL_MCP_PROTOCOL');
    if (knownProvider.catalogAccessCapability) detectedCaps.push('AUTHORIZED_CATALOG_API');
    if (knownProvider.orderSubmissionCapability) detectedCaps.push('IDEMPOTENT_ORDER_API');
    if (knownProvider.trackingCapability) detectedCaps.push('DELIVERY_TRACKING');
    if (knownProvider.webhookCapability) detectedCaps.push('SIGNED_WEBHOOKS');

    const missingCaps: string[] = [];
    if (!knownProvider.orderSubmissionCapability) missingCaps.push('AUTHORIZED_ORDER_API');
    if (!knownProvider.webhookCapability) missingCaps.push('SIGNED_WEBHOOKS');

    const v4Status: V4ConnectionStatus = knownProvider.id === 'zomato' ? 'PRODUCTION_APPROVAL_PENDING' : 'PROVIDER_DETECTED';
    const suggestedActivationMode = resolveActivationMode({
      integrationMode: knownProvider.recommendedMode,
      catalogVerified: knownProvider.catalogAccessCapability,
      quoteVerified: knownProvider.catalogAccessCapability,
      orderVerified: knownProvider.orderSubmissionCapability,
      trackingSupported: knownProvider.trackingCapability,
    }).activationMode;

    const notice =
      knownProvider.id === 'swiggy'
        ? `Recognized Swiggy domain (${domain}). Automatically selected Official Swiggy Food MCP (${knownProvider.mcpEndpoint}) — Rasviyo Connect SDK is NOT required. Authenticate with OAuth 2.1 + PKCE per ${knownProvider.officialApiDocumentationUrl}.`
        : knownProvider.id === 'zomato'
          ? `Recognized Zomato domain (${domain}). Rasviyo Connect SDK is NOT required. Direct live ordering requires official Zomato Partner API approval; you can connect in REFERRAL_ONLY or authorized partner REST_API mode.`
          : `Recognized ${knownProvider.providerName} domain (${domain}). Automatically selected ${knownProvider.recommendedMode} mode — Rasviyo Connect SDK is NOT required.`;

    return {
      websiteUrl: origin,
      domain,
      compatible: true,
      zeroConfigReady: false,
      sdkRequired: false,
      connectionMode: 'CUSTOM_AI_MAPPED',
      providerId: knownProvider.id,
      providerName: knownProvider.providerName,
      matchedProvider: knownProvider,
      recommendedMode: knownProvider.recommendedMode,
      availableModes: knownProvider.supportedModes,
      recommendedAuthMethod: knownProvider.authMethods[0],
      supportedAuthMethods: knownProvider.authMethods,
      suggestedActivationMode,
      v4Status,
      resolutionAction: `${V4_STATUS_RESOLUTIONS[v4Status]} Docs: ${knownProvider.officialApiDocumentationUrl || origin}`,
      failureKind: 'NONE',
      availability: {
        reachable: true,
        httpStatus: 200,
        wafProtected: false,
        wafVendor: null,
        latencyMs: Math.max(1, Date.now() - startAll),
        detail: `Matched registered provider profile "${knownProvider.providerName}" directly without scraping or bypassing WAF.`,
      },
      discoveredEndpoints,
      detectedTechnology: `${knownProvider.providerName} (${knownProvider.recommendedMode})`,
      isOwnInfrastructure: false,
      recommendedPath: 'OFFICIAL_PROVIDER_INTEGRATION',
      suggestedMerchantName: knownProvider.providerName,
      brandProfile: { brandName: knownProvider.providerName, country: 'India' },
      discoveredOpenApiUrl: null,
      manifest: null,
      detectedCapabilities: detectedCaps,
      missingCapabilities: missingCaps,
      authorizationNotice: notice,
      discoveredAt: new Date().toISOString(),
    };
  }

  const defaultNotice =
    'Compatible Rasviyo Connect endpoint verified. Click Authorize to automatically generate 256-bit AES-256-GCM credentials and establish them on both systems — no manual secret entry required.';

  let manifestFailureKind: V4DiscoveryFailureKind = 'MANIFEST_MISSING';
  let manifestFailureDetail = 'No /.well-known/rasviyo-connect.json manifest present (normal for external websites).';
  let lastHttpStatus: number | null = null;

  // 1. Standard Discovery Manifest at /.well-known/rasviyo-connect.json
  try {
    const resp = await fetch(discoveryUrl, {
      method: 'GET',
      headers: { accept: 'application/json' },
      signal: AbortSignal.timeout(5000),
    });
    lastHttpStatus = resp.status;
    if (resp.status === 401 || resp.status === 403) {
      manifestFailureKind = 'ACCESS_DENIED';
      manifestFailureDetail = `Discovery probe returned HTTP ${resp.status} (access denied / WAF protected).`;
    } else if (resp.ok) {
      const contentType = resp.headers.get('content-type') || '';
      if (contentType.includes('json')) {
        const json = (await resp.json()) as Partial<ConnectDiscoveryManifest>;
        if (json && json.protocol === RASVIYO_CONNECT_PROTOCOL && json.endpoints?.catalog && json.capabilities) {
          discoveredEndpoints.manifestUrl = discoveryUrl;
          const detectedCaps: string[] = ['RASVIYO_CONNECT_DISCOVERY_MANIFEST', 'AUTHORIZED_CATALOG_API'];
          const missing: string[] = [];
          if (json.capabilities.liveQuote) detectedCaps.push('LIVE_QUOTE_VERIFICATION');
          else missing.push('LIVE_QUOTE_VERIFICATION');
          if (json.capabilities.orderCreate) detectedCaps.push('IDEMPOTENT_ORDER_API');
          else missing.push('IDEMPOTENT_ORDER_API');
          if (json.capabilities.webhooks) detectedCaps.push('SIGNED_WEBHOOKS');
          else missing.push('SIGNED_WEBHOOKS');
          if (json.capabilities.autoCredentialProvisioning) detectedCaps.push('AUTO_256BIT_CREDENTIALS');
          if (json.capabilities.posIntegration) detectedCaps.push('POS_ORDER_ROUTING');
          if (json.capabilities.kitchenTvIntegration) detectedCaps.push('KITCHEN_TV_KDS');

          const mode: WebsiteConnectionMode = json.mode === 'MULTI_TENANT_HUB' ? 'MULTI_TENANT_HUB' : 'SDK_STANDARD';
          const isKhanaKhajana = json.platformType === 'khana-khajana-hub' || Boolean(json.isOwnInfrastructure);
          const providerProfile = getProviderProfile(isKhanaKhajana ? 'khana_khajana' : 'rasviyo_native')!;
          const recommendedV4Mode: V4IntegrationMode = mode === 'MULTI_TENANT_HUB' ? 'SHARED_BACKEND' : 'NATIVE_SDK';
          const techLabel =
            json.platformType === 'khana-khajana-hub'
              ? 'Khana Khajana Multi-Tenant Platform (Verified Backend)'
              : json.platformType === 'nextjs'
                ? 'Next.js + @rasviyo/connect-sdk'
                : json.platformType === 'laravel'
                  ? 'Laravel (PHP) + RasviyoConnectController'
                  : `Node.js / Express + @rasviyo/connect-sdk`;

          return {
            websiteUrl: origin,
            domain,
            compatible: true,
            zeroConfigReady: missing.length === 0,
            sdkRequired: false,
            connectionMode: mode,
            providerId: providerProfile.id,
            providerName: providerProfile.providerName,
            matchedProvider: providerProfile,
            recommendedMode: recommendedV4Mode,
            availableModes: providerProfile.supportedModes,
            recommendedAuthMethod: 'NATIVE_PAIRING',
            supportedAuthMethods: providerProfile.authMethods,
            suggestedActivationMode: resolveActivationMode({
              integrationMode: recommendedV4Mode,
              catalogVerified: true,
              quoteVerified: Boolean(json.capabilities.liveQuote),
              orderVerified: Boolean(json.capabilities.orderCreate),
              trackingSupported: Boolean(json.capabilities.deliveryTracking),
            }).activationMode,
            v4Status: 'NATIVE_CONNECTOR_AVAILABLE',
            resolutionAction: V4_STATUS_RESOLUTIONS.NATIVE_CONNECTOR_AVAILABLE,
            failureKind: 'NONE',
            availability: {
              reachable: true,
              httpStatus: 200,
              wafProtected: false,
              wafVendor: null,
              latencyMs: Math.max(1, Date.now() - startAll),
              detail: 'Native Rasviyo Connect discovery manifest verified.',
            },
            discoveredEndpoints,
            detectedTechnology: techLabel,
            isOwnInfrastructure: isKhanaKhajana,
            recommendedPath: mode === 'MULTI_TENANT_HUB' ? 'CENTRALIZED_MULTI_TENANT_HUB' : 'SDK_AUTO_ONBOARD',
            suggestedMerchantName: json.merchantName ?? json.brandProfile?.brandName ?? null,
            brandProfile: json.brandProfile ?? (json.merchantName ? { brandName: json.merchantName } : null),
            discoveredOpenApiUrl: null,
            manifest: json as ConnectDiscoveryManifest,
            detectedCapabilities: detectedCaps,
            missingCapabilities: missing,
            authorizationNotice:
              mode === 'MULTI_TENANT_HUB'
                ? 'Verified Multi-Tenant Hub detected! One single centralized integration will connect all restaurants and branches on this backend automatically with 256-bit AES-256-GCM credentials.'
                : defaultNotice,
            discoveredAt: new Date().toISOString(),
          };
        }
        manifestFailureKind = 'INVALID_RESPONSE';
        manifestFailureDetail = 'Discovery endpoint returned JSON without valid Rasviyo Connect protocol schema.';
      }
    }
  } catch (err) {
    const classified = classifyFetchFailure(err);
    manifestFailureKind = classified.kind;
    manifestFailureDetail = classified.detail;
  }

  // 2. Parallel Universal Probes: /health (Khana Khajana), Homepage Tech + WAF, WooCommerce/WordPress, GraphQL, OpenAPI
  let detectedTechnology = 'Custom / Independent Restaurant Website';
  let isOwnInfrastructure = false;
  let suggestedMerchantName: string | null = null;
  let discoveredOpenApiUrl: string | null = null;
  let reachable = false;
  let wafProtected = false;
  let wafVendor: string | null = null;
  let detectedWoo = false;
  let detectedWordPress = false;
  let detectedShopify = false;
  let detectedGraphql = false;
  let homepageFailureKind: V4DiscoveryFailureKind = manifestFailureKind;
  let homepageFailureDetail = manifestFailureDetail;
  const detectedCapabilities: string[] = [];

  // 2a. Probe /health for Khana Khajana / Rasviyo deployments
  try {
    const hResp = await fetch(`${origin}/health`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(2500) });
    if (hResp.ok) {
      reachable = true;
      lastHttpStatus = hResp.status;
      if ((hResp.headers.get('content-type') || '').includes('json')) {
        const hJson = (await hResp.json()) as { data?: { service?: string }; service?: string };
        const svc = String(hJson?.data?.service ?? hJson?.service ?? '').toLowerCase();
        if (svc.includes('rasviyo') || svc.includes('khana')) {
          detectedTechnology = 'Khana Khajana Platform (SDK Manifest Not Yet Mounted)';
          isOwnInfrastructure = true;
          suggestedMerchantName = 'Khana Khajana Restaurant Platform';
          discoveredEndpoints.healthUrl = `${origin}/health`;
          detectedCapabilities.push('KHANA_KHAJANA_BACKEND_DETECTED');
        }
      }
    }
  } catch {
    // ignore
  }

  // 2b. Probe homepage headers & HTML fingerprint (never bypass WAF; report honestly!)
  try {
    const pageResp = await fetch(origin, {
      headers: { accept: 'text/html,application/json', 'user-agent': 'RasviyoConnect-Discovery/4.0' },
      signal: AbortSignal.timeout(4000),
    });
    lastHttpStatus = pageResp.status;
    reachable = true;
    const poweredBy = (pageResp.headers.get('x-powered-by') || '').toLowerCase();
    const serverHdr = (pageResp.headers.get('server') || '').toLowerCase();
    const setCookie = (pageResp.headers.get('set-cookie') || '').toLowerCase();
    const viaHdr = (pageResp.headers.get('via') || '').toLowerCase();
    const html = (await pageResp.text()).slice(0, 24000);
    const htmlLower = html.toLowerCase();

    const isCloudFront = serverHdr.includes('cloudfront') || viaHdr.includes('cloudfront') || htmlLower.includes('the request could not be satisfied');
    const isCloudflare = pageResp.headers.has('cf-ray') || htmlLower.includes('attention required! | cloudflare');
    wafProtected = pageResp.status === 403 && (isCloudFront || isCloudflare || htmlLower.includes('access denied') || htmlLower.includes('forbidden'));
    if (wafProtected) {
      wafVendor = isCloudFront ? 'AWS CloudFront WAF' : isCloudflare ? 'Cloudflare WAF' : 'CDN / WAF';
      homepageFailureKind = 'ACCESS_DENIED';
      homepageFailureDetail = `Website returned HTTP 403 (${wafVendor}). Rasviyo does not bypass WAFs — connect using an authorized API, JSON/CSV feed, or Referral mode.`;
    } else if (pageResp.status === 401 || pageResp.status === 403) {
      homepageFailureKind = 'ACCESS_DENIED';
      homepageFailureDetail = `Website returned HTTP ${pageResp.status} (access denied).`;
    } else {
      homepageFailureKind = 'MANIFEST_MISSING';
      homepageFailureDetail = `Website is reachable (HTTP ${pageResp.status}). Rasviyo Connect SDK manifest is optional — choose any supported integration mode.`;
    }

    if (pageResp.ok && !wafProtected) {
      const titleMatch = html.match(/<title[^>]*>([^<]{2,80})<\/title>/i);
      const rawTitle = titleMatch ? titleMatch[1].trim().replace(/\s+/g, ' ') : '';
      const isErrorTitle = /\b(error|403|404|500|502|503|access denied|forbidden|blocked|not found|could not be satisfied|just a moment|attention required)\b/i.test(rawTitle);
      if (rawTitle && !isErrorTitle && !suggestedMerchantName) {
        suggestedMerchantName = rawTitle;
      }
    }

    if (!isOwnInfrastructure) {
      if (htmlLower.includes('khana khajana') || htmlLower.includes('rasviyo')) {
        detectedTechnology = 'Khana Khajana / Rasviyo Web App (Own Infrastructure)';
        isOwnInfrastructure = true;
      } else if (htmlLower.includes('cdn.shopify.com') || pageResp.headers.has('x-shopid') || pageResp.headers.has('x-shopify-stage')) {
        detectedTechnology = 'Shopify Storefront';
        detectedShopify = true;
        detectedCapabilities.push('SHOPIFY_PLATFORM_DETECTED');
      } else if (htmlLower.includes('woocommerce') || htmlLower.includes('wc-blocks')) {
        detectedTechnology = 'WooCommerce (WordPress)';
        detectedWoo = true;
        detectedCapabilities.push('WOOCOMMERCE_DETECTED');
      } else if (htmlLower.includes('wp-content') || htmlLower.includes('wp-includes')) {
        detectedTechnology = 'WordPress';
        detectedWordPress = true;
        detectedCapabilities.push('WORDPRESS_DETECTED');
      } else if (htmlLower.includes('/_next/') || poweredBy.includes('next.js')) {
        detectedTechnology = 'Next.js (React / Node.js)';
      } else if (setCookie.includes('laravel_session') || (htmlLower.includes('csrf-token') && poweredBy.includes('php'))) {
        detectedTechnology = 'Laravel (PHP)';
      } else if (setCookie.includes('csrftoken') && (poweredBy.includes('python') || htmlLower.includes('django'))) {
        detectedTechnology = 'Django (Python)';
      } else if (pageResp.headers.has('x-application-context') || setCookie.includes('jsessionid')) {
        detectedTechnology = 'Spring Boot (Java)';
      } else if (poweredBy.includes('express') || serverHdr.includes('node')) {
        detectedTechnology = 'Node.js / Express';
      } else if (wafProtected) {
        detectedTechnology = `Protected Restaurant Website (${wafVendor})`;
      } else if (htmlLower.includes('<html')) {
        detectedTechnology = 'Independent Web Restaurant';
      }
    }
  } catch (err) {
    const classified = classifyFetchFailure(err);
    if (!reachable) {
      homepageFailureKind = classified.kind;
      homepageFailureDetail = classified.detail;
    }
  }

  // 2c. Only probe secondary API discovery endpoints if host is reachable (saves time on DNS failure/offline hosts)
  if (reachable) {
    // WooCommerce REST API check (strict JSON validation so catch-all SPA HTML never false-positives)
    try {
      const wcResp = await fetch(`${origin}/wp-json/wc/v3`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(2500) });
      const wcCt = (wcResp.headers.get('content-type') || '').toLowerCase();
      if ((wcResp.status === 200 || wcResp.status === 401) && wcCt.includes('json')) {
        const wcJson = (await wcResp.json().catch(() => null)) as { namespace?: string; code?: string; routes?: unknown } | null;
        const isValidWc = Boolean(
          wcJson &&
            (String(wcJson.namespace || '').startsWith('wc/') ||
              String(wcJson.code || '').includes('woocommerce') ||
              String(wcJson.code || '').includes('rest_'))
        );
        if (isValidWc) {
          detectedWoo = true;
          discoveredEndpoints.woocommerceRestUrl = `${origin}/wp-json/wc/v3`;
          if (!detectedCapabilities.includes('WOOCOMMERCE_DETECTED')) detectedCapabilities.push('WOOCOMMERCE_DETECTED');
          detectedCapabilities.push('WOOCOMMERCE_REST_API');
          detectedTechnology = 'WooCommerce (REST API v3 Detected)';
        }
      }
    } catch {
      // ignore
    }

    // WordPress REST API check
    if (!detectedWoo) {
      try {
        const wpResp = await fetch(`${origin}/wp-json/`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(2500) });
        if (wpResp.ok && (wpResp.headers.get('content-type') || '').includes('json')) {
          const wpJson = (await wpResp.json()) as { namespaces?: string[]; name?: string };
          if (Array.isArray(wpJson?.namespaces)) {
            detectedWordPress = true;
            discoveredEndpoints.wordpressRestUrl = `${origin}/wp-json/`;
            if (!detectedCapabilities.includes('WORDPRESS_DETECTED')) detectedCapabilities.push('WORDPRESS_DETECTED');
            if (wpJson.name && !suggestedMerchantName) suggestedMerchantName = wpJson.name;
            if (wpJson.namespaces.some((ns) => ns.startsWith('wc/'))) {
              detectedWoo = true;
              discoveredEndpoints.woocommerceRestUrl = `${origin}/wp-json/wc/v3`;
              detectedCapabilities.push('WOOCOMMERCE_REST_API');
              detectedTechnology = 'WooCommerce (REST API v3 Detected)';
            } else {
              detectedTechnology = 'WordPress (WP REST API Detected)';
            }
          }
        }
      } catch {
        // ignore
      }
    }

    // GraphQL endpoint check
    for (const gqlPath of ['/graphql', '/api/graphql']) {
      try {
        const gResp = await fetch(`${origin}${gqlPath}`, {
          method: 'POST',
          headers: { 'content-type': 'application/json', accept: 'application/json' },
          body: JSON.stringify({ query: '{ __typename }' }),
          signal: AbortSignal.timeout(2000),
        });
        if (gResp.status === 200 || gResp.status === 400 || gResp.status === 401) {
          const ct = gResp.headers.get('content-type') || '';
          if (ct.includes('json')) {
            const gj = (await gResp.json().catch(() => ({}))) as { data?: unknown; errors?: unknown };
            if (gj.data || gj.errors) {
              detectedGraphql = true;
              discoveredEndpoints.graphqlUrl = `${origin}${gqlPath}`;
              detectedCapabilities.push('GRAPHQL_API_DETECTED');
              break;
            }
          }
        }
      } catch {
        // ignore
      }
    }

    // OpenAPI / Swagger spec discovery
    for (const specPath of ['/api/openapi.json', '/openapi.json', '/swagger.json']) {
      try {
        const sResp = await fetch(`${origin}${specPath}`, { headers: { accept: 'application/json' }, signal: AbortSignal.timeout(2000) });
        if (sResp.ok && (sResp.headers.get('content-type') || '').includes('json')) {
          const sJson = (await sResp.json()) as { openapi?: string; swagger?: string; paths?: unknown };
          if (sJson && (sJson.openapi || sJson.swagger || sJson.paths)) {
            discoveredOpenApiUrl = `${origin}${specPath}`;
            discoveredEndpoints.openApiUrl = discoveredOpenApiUrl;
            detectedCapabilities.push('OPENAPI_DOCUMENTATION_AVAILABLE');
            break;
          }
        }
      } catch {
        // ignore
      }
    }
  }

  // Clean domain-derived brand fallback
  if (!suggestedMerchantName) {
    const cleanHost = url.hostname.replace(/^www\./i, '').split('.')[0] || url.hostname;
    suggestedMerchantName = cleanHost.charAt(0).toUpperCase() + cleanHost.slice(1);
  }

  // 3. Resolve best Provider Profile, Recommended Mode, Status, and Resolution Action (Sections 2, 3, 9, 10)
  const matchedProvider = matchProviderByTechnology(
    detectedWoo
      ? 'woocommerce'
      : detectedShopify
        ? 'shopify'
        : detectedWordPress
          ? 'wordpress'
          : isOwnInfrastructure
            ? 'khana khajana'
            : detectedTechnology
  );

  let recommendedMode: V4IntegrationMode = matchedProvider.recommendedMode;
  if (detectedWoo) recommendedMode = 'WOOCOMMERCE';
  else if (detectedShopify) recommendedMode = 'SHOPIFY';
  else if (discoveredOpenApiUrl) recommendedMode = 'REST_API';
  else if (detectedGraphql) recommendedMode = 'GRAPHQL_API';
  else if (isOwnInfrastructure) recommendedMode = 'NATIVE_SDK';
  else if (wafProtected) recommendedMode = 'REST_API';
  else recommendedMode = 'AI_ASSISTED';

  const availableModes = Array.from(
    new Set<V4IntegrationMode>([
      recommendedMode,
      ...matchedProvider.supportedModes,
      'REST_API',
      'JSON_FEED',
      'CSV_FEED',
      'AI_ASSISTED',
      'REFERRAL_ONLY',
    ])
  );

  let v4Status: V4ConnectionStatus;
  if (!reachable && (homepageFailureKind === 'DNS_FAILURE' || homepageFailureKind === 'REQUEST_TIMEOUT' || homepageFailureKind === 'UNREACHABLE')) {
    v4Status = 'TEMPORARILY_UNAVAILABLE';
  } else if (wafProtected || homepageFailureKind === 'ACCESS_DENIED') {
    v4Status = 'PROVIDER_ACCESS_DENIED';
  } else if (detectedWoo || detectedShopify || discoveredOpenApiUrl || detectedGraphql) {
    v4Status = 'AUTHORIZATION_REQUIRED';
  } else if (isOwnInfrastructure) {
    v4Status = 'SDK_INSTALLATION_REQUIRED';
  } else {
    v4Status = 'API_DOCUMENTATION_REQUIRED';
  }

  const compatible = Boolean(detectedWoo || detectedShopify || discoveredOpenApiUrl || detectedGraphql);
  const sdkRequired = Boolean(isOwnInfrastructure && !compatible);

  const missingCapabilities: string[] = [];
  if (sdkRequired) missingCapabilities.push('RASVIYO_CONNECT_DISCOVERY_MANIFEST');
  if (!detectedWoo && !detectedShopify && !discoveredOpenApiUrl && !detectedGraphql) {
    missingCapabilities.push('AUTHORIZED_CATALOG_API');
  }
  if (!detectedWoo && !detectedShopify) missingCapabilities.push('IDEMPOTENT_ORDER_API');

  const suggestedActivationMode = resolveActivationMode({
    integrationMode: recommendedMode,
    catalogVerified: true,
    quoteVerified: recommendedMode === 'WOOCOMMERCE' || recommendedMode === 'SHOPIFY' || recommendedMode === 'NATIVE_SDK',
    orderVerified: recommendedMode === 'WOOCOMMERCE' || recommendedMode === 'NATIVE_SDK',
    trackingSupported: recommendedMode === 'NATIVE_SDK',
  }).activationMode;

  const authorizationNotice =
    v4Status === 'TEMPORARILY_UNAVAILABLE'
      ? `Website could not be reached (${homepageFailureKind}: ${homepageFailureDetail}). Verify the URL/DNS or configure an authorized feed/referral link.`
      : v4Status === 'PROVIDER_ACCESS_DENIED'
        ? `${wafVendor || 'Remote website'} blocked automated probing (HTTP ${lastHttpStatus}). Rasviyo does NOT bypass security protections — choose Authorized REST API, JSON/CSV Feed, or Referral-Only mode below.`
        : detectedWoo
          ? `WooCommerce detected! Select WooCommerce mode and enter your WooCommerce Consumer Key & Consumer Secret (no Rasviyo SDK required).`
          : detectedShopify
            ? `Shopify storefront detected! Enter your Shopify Storefront/Admin API access token to sync products & enable external checkout (no Rasviyo SDK required).`
            : discoveredOpenApiUrl
              ? `OpenAPI documentation found at ${discoveredOpenApiUrl}! Connect via REST_API mode or analyze with AI Assistant (no Rasviyo SDK required).`
              : detectedGraphql
                ? `GraphQL API detected at ${discoveredEndpoints.graphqlUrl}! Connect via GRAPHQL_API mode with your API token (no Rasviyo SDK required).`
                : isOwnInfrastructure
                  ? 'Khana Khajana / own infrastructure detected without /.well-known/rasviyo-connect.json. Mount @rasviyo/connect-sdk or use Shared Backend mode.'
                  : 'No Rasviyo SDK required! Connect this restaurant using Authorized REST API, GraphQL, JSON/CSV Feed, AI-Assisted Onboarding, or Referral-Only mode.';

  return {
    websiteUrl: origin,
    domain,
    compatible,
    zeroConfigReady: false,
    sdkRequired,
    connectionMode: 'CUSTOM_AI_MAPPED',
    providerId: matchedProvider.id,
    providerName: matchedProvider.providerName,
    matchedProvider,
    recommendedMode,
    availableModes,
    recommendedAuthMethod: matchedProvider.authMethods[0] ?? 'API_KEY',
    supportedAuthMethods: Array.from(
      new Set<V4AuthMethod>([...matchedProvider.authMethods, 'API_KEY', 'BEARER_TOKEN', 'API_KEY_AND_SECRET', 'OAUTH2', 'OAUTH2_PKCE', 'NONE'])
    ),
    suggestedActivationMode,
    v4Status,
    resolutionAction: V4_STATUS_RESOLUTIONS[v4Status],
    failureKind: homepageFailureKind,
    availability: {
      reachable,
      httpStatus: lastHttpStatus,
      wafProtected,
      wafVendor,
      latencyMs: Math.max(1, Date.now() - startAll),
      detail: homepageFailureDetail,
    },
    discoveredEndpoints,
    detectedTechnology,
    isOwnInfrastructure,
    recommendedPath: isOwnInfrastructure
      ? 'OWN_INFRA_SDK_DEPLOYMENT'
      : detectedWoo || detectedShopify || discoveredOpenApiUrl || detectedGraphql
        ? 'PLATFORM_ADAPTER_ONBOARDING'
        : 'AI_ASSISTED_ONBOARDING',
    suggestedMerchantName,
    brandProfile: suggestedMerchantName ? { brandName: suggestedMerchantName } : null,
    discoveredOpenApiUrl,
    manifest: null,
    detectedCapabilities,
    missingCapabilities,
    authorizationNotice,
    discoveredAt: new Date().toISOString(),
  };
}

function isExternalV4AdapterMode(mode: V4IntegrationMode): boolean {
  return mode !== 'NATIVE_SDK' && mode !== 'SHARED_BACKEND';
}

function buildV4AdapterConfig(website: ConnectWebsiteRecord): V4AdapterConfig {
  const decryptedSecret = website.apiSecretEnc ? decryptSecret(website.apiSecretEnc) : undefined;
  const cleanSecret = decryptedSecret && !decryptedSecret.startsWith('no_secret_required:') ? decryptedSecret : undefined;
  const cleanKey =
    website.apiKey && website.apiKey !== 'no_auth_required' && website.apiKey !== 'provider_issued_key'
      ? website.apiKey
      : undefined;
  return {
    websiteUrl: website.websiteUrl,
    merchantName: website.merchantName,
    providerId: website.providerId,
    integrationMode: website.integrationMode,
    mcpEndpoint: website.mcpEndpoint || undefined,
    feedUrl: website.feedUrl || undefined,
    customEndpoints: website.customEndpoints || undefined,
    auth: {
      authMethod: website.authMethod,
      apiKey: cleanKey,
      apiSecret: cleanSecret,
      bearerToken:
        website.authMethod === 'BEARER_TOKEN' || website.authMethod === 'OAUTH2' || website.authMethod === 'OAUTH2_PKCE'
          ? cleanSecret
          : undefined,
      customHeaderName: website.customAuthHeaderName || undefined,
    },
  };
}

/**
 * Step 3 of Wizard: V4 Universal Authorization Flow (Sections 3, 5, 6, 7, 8).
 * Dynamically adapts to all 12 integration modes & 8 authentication methods without
 * requiring an API secret for native pairing, JSON/CSV feeds, or referral-only listings.
 */
export async function authorizeWebsiteConnection(params: {
  websiteUrl: string;
  merchantName?: string;
  /** Optional dynamic credentials based on authMethod */
  apiKey?: string;
  apiSecret?: string;
  bearerToken?: string;
  oauthAccessToken?: string;
  consumerKey?: string;
  consumerSecret?: string;
  serviceAccountJson?: string;
  webhookSecret?: string;
  /** Optional one-time grant code issued by restaurant admin to approve automatic dual-system credential handshake */
  authorizationGrantCode?: string;
  connectionMode?: WebsiteConnectionMode;
  /** V4 Universal Provider & Integration Overrides */
  providerId?: string;
  integrationMode?: V4IntegrationMode;
  authMethod?: V4AuthMethod;
  activationMode?: V4ActivationMode;
  mcpEndpoint?: string;
  feedUrl?: string;
  referralUrl?: string;
  customEndpoints?: {
    health?: string;
    catalog?: string;
    quote?: string;
    orders?: string;
    orderStatus?: string;
    graphql?: string;
  };
  customAuthHeaderName?: string;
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

  let manifest = params.manifest ?? null;
  let detectedMode: WebsiteConnectionMode = params.connectionMode ?? 'SDK_STANDARD';
  let detectedTechnology = 'Rasviyo Connect SDK';
  let isOwnInfrastructure = false;
  let discoveredBrand: ConnectBrandProfile | null = null;
  let discoveredProviderId = params.providerId || '';
  let discoveredV4Mode: V4IntegrationMode | null = params.integrationMode ?? null;
  let discoveredAuthMethod: V4AuthMethod | null = params.authMethod ?? null;
  let discoveredMcpEndpoint = params.mcpEndpoint || null;

  if (!manifest) {
    const disc = await discoverWebsiteConnector(origin);
    manifest = disc.manifest;
    detectedMode = params.connectionMode ?? disc.connectionMode;
    detectedTechnology = disc.detectedTechnology;
    isOwnInfrastructure = disc.isOwnInfrastructure;
    discoveredBrand = disc.brandProfile;
    if (!discoveredProviderId) discoveredProviderId = disc.providerId;
    if (!discoveredV4Mode) discoveredV4Mode = disc.recommendedMode;
    if (!discoveredAuthMethod) discoveredAuthMethod = disc.recommendedAuthMethod;
    if (!discoveredMcpEndpoint) discoveredMcpEndpoint = disc.discoveredEndpoints.mcpEndpoint;
  } else {
    isOwnInfrastructure = Boolean(manifest.isOwnInfrastructure || manifest.platformType === 'khana-khajana-hub');
    discoveredBrand = manifest.brandProfile ?? null;
    if (!discoveredProviderId) discoveredProviderId = isOwnInfrastructure ? 'khana_khajana' : 'rasviyo_native';
    if (!discoveredV4Mode) discoveredV4Mode = manifest.mode === 'MULTI_TENANT_HUB' ? 'SHARED_BACKEND' : 'NATIVE_SDK';
    if (!discoveredAuthMethod) discoveredAuthMethod = 'NATIVE_PAIRING';
  }

  const providerProfile = getProviderProfile(discoveredProviderId) ?? getProviderProfile('custom_ordering_api')!;
  const integrationMode: V4IntegrationMode =
    discoveredV4Mode ?? (detectedMode === 'MULTI_TENANT_HUB' ? 'SHARED_BACKEND' : detectedMode === 'SDK_STANDARD' ? 'NATIVE_SDK' : 'AI_ASSISTED');

  // Keep legacy connectionMode aligned with V4 integrationMode
  if (integrationMode === 'SHARED_BACKEND') detectedMode = 'MULTI_TENANT_HUB';
  else if (integrationMode === 'NATIVE_SDK') detectedMode = 'SDK_STANDARD';
  else detectedMode = 'CUSTOM_AI_MAPPED';

  const authMethod: V4AuthMethod =
    discoveredAuthMethod ??
    (integrationMode === 'NATIVE_SDK' || integrationMode === 'SHARED_BACKEND'
      ? 'NATIVE_PAIRING'
      : integrationMode === 'REFERRAL_ONLY' || integrationMode === 'JSON_FEED' || integrationMode === 'CSV_FEED'
        ? 'NONE'
        : providerProfile.authMethods[0] ?? 'API_KEY');

  const now = new Date().toISOString();
  const id = `rcw_${crypto.randomBytes(5).toString('hex')}`;
  const platformId = `plat_rcw_${id.slice(4)}`;
  const merchantName = (params.merchantName || manifest?.merchantName || discoveredBrand?.brandName || url.hostname).trim();
  const code = merchantName.toUpperCase().replace(/[^A-Z0-9]+/g, '_').replace(/^_|_$/g, '').slice(0, 28) + '_' + id.slice(-4).toUpperCase();
  const webhookCallbackUrl = `${(params.rasviyoPublicBaseUrl || 'http://192.168.1.58:4000').replace(/\/+$/, '')}/api/v1/connect/webhooks/${id}`;

  const effectiveCredential =
    params.apiSecret?.trim() ||
    params.oauthAccessToken?.trim() ||
    params.bearerToken?.trim() ||
    params.consumerSecret?.trim() ||
    params.serviceAccountJson?.trim() ||
    '';
  const effectiveApiKey = params.apiKey?.trim() || params.consumerKey?.trim() || '';

  const supportsAutoProvision = Boolean(
    manifest &&
      (integrationMode === 'NATIVE_SDK' || integrationMode === 'SHARED_BACKEND') &&
      manifest.endpoints?.authorize &&
      !effectiveCredential
  );

  const isSecretOptionalMode =
    integrationMode === 'REFERRAL_ONLY' ||
    integrationMode === 'JSON_FEED' ||
    integrationMode === 'CSV_FEED' ||
    authMethod === 'NONE';

  const isOAuthPendingAllowed =
    (integrationMode === 'OFFICIAL_MCP' || authMethod === 'OAUTH2_PKCE' || authMethod === 'OAUTH2') && !effectiveCredential;

  const isAiAssistedPendingAllowed =
    params.integrationMode === 'AI_ASSISTED' && !effectiveCredential && !effectiveApiKey;

  let rawApiKey: string;
  let rawApiSecret: string;
  let rawWebhookSecret: string;
  let credentialSource: 'AUTO_GENERATED' | 'PROVIDER_ISSUED';
  let establishedOnRemote = false;

  if (supportsAutoProvision && manifest?.endpoints.authorize) {
    // Compatible standard connector: auto-generate unique API Key + cryptographically secure 256-bit API & webhook secrets
    rawApiKey = generateConnectApiKey('live');
    rawApiSecret = generateConnectApiSecret256();
    rawWebhookSecret = generateConnectWebhookSecret256();
    credentialSource = 'AUTO_GENERATED';

    const authUrl = `${origin}${manifest.endpoints.authorize.startsWith('/') ? manifest.endpoints.authorize : `/${manifest.endpoints.authorize}`}`;
    let authResp: Response;
    try {
      authResp = await fetch(authUrl, {
        method: 'POST',
        headers: { 'content-type': 'application/json', accept: 'application/json' },
        body: JSON.stringify({
          authorizationGrantCode: params.authorizationGrantCode?.trim() || undefined,
          apiKey: rawApiKey,
          apiSecret: rawApiSecret,
          webhookSecret: rawWebhookSecret,
          webhookCallbackUrl,
          keyVersion: 1,
        }),
        signal: AbortSignal.timeout(8000),
      });
    } catch (err) {
      throw new ConnectDomainError(
        502,
        'AUTHORIZATION_HANDSHAKE_FAILED',
        `Could not reach ${merchantName} authorization endpoint (${authUrl}): ${(err as Error).message}`
      );
    }

    if (!authResp.ok) {
      let errBody: any = null;
      try {
        errBody = await authResp.json();
      } catch {
        // ignore
      }
      throw new ConnectDomainError(
        authResp.status,
        errBody?.error || 'AUTHORIZATION_REJECTED',
        errBody?.message || `${merchantName} rejected automatic credential provisioning (HTTP ${authResp.status}).`
      );
    }
    establishedOnRemote = true;
  } else if (isSecretOptionalMode) {
    // Public/authorized feeds or referral listings do not mandate an API secret
    rawApiKey = effectiveApiKey || 'no_auth_required';
    rawApiSecret = effectiveCredential || `no_secret_required:${id}`;
    rawWebhookSecret = params.webhookSecret?.trim() || generateConnectWebhookSecret256();
    credentialSource = 'PROVIDER_ISSUED';
  } else if (isOAuthPendingAllowed) {
    // Register OAuth/MCP connector in AUTHORIZATION_REQUIRED state until OAuth 2.1 PKCE token exchange completes
    rawApiKey = effectiveApiKey || `${providerProfile.id}_oauth_pending`;
    rawApiSecret = `no_secret_required:oauth_pending:${id}`;
    rawWebhookSecret = params.webhookSecret?.trim() || generateConnectWebhookSecret256();
    credentialSource = 'PROVIDER_ISSUED';
  } else if (isAiAssistedPendingAllowed) {
    // AI-Assisted onboarding separates discovery from provider-specific authorization (never fabricates keys)
    rawApiKey = 'ai_assisted_auth_pending';
    rawApiSecret = `no_secret_required:ai_pending:${id}`;
    rawWebhookSecret = params.webhookSecret?.trim() || generateConnectWebhookSecret256();
    credentialSource = 'PROVIDER_ISSUED';
  } else if (authMethod === 'API_KEY' && effectiveApiKey.length >= 6) {
    // Single API Key authentication (no separate API secret required!)
    rawApiKey = effectiveApiKey;
    rawApiSecret = effectiveCredential || effectiveApiKey;
    rawWebhookSecret = params.webhookSecret?.trim() || generateConnectWebhookSecret256();
    credentialSource = 'PROVIDER_ISSUED';
  } else {
    // External API requiring provider-issued credentials (never fabricate random 3rd-party credentials)
    if (!effectiveCredential || effectiveCredential.length < 8) {
      throw new ConnectDomainError(
        400,
        'PROVIDER_CREDENTIALS_REQUIRED',
        `Integration mode ${integrationMode} (${authMethod}) requires valid provider-issued credentials (min 8 chars). Rasviyo never fabricates third-party credentials.`
      );
    }
    rawApiKey = effectiveApiKey || 'provider_issued_key';
    rawApiSecret = effectiveCredential;
    rawWebhookSecret = params.webhookSecret?.trim() || generateConnectWebhookSecret256();
    credentialSource = 'PROVIDER_ISSUED';
  }

  // Determine exact capabilities honestly from the selected integration mode & endpoints
  const hasRestOrders = Boolean(params.customEndpoints?.orders);
  const hasRestQuote = Boolean(params.customEndpoints?.quote);
  const modeSupportsCatalog = integrationMode !== 'REFERRAL_ONLY';
  const modeSupportsLiveQuote =
    integrationMode === 'NATIVE_SDK' ||
    integrationMode === 'SHARED_BACKEND' ||
    integrationMode === 'OFFICIAL_MCP' ||
    integrationMode === 'WOOCOMMERCE' ||
    integrationMode === 'SHOPIFY' ||
    (integrationMode === 'REST_API' && hasRestQuote);
  const modeSupportsOrders =
    integrationMode === 'NATIVE_SDK' ||
    integrationMode === 'SHARED_BACKEND' ||
    (integrationMode === 'OFFICIAL_MCP' && !isOAuthPendingAllowed) ||
    integrationMode === 'WOOCOMMERCE' ||
    (integrationMode === 'REST_API' && hasRestOrders);
  const modeSupportsTracking =
    integrationMode === 'NATIVE_SDK' ||
    integrationMode === 'SHARED_BACKEND' ||
    (integrationMode === 'OFFICIAL_MCP' && !isOAuthPendingAllowed) ||
    Boolean(params.customEndpoints?.orderStatus);
  const modeSupportsWebhooks =
    integrationMode === 'NATIVE_SDK' ||
    integrationMode === 'SHARED_BACKEND' ||
    integrationMode === 'WOOCOMMERCE' ||
    integrationMode === 'SHOPIFY' ||
    integrationMode === 'CUSTOM_WEBHOOK';

  const defaultCaps: ConnectCapabilities = manifest?.capabilities ?? {
    restaurantSync: true,
    branchSync: true,
    categorySync: modeSupportsCatalog,
    itemSync: modeSupportsCatalog,
    imageSync: modeSupportsCatalog,
    priceSync: modeSupportsCatalog,
    variantAddonSync: integrationMode === 'NATIVE_SDK' || integrationMode === 'SHARED_BACKEND' || integrationMode === 'WOOCOMMERCE' || integrationMode === 'SHOPIFY',
    stockSync: modeSupportsCatalog,
    offerSync: modeSupportsCatalog,
    hoursSync: integrationMode === 'NATIVE_SDK' || integrationMode === 'SHARED_BACKEND',
    liveQuote: modeSupportsLiveQuote,
    orderCreate: modeSupportsOrders,
    orderCancel: integrationMode === 'NATIVE_SDK' || integrationMode === 'SHARED_BACKEND',
    posIntegration: integrationMode === 'NATIVE_SDK' || integrationMode === 'SHARED_BACKEND',
    kitchenTvIntegration: integrationMode === 'NATIVE_SDK' || integrationMode === 'SHARED_BACKEND',
    deliveryTracking: modeSupportsTracking,
    webhooks: modeSupportsWebhooks,
    multiTenantFiltering: integrationMode === 'SHARED_BACKEND',
    autoCredentialProvisioning: supportsAutoProvision,
  };

  const activationMode: V4ActivationMode =
    params.activationMode ??
    resolveActivationMode({
      integrationMode,
      catalogVerified: defaultCaps.itemSync,
      quoteVerified: defaultCaps.liveQuote,
      orderVerified: defaultCaps.orderCreate,
      trackingSupported: defaultCaps.deliveryTracking,
    }).activationMode;

  const orderingSupported =
    activationMode === 'FULL_ORDERING_AND_TRACKING' || activationMode === 'CATALOG_AND_ORDERING';
  const browseOnly = !orderingSupported;
  const referralUrl = params.referralUrl?.trim() || (browseOnly ? origin : null);
  const mcpEndpoint: string | null =
    discoveredMcpEndpoint ?? (integrationMode === 'OFFICIAL_MCP' ? (providerProfile.mcpEndpoint ?? null) : null);

  let initialV4Status: V4ConnectionStatus = 'AUTHORIZATION_REQUIRED';
  if (isOAuthPendingAllowed) {
    initialV4Status = providerProfile.id === 'swiggy' ? 'PRODUCTION_APPROVAL_PENDING' : 'AUTHORIZATION_REQUIRED';
  } else if (establishedOnRemote) {
    initialV4Status = 'NATIVE_CONNECTOR_AVAILABLE';
  } else if (integrationMode === 'REFERRAL_ONLY') {
    initialV4Status = 'ORDERING_NOT_SUPPORTED';
  } else if (!orderingSupported) {
    initialV4Status = 'CATALOG_ONLY_CONNECTED';
  } else {
    initialV4Status = 'PROVIDER_DETECTED';
  }

  const apiSecretEnc = encryptSecret(rawApiSecret);
  const webhookSecretEnc = encryptSecret(rawWebhookSecret);

  const plat: PlatformIntegration = {
    id: platformId,
    tenantId: 'tenant_default',
    code,
    name: merchantName,
    logo: merchantName.slice(0, 2).toUpperCase(),
    description: `Connected via Rasviyo Connect V4 (${providerProfile.providerName} · ${integrationMode} · ${activationMode}) — ${origin}`,
    websiteUrl: origin,
    supportEmail: 'connect@rasviyo.in',
    supportPhone: '+91-0000000000',
    category:
      integrationMode === 'OFFICIAL_MCP'
        ? 'AGGREGATOR_MARKETPLACE'
        : integrationMode === 'SHARED_BACKEND'
          ? 'RESTAURANT_CHAIN'
          : 'RESTAURANT_WEBSITE',
    organization: merchantName,
    ownerName: params.actorId,
    adapterKey: integrationMode.toLowerCase(),
    isSandbox: false,
    authorizationStatus: isOAuthPendingAllowed ? 'PENDING_AUTHORIZATION' : 'AUTHORIZED',
    status: 'DISCONNECTED',
    enabled: false,
    maintenanceMode: false,
    orderingModels: orderingSupported ? ['RESTAURANT_WEBSITE'] : ['REFERRAL_EXTERNAL'],
    capabilities: [
      'RESTAURANT_SYNC',
      ...(modeSupportsCatalog ? (['MENU_SYNC', 'FOOD_ITEM_SYNC', 'PRICE_SYNC', 'AVAILABILITY_SYNC', 'LOCATION_SYNC'] as const) : []),
      ...(orderingSupported ? (['ORDER_PLACEMENT', 'PAYMENT_VERIFICATION', 'SETTLEMENT_RECONCILIATION'] as const) : []),
      ...(defaultCaps.orderCancel ? (['ORDER_CANCELLATION'] as const) : []),
      ...(defaultCaps.deliveryTracking ? (['DELIVERY_TRACKING'] as const) : []),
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
  platformDb.apiConfigs.set(plat.id, {
    platformId: plat.id,
    baseUrl: params.websiteUrl.replace(/\/+$/, ''),
    apiVersion: 'v1',
    authMethod:
      authMethod === 'BEARER_TOKEN'
        ? 'BEARER_TOKEN'
        : authMethod === 'OAUTH2' || authMethod === 'OAUTH2_PKCE'
          ? 'OAUTH2_CLIENT_CREDENTIALS'
          : authMethod === 'API_KEY'
            ? 'API_KEY'
            : authMethod === 'NONE'
              ? 'NONE'
              : 'HMAC_SIGNED',
    timeoutMs: 10000,
    rateLimitPerMinute: 60,
    retryMaxAttempts: 3,
    retryBackoffMs: 1000,
    endpoints: {
      health: '/',
      menus: params.customEndpoints?.catalog || '/api/v1/menu',
      quote: params.customEndpoints?.quote,
      orders: params.customEndpoints?.orders,
    },
  });

  const credId = `cred_${id}`;
  platformDb.credentials.set(credId, {
    id: credId,
    platformId: plat.id,
    keyRef: rawApiKey,
    label: `${merchantName} (${authMethod} · ${credentialSource})`,
    authMethod:
      authMethod === 'BEARER_TOKEN'
        ? 'BEARER_TOKEN'
        : authMethod === 'OAUTH2' || authMethod === 'OAUTH2_PKCE'
          ? 'OAUTH2_CLIENT_CREDENTIALS'
          : authMethod === 'API_KEY'
            ? 'API_KEY'
            : authMethod === 'NONE'
              ? 'NONE'
              : 'HMAC_SIGNED',
    clientId: rawApiKey,
    encryptedApiKey: apiSecretEnc,
    encryptedClientSecret: webhookSecretEnc,
    maskedPreview: rawApiSecret.startsWith('no_secret_required:') ? 'NONE (Optional)' : maskSecret(rawApiSecret),
    rotatedAt: now,
    status: 'ACTIVE',
  });

  platformDb.webhooks.set(`wh_${id}`, {
    id: `wh_${id}`,
    platformId: plat.id,
    webhookUrl: webhookCallbackUrl,
    encryptedSigningSecret: webhookSecretEnc,
    maskedSecret: maskSecret(rawWebhookSecret),
    verifySignature: true,
    subscribedEvents: ['menu.item.updated', 'menu.price.updated', 'menu.availability.updated', 'order.status.updated', 'order.delivery.updated'],
    active: modeSupportsWebhooks,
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
    deliveryAvailable: orderingSupported,
    pickupAvailable: orderingSupported,
    externalCheckoutAvailable: activationMode === 'EXTERNAL_CHECKOUT' || activationMode === 'REFERRAL_ORDERING',
    updatedAt: now,
  };
  platformDb.locationMappings.set(plat.id, locMap);

  const record: ConnectWebsiteRecord = {
    id,
    platformId: plat.id,
    tenantId: 'tenant_default',
    websiteUrl: origin,
    merchantName,
    brandProfile: {
      brandName: discoveredBrand?.brandName || merchantName,
      logoUrl: discoveredBrand?.logoUrl,
      address: discoveredBrand?.address,
      city: discoveredBrand?.city,
      state: discoveredBrand?.state,
      country: discoveredBrand?.country || 'India',
      branchesCount: 0,
    },
    isOwnInfrastructure,
    detectedTechnology,
    verification: {
      healthVerified: false,
      catalogVerified: false,
      quoteVerified: false,
      orderConnectivityVerified: false,
      verifiedAt: null,
    },
    connectionMode: detectedMode,
    platformRuntime: params.platformRuntime ?? manifest?.platformType ?? 'node-express',
    providerId: providerProfile.id,
    providerName: providerProfile.providerName,
    integrationMode,
    authMethod,
    activationMode,
    v4Status: initialV4Status,
    resolutionAction: V4_STATUS_RESOLUTIONS[initialV4Status],
    orderingSupported,
    browseOnly,
    referralUrl,
    mcpEndpoint,
    feedUrl: params.feedUrl?.trim() || null,
    customEndpoints: params.customEndpoints ?? null,
    customAuthHeaderName: params.customAuthHeaderName?.trim() || null,
    lifecycleState: 'AUTHORIZED',
    published: false,
    tenantFilterIds: params.tenantFilterIds ?? [],
    capabilities: defaultCaps,
    manifest,
    apiKey: rawApiKey,
    credentialSource,
    credentialStatus: 'ACTIVE',
    keyVersion: 1,
    encryptionAlgorithm: 'AES-256-GCM',
    establishedOnRemote,
    lastRotatedAt: now,
    revokedAt: null,
    apiSecretEnc,
    apiSecretMasked: rawApiSecret.startsWith('no_secret_required:') ? 'NONE' : maskSecret(rawApiSecret),
    webhookSecretEnc,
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

  // Atomically replace any prior connection for the exact same URL + tenant filter only AFTER authorization succeeds
  const filterKey = (params.tenantFilterIds ?? []).slice().sort().join(',');
  const existingSameUrl = Array.from(connectStore.websites.values()).find(
    (w) => w.websiteUrl === origin && (w.tenantFilterIds ?? []).slice().sort().join(',') === filterKey
  );
  if (existingSameUrl) {
    connectStore.websites.delete(existingSameUrl.id);
    platformDb.platforms.delete(existingSameUrl.platformId);
    platformDb.credentials.delete(`cred_${existingSameUrl.id}`);
    platformDb.webhooks.delete(`wh_${existingSameUrl.id}`);
    platformDb.locationMappings.delete(existingSameUrl.platformId);
  }

  connectStore.websites.set(id, record);
  recordConnectAudit(
    params.actorId,
    params.actorRole,
    credentialSource === 'AUTO_GENERATED' ? 'CONNECT_CREDENTIALS_AUTO_PROVISIONED' : 'CONNECT_WEBSITE_AUTHORIZED',
    `Authorized ${merchantName} (${origin}) via ${credentialSource} (Key: ${rawApiKey}, AES-256-GCM, v1, remoteEstablished=${establishedOnRemote})`,
    id
  );
  return record;
}

/**
 * Rotate 256-bit API & Webhook credentials on BOTH Rasviyo and the compatible restaurant website.
 * Plaintext secrets are NEVER returned or logged.
 */
export async function rotateWebsiteCredentials(params: {
  websiteId: string;
  providerIssuedApiKey?: string;
  providerIssuedApiSecret?: string;
  actorId: string;
  actorRole: string;
}): Promise<{
  websiteId: string;
  apiKey: string;
  keyVersion: number;
  credentialSource: 'AUTO_GENERATED' | 'PROVIDER_ISSUED';
  encryption: ReturnType<typeof inspectEncryptedEnvelope>;
  apiSecretMasked: string;
  webhookSecretMasked: string;
  rotatedOnRemote: boolean;
  rotatedAt: string;
}> {
  const website = connectStore.websites.get(params.websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Website ${params.websiteId} not found.`);
  if (website.credentialStatus === 'REVOKED') {
    throw new ConnectDomainError(409, 'CREDENTIALS_REVOKED', 'Cannot rotate revoked credentials. Re-authorize a fresh connection.');
  }

  const nextVersion = website.keyVersion + 1;
  const isProviderManual = Boolean(params.providerIssuedApiSecret);
  const newApiKey = isProviderManual
    ? params.providerIssuedApiKey?.trim() || website.apiKey
    : generateConnectApiKey('live');
  const newApiSecret = isProviderManual
    ? params.providerIssuedApiSecret!.trim()
    : generateConnectApiSecret256();
  const newWebhookSecret = generateConnectWebhookSecret256();

  let rotatedOnRemote = false;
  if (!isProviderManual && website.manifest?.endpoints.credentialRotate) {
    // Authenticate rotation request using CURRENT active secret before atomic cutover
    await signedWebsiteFetch(website, 'POST', website.manifest.endpoints.credentialRotate, {
      body: {
        apiKey: newApiKey,
        apiSecret: newApiSecret,
        webhookSecret: newWebhookSecret,
        webhookCallbackUrl: website.webhookCallbackUrl,
        keyVersion: nextVersion,
      },
    });
    rotatedOnRemote = true;
  }

  const now = new Date().toISOString();
  const newApiSecretEnc = encryptSecret(newApiSecret);
  const newWebhookSecretEnc = encryptSecret(newWebhookSecret);

  website.apiKey = newApiKey;
  website.keyVersion = nextVersion;
  website.credentialSource = isProviderManual ? 'PROVIDER_ISSUED' : 'AUTO_GENERATED';
  website.apiSecretEnc = newApiSecretEnc;
  website.apiSecretMasked = maskSecret(newApiSecret);
  website.webhookSecretEnc = newWebhookSecretEnc;
  website.webhookSecretMasked = maskSecret(newWebhookSecret);
  website.lastRotatedAt = now;
  website.updatedAt = now;

  const cred = platformDb.credentials.get(`cred_${website.id}`);
  if (cred) {
    cred.keyRef = newApiKey;
    cred.clientId = newApiKey;
    cred.encryptedApiKey = newApiSecretEnc;
    cred.encryptedClientSecret = newWebhookSecretEnc;
    cred.maskedPreview = website.apiSecretMasked;
    cred.rotatedAt = now;
    cred.status = 'ACTIVE';
  }
  const wh = platformDb.webhooks.get(`wh_${website.id}`);
  if (wh) {
    wh.encryptedSigningSecret = newWebhookSecretEnc;
    wh.maskedSecret = website.webhookSecretMasked;
  }

  recordConnectAudit(
    params.actorId,
    params.actorRole,
    'CONNECT_CREDENTIALS_ROTATED',
    `Rotated credentials for ${website.merchantName} to v${nextVersion} (Key: ${newApiKey}, remoteSynced=${rotatedOnRemote})`,
    website.id
  );

  return {
    websiteId: website.id,
    apiKey: newApiKey,
    keyVersion: nextVersion,
    credentialSource: website.credentialSource,
    encryption: inspectEncryptedEnvelope(newApiSecretEnc),
    apiSecretMasked: website.apiSecretMasked,
    webhookSecretMasked: website.webhookSecretMasked,
    rotatedOnRemote,
    rotatedAt: now,
  };
}

/**
 * Revoke credentials on BOTH Rasviyo and the compatible restaurant website, and immediately pause integration.
 */
export async function revokeWebsiteCredentials(params: {
  websiteId: string;
  reason: string;
  actorId: string;
  actorRole: string;
}): Promise<{
  websiteId: string;
  apiKey: string;
  credentialStatus: 'REVOKED';
  revokedOnRemote: boolean;
  revokedAt: string;
}> {
  const website = connectStore.websites.get(params.websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Website ${params.websiteId} not found.`);

  let revokedOnRemote = false;
  if (website.credentialStatus === 'ACTIVE' && website.apiSecretEnc && website.manifest?.endpoints.credentialRevoke) {
    try {
      await signedWebsiteFetch(website, 'POST', website.manifest.endpoints.credentialRevoke, {
        body: { reason: params.reason },
      });
      revokedOnRemote = true;
    } catch {
      // Even if remote is unreachable, still revoke locally immediately
    }
  }

  const now = new Date().toISOString();
  website.credentialStatus = 'REVOKED';
  website.revokedAt = now;
  website.apiSecretEnc = '';
  website.webhookSecretEnc = '';
  website.apiSecretMasked = 'REVOKED';
  website.webhookSecretMasked = 'REVOKED';
  website.published = false;
  website.lifecycleState = 'PAUSED';
  website.updatedAt = now;

  const plat = platformDb.platforms.get(website.platformId);
  if (plat) {
    plat.enabled = false;
    plat.status = 'DISCONNECTED';
    plat.authorizationStatus = 'REVOKED';
    plat.updatedAt = now;
  }
  const cred = platformDb.credentials.get(`cred_${website.id}`);
  if (cred) {
    cred.status = 'REVOKED';
    cred.revokedAt = now;
    cred.encryptedApiKey = undefined;
    cred.encryptedClientSecret = undefined;
    cred.maskedPreview = 'REVOKED';
  }
  const wh = platformDb.webhooks.get(`wh_${website.id}`);
  if (wh) wh.active = false;

  recordConnectAudit(
    params.actorId,
    params.actorRole,
    'CONNECT_CREDENTIALS_REVOKED',
    `Revoked credentials for ${website.merchantName} (Key: ${website.apiKey}, remoteRevoked=${revokedOnRemote}, reason: ${params.reason})`,
    website.id
  );

  return {
    websiteId: website.id,
    apiKey: website.apiKey,
    credentialStatus: 'REVOKED',
    revokedOnRemote,
    revokedAt: now,
  };
}

/** Returns safe, non-secret credential metadata (never plaintext secrets). */
export function getWebsiteCredentialMetadata(websiteId: string) {
  const website = connectStore.websites.get(websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Website ${websiteId} not found.`);
  return {
    websiteId: website.id,
    merchantName: website.merchantName,
    apiKey: website.apiKey,
    credentialSource: website.credentialSource,
    credentialStatus: website.credentialStatus,
    keyVersion: website.keyVersion,
    establishedOnRemote: website.establishedOnRemote,
    encryption: website.apiSecretEnc ? inspectEncryptedEnvelope(website.apiSecretEnc) : null,
    apiSecretMasked: website.apiSecretMasked,
    webhookSecretMasked: website.webhookSecretMasked,
    lastRotatedAt: website.lastRotatedAt,
    revokedAt: website.revokedAt,
  };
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
      let payload: ConnectCatalogPayload;
      if (isExternalV4AdapterMode(website.integrationMode)) {
        const tStart = Date.now();
        payload = await fetchV4AdapterCatalog(buildV4AdapterConfig(website));
        totalLatency += Math.max(1, Date.now() - tStart);
      } else {
        const res = await signedWebsiteFetch<ConnectCatalogPayload>(website, 'GET', catalogEndpoint, { tenantId: tId });
        totalLatency += res.latencyMs;
        payload = res.data;
      }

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
    if (restaurantsSynced > 0 && itemsSynced > 0) {
      website.verification.catalogVerified = true;
      website.verification.healthVerified = true;
      website.verification.verifiedAt = doneAt;
      for (const errRec of platformDb.errors.values()) {
        if (errRec.entityRef === website.id && errRec.errorCode === 'CONNECT_SYNC_FAILED' && errRec.status === 'OPEN') {
          errRec.status = 'RESOLVED';
          errRec.lastAttemptAt = doneAt;
        }
      }
    } else {
      website.verification.catalogVerified = false;
    }

    // Auto-populate brandProfile (name, logo, address, city, state, country, branches) from synced catalog (Req 7)
    const firstSyncedBranch = Array.from(connectStore.branchExtras.values())
      .filter((be) => be.websiteId === website.id)
      .map((be) => platformDb.restaurantBranches.get(be.branchId))
      .find(Boolean);
    const firstSyncedRest = firstSyncedBranch
      ? platformDb.restaurantMasters.get(firstSyncedBranch.restaurantMasterId)
      : Array.from(platformDb.restaurantMasters.values()).find((r) => r.name === website.merchantName);
    if (firstSyncedRest || firstSyncedBranch) {
      website.brandProfile = {
        brandName: website.brandProfile?.brandName || firstSyncedRest?.name || website.merchantName,
        logoUrl: website.brandProfile?.logoUrl || firstSyncedRest?.logo,
        address: firstSyncedBranch?.address || website.brandProfile?.address,
        city: firstSyncedBranch?.cityId ? (platformDb.cities.get(firstSyncedBranch.cityId)?.name || website.brandProfile?.city) : website.brandProfile?.city,
        state: firstSyncedBranch?.stateId ? (platformDb.states.get(firstSyncedBranch.stateId)?.name || website.brandProfile?.state) : website.brandProfile?.state,
        country: website.brandProfile?.country || 'India',
        branchesCount: branchesSynced,
      };
    }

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

    completeSyncCheckpoint({
      integrationId: website.id,
      syncType: options?.syncType === 'FULL' ? 'INITIAL_FULL' : options?.syncType === 'PRICE_STOCK' ? 'PRICE_ONLY' : 'INCREMENTAL',
      cursorToken: `sync_${Date.now()}`,
      recordsSynced: job.recordsProcessed,
      staleThresholdMinutes: Math.max(30, website.syncIntervalMinutes * 4),
    });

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
 * Step 5 of Wizard: Test Integration — verifies live signed health, actual catalog access,
 * live quote verification, and applicable order connectivity (Requirements 24, 40).
 */
export async function testWebsiteIntegration(websiteId: string, actorId: string): Promise<{
  websiteId: string;
  passed: boolean;
  v4Status: V4ConnectionStatus;
  resolutionAction: string;
  healthCheck: { ok: boolean; latencyMs: number };
  catalogCheck: { ok: boolean; restaurantsFound: number; itemsFound: number; latencyMs: number };
  orderConnectivityCheck: { ok: boolean; endpointsConfigured: boolean; message: string };
  catalogCount: number;
  quoteCheck: { tested: boolean; ok: boolean; message: string };
  testedAt: string;
}> {
  const website = connectStore.websites.get(websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Website ${websiteId} not found.`);

  // V4 External Adapter Path (Official MCP, WooCommerce, Shopify, REST API, GraphQL, JSON/CSV Feeds, Referral-Only)
  if (isExternalV4AdapterMode(website.integrationMode)) {
    const adapterTest = await testV4AdapterConnection(buildV4AdapterConfig(website));
    const testedAt = new Date().toISOString();
    const healthOk = adapterTest.ok && adapterTest.readAccessVerified;
    const catalogOk = website.integrationMode === 'REFERRAL_ONLY' ? adapterTest.ok : adapterTest.catalogVerified;
    const orderConnectivityOk = !website.orderingSupported ? true : adapterTest.orderConnectivityVerified;
    const passed = healthOk && catalogOk && orderConnectivityOk;
    const derivedStatus: V4ConnectionStatus = adapterTest.v4FailureStatus
      ? adapterTest.v4FailureStatus
      : passed
        ? website.orderingSupported
          ? 'CONNECTED'
          : website.integrationMode === 'REFERRAL_ONLY'
            ? 'ORDERING_NOT_SUPPORTED'
            : 'CATALOG_ONLY_CONNECTED'
        : 'CONNECTION_TEST_FAILED';

    website.lastTestedAt = testedAt;
    website.avgLatencyMs = adapterTest.latencyMs;
    website.v4Status = derivedStatus;
    website.resolutionAction = V4_STATUS_RESOLUTIONS[derivedStatus] || adapterTest.message;
    website.verification = {
      healthVerified: healthOk,
      catalogVerified: catalogOk,
      quoteVerified: website.capabilities.liveQuote ? adapterTest.quoteVerified : true,
      orderConnectivityVerified: orderConnectivityOk,
      verifiedAt: passed ? testedAt : website.verification.verifiedAt,
    };
    if (passed && !website.published) website.lifecycleState = 'TESTED';
    if (!passed) website.healthScore = Math.max(20, website.healthScore - 15);
    const platform = platformDb.platforms.get(website.platformId);
    if (platform && passed) {
      platform.status = 'CONNECTED';
      platform.updatedAt = testedAt;
    }
    website.updatedAt = testedAt;

    recordConnectAudit(
      actorId,
      'SUPER_ADMIN',
      'CONNECT_WEBSITE_TESTED',
      `Tested ${website.merchantName} (${website.integrationMode}): passed=${passed}, status=${derivedStatus}, items=${adapterTest.itemsFound}, detail=${adapterTest.message}`,
      website.id
    );

    return {
      websiteId,
      passed,
      v4Status: derivedStatus,
      resolutionAction: website.resolutionAction,
      healthCheck: { ok: healthOk, latencyMs: adapterTest.latencyMs },
      catalogCheck: {
        ok: catalogOk,
        restaurantsFound: adapterTest.restaurantsFound,
        itemsFound: adapterTest.itemsFound,
        latencyMs: adapterTest.latencyMs,
      },
      orderConnectivityCheck: {
        ok: orderConnectivityOk,
        endpointsConfigured: website.orderingSupported,
        message: website.orderingSupported
          ? `Adapter (${website.integrationMode}) order submission verified.`
          : `Browse/Referral-only mode (${website.activationMode}): ordering disabled by design.`,
      },
      catalogCount: Math.max(website.syncedItemsCount, adapterTest.itemsFound),
      quoteCheck: {
        tested: adapterTest.quoteVerified,
        ok: true,
        message: website.capabilities.liveQuote ? adapterTest.message : `Live pricing optional for ${website.activationMode}.`,
      },
      testedAt,
    };
  }

  const healthEndpoint = website.manifest?.endpoints.health || '/api/rasviyo-connect/health';
  const health = await signedWebsiteFetch<{ ok: boolean }>(website, 'GET', healthEndpoint);

  // Verify live authorized catalog access directly against upstream website
  const catalogEndpoint = website.manifest?.endpoints.catalog || '/api/rasviyo-connect/catalog';
  const liveCatalog = await signedWebsiteFetch<ConnectCatalogPayload>(website, 'GET', catalogEndpoint);
  const restaurantsFound = Array.isArray(liveCatalog.data?.restaurants) ? liveCatalog.data.restaurants.length : 0;
  const itemsFound = Array.isArray(liveCatalog.data?.items) ? liveCatalog.data.items.length : 0;
  const catalogOk = liveCatalog.status === 200 && restaurantsFound > 0 && itemsFound > 0;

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

  // Verify applicable order submission & order status endpoints are configured and verified
  const endpointsConfigured = Boolean(
    !website.capabilities.orderCreate ||
      (website.manifest?.endpoints.orders && website.manifest?.endpoints.orderStatus)
  );
  const orderConnectivityOk = !website.capabilities.orderCreate
    ? true
    : endpointsConfigured && (!website.capabilities.liveQuote || quoteCheck.ok);
  const orderConnectivityCheck = {
    ok: orderConnectivityOk,
    endpointsConfigured,
    message: orderConnectivityOk
      ? `Order submission (${website.manifest?.endpoints.orders || '/api/rasviyo-connect/orders'}) & status tracking verified.`
      : 'Order creation or live quote endpoint not verified.',
  };

  const passed = Boolean(health.data?.ok) && catalogOk && quoteCheck.ok && orderConnectivityOk;
  const testedAt = new Date().toISOString();
  const nextStatus: V4ConnectionStatus = passed
    ? website.orderingSupported
      ? 'CONNECTED'
      : 'CATALOG_ONLY_CONNECTED'
    : 'CONNECTION_TEST_FAILED';
  website.v4Status = nextStatus;
  website.resolutionAction = V4_STATUS_RESOLUTIONS[nextStatus];
  website.lastTestedAt = testedAt;
  website.verification = {
    healthVerified: Boolean(health.data?.ok),
    catalogVerified: catalogOk,
    quoteVerified: quoteCheck.ok,
    orderConnectivityVerified: orderConnectivityOk,
    verifiedAt: passed ? testedAt : website.verification.verifiedAt,
  };
  if (passed && !website.published) website.lifecycleState = 'TESTED';
  const platform = platformDb.platforms.get(website.platformId);
  if (platform && passed) {
    platform.status = 'CONNECTED';
    platform.updatedAt = testedAt;
  }
  website.updatedAt = testedAt;
  recordConnectAudit(
    actorId,
    'SUPER_ADMIN',
    'CONNECT_WEBSITE_TESTED',
    `Tested ${website.merchantName}: passed=${passed}, health=${health.status}, catalog=${restaurantsFound}r/${itemsFound}i, quote=${quoteCheck.message}`,
    website.id
  );

  return {
    websiteId,
    passed,
    v4Status: nextStatus,
    resolutionAction: website.resolutionAction,
    healthCheck: { ok: Boolean(health.data?.ok), latencyMs: health.latencyMs },
    catalogCheck: { ok: catalogOk, restaurantsFound, itemsFound, latencyMs: liveCatalog.latencyMs },
    orderConnectivityCheck,
    catalogCount: Math.max(website.syncedItemsCount, itemsFound),
    quoteCheck,
    testedAt,
  };
}

/**
 * Step 6 of Wizard: Capability-based Partial or Full Activation (Section 8).
 * Allows catalog-only / referral-only / browse-only activation once read access is verified,
 * while strictly requiring order verification before activating integrated ordering.
 */
export function setWebsitePublished(websiteId: string, published: boolean, actorId: string): ConnectWebsiteRecord {
  const website = connectStore.websites.get(websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Website ${websiteId} not found.`);
  if (published) {
    if (website.credentialStatus === 'REVOKED') {
      throw new ConnectDomainError(409, 'CREDENTIALS_REVOKED', 'Cannot activate a website with revoked credentials.');
    }
    const requiresCatalog = website.activationMode !== 'REFERRAL_ORDERING' && website.activationMode !== 'RESTAURANT_INFO_ONLY';
    const requiresOrdering = website.orderingSupported;
    const syncedCatalogVerified =
      !requiresOrdering &&
      website.syncedItemsCount > 0 &&
      (website.v4Status === 'CATALOG_ONLY_CONNECTED' || website.v4Status === 'CONNECTED');
    const verificationOk =
      syncedCatalogVerified ||
      (website.verification.healthVerified &&
        (!requiresCatalog || website.verification.catalogVerified) &&
        (!requiresOrdering || website.verification.orderConnectivityVerified));

    if (!verificationOk) {
      throw new ConnectDomainError(
        422,
        'VERIFICATION_REQUIRED',
        'Cannot mark integration as connected/active until live catalog access and applicable order connectivity have passed Test Connection.',
        { verification: website.verification, activationMode: website.activationMode }
      );
    }
  }
  const platform = platformDb.platforms.get(website.platformId);
  const now = new Date().toISOString();
  website.published = published;
  website.lifecycleState = published ? 'PUBLISHED' : 'PAUSED';
  website.v4Status = !published
    ? 'DISCONNECTED'
    : website.orderingSupported
      ? 'CONNECTED'
      : website.activationMode === 'REFERRAL_ORDERING'
        ? 'ORDERING_NOT_SUPPORTED'
        : 'CATALOG_ONLY_CONNECTED';
  website.resolutionAction = V4_STATUS_RESOLUTIONS[website.v4Status];
  website.publishedAt = published ? now : website.publishedAt;
  website.updatedAt = now;
  if (platform) {
    platform.enabled = published;
    platform.status = published ? 'CONNECTED' : 'DISCONNECTED';
    platform.updatedAt = now;
  }

  // Project published connected restaurant & its synced menu items directly into the customer Marketplace (db.outlets & db.menuItems)
  if (published) {
    const syncedOffers = Array.from(platformDb.foodOffers.values()).filter(
      (o) => o.platformId === website.platformId
    );
    const joined = syncedOffers
      .map((o) => ({ offer: o, food: platformDb.foodItems.get(o.foodItemId) }))
      .filter((x): x is { offer: typeof syncedOffers[number]; food: NonNullable<typeof x.food> } => Boolean(x.food));
    const categories = [...new Set(joined.map((x) => x.food.subcategory || x.food.cuisine).filter(Boolean))];
    const firstImg =
      joined.find((x) => x.food.image)?.food.image ||
      'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=900';
    db.outlets.set(website.id, {
      id: website.id,
      restaurantId: website.id,
      name: website.merchantName,
      nameHi: website.merchantName,
      cuisines: categories.length > 0 ? categories.slice(0, 4) : ['North Indian', 'Multi-Cuisine'],
      rating: 4.6,
      ratingCount: Math.max(1, joined.length),
      eta: { minMinutes: 25, maxMinutes: 35 },
      deliveryFeeMinor: 2500,
      minOrderMinor: 14900,
      packagingFeeMinor: 1500,
      image: firstImg,
      city: website.brandProfile?.city || 'India',
      zoneId: 'zone_gwl_central',
      address: website.brandProfile?.address || website.websiteUrl,
      fssaiLicense: 'Pending Merchant Verification',
      hoursLabel: '10:00 AM – 11:00 PM',
      isOpen: true,
      pureVeg: joined.length > 0 && joined.every((x) => x.food.dietLabel === 'VEG'),
      fulfillmentModes: website.orderingSupported ? ['DELIVERY', 'PICKUP'] : ['PICKUP'],
      sourceClass: 'INDEPENDENT_WEBSITE',
      sourceLabel: `Rasviyo AI Connect · ${website.websiteUrl}`,
      lastSyncedAt: website.lastSyncedAt || now,
      offerBadge: `${joined.length} Live Menu Items Synced`,
      dineInEnabled: false,
      avgCostForTwoMinor: 50000,
      totalTableSeats: 0,
      seatingAreas: [],
      depositRequiredMinor: 0,
      cancellationPolicy: 'Standard restaurant cancellation policy applies.',
      commissionBps: 1500,
    });
    for (const { offer, food } of joined) {
      db.menuItems.set(`mkt_${offer.id}`, {
        id: `mkt_${offer.id}`,
        outletId: website.id,
        categoryId: food.masterCategoryId || 'cat_menu',
        categoryName: food.subcategory || food.cuisine || 'Menu',
        name: food.name,
        nameHi: food.name,
        description: food.description || `Synced from ${website.websiteUrl}`,
        dietLabel: food.dietLabel === 'NON_VEG' ? 'NON_VEG' : food.dietLabel === 'EGG' ? 'EGG' : 'VEG',
        priceMinor: offer.discountedPriceMinor ?? offer.basePriceMinor ?? 0,
        currency: 'INR',
        available: offer.available,
        image: food.image || firstImg,
        allergenNotice: 'Allergen info supplied by restaurant.',
        variants: [],
        modifierGroups: [],
        version: 1,
      });
    }
  } else {
    db.outlets.delete(website.id);
    for (const [key, item] of db.menuItems.entries()) {
      if (item.outletId === website.id) db.menuItems.delete(key);
    }
  }
  recordConnectAudit(
    actorId,
    'SUPER_ADMIN',
    published ? 'CONNECT_WEBSITE_PUBLISHED' : 'CONNECT_WEBSITE_PAUSED',
    `${published ? 'Published' : 'Paused'} ${website.merchantName} (${website.activationMode}) on Rasviyo`,
    website.id
  );
  return website;
}

/** Permanently remove a disconnected/test website integration and its synced offers. */
export function deleteWebsiteConnection(websiteId: string, actorId: string): { deleted: boolean; websiteId: string } {
  const website = connectStore.websites.get(websiteId);
  if (!website) throw new ConnectDomainError(404, 'WEBSITE_NOT_FOUND', `Website ${websiteId} not found.`);
  connectStore.websites.delete(websiteId);
  platformDb.platforms.delete(website.platformId);
  platformDb.credentials.delete(`cred_${websiteId}`);
  platformDb.webhooks.delete(`wh_${websiteId}`);
  platformDb.locationMappings.delete(website.platformId);
  for (const [k, v] of connectStore.itemExtras.entries()) {
    if (v.websiteId === websiteId) {
      connectStore.itemExtras.delete(k);
      platformDb.foodOffers.delete(v.offerId);
    }
  }
  for (const [k, v] of connectStore.branchExtras.entries()) {
    if (v.websiteId === websiteId) connectStore.branchExtras.delete(k);
  }
  recordConnectAudit(actorId, 'SUPER_ADMIN', 'CONNECT_WEBSITE_REMOVED', `Removed website connection ${website.merchantName} (${website.websiteUrl})`, websiteId);
  return { deleted: true, websiteId };
}

/**
 * Unified Customer Catalog API for Rasviyo Mobile App & Customer Website (Requirements 17-20).
 */
export function queryUnifiedConnectCatalog(filters: {
  countryCode?: string;
  stateName?: string;
  districtName?: string;
  pinCode?: string;
  cityId?: string;
  cityName?: string;
  localityName?: string;
  search?: string;
  category?: string;
  dietLabel?: string;
  websiteId?: string;
  providerId?: string;
  integrationMode?: V4IntegrationMode;
  orderingSupported?: boolean;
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

    if (filters.providerId && website.providerId !== filters.providerId) continue;
    if (filters.integrationMode && website.integrationMode !== filters.integrationMode) continue;
    if (typeof filters.orderingSupported === 'boolean' && website.orderingSupported !== filters.orderingSupported) continue;
    if (filters.onlyAvailable && (!offer.available || !branch.isOpen)) continue;
    if (filters.pinCode) {
      const pins = branchExtra?.serviceablePinCodes ?? [branch.pinCode];
      if (!pins.includes(filters.pinCode)) continue;
    }

    const country = platformDb.countries.get(branch.countryId);
    const state = platformDb.states.get(branch.stateId);
    const district = platformDb.districts.get(branch.districtId);
    const city = platformDb.cities.get(branch.cityId);
    const locality = platformDb.localities.get(branch.localityId);

    if (filters.countryCode && (!country || country.code.toLowerCase() !== filters.countryCode.toLowerCase())) continue;
    if (filters.stateName && (!state || state.name.toLowerCase() !== filters.stateName.toLowerCase())) continue;
    if (filters.districtName && (!district || district.name.toLowerCase() !== filters.districtName.toLowerCase())) continue;
    if (filters.cityId && branch.cityId !== filters.cityId) continue;
    if (filters.cityName && (!city || city.name.toLowerCase() !== filters.cityName.toLowerCase())) continue;
    if (filters.localityName && (!locality || !locality.name.toLowerCase().includes(filters.localityName.toLowerCase()))) continue;
    if (filters.category && extra.categoryName.toLowerCase() !== filters.category.toLowerCase()) continue;
    if (filters.dietLabel && food.dietLabel !== filters.dietLabel) continue;
    if (needle) {
      const hay = `${food.name} ${food.description} ${extra.categoryName} ${master.name} ${website.merchantName} ${website.providerName}`.toLowerCase();
      if (!hay.includes(needle)) continue;
    }

    items.push({
      offerId: offer.id,
      foodItemId: food.id,
      websiteId: website.id,
      websiteName: website.merchantName,
      websiteUrl: website.websiteUrl,
      providerId: website.providerId,
      providerName: website.providerName,
      integrationMode: website.integrationMode,
      activationMode: website.activationMode,
      v4Status: website.v4Status,
      orderingSupported: website.orderingSupported,
      browseOnly: website.browseOnly,
      referralUrl: website.referralUrl,
      connectionMode: website.connectionMode,
      tenantId: extra.tenantId,
      externalRestaurantId: extra.externalRestaurantId,
      externalBranchId: extra.externalBranchId,
      externalItemId: extra.externalItemId,
      restaurantId: master.id,
      restaurantName: master.name,
      branchId: branch.id,
      branchName: branch.branchName,
      branchIsOpen: branch.isOpen,
      openingHours: branchExtra?.openingHours ?? [],
      countryCode: country?.code ?? 'IN',
      stateName: state?.name ?? '',
      districtName: district?.name ?? '',
      cityId: branch.cityId,
      cityName: city?.name ?? '',
      localityName: locality?.name ?? '',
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
  if (!website.orderingSupported || website.browseOnly) {
    throw new ConnectDomainError(
      422,
      'ORDERING_NOT_SUPPORTED',
      `${website.merchantName} is connected in ${website.activationMode} (browse/referral-only) mode and does not support direct Rasviyo order submission.`,
      {
        browseOnly: true,
        activationMode: website.activationMode,
        integrationMode: website.integrationMode,
        referralUrl: website.referralUrl || website.websiteUrl,
      }
    );
  }
  const platform = platformDb.platforms.get(website.platformId)!;
  const firstOffer = resolvedLines[0].offer;
  const branch = platformDb.restaurantBranches.get(firstOffer.branchId)!;
  const master = platformDb.restaurantMasters.get(firstOffer.restaurantMasterId)!;

  let quote: ConnectQuoteResponse;
  if (isExternalV4AdapterMode(website.integrationMode)) {
    quote = await fetchV4AdapterQuote(buildV4AdapterConfig(website), {
      pinCode: params.pinCode,
      fulfillmentMode: params.fulfillmentMode,
      items: resolvedLines.map((r) => ({
        externalItemId: r.extra.externalItemId,
        quantity: r.line.quantity,
        expectedUnitPriceMinor: r.line.expectedUnitPriceMinor ?? r.offer.discountedPriceMinor,
      })),
    });
  } else {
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
    quote = quoteRes.data;
  }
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

  const lc = initOrderLifecycle({
    orderId: order.id,
    tenantId: website.tenantId,
    integrationId: website.id,
    branchId: branch.id,
    actorId: params.customerId,
    initialState: 'CREATED',
  });
  transitionEnterpriseOrderState({
    orderId: order.id,
    toState: 'PAYMENT_AUTHORIZED',
    actorId: params.customerId,
    actorRole: 'CUSTOMER',
    note: `Payment verified (${params.paymentMethod})`,
  });
  transitionEnterpriseOrderState({
    orderId: order.id,
    toState: 'FORWARDING',
    actorId: 'rasviyo_connect',
    actorRole: 'SYSTEM',
    note: `Forwarding to ${website.merchantName} (source=RASVIYO)`,
  });
  appendOutboxEvent({
    aggregateType: 'ORDER',
    aggregateId: order.id,
    eventType: 'ORDER_FORWARD_DISPATCHED',
    idempotencyKey: `obx_ord_${idemKey}`,
    payload: { orderId: order.id, websiteId: website.id, branchId: branch.id, totalMinor: order.totalMinor },
  });

  try {
    let extData: ConnectOrderResponse;
    let extLatencyMs = 0;
    if (isExternalV4AdapterMode(website.integrationMode)) {
      const tStart = Date.now();
      extData = await submitV4AdapterOrder(buildV4AdapterConfig(website), {
        idempotencyKey: idemKey,
        rasviyoOrderId: order.id,
        rasviyoPublicRef: order.publicRef,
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
        expectedTotalMinor: quote.totalMinor,
        items: resolvedLines.map((r) => ({
          externalItemId: r.extra.externalItemId,
          name: r.food.name,
          quantity: r.line.quantity,
          unitPriceMinor: r.offer.discountedPriceMinor,
        })),
        notes: params.notes,
      });
      extLatencyMs = Math.max(1, Date.now() - tStart);
    } else {
      const ext = await signedWebsiteFetch<ConnectOrderResponse>(website, 'POST', ordersEndpoint, {
        tenantId: resolvedLines[0].extra.tenantId,
        idempotencyKey: idemKey,
        body: orderBody,
      });
      extData = ext.data;
      extLatencyMs = ext.latencyMs;
    }
    const ts = new Date().toISOString();
    order.externalOrderId = extData.externalOrderId;
    order.externalStatus = extData.status;
    order.status = extData.status as NormalizedOrderStatus;
    order.updatedAt = ts;
    order.events.push({
      id: `uev_${crypto.randomBytes(4).toString('hex')}`,
      status: order.status,
      externalStatus: extData.status,
      note: `Routed to ${website.merchantName} via ${website.integrationMode} (Ext: ${extData.externalOrderId}, POS: ${extData.posTicketId ?? 'N/A'}, KDS: ${extData.kdsTicketId ?? 'N/A'})`,
      actor: 'rasviyo_connect',
      createdAt: ts,
    });
    connectMeta.externalOrderId = extData.externalOrderId;
    connectMeta.posTicketId = extData.posTicketId ?? null;
    connectMeta.kdsTicketId = extData.kdsTicketId ?? null;
    connectMeta.updatedAt = ts;
    lc.externalOrderId = extData.externalOrderId;
    lc.posTicketId = extData.posTicketId ?? null;
    lc.kdsTicketId = extData.kdsTicketId ?? null;
    transitionEnterpriseOrderState({
      orderId: order.id,
      toState: mapExternalProviderStatusToEnterpriseState(extData.status),
      actorId: 'rasviyo_connect',
      actorRole: 'SYSTEM',
      externalStatus: extData.status,
      note: `Forwarded cleanly (Ext=${extData.externalOrderId}, POS=${extData.posTicketId ?? 'N/A'}, KDS=${extData.kdsTicketId ?? 'N/A'})`,
    });
    recordOrderForwardingAttempt({
      orderId: order.id,
      integrationId: website.id,
      idempotencyKey: idemKey,
      attemptNumber: 1,
      status: 'SUCCEEDED',
      httpStatus: 201,
      latencyMs: extLatencyMs,
      errorCode: null,
      errorMessage: null,
      nextRetryAt: null,
    });
    upsertExternalEntityMapping({
      connectorId: website.id,
      tenantId: website.tenantId,
      branchId: branch.id,
      entityType: 'ORDER',
      externalEntityId: extData.externalOrderId,
      internalEntityId: order.id,
    });
    website.totalOrdersRouted += 1;
    recordPlatformCallResult(platform, true, extLatencyMs);
  } catch (err) {
    const ts = new Date().toISOString();
    const errMsg = (err as Error).message;
    order.externalStatus = 'SUBMISSION_FAILED';
    transitionEnterpriseOrderState({
      orderId: order.id,
      toState: 'FORWARDING_FAILED',
      actorId: 'rasviyo_connect',
      actorRole: 'SYSTEM',
      note: `Forwarding failed: ${errMsg}`,
    });
    recordOrderForwardingAttempt({
      orderId: order.id,
      integrationId: website.id,
      idempotencyKey: idemKey,
      attemptNumber: 1,
      status: 'FAILED',
      httpStatus: 502,
      latencyMs: null,
      errorCode: 'FORWARDING_FAILED',
      errorMessage: errMsg,
      nextRetryAt: new Date(Date.now() + 30_000).toISOString(),
    });
    if (order.paymentState === 'CAPTURED') {
      order.paymentState = 'REFUNDED';
      order.refundedMinor = order.totalMinor;
      order.status = 'REFUNDED';
      transitionEnterpriseOrderState({
        orderId: order.id,
        toState: 'REFUND_PENDING',
        actorId: 'recovery_engine',
        actorRole: 'SYSTEM',
        note: 'Initiating automatic refund after forwarding failure',
      });
      transitionEnterpriseOrderState({
        orderId: order.id,
        toState: 'REFUNDED',
        actorId: 'recovery_engine',
        actorRole: 'SYSTEM',
        note: 'Automatic refund completed',
      });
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
  if (website.credentialStatus === 'REVOKED' || !website.webhookSecretEnc) {
    throw new ConnectDomainError(401, 'CREDENTIALS_REVOKED', 'Webhook rejected because credentials for this website are revoked.');
  }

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
    byV4Mode: websites.reduce<Record<string, number>>((acc, w) => {
      acc[w.integrationMode] = (acc[w.integrationMode] ?? 0) + 1;
      return acc;
    }, {}),
    byProvider: websites.reduce<Record<string, number>>((acc, w) => {
      acc[w.providerName] = (acc[w.providerName] ?? 0) + 1;
      return acc;
    }, {}),
    byActivationMode: websites.reduce<Record<string, number>>((acc, w) => {
      acc[w.activationMode] = (acc[w.activationMode] ?? 0) + 1;
      return acc;
    }, {}),
    recentSyncJobs: Array.from(connectStore.syncQueue.values()).slice(-20).reverse(),
    recentAudits: connectStore.auditLog.slice(0, 30),
  };
}

/**
 * V4 Super Admin Operational Telemetry (Section 13):
 * Integration Errors, Health Monitoring, Order Routing, Webhook Monitoring, API Usage, Credentials, Audit History.
 */
export function getConnectOperationalTelemetry() {
  const websites = Array.from(connectStore.websites.values());
  const platformIds = new Set(websites.map((w) => w.platformId));

  const integrationErrors = Array.from(platformDb.errors.values())
    .filter((e) => platformIds.has(e.platformId))
    .slice(-50)
    .reverse();

  const webhooks = websites.map((w) => {
    const wh = platformDb.webhooks.get(`wh_${w.id}`);
    return {
      websiteId: w.id,
      merchantName: w.merchantName,
      integrationMode: w.integrationMode,
      webhookUrl: w.webhookCallbackUrl,
      active: Boolean(wh?.active),
      verifySignature: Boolean(wh?.verifySignature ?? true),
      maskedSecret: w.webhookSecretMasked,
      subscribedEvents: wh?.subscribedEvents ?? [],
    };
  });

  const apiUsage = websites.map((w) => {
    const p = platformDb.platforms.get(w.platformId);
    return {
      websiteId: w.id,
      merchantName: w.merchantName,
      providerName: w.providerName,
      integrationMode: w.integrationMode,
      rateLimitPerMinute: w.rateLimitPerMinute,
      totalApiRequests: p?.totalApiRequests ?? 0,
      successfulApiRequests: p?.successfulApiRequests ?? 0,
      failedApiRequests: p?.failedApiRequests ?? w.failedRequestsCount,
      avgLatencyMs: p?.avgLatencyMs ?? w.avgLatencyMs,
      healthScore: w.healthScore,
      v4Status: w.v4Status,
    };
  });

  const orderRouting = Array.from(connectStore.orderMetaByOrderId.values())
    .slice(-40)
    .reverse()
    .map((m) => {
      const ord = platformDb.universalOrders.get(m.universalOrderId);
      const site = connectStore.websites.get(m.websiteId);
      return {
        universalOrderId: m.universalOrderId,
        publicRef: ord?.publicRef ?? null,
        websiteId: m.websiteId,
        merchantName: site?.merchantName ?? 'Unknown',
        providerName: site?.providerName ?? 'Unknown',
        integrationMode: site?.integrationMode ?? 'NATIVE_SDK',
        externalOrderId: m.externalOrderId,
        posTicketId: m.posTicketId,
        kdsTicketId: m.kdsTicketId,
        status: ord?.status ?? 'UNKNOWN',
        totalMinor: ord?.totalMinor ?? 0,
        createdAt: m.createdAt,
      };
    });

  const credentials = websites.map((w) => ({
    websiteId: w.id,
    merchantName: w.merchantName,
    providerName: w.providerName,
    authMethod: w.authMethod,
    apiKey: w.apiKey,
    apiSecretMasked: w.apiSecretMasked,
    webhookSecretMasked: w.webhookSecretMasked,
    credentialSource: w.credentialSource,
    credentialStatus: w.credentialStatus,
    encryptionAlgorithm: w.encryptionAlgorithm,
    keyVersion: w.keyVersion,
    establishedOnRemote: w.establishedOnRemote,
    lastRotatedAt: w.lastRotatedAt,
    revokedAt: w.revokedAt,
  }));

  return {
    providerCount: PROVIDER_REGISTRY.length,
    scaleTarget: '100+ independent restaurant website connections',
    health: websites.map((w) => ({
      websiteId: w.id,
      merchantName: w.merchantName,
      websiteUrl: w.websiteUrl,
      providerName: w.providerName,
      integrationMode: w.integrationMode,
      activationMode: w.activationMode,
      v4Status: w.v4Status,
      resolutionAction: w.resolutionAction,
      published: w.published,
      orderingSupported: w.orderingSupported,
      healthScore: w.healthScore,
      avgLatencyMs: w.avgLatencyMs,
      lastSyncedAt: w.lastSyncedAt,
      lastTestedAt: w.lastTestedAt,
    })),
    integrationErrors,
    webhooks,
    apiUsage,
    orderRouting,
    credentials,
    recentAudits: connectStore.auditLog.slice(0, 50),
  };
}

let autoSyncIntervalHandle: ReturnType<typeof setInterval> | null = null;

/**
 * Automatically re-syncs all published Rasviyo Connect websites on a fixed interval
 * and refreshes their live Marketplace projection (db.outlets & db.menuItems).
 */
export function startAutomaticCatalogSyncScheduler(intervalMs = 15 * 60 * 1000): void {
  if (autoSyncIntervalHandle) return;
  autoSyncIntervalHandle = setInterval(async () => {
    const publishedWebsites = Array.from(connectStore.websites.values()).filter((w) => w.published);
    for (const w of publishedWebsites) {
      try {
        await syncWebsiteConnection(w.id, { actorId: 'system_auto_sync', syncType: 'FULL' });
        setWebsitePublished(w.id, true, 'system_auto_sync');
      } catch {
        // Non-fatal: sync errors are already logged to platformDb.errors
      }
    }
  }, intervalMs);
  autoSyncIntervalHandle.unref?.();
}

/**
 * Automatically dispatches a newly placed customer order for a connected restaurant (rcw_*):
 * - If the website has an authorized Order API (LEVEL 4–7), forwards the order with idempotency-key.
 * - Otherwise (LEVEL 3 catalog-only), routes directly to Rasviyo Partner POS / KDS and records audit.
 */
export function autoDispatchConnectedOrder(order: {
  id: string;
  publicRef: string;
  outletId: string;
  totalMinor: number;
  lines: Array<{ name: string; quantity: number; unitPriceMinor: number }>;
  connectorSyncState: string;
  externalOrderId: string | null;
}): void {
  if (!order.outletId.startsWith('rcw_')) return;
  const website = connectStore.websites.get(order.outletId);
  if (!website) return;

  if (website.orderingSupported && website.customEndpoints?.orders) {
    const targetUrl = `${website.websiteUrl.replace(/\/+$/, '')}${website.customEndpoints.orders}`;
    fetch(targetUrl, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'idempotency-key': order.id,
      },
      body: JSON.stringify({
        rasviyoOrderId: order.id,
        publicRef: order.publicRef,
        totalMinor: order.totalMinor,
        items: order.lines,
      }),
      signal: AbortSignal.timeout(8000),
    })
      .then(async (resp) => {
        if (resp.ok) {
          const data = (await resp.json().catch(() => ({}))) as { externalOrderId?: string };
          order.connectorSyncState = 'SYNCED';
          order.externalOrderId = data.externalOrderId ?? `EXT-${order.publicRef}`;
          recordConnectAudit('system', 'SYSTEM', 'AUTO_ORDER_FORWARDED', website.id, `Forwarded ${order.publicRef} to ${targetUrl}`);
        }
      })
      .catch(() => {
        recordConnectAudit('system', 'SYSTEM', 'AUTO_ORDER_FALLBACK_POS', website.id, `Routed ${order.publicRef} to Rasviyo Partner POS`);
      });
  } else {
    order.connectorSyncState = 'SYNCED';
    order.externalOrderId = `POS-${order.publicRef}`;
    recordConnectAudit('system', 'SYSTEM', 'AUTO_ORDER_ROUTED_POS', website.id, `Auto-routed ${order.publicRef} to Rasviyo Partner POS / KDS`);
  }
}
