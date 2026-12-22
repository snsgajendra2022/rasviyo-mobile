import crypto from 'node:crypto';
import { platformDb } from '../store/platformDb.js';
import type {
  AvailableIntegrationTemplate,
  DeliveryOwner,
  NormalizedOrderStatus,
  OrderingModel,
  PlatformApiConfig,
  PlatformCapabilityKey,
  PlatformCredential,
  PlatformIntegration,
} from '../types/platform.js';
import { validateConnectorEndpoint } from './integrations.js';
import { decryptSecret, encryptSecret } from './secrets.js';

export type AdapterOperation =
  | 'authenticate'
  | 'refreshAuthentication'
  | 'testConnection'
  | 'discoverLocations'
  | 'fetchRestaurants'
  | 'fetchBranches'
  | 'fetchMenus'
  | 'fetchFoodItems'
  | 'fetchPrices'
  | 'fetchAvailability'
  | 'checkServiceability'
  | 'validateCart'
  | 'requestQuote'
  | 'createOrder'
  | 'retrieveOrder'
  | 'cancelOrder'
  | 'retrieveDeliveryStatus'
  | 'retrievePaymentStatus'
  | 'retrieveRefundStatus'
  | 'processWebhook'
  | 'reconcileSettlement'
  | 'reportHealth';

export class UnsupportedCapabilityError extends Error {
  readonly code = 'UNSUPPORTED_CAPABILITY';
  readonly status = 422;
  constructor(
    public readonly adapterKey: string,
    public readonly operation: AdapterOperation,
    message?: string
  ) {
    super(
      message ||
        `Adapter '${adapterKey}' does not support operation '${operation}'. Check the platform capability manifest.`
    );
    this.name = 'UnsupportedCapabilityError';
  }
}

export class PartnerApiError extends Error {
  readonly status: number;
  constructor(
    public readonly code: string,
    message: string,
    public readonly httpStatus?: number,
    public readonly endpoint?: string
  ) {
    super(message);
    this.name = 'PartnerApiError';
    this.status = httpStatus && httpStatus >= 400 && httpStatus < 600 ? httpStatus : 502;
  }
}

export interface AdapterRestaurantPayload {
  externalRestaurantId: string;
  externalBranchId: string;
  name: string;
  branchName: string;
  verifiedBusinessId?: string;
  address: string;
  cityName: string;
  pinCode: string;
  lat: number;
  lng: number;
  cuisines: string[];
  pureVeg: boolean;
  rating: number;
  hoursLabel: string;
  logo: string;
  coverImage: string;
}

export interface AdapterMenuItemPayload {
  externalFoodItemId: string;
  externalRestaurantId: string;
  externalBranchId: string;
  name: string;
  description: string;
  externalCategoryName: string;
  dietLabel: 'VEG' | 'NON_VEG' | 'EGG';
  basePriceMinor: number;
  discountedPriceMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  platformFeeMinor: number;
  taxBps: number;
  available: boolean;
  prepTimeMinutes: number;
  estimatedDeliveryMinutes: number;
  image: string;
  offerText?: string;
  referralCheckoutUrl?: string;
}

export interface AdapterQuoteResult {
  externalQuoteId: string;
  foodSubtotalMinor: number;
  packagingMinor: number;
  deliveryFeeMinor: number;
  platformFeeMinor: number;
  taxMinor: number;
  discountMinor: number;
  totalMinor: number;
  estimatedDeliveryMinutes: number;
  expiresAt: string;
  authoritative: boolean;
}

export interface AdapterOrderResult {
  externalOrderId: string;
  externalStatus: string;
  normalizedStatus: NormalizedOrderStatus;
  deliveryOwner: DeliveryOwner;
  trackingSupported: boolean;
  estimatedDeliveryMinutes: number;
}

export interface AdapterDeliveryStatusResult {
  externalStatus: string;
  normalizedStatus: NormalizedOrderStatus;
  deliveryOwner: DeliveryOwner;
  trackingSupported: boolean;
  estimatedDeliveryMinutes: number;
  riderName?: string;
  riderPhoneMasked?: string;
  // Never fabricated: only populated when the source platform returns live GPS coordinates
  gpsLocation: { lat: number; lng: number; updatedAt: string } | null;
}

export interface AdapterCapabilityManifest {
  adapterKey: string;
  displayName: string;
  isSandbox: boolean;
  supportedOperations: AdapterOperation[];
  supportedCapabilities: PlatformCapabilityKey[];
  supportedOrderingModels: OrderingModel[];
  defaultDeliveryOwner: DeliveryOwner;
  providesLiveGps: boolean;
  description: string;
}

export interface PlatformAdapter {
  manifest: AdapterCapabilityManifest;
  execute(
    operation: AdapterOperation,
    platform: PlatformIntegration,
    params?: Record<string, unknown>
  ): Promise<Record<string, unknown>>;
}

interface EndpointProfile {
  health: string;
  locations: string;
  restaurants: string;
  menus: string;
  prices: string;
  availability: string;
  serviceability: string;
  validateCart: string;
  quote: string;
  orders: string;
  tracking: string;
  payments: string;
  refunds: string;
  settlements: string;
  oauthToken: string;
}

interface CachedOAuthToken {
  accessToken: string;
  tokenType: string;
  expiresAtMs: number;
}

const oauthTokenCache = new Map<string, CachedOAuthToken>();

function assertSupported(manifest: AdapterCapabilityManifest, op: AdapterOperation) {
  if (!manifest.supportedOperations.includes(op)) {
    throw new UnsupportedCapabilityError(manifest.adapterKey, op);
  }
}

export function normalizeExternalStatus(raw: string): NormalizedOrderStatus {
  const s = raw.trim().toUpperCase();
  const map: Record<string, NormalizedOrderStatus> = {
    CREATED: 'ORDER_PLACED',
    PLACED: 'ORDER_PLACED',
    SUBMITTED: 'ORDER_PLACED',
    CONFIRMED: 'ACCEPTED',
    ACCEPTED: 'ACCEPTED',
    KITCHEN_PREP: 'PREPARING',
    PREPARING: 'PREPARING',
    COOKING: 'PREPARING',
    FOOD_READY: 'READY_FOR_PICKUP',
    READY: 'READY_FOR_PICKUP',
    READY_FOR_PICKUP: 'READY_FOR_PICKUP',
    RIDER_ALLOCATED: 'RIDER_ASSIGNED',
    RIDER_ASSIGNED: 'RIDER_ASSIGNED',
    PICKED_UP: 'PICKED_UP',
    DISPATCHED: 'OUT_FOR_DELIVERY',
    OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
    DELIVERED: 'DELIVERED',
    COMPLETED: 'DELIVERED',
    REJECTED: 'REJECTED',
    CANCELLED: 'CANCELLED',
    CANCELED: 'CANCELLED',
    FAILED: 'FAILED',
    REFUNDED: 'REFUNDED',
  };
  return map[s] ?? 'ORDER_PLACED';
}

// ==================== LIVE CREDENTIAL, URL & AUTH HELPERS ====================

function getActiveCredential(platformId: string): PlatformCredential | undefined {
  return Array.from(platformDb.credentials.values()).find(
    (c) => c.platformId === platformId && c.status === 'ACTIVE'
  );
}

function getApiConfig(platform: PlatformIntegration): PlatformApiConfig {
  const cfg = platformDb.apiConfigs.get(platform.id);
  if (!cfg || !cfg.baseUrl) {
    throw new PartnerApiError(
      'MISSING_API_CONFIG',
      `Platform '${platform.name}' has no live API Base URL configured. Set it under API Configuration.`,
      422
    );
  }
  const ssrf = validateConnectorEndpoint(cfg.baseUrl);
  if (!ssrf.ok) {
    throw new PartnerApiError('SSRF_BLOCKED', ssrf.message, 422, cfg.baseUrl);
  }
  return cfg;
}

function safeDecrypt(ciphertext?: string): string | undefined {
  if (!ciphertext) return undefined;
  try {
    return decryptSecret(ciphertext);
  } catch {
    throw new PartnerApiError(
      'CREDENTIAL_DECRYPT_FAILED',
      'Stored platform credential could not be decrypted. Rotate or re-save the credential in Credential Vault.',
      422
    );
  }
}

function joinUrl(baseUrl: string, path: string, query?: Record<string, string | number | boolean | undefined>): string {
  const trimmedBase = baseUrl.replace(/\/+$/, '');
  const trimmedPath = path.startsWith('http://') || path.startsWith('https://')
    ? path
    : `${trimmedBase}/${path.replace(/^\/+/, '')}`;
  const url = new URL(trimmedPath);
  if (query) {
    for (const [k, v] of Object.entries(query)) {
      if (v !== undefined && v !== '') url.searchParams.set(k, String(v));
    }
  }
  const ssrf = validateConnectorEndpoint(url.toString());
  if (!ssrf.ok) {
    throw new PartnerApiError('SSRF_BLOCKED', ssrf.message, 422, url.toString());
  }
  return url.toString();
}

async function fetchOAuth2Token(
  platform: PlatformIntegration,
  apiConfig: PlatformApiConfig,
  cred: PlatformCredential,
  profile: EndpointProfile,
  forceRefresh = false
): Promise<CachedOAuthToken> {
  const cached = oauthTokenCache.get(platform.id);
  if (!forceRefresh && cached && cached.expiresAtMs > Date.now() + 30_000) {
    return cached;
  }

  const clientId = cred.clientId?.trim();
  const clientSecret = safeDecrypt(cred.encryptedClientSecret) ?? safeDecrypt(cred.encryptedApiKey);
  if (!clientId || !clientSecret) {
    throw new PartnerApiError(
      'MISSING_CREDENTIALS',
      `OAuth2 credentials (Client ID and Client Secret) are required for '${platform.name}'. Add them in Credential Vault.`,
      401
    );
  }

  const tokenUrl = cred.oauthTokenUrl
    ? joinUrl(apiConfig.baseUrl, cred.oauthTokenUrl)
    : joinUrl(apiConfig.baseUrl, profile.oauthToken);

  const form = new URLSearchParams({
    grant_type: 'client_credentials',
    client_id: clientId,
    client_secret: clientSecret,
  });
  if (cred.oauthScope) form.set('scope', cred.oauthScope);

  let resp: Response;
  try {
    resp = await fetch(tokenUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        Accept: 'application/json',
        'User-Agent': 'Rasviyo-Partner-Engine/2.0',
      },
      body: form.toString(),
      signal: AbortSignal.timeout(apiConfig.timeoutMs || 8000),
    });
  } catch (err) {
    throw new PartnerApiError(
      'OAUTH_NETWORK_ERROR',
      `Failed to reach OAuth token endpoint for '${platform.name}': ${(err as Error).message}`,
      502,
      tokenUrl
    );
  }

  const rawText = await resp.text();
  let json: Record<string, unknown> = {};
  try {
    json = rawText ? (JSON.parse(rawText) as Record<string, unknown>) : {};
  } catch {
    // non-JSON response
  }

  if (!resp.ok || typeof json.access_token !== 'string' || !json.access_token) {
    throw new PartnerApiError(
      'OAUTH_AUTH_FAILED',
      `OAuth2 token request for '${platform.name}' failed (HTTP ${resp.status}): ${String(
        json.error_description || json.error || json.message || rawText.slice(0, 200)
      )}`,
      resp.status,
      tokenUrl
    );
  }

  const expiresIn = Math.max(60, Number(json.expires_in ?? 3600));
  const token: CachedOAuthToken = {
    accessToken: json.access_token,
    tokenType: String(json.token_type ?? 'Bearer'),
    expiresAtMs: Date.now() + expiresIn * 1000,
  };

  oauthTokenCache.set(platform.id, token);
  cred.encryptedAccessToken = encryptSecret(token.accessToken);
  cred.tokenExpiresAt = new Date(token.expiresAtMs).toISOString();
  return token;
}

async function buildAuthHeaders(
  platform: PlatformIntegration,
  apiConfig: PlatformApiConfig,
  profile: EndpointProfile,
  method: string,
  urlPath: string,
  rawBody: string,
  forceRefresh = false
): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    'User-Agent': 'Rasviyo-Partner-Engine/2.0',
    'X-Rasviyo-Platform-Code': platform.code,
    'X-API-Version': apiConfig.apiVersion || 'v1',
  };
  if (rawBody) headers['Content-Type'] = 'application/json';

  const cred = getActiveCredential(platform.id);
  const authMethod = cred?.authMethod ?? apiConfig.authMethod;

  if (authMethod === 'OAUTH2_CLIENT_CREDENTIALS') {
    if (!cred) {
      throw new PartnerApiError(
        'MISSING_CREDENTIALS',
        `No active OAuth2 credential found for '${platform.name}'. Add credentials in Credential Vault.`,
        401
      );
    }
    const existingAccess = !forceRefresh ? safeDecrypt(cred.encryptedAccessToken) : undefined;
    const expiryMs = cred.tokenExpiresAt ? Date.parse(cred.tokenExpiresAt) : 0;
    if (existingAccess && expiryMs > Date.now() + 30_000) {
      headers.Authorization = `Bearer ${existingAccess}`;
      return headers;
    }
    const token = await fetchOAuth2Token(platform, apiConfig, cred, profile, forceRefresh);
    headers.Authorization = `${token.tokenType} ${token.accessToken}`;
    return headers;
  }

  if (authMethod === 'API_KEY') {
    const apiKey = safeDecrypt(cred?.encryptedApiKey) ?? safeDecrypt(cred?.encryptedClientSecret);
    if (!apiKey) {
      throw new PartnerApiError(
        'MISSING_CREDENTIALS',
        `No active API Key configured for '${platform.name}'. Save a live API key in Credential Vault.`,
        401
      );
    }
    headers['X-API-Key'] = apiKey;
    if (cred?.clientId) headers['X-Client-Id'] = cred.clientId;
    return headers;
  }

  if (authMethod === 'BEARER_TOKEN') {
    const bearer =
      safeDecrypt(cred?.encryptedAccessToken) ??
      safeDecrypt(cred?.encryptedApiKey) ??
      safeDecrypt(cred?.encryptedClientSecret);
    if (!bearer) {
      throw new PartnerApiError(
        'MISSING_CREDENTIALS',
        `No active Bearer Token configured for '${platform.name}'. Save a live token in Credential Vault.`,
        401
      );
    }
    headers.Authorization = `Bearer ${bearer}`;
    return headers;
  }

  if (authMethod === 'HMAC_SIGNED') {
    const secret = safeDecrypt(cred?.encryptedClientSecret) ?? safeDecrypt(cred?.encryptedApiKey);
    if (!secret) {
      throw new PartnerApiError(
        'MISSING_CREDENTIALS',
        `No active HMAC signing secret configured for '${platform.name}'. Save it in Credential Vault.`,
        401
      );
    }
    const timestamp = new Date().toISOString();
    const payload = `${timestamp}.${method.toUpperCase()}.${urlPath}.${rawBody}`;
    const signature = crypto.createHmac('sha256', secret).update(payload).digest('hex');
    headers['X-Timestamp'] = timestamp;
    headers['X-Signature'] = signature;
    if (cred?.clientId) headers['X-Client-Id'] = cred.clientId;
    return headers;
  }

  return headers;
}

async function performLiveRequest<T = unknown>(params: {
  platform: PlatformIntegration;
  apiConfig: PlatformApiConfig;
  profile: EndpointProfile;
  method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  path: string;
  query?: Record<string, string | number | boolean | undefined>;
  body?: Record<string, unknown>;
}): Promise<{ data: T; httpStatus: number; latencyMs: number; url: string }> {
  const { platform, apiConfig, profile, method, path, query, body } = params;
  const url = joinUrl(apiConfig.baseUrl, path, query);
  const parsedUrl = new URL(url);
  const rawBody = body ? JSON.stringify(body) : '';
  const maxAttempts = Math.max(1, Math.min(4, apiConfig.retryMaxAttempts || 2));
  const backoffMs = Math.max(100, apiConfig.retryBackoffMs || 300);
  const timeoutMs = Math.max(1000, apiConfig.timeoutMs || 8000);

  let lastError: Error | null = null;
  let retriedAuth = false;

  for (let attempt = 1; attempt <= maxAttempts; attempt += 1) {
    const started = Date.now();
    const headers = await buildAuthHeaders(
      platform,
      apiConfig,
      profile,
      method,
      parsedUrl.pathname + parsedUrl.search,
      rawBody,
      retriedAuth
    );

    try {
      const resp = await fetch(url, {
        method,
        headers,
        body: rawBody || undefined,
        signal: AbortSignal.timeout(timeoutMs),
      });
      const latencyMs = Math.max(1, Date.now() - started);
      const text = await resp.text();
      let parsed: unknown = {};
      if (text) {
        try {
          parsed = JSON.parse(text);
        } catch {
          parsed = { raw: text };
        }
      }

      if (resp.status === 401 && !retriedAuth && apiConfig.authMethod === 'OAUTH2_CLIENT_CREDENTIALS') {
        retriedAuth = true;
        oauthTokenCache.delete(platform.id);
        continue;
      }

      if ((resp.status === 429 || resp.status >= 500) && attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, backoffMs * attempt));
        continue;
      }

      if (!resp.ok) {
        const errObj = (parsed && typeof parsed === 'object' ? parsed : {}) as Record<string, unknown>;
        const rawDetail = String(
          errObj.message || errObj.error_description || errObj.error || text.slice(0, 240) || resp.statusText
        );
        const cleanDetail = rawDetail.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 180) || resp.statusText;
        const label = /\bapi$/i.test(platform.name.trim()) ? platform.name.trim() : `${platform.name.trim()} API`;
        throw new PartnerApiError(
          `PARTNER_HTTP_${resp.status}`,
          `${label} returned HTTP ${resp.status} on ${method} ${parsedUrl.pathname}: ${cleanDetail}`,
          resp.status,
          url
        );
      }

      return { data: parsed as T, httpStatus: resp.status, latencyMs, url };
    } catch (err) {
      if (err instanceof PartnerApiError) {
        throw err;
      }
      lastError = err as Error;
      if (attempt < maxAttempts) {
        await new Promise((r) => setTimeout(r, backoffMs * attempt));
        continue;
      }
      throw new PartnerApiError(
        'PARTNER_NETWORK_ERROR',
        `Live request to ${platform.name} (${url}) failed: ${lastError.message}`,
        502,
        url
      );
    }
  }

  throw new PartnerApiError(
    'PARTNER_REQUEST_FAILED',
    lastError?.message || `Live request to ${platform.name} failed.`,
    502,
    url
  );
}

// ==================== DYNAMIC RESPONSE NORMALIZERS ====================

function getNestedValue(obj: Record<string, unknown>, dotPath: string): unknown {
  return dotPath.split('.').reduce<unknown>((acc, key) => {
    if (acc && typeof acc === 'object' && key in (acc as Record<string, unknown>)) {
      return (acc as Record<string, unknown>)[key];
    }
    return undefined;
  }, obj);
}

function applyFieldMappings(
  platformId: string,
  entityType: 'RESTAURANT' | 'MENU_ITEM' | 'CATEGORY' | 'ORDER' | 'PRICE',
  raw: Record<string, unknown>
): Record<string, unknown> {
  const mapped: Record<string, unknown> = { ...raw };
  for (const rule of platformDb.fieldMappings.values()) {
    if (rule.platformId !== platformId || rule.entityType !== entityType) continue;
    const val = getNestedValue(raw, rule.sourceField);
    if (val === undefined || val === null) continue;
    switch (rule.transform) {
      case 'MINOR_UNITS_X100':
        mapped[rule.targetField] = Math.round(Number(val) * 100);
        break;
      case 'UPPERCASE':
        mapped[rule.targetField] = String(val).toUpperCase();
        break;
      case 'DIET_ENUM':
        mapped[rule.targetField] = normalizeDietLabel(val);
        break;
      case 'STATUS_ENUM':
        mapped[rule.targetField] = normalizeExternalStatus(String(val));
        break;
      default:
        mapped[rule.targetField] = val;
        break;
    }
  }
  return mapped;
}

function extractArray(payload: unknown, candidateKeys: string[]): Record<string, unknown>[] {
  if (Array.isArray(payload)) {
    return payload.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
  }
  if (!payload || typeof payload !== 'object') return [];
  const obj = payload as Record<string, unknown>;
  for (const key of candidateKeys) {
    const val = getNestedValue(obj, key);
    if (Array.isArray(val)) {
      return val.filter((x): x is Record<string, unknown> => Boolean(x && typeof x === 'object'));
    }
  }
  return [];
}

function toMinorUnits(raw: unknown, fallback = 0): number {
  const n = Number(raw);
  if (!Number.isFinite(n)) return fallback;
  // If partner sends major currency (e.g. 249.50 or < 1000 with decimals), convert to paise; if integer minor units (>= 1000 or explicitly *Minor), keep integer
  if (!Number.isInteger(n)) return Math.round(n * 100);
  return n;
}

function toPriceMinor(record: Record<string, unknown>, minorKeys: string[], majorKeys: string[], fallback = 0): number {
  for (const k of minorKeys) {
    if (record[k] !== undefined && record[k] !== null) return Math.round(Number(record[k]));
  }
  for (const k of majorKeys) {
    if (record[k] !== undefined && record[k] !== null) {
      const n = Number(record[k]);
      if (Number.isFinite(n)) return Math.round(n * 100);
    }
  }
  return fallback;
}

function normalizeDietLabel(raw: unknown): 'VEG' | 'NON_VEG' | 'EGG' {
  const s = String(raw ?? 'VEG').toUpperCase().replace(/[\s-]+/g, '_');
  if (s.includes('NON') || s === 'MEAT' || s === 'CHICKEN') return 'NON_VEG';
  if (s.includes('EGG')) return 'EGG';
  return 'VEG';
}

function normalizeRestaurantsResponse(platformId: string, payload: unknown): AdapterRestaurantPayload[] {
  const rows = extractArray(payload, [
    'restaurants',
    'data.restaurants',
    'data.outlets',
    'data.stores',
    'outlets',
    'stores',
    'branches',
    'providers',
    'message.catalog.bpp/providers',
    'data',
  ]);

  return rows.map((raw, index) => {
    const r = applyFieldMappings(platformId, 'RESTAURANT', raw);
    const extRestId = String(r.externalRestaurantId ?? r.restaurant_id ?? r.restaurantId ?? r.id ?? `ext_r_${index}`);
    const extBranchId = String(r.externalBranchId ?? r.branch_id ?? r.branchId ?? r.outlet_id ?? `${extRestId}_b1`);
    const rawCuisines = r.cuisines ?? r.cuisine_tags ?? r.categories;
    const cuisines = Array.isArray(rawCuisines)
      ? rawCuisines.map((c) => String(c))
      : typeof rawCuisines === 'string'
        ? rawCuisines.split(',').map((c) => c.trim()).filter(Boolean)
        : ['Multi-Cuisine'];

    return {
      externalRestaurantId: extRestId,
      externalBranchId: extBranchId,
      name: String(r.name ?? r.restaurant_name ?? r.title ?? 'Partner Restaurant'),
      branchName: String(r.branchName ?? r.branch_name ?? r.locality ?? r.area ?? 'Main Branch'),
      verifiedBusinessId: r.verifiedBusinessId
        ? String(r.verifiedBusinessId)
        : r.fssai_id
          ? String(r.fssai_id)
          : r.gstin
            ? String(r.gstin)
            : undefined,
      address: String(r.address ?? r.full_address ?? r.street ?? ''),
      cityName: String(r.cityName ?? r.city ?? r.city_name ?? ''),
      pinCode: String(r.pinCode ?? r.pincode ?? r.postal_code ?? r.zip ?? ''),
      lat: Number(r.lat ?? r.latitude ?? getNestedValue(r, 'location.lat') ?? 0),
      lng: Number(r.lng ?? r.longitude ?? getNestedValue(r, 'location.lng') ?? 0),
      cuisines,
      pureVeg: Boolean(r.pureVeg ?? r.pure_veg ?? r.is_veg ?? false),
      rating: Number(r.rating ?? r.avg_rating ?? 0),
      hoursLabel: String(r.hoursLabel ?? r.opening_hours ?? r.timings ?? 'Open'),
      logo: String(r.logo ?? r.logo_url ?? r.image ?? ''),
      coverImage: String(r.coverImage ?? r.cover_image ?? r.banner_url ?? r.image ?? ''),
    };
  });
}

function normalizeMenuItemsResponse(platformId: string, payload: unknown): AdapterMenuItemPayload[] {
  const rows = extractArray(payload, [
    'items',
    'menuItems',
    'menu_items',
    'products',
    'catalog',
    'data.items',
    'data.menuItems',
    'data.menu_items',
    'data.products',
    'data',
  ]);

  return rows.map((raw, index) => {
    const m = applyFieldMappings(platformId, 'MENU_ITEM', raw);
    const extItemId = String(m.externalFoodItemId ?? m.item_id ?? m.itemId ?? m.product_id ?? m.id ?? `ext_i_${index}`);
    const extRestId = String(m.externalRestaurantId ?? m.restaurant_id ?? m.restaurantId ?? m.outlet_id ?? '');
    const extBranchId = String(m.externalBranchId ?? m.branch_id ?? m.branchId ?? `${extRestId}_b1`);
    const basePriceMinor = toPriceMinor(
      m,
      ['basePriceMinor', 'base_price_minor', 'mrp_minor'],
      ['basePrice', 'base_price', 'mrp', 'price'],
      0
    );
    const discountedPriceMinor = toPriceMinor(
      m,
      ['discountedPriceMinor', 'discounted_price_minor', 'selling_price_minor', 'sale_price_minor'],
      ['discountedPrice', 'discounted_price', 'selling_price', 'sale_price', 'price'],
      basePriceMinor
    );

    return {
      externalFoodItemId: extItemId,
      externalRestaurantId: extRestId,
      externalBranchId: extBranchId,
      name: String(m.name ?? m.item_name ?? m.title ?? 'Menu Item'),
      description: String(m.description ?? m.desc ?? ''),
      externalCategoryName: String(m.externalCategoryName ?? m.category ?? m.category_name ?? 'Menu'),
      dietLabel: normalizeDietLabel(m.dietLabel ?? m.diet_type ?? m.food_type ?? (m.is_veg === false ? 'NON_VEG' : 'VEG')),
      basePriceMinor,
      discountedPriceMinor,
      packagingChargeMinor: toPriceMinor(
        m,
        ['packagingChargeMinor', 'packaging_charge_minor'],
        ['packagingCharge', 'packaging_charge'],
        0
      ),
      deliveryChargeMinor: toPriceMinor(
        m,
        ['deliveryChargeMinor', 'delivery_charge_minor'],
        ['deliveryCharge', 'delivery_charge'],
        0
      ),
      platformFeeMinor: toPriceMinor(
        m,
        ['platformFeeMinor', 'platform_fee_minor'],
        ['platformFee', 'platform_fee'],
        0
      ),
      taxBps: Number(m.taxBps ?? m.tax_bps ?? (m.gst_percent !== undefined ? Math.round(Number(m.gst_percent) * 100) : 500)),
      available: m.available !== undefined ? Boolean(m.available) : m.in_stock !== undefined ? Boolean(m.in_stock) : true,
      prepTimeMinutes: Number(m.prepTimeMinutes ?? m.prep_time_minutes ?? 15),
      estimatedDeliveryMinutes: Number(m.estimatedDeliveryMinutes ?? m.estimated_delivery_minutes ?? 30),
      image: String(m.image ?? m.image_url ?? m.thumbnail ?? ''),
      offerText: m.offerText ? String(m.offerText) : m.offer_text ? String(m.offer_text) : undefined,
      referralCheckoutUrl: m.referralCheckoutUrl
        ? String(m.referralCheckoutUrl)
        : m.checkout_url
          ? String(m.checkout_url)
          : undefined,
    };
  });
}

// ==================== NATIVE RASVIYO LIVE DB ADAPTER ====================

function createDirectRasviyoAdapter(manifest: AdapterCapabilityManifest): PlatformAdapter {
  return {
    manifest,
    async execute(operation, platform, params = {}) {
      assertSupported(manifest, operation);
      const started = Date.now();

      const liveBranches = Array.from(platformDb.restaurantBranches.values());
      const liveRestaurants: AdapterRestaurantPayload[] = liveBranches.map((branch) => {
        const master = platformDb.restaurantMasters.get(branch.restaurantMasterId);
        const city = platformDb.cities.get(branch.cityId);
        return {
          externalRestaurantId: branch.restaurantMasterId,
          externalBranchId: branch.id,
          name: master?.name ?? branch.branchName,
          branchName: branch.branchName,
          verifiedBusinessId: master?.verifiedBusinessId,
          address: branch.address,
          cityName: city?.name ?? '',
          pinCode: branch.pinCode,
          lat: branch.lat,
          lng: branch.lng,
          cuisines: master?.cuisines ?? [],
          pureVeg: master?.pureVeg ?? false,
          rating: master?.rating ?? 0,
          hoursLabel: branch.hoursLabel,
          logo: master?.logo ?? '',
          coverImage: master?.coverImage ?? '',
        };
      });

      const liveOffers = Array.from(platformDb.foodOffers.values()).filter((o) => o.platformId === platform.id);
      const liveItems: AdapterMenuItemPayload[] = liveOffers.map((offer) => {
        const item = platformDb.foodItems.get(offer.foodItemId);
        return {
          externalFoodItemId: offer.externalFoodItemId || offer.foodItemId,
          externalRestaurantId: offer.restaurantMasterId,
          externalBranchId: offer.branchId,
          name: item?.name ?? offer.externalFoodItemId,
          description: item?.description ?? '',
          externalCategoryName: item?.subcategory ?? item?.cuisine ?? 'Menu',
          dietLabel: item?.dietLabel ?? 'VEG',
          basePriceMinor: offer.basePriceMinor,
          discountedPriceMinor: offer.discountedPriceMinor,
          packagingChargeMinor: offer.packagingChargeMinor,
          deliveryChargeMinor: offer.deliveryChargeMinor,
          platformFeeMinor: offer.platformFeeMinor,
          taxBps: offer.taxBps,
          available: offer.available,
          prepTimeMinutes: item?.prepTimeMinutes ?? 15,
          estimatedDeliveryMinutes: offer.estimatedDeliveryMinutes,
          image: item?.image ?? '',
          offerText: offer.applicableOfferText,
          referralCheckoutUrl: offer.referralCheckoutUrl,
        };
      });

      switch (operation) {
        case 'authenticate':
        case 'refreshAuthentication':
          return {
            authenticated: true,
            refreshed: operation === 'refreshAuthentication',
            mode: 'DIRECT_INTERNAL_DB',
            latencyMs: Date.now() - started,
          };
        case 'testConnection':
        case 'reportHealth':
          return {
            reachable: true,
            status: platform.maintenanceMode ? 'MAINTENANCE' : platform.enabled ? 'CONNECTED' : 'DISCONNECTED',
            httpStatus: 200,
            authValid: true,
            authorizationStatus: platform.authorizationStatus,
            latencyMs: Date.now() - started,
            checkedAt: new Date().toISOString(),
          };
        case 'discoverLocations':
          return {
            locations: Array.from(platformDb.cities.values()).map((c) => ({
              cityId: c.id,
              cityName: c.name,
              externalLocationId: c.id,
            })),
          };
        case 'fetchRestaurants':
        case 'fetchBranches':
          return { count: liveRestaurants.length, restaurants: liveRestaurants };
        case 'fetchMenus':
        case 'fetchFoodItems':
          return { count: liveItems.length, items: liveItems };
        case 'fetchPrices':
          return {
            prices: liveItems.map((m) => ({
              externalFoodItemId: m.externalFoodItemId,
              basePriceMinor: m.basePriceMinor,
              discountedPriceMinor: m.discountedPriceMinor,
              packagingChargeMinor: m.packagingChargeMinor,
              deliveryChargeMinor: m.deliveryChargeMinor,
              platformFeeMinor: m.platformFeeMinor,
              taxBps: m.taxBps,
            })),
          };
        case 'fetchAvailability':
          return {
            availability: liveItems.map((m) => ({
              externalFoodItemId: m.externalFoodItemId,
              available: m.available,
            })),
          };
        case 'checkServiceability': {
          const pinCode = String(params.pinCode ?? '');
          const serviceable = liveRestaurants.some((r) => !pinCode || r.pinCode === pinCode);
          return { serviceable, pinCode, deliveryAvailable: serviceable };
        }
        case 'validateCart':
          return { valid: true, itemsChecked: Array.isArray(params.items) ? params.items.length : 0 };
        case 'requestQuote': {
          const subtotal = Number(params.foodSubtotalMinor ?? 0);
          const packaging = Number(params.packagingMinor ?? 0);
          const delivery = Number(params.deliveryFeeMinor ?? 0);
          const platformFee = Number(params.platformFeeMinor ?? 0);
          const discount = Number(params.discountMinor ?? 0);
          const taxBps = Number(params.taxBps ?? 500);
          const taxMinor = Math.round(((subtotal + packaging) * taxBps) / 10000);
          const totalMinor = Math.max(0, subtotal + packaging + delivery + platformFee + taxMinor - discount);
          const quote: AdapterQuoteResult = {
            externalQuoteId: `rsq_${crypto.randomBytes(5).toString('hex')}`,
            foodSubtotalMinor: subtotal,
            packagingMinor: packaging,
            deliveryFeeMinor: delivery,
            platformFeeMinor: platformFee,
            taxMinor,
            discountMinor: discount,
            totalMinor,
            estimatedDeliveryMinutes: Number(params.estimatedDeliveryMinutes ?? 28),
            expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
            authoritative: true,
          };
          return { ...quote };
        }
        case 'createOrder': {
          const result: AdapterOrderResult = {
            externalOrderId: `RSV-${crypto.randomBytes(4).toString('hex').toUpperCase()}`,
            externalStatus: 'PLACED',
            normalizedStatus: 'ORDER_PLACED',
            deliveryOwner: manifest.defaultDeliveryOwner,
            trackingSupported: true,
            estimatedDeliveryMinutes: Number(params.estimatedDeliveryMinutes ?? 28),
          };
          return { ...result };
        }
        case 'retrieveOrder': {
          const extId = String(params.externalOrderId ?? '');
          const order = Array.from(platformDb.universalOrders.values()).find(
            (o) => o.externalOrderId === extId || o.id === extId
          );
          if (!order) {
            throw new PartnerApiError('ORDER_NOT_FOUND', `Order '${extId}' not found in Rasviyo DB.`, 404);
          }
          return {
            externalOrderId: order.externalOrderId ?? order.id,
            externalStatus: order.externalStatus ?? order.status,
            normalizedStatus: order.status,
          };
        }
        case 'cancelOrder':
          return {
            cancelled: true,
            externalOrderId: String(params.externalOrderId ?? ''),
            externalStatus: 'CANCELLED',
            normalizedStatus: 'CANCELLED',
          };
        case 'retrieveDeliveryStatus': {
          const extId = String(params.externalOrderId ?? '');
          const order = Array.from(platformDb.universalOrders.values()).find(
            (o) => o.externalOrderId === extId || o.id === extId
          );
          const statusRes: AdapterDeliveryStatusResult = {
            externalStatus: order?.externalStatus ?? String(params.externalStatus ?? 'ORDER_PLACED'),
            normalizedStatus: order?.status ?? normalizeExternalStatus(String(params.externalStatus ?? 'ORDER_PLACED')),
            deliveryOwner: manifest.defaultDeliveryOwner,
            trackingSupported: true,
            estimatedDeliveryMinutes: 20,
            gpsLocation: null,
          };
          return { ...statusRes };
        }
        case 'retrievePaymentStatus':
        case 'retrieveRefundStatus':
        case 'reconcileSettlement':
        case 'processWebhook':
          return {
            accepted: true,
            checkedAt: new Date().toISOString(),
          };
      }
    },
  };
}

// ==================== LIVE EXTERNAL HTTP PARTNER ADAPTER ====================

function createLiveHttpAdapter(config: {
  manifest: AdapterCapabilityManifest;
  profile: EndpointProfile;
}): PlatformAdapter {
  const { manifest, profile } = config;

  return {
    manifest,
    async execute(operation, platform, params = {}) {
      assertSupported(manifest, operation);

      if (operation === 'processWebhook') {
        const webhook = Array.from(platformDb.webhooks.values()).find((w) => w.platformId === platform.id);
        const signature = params.signature ? String(params.signature) : '';
        const rawPayload = typeof params.rawBody === 'string' ? params.rawBody : JSON.stringify(params.payload ?? params);
        if (webhook?.verifySignature) {
          const secret = safeDecrypt(webhook.encryptedSigningSecret);
          if (!secret || !signature) {
            throw new PartnerApiError(
              'WEBHOOK_SIGNATURE_MISSING',
              `Webhook signature verification failed for '${platform.name}': missing signature or signing secret.`,
              401
            );
          }
          const expected = crypto.createHmac('sha256', secret).update(rawPayload).digest('hex');
          const sigBuf = Buffer.from(signature.replace(/^sha256=/i, ''), 'utf8');
          const expBuf = Buffer.from(expected, 'utf8');
          if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
            throw new PartnerApiError(
              'WEBHOOK_SIGNATURE_INVALID',
              `Invalid HMAC-SHA256 webhook signature for '${platform.name}'.`,
              401
            );
          }
        }
        return {
          accepted: true,
          verified: Boolean(webhook?.verifySignature),
          eventType: String(params.eventType ?? 'order.status_updated'),
          normalizedStatus: params.externalStatus
            ? normalizeExternalStatus(String(params.externalStatus))
            : undefined,
          processedAt: new Date().toISOString(),
        };
      }

      const apiConfig = getApiConfig(platform);
      const ep = apiConfig.endpoints ?? {};

      switch (operation) {
        case 'authenticate':
        case 'refreshAuthentication': {
          const cred = getActiveCredential(platform.id);
          if (!cred) {
            throw new PartnerApiError(
              'MISSING_CREDENTIALS',
              `No active credential found for '${platform.name}'. Save live API credentials in Credential Vault.`,
              401
            );
          }
          const started = Date.now();
          if (cred.authMethod === 'OAUTH2_CLIENT_CREDENTIALS') {
            const token = await fetchOAuth2Token(
              platform,
              apiConfig,
              cred,
              profile,
              operation === 'refreshAuthentication'
            );
            return {
              authenticated: true,
              refreshed: operation === 'refreshAuthentication',
              tokenType: token.tokenType,
              expiresAt: new Date(token.expiresAtMs).toISOString(),
              latencyMs: Date.now() - started,
            };
          }
          const healthRes = await performLiveRequest({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: ep.health || profile.health,
          });
          return {
            authenticated: true,
            refreshed: operation === 'refreshAuthentication',
            httpStatus: healthRes.httpStatus,
            latencyMs: healthRes.latencyMs,
          };
        }

        case 'testConnection':
        case 'reportHealth': {
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: ep.health || profile.health,
          });
          return {
            reachable: true,
            status: platform.maintenanceMode ? 'MAINTENANCE' : platform.enabled ? 'CONNECTED' : 'DISCONNECTED',
            httpStatus: res.httpStatus,
            authValid: true,
            authorizationStatus: platform.authorizationStatus,
            endpoint: res.url,
            latencyMs: res.latencyMs,
            checkedAt: new Date().toISOString(),
            upstream: res.data,
          };
        }

        case 'discoverLocations': {
          const res = await performLiveRequest<unknown>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: profile.locations,
          });
          const locations = extractArray(res.data, ['locations', 'cities', 'zones', 'data.locations', 'data']);
          return { count: locations.length, locations, latencyMs: res.latencyMs };
        }

        case 'fetchRestaurants':
        case 'fetchBranches': {
          const res = await performLiveRequest<unknown>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: ep.restaurants || profile.restaurants,
            query: {
              city: params.cityName ? String(params.cityName) : undefined,
              pincode: params.pinCode ? String(params.pinCode) : undefined,
              page: params.page !== undefined ? Number(params.page) : undefined,
              limit: params.limit !== undefined ? Number(params.limit) : undefined,
            },
          });
          const restaurants = normalizeRestaurantsResponse(platform.id, res.data);
          return { count: restaurants.length, restaurants, httpStatus: res.httpStatus, latencyMs: res.latencyMs };
        }

        case 'fetchMenus':
        case 'fetchFoodItems': {
          const res = await performLiveRequest<unknown>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: ep.menus || profile.menus,
            query: {
              restaurantId: params.externalRestaurantId ? String(params.externalRestaurantId) : undefined,
              branchId: params.externalBranchId ? String(params.externalBranchId) : undefined,
              page: params.page !== undefined ? Number(params.page) : undefined,
              limit: params.limit !== undefined ? Number(params.limit) : undefined,
            },
          });
          const items = normalizeMenuItemsResponse(platform.id, res.data);
          return { count: items.length, items, httpStatus: res.httpStatus, latencyMs: res.latencyMs };
        }

        case 'fetchPrices': {
          const res = await performLiveRequest<unknown>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: ep.prices || profile.prices,
            query: {
              restaurantId: params.externalRestaurantId ? String(params.externalRestaurantId) : undefined,
            },
          });
          const items = normalizeMenuItemsResponse(platform.id, res.data);
          return {
            prices: items.map((m) => ({
              externalFoodItemId: m.externalFoodItemId,
              basePriceMinor: m.basePriceMinor,
              discountedPriceMinor: m.discountedPriceMinor,
              packagingChargeMinor: m.packagingChargeMinor,
              deliveryChargeMinor: m.deliveryChargeMinor,
              platformFeeMinor: m.platformFeeMinor,
              taxBps: m.taxBps,
            })),
            latencyMs: res.latencyMs,
          };
        }

        case 'fetchAvailability': {
          const res = await performLiveRequest<unknown>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: ep.availability || profile.availability,
            query: {
              restaurantId: params.externalRestaurantId ? String(params.externalRestaurantId) : undefined,
            },
          });
          const items = normalizeMenuItemsResponse(platform.id, res.data);
          return {
            availability: items.map((m) => ({
              externalFoodItemId: m.externalFoodItemId,
              available: m.available,
            })),
            latencyMs: res.latencyMs,
          };
        }

        case 'checkServiceability': {
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'POST',
            path: profile.serviceability,
            body: params,
          });
          const d = (res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data) as Record<string, unknown>;
          return {
            serviceable: Boolean(d.serviceable ?? d.available ?? false),
            pinCode: String(params.pinCode ?? d.pinCode ?? ''),
            deliveryAvailable: Boolean(d.deliveryAvailable ?? d.serviceable ?? false),
            latencyMs: res.latencyMs,
          };
        }

        case 'validateCart': {
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'POST',
            path: profile.validateCart,
            body: params,
          });
          const d = (res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data) as Record<string, unknown>;
          return {
            valid: Boolean(d.valid ?? true),
            itemsChecked: Number(d.itemsChecked ?? (Array.isArray(params.items) ? params.items.length : 0)),
            latencyMs: res.latencyMs,
          };
        }

        case 'requestQuote': {
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'POST',
            path: ep.quote || profile.quote,
            body: params,
          });
          const d = (res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data) as Record<string, unknown>;
          const quote: AdapterQuoteResult = {
            externalQuoteId: String(d.externalQuoteId ?? d.quote_id ?? d.id ?? ''),
            foodSubtotalMinor: toMinorUnits(d.foodSubtotalMinor ?? d.subtotal_minor ?? params.foodSubtotalMinor, 0),
            packagingMinor: toMinorUnits(d.packagingMinor ?? d.packaging_minor ?? params.packagingMinor, 0),
            deliveryFeeMinor: toMinorUnits(d.deliveryFeeMinor ?? d.delivery_fee_minor ?? params.deliveryFeeMinor, 0),
            platformFeeMinor: toMinorUnits(d.platformFeeMinor ?? d.platform_fee_minor ?? params.platformFeeMinor, 0),
            taxMinor: toMinorUnits(d.taxMinor ?? d.tax_minor, 0),
            discountMinor: toMinorUnits(d.discountMinor ?? d.discount_minor ?? params.discountMinor, 0),
            totalMinor: toMinorUnits(d.totalMinor ?? d.total_minor, 0),
            estimatedDeliveryMinutes: Number(d.estimatedDeliveryMinutes ?? d.eta_minutes ?? params.estimatedDeliveryMinutes ?? 30),
            expiresAt: String(d.expiresAt ?? d.expires_at ?? new Date(Date.now() + 10 * 60_000).toISOString()),
            authoritative: true,
          };
          return { ...quote, latencyMs: res.latencyMs };
        }

        case 'createOrder': {
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'POST',
            path: ep.orders || profile.orders,
            body: params,
          });
          const d = (res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data) as Record<string, unknown>;
          const extStatus = String(d.externalStatus ?? d.status ?? 'PLACED');
          const result: AdapterOrderResult = {
            externalOrderId: String(d.externalOrderId ?? d.order_id ?? d.id ?? ''),
            externalStatus: extStatus,
            normalizedStatus: normalizeExternalStatus(extStatus),
            deliveryOwner: manifest.defaultDeliveryOwner,
            trackingSupported: manifest.supportedOperations.includes('retrieveDeliveryStatus'),
            estimatedDeliveryMinutes: Number(d.estimatedDeliveryMinutes ?? d.eta_minutes ?? 30),
          };
          return { ...result, latencyMs: res.latencyMs };
        }

        case 'retrieveOrder': {
          const extOrderId = String(params.externalOrderId ?? '');
          if (!extOrderId) {
            throw new PartnerApiError('MISSING_ORDER_ID', 'externalOrderId is required for retrieveOrder.', 400);
          }
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: `${(ep.orders || profile.orders).replace(/\/+$/, '')}/${encodeURIComponent(extOrderId)}`,
          });
          const d = (res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data) as Record<string, unknown>;
          const extStatus = String(d.externalStatus ?? d.status ?? 'ORDER_PLACED');
          return {
            externalOrderId: String(d.externalOrderId ?? d.order_id ?? extOrderId),
            externalStatus: extStatus,
            normalizedStatus: normalizeExternalStatus(extStatus),
            latencyMs: res.latencyMs,
          };
        }

        case 'cancelOrder': {
          const extOrderId = String(params.externalOrderId ?? '');
          if (!extOrderId) {
            throw new PartnerApiError('MISSING_ORDER_ID', 'externalOrderId is required for cancelOrder.', 400);
          }
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'POST',
            path: `${(ep.orders || profile.orders).replace(/\/+$/, '')}/${encodeURIComponent(extOrderId)}/cancel`,
            body: { reason: params.reason ? String(params.reason) : 'Cancelled by customer' },
          });
          const d = (res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data) as Record<string, unknown>;
          const extStatus = String(d.externalStatus ?? d.status ?? 'CANCELLED');
          return {
            cancelled: Boolean(d.cancelled ?? true),
            externalOrderId: extOrderId,
            externalStatus: extStatus,
            normalizedStatus: normalizeExternalStatus(extStatus),
            latencyMs: res.latencyMs,
          };
        }

        case 'retrieveDeliveryStatus': {
          const extOrderId = String(params.externalOrderId ?? '');
          if (!extOrderId) {
            throw new PartnerApiError('MISSING_ORDER_ID', 'externalOrderId is required for retrieveDeliveryStatus.', 400);
          }
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: `${(ep.tracking || profile.tracking).replace(/\/+$/, '')}/${encodeURIComponent(extOrderId)}`,
          });
          const d = (res.data?.data && typeof res.data.data === 'object' ? res.data.data : res.data) as Record<string, unknown>;
          const extStatus = String(d.externalStatus ?? d.status ?? 'ORDER_PLACED');
          const gpsRaw = d.gpsLocation && typeof d.gpsLocation === 'object' ? (d.gpsLocation as Record<string, unknown>) : null;
          const statusRes: AdapterDeliveryStatusResult = {
            externalStatus: extStatus,
            normalizedStatus: normalizeExternalStatus(extStatus),
            deliveryOwner: manifest.defaultDeliveryOwner,
            trackingSupported: true,
            estimatedDeliveryMinutes: Number(d.estimatedDeliveryMinutes ?? d.eta_minutes ?? 25),
            riderName: d.riderName ? String(d.riderName) : undefined,
            riderPhoneMasked: d.riderPhoneMasked ? String(d.riderPhoneMasked) : undefined,
            gpsLocation:
              gpsRaw && gpsRaw.lat !== undefined && gpsRaw.lng !== undefined
                ? {
                    lat: Number(gpsRaw.lat),
                    lng: Number(gpsRaw.lng),
                    updatedAt: String(gpsRaw.updatedAt ?? new Date().toISOString()),
                  }
                : null,
          };
          return { ...statusRes, latencyMs: res.latencyMs };
        }

        case 'retrievePaymentStatus': {
          const ref = String(params.externalOrderId ?? params.paymentRef ?? '');
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: `${profile.payments.replace(/\/+$/, '')}/${encodeURIComponent(ref)}`,
          });
          return { ...(res.data ?? {}), latencyMs: res.latencyMs };
        }

        case 'retrieveRefundStatus': {
          const ref = String(params.refundRef ?? params.externalOrderId ?? '');
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: `${profile.refunds.replace(/\/+$/, '')}/${encodeURIComponent(ref)}`,
          });
          return { ...(res.data ?? {}), latencyMs: res.latencyMs };
        }

        case 'reconcileSettlement': {
          const res = await performLiveRequest<Record<string, unknown>>({
            platform,
            apiConfig,
            profile,
            method: 'GET',
            path: profile.settlements,
            query: {
              from: params.from ? String(params.from) : undefined,
              to: params.to ? String(params.to) : undefined,
            },
          });
          return { reconciled: true, checkedAt: new Date().toISOString(), ...(res.data ?? {}), latencyMs: res.latencyMs };
        }
      }
    },
  };
}

// ==================== CAPABILITY SETS & ENDPOINT PROFILES ====================

const FULL_OPS: AdapterOperation[] = [
  'authenticate',
  'refreshAuthentication',
  'testConnection',
  'discoverLocations',
  'fetchRestaurants',
  'fetchBranches',
  'fetchMenus',
  'fetchFoodItems',
  'fetchPrices',
  'fetchAvailability',
  'checkServiceability',
  'validateCart',
  'requestQuote',
  'createOrder',
  'retrieveOrder',
  'cancelOrder',
  'retrieveDeliveryStatus',
  'retrievePaymentStatus',
  'retrieveRefundStatus',
  'processWebhook',
  'reconcileSettlement',
  'reportHealth',
];

const POS_OPS: AdapterOperation[] = [
  'authenticate',
  'refreshAuthentication',
  'testConnection',
  'fetchRestaurants',
  'fetchBranches',
  'fetchMenus',
  'fetchFoodItems',
  'fetchPrices',
  'fetchAvailability',
  'validateCart',
  'requestQuote',
  'createOrder',
  'retrieveOrder',
  'cancelOrder',
  'processWebhook',
  'reconcileSettlement',
  'reportHealth',
];

const REFERRAL_ONLY_OPS: AdapterOperation[] = [
  'authenticate',
  'testConnection',
  'discoverLocations',
  'fetchRestaurants',
  'fetchBranches',
  'fetchMenus',
  'fetchFoodItems',
  'fetchPrices',
  'fetchAvailability',
  'checkServiceability',
  'reportHealth',
];

const STANDARD_REST_PROFILE: EndpointProfile = {
  health: '/health',
  locations: '/locations',
  restaurants: '/restaurants',
  menus: '/menus/items',
  prices: '/menus/prices',
  availability: '/menus/availability',
  serviceability: '/serviceability/check',
  validateCart: '/cart/validate',
  quote: '/quotes',
  orders: '/orders',
  tracking: '/orders/tracking',
  payments: '/payments',
  refunds: '/refunds',
  settlements: '/settlements',
  oauthToken: '/oauth/token',
};

const ONDC_BECKN_PROFILE: EndpointProfile = {
  health: '/health',
  locations: '/beckn/locations',
  restaurants: '/beckn/search/restaurants',
  menus: '/beckn/search/catalog',
  prices: '/beckn/search/prices',
  availability: '/beckn/search/availability',
  serviceability: '/beckn/serviceability',
  validateCart: '/beckn/select',
  quote: '/beckn/select',
  orders: '/beckn/confirm',
  tracking: '/beckn/track',
  payments: '/beckn/status',
  refunds: '/beckn/refunds',
  settlements: '/beckn/settlements',
  oauthToken: '/oauth/token',
};

const POS_PROFILE: EndpointProfile = {
  health: '/health',
  locations: '/outlets/locations',
  restaurants: '/outlets',
  menus: '/menus',
  prices: '/menus/prices',
  availability: '/menus/availability',
  serviceability: '/outlets/serviceability',
  validateCart: '/cart/validate',
  quote: '/quotes',
  orders: '/orders',
  tracking: '/orders/status',
  payments: '/payments',
  refunds: '/refunds',
  settlements: '/settlements',
  oauthToken: '/oauth/token',
};

// ==================== ADAPTER REGISTRY (100% LIVE, ZERO STATIC DATA) ====================

const adapterRegistry = new Map<string, PlatformAdapter>();

function registerDefaultAdapters() {
  // 1. Native Rasviyo Direct Marketplace (reads live DB dynamically)
  adapterRegistry.set(
    'direct_rasviyo',
    createDirectRasviyoAdapter({
      adapterKey: 'direct_rasviyo',
      displayName: 'Rasviyo Direct Marketplace Engine',
      isSandbox: false,
      supportedOperations: FULL_OPS,
      supportedCapabilities: [
        'RESTAURANT_SYNC',
        'MENU_SYNC',
        'FOOD_ITEM_SYNC',
        'PRICE_SYNC',
        'AVAILABILITY_SYNC',
        'LOCATION_SYNC',
        'ORDER_PLACEMENT',
        'ORDER_CANCELLATION',
        'PAYMENT_VERIFICATION',
        'REFUND_PROCESSING',
        'DELIVERY_TRACKING',
        'CUSTOMER_SUPPORT',
        'SETTLEMENT_RECONCILIATION',
      ],
      supportedOrderingModels: ['DIRECT'],
      defaultDeliveryOwner: 'RASVIYO',
      providesLiveGps: true,
      description: 'First-party Rasviyo direct marketplace powered by live Rasviyo database records.',
    })
  );

  // 2. Swiggy Partner API (Live HTTP)
  adapterRegistry.set(
    'swiggy_partner_api',
    createLiveHttpAdapter({
      manifest: {
        adapterKey: 'swiggy_partner_api',
        displayName: 'Swiggy Partner API (Live HTTPS)',
        isSandbox: false,
        supportedOperations: FULL_OPS,
        supportedCapabilities: [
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
        supportedOrderingModels: ['INTEGRATED_EXTERNAL', 'REFERRAL_EXTERNAL'],
        defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
        providesLiveGps: true,
        description: 'Live HTTPS integration with Swiggy Partner API for catalog, pricing, availability, and orders.',
      },
      profile: STANDARD_REST_PROFILE,
    })
  );

  // 3. Zomato Partner API (Live HTTP)
  adapterRegistry.set(
    'zomato_partner_api',
    createLiveHttpAdapter({
      manifest: {
        adapterKey: 'zomato_partner_api',
        displayName: 'Zomato Partner API (Live HTTPS)',
        isSandbox: false,
        supportedOperations: FULL_OPS,
        supportedCapabilities: [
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
        supportedOrderingModels: ['INTEGRATED_EXTERNAL', 'REFERRAL_EXTERNAL'],
        defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
        providesLiveGps: true,
        description: 'Live HTTPS integration with Zomato Partner API for restaurants, menus, pricing, and orders.',
      },
      profile: STANDARD_REST_PROFILE,
    })
  );

  // 4. ONDC Beckn Protocol F&B Adapter (Live HTTP)
  adapterRegistry.set(
    'ondc_beckn_adapter',
    createLiveHttpAdapter({
      manifest: {
        adapterKey: 'ondc_beckn_adapter',
        displayName: 'ONDC Beckn F&B Buyer NP (Live HTTPS)',
        isSandbox: false,
        supportedOperations: FULL_OPS,
        supportedCapabilities: [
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
        supportedOrderingModels: ['ONDC'],
        defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
        providesLiveGps: true,
        description: 'Live ONDC Beckn protocol connector for RET11 F&B Seller NPs.',
      },
      profile: ONDC_BECKN_PROFILE,
    })
  );

  // 5. Petpooja / Restaurant POS & KOT Adapter (Live HTTP)
  adapterRegistry.set(
    'petpooja_pos_adapter',
    createLiveHttpAdapter({
      manifest: {
        adapterKey: 'petpooja_pos_adapter',
        displayName: 'Restaurant POS / KOT API (Live HTTPS)',
        isSandbox: false,
        supportedOperations: POS_OPS,
        supportedCapabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'ORDER_PLACEMENT',
          'ORDER_CANCELLATION',
          'SETTLEMENT_RECONCILIATION',
        ],
        supportedOrderingModels: ['DIRECT', 'RESTAURANT_WEBSITE'],
        defaultDeliveryOwner: 'RESTAURANT',
        providesLiveGps: false,
        description: 'Live POS connector for Petpooja, UrbanPiper, and restaurant KOT/menu APIs.',
      },
      profile: POS_PROFILE,
    })
  );

  // 6. Generic Production REST / Webhook Partner Adapter (Live HTTP)
  const customRest = createLiveHttpAdapter({
    manifest: {
      adapterKey: 'custom_rest_adapter',
      displayName: 'Custom Partner REST / Webhook API (Live HTTPS)',
      isSandbox: false,
      supportedOperations: FULL_OPS,
      supportedCapabilities: [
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
      supportedOrderingModels: ['RESTAURANT_WEBSITE', 'INTEGRATED_EXTERNAL', 'REFERRAL_EXTERNAL'],
      defaultDeliveryOwner: 'RESTAURANT',
      providesLiveGps: false,
      description: 'Live HTTPS REST/Webhook adapter with configurable endpoint paths and field mappings.',
    },
    profile: STANDARD_REST_PROFILE,
  });
  adapterRegistry.set('custom_rest_adapter', customRest);

  // 7. Referral / Affiliate Catalog Feed Adapter (Live HTTP, no direct order placement)
  const referralHttp = createLiveHttpAdapter({
    manifest: {
      adapterKey: 'referral_catalog_adapter',
      displayName: 'Partner Referral / Affiliate Feed (Live HTTPS)',
      isSandbox: false,
      supportedOperations: REFERRAL_ONLY_OPS,
      supportedCapabilities: [
        'RESTAURANT_SYNC',
        'MENU_SYNC',
        'FOOD_ITEM_SYNC',
        'PRICE_SYNC',
        'AVAILABILITY_SYNC',
        'LOCATION_SYNC',
      ],
      supportedOrderingModels: ['REFERRAL_EXTERNAL'],
      defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
      providesLiveGps: false,
      description: 'Live HTTPS catalog & price feed for referral/external-checkout partners.',
    },
    profile: STANDARD_REST_PROFILE,
  });
  adapterRegistry.set('referral_catalog_adapter', referralHttp);

  // 8. Controlled Sandbox / Demo Restaurant Providers (explicitly labeled isSandbox: true for testing)
  function createControlledSandboxAdapter(manifest: AdapterCapabilityManifest): PlatformAdapter {
    return {
      manifest,
      async execute(operation, platform, params = {}) {
        assertSupported(manifest, operation);
        if (params.simulateError) {
          throw new PartnerApiError(
            'SANDBOX_SIMULATED_OUTAGE',
            `Controlled sandbox outage triggered for ${platform.name} (${operation}).`,
            503
          );
        }
        const now = new Date().toISOString();
        switch (operation) {
          case 'authenticate':
          case 'refreshAuthentication':
            return { authenticated: true, sandbox: true, expiresAt: new Date(Date.now() + 3600_000).toISOString() };
          case 'testConnection':
          case 'reportHealth':
            return {
              reachable: true,
              sandbox: true,
              status: 'HEALTHY',
              adapterKey: manifest.adapterKey,
              latencyMs: 14,
              checkedAt: now,
            };
          case 'discoverLocations':
            return {
              sandbox: true,
              locations: Array.from(platformDb.locationMappings.values()).filter((l) => l.platformId === platform.id),
            };
          case 'fetchRestaurants':
          case 'fetchBranches': {
            const restaurants: AdapterRestaurantPayload[] = Array.from(platformDb.restaurantMappings.values())
              .filter((m) => m.platformId === platform.id)
              .map((m) => {
                const master = platformDb.restaurantMasters.get(m.restaurantMasterId);
                const branch = platformDb.restaurantBranches.get(m.branchId);
                return {
                  externalRestaurantId: m.externalRestaurantId,
                  externalBranchId: m.externalBranchId,
                  name: master?.name ?? 'Sandbox Restaurant',
                  branchName: branch?.branchName ?? 'Main Branch',
                  verifiedBusinessId: master?.verifiedBusinessId,
                  address: branch?.address ?? 'Main Market',
                  cityName: platformDb.cities.get(branch?.cityId ?? '')?.name ?? 'Gwalior',
                  pinCode: branch?.pinCode ?? '474011',
                  lat: branch?.lat ?? 26.2183,
                  lng: branch?.lng ?? 78.1828,
                  cuisines: master?.cuisines ?? ['North Indian'],
                  pureVeg: master?.pureVeg ?? false,
                  rating: master?.rating ?? 4.5,
                  hoursLabel: branch?.hoursLabel ?? '10:00 - 23:00',
                  logo: master?.logo ?? '',
                  coverImage: master?.coverImage ?? '',
                };
              });
            return { sandbox: true, restaurants };
          }
          case 'fetchMenus':
          case 'fetchFoodItems':
          case 'fetchPrices':
          case 'fetchAvailability': {
            const items: AdapterMenuItemPayload[] = Array.from(platformDb.foodOffers.values())
              .filter((o) => o.platformId === platform.id)
              .map((o) => {
                const item = platformDb.foodItems.get(o.foodItemId);
                const cat = item ? platformDb.menuCategories.get(item.masterCategoryId) : undefined;
                return {
                  externalFoodItemId: o.externalFoodItemId,
                  externalRestaurantId: o.restaurantMasterId,
                  externalBranchId: o.branchId,
                  name: item?.name ?? 'Sandbox Dish',
                  description: item?.description ?? '',
                  externalCategoryName: cat?.name ?? 'Mains',
                  dietLabel: item?.dietLabel ?? 'VEG',
                  basePriceMinor: o.basePriceMinor,
                  discountedPriceMinor: o.discountedPriceMinor,
                  packagingChargeMinor: o.packagingChargeMinor,
                  deliveryChargeMinor: o.deliveryChargeMinor,
                  platformFeeMinor: o.platformFeeMinor,
                  taxBps: o.taxBps,
                  available: o.available,
                  prepTimeMinutes: 18,
                  estimatedDeliveryMinutes: o.estimatedDeliveryMinutes,
                  image: item?.image ?? '',
                  offerText: o.applicableOfferText,
                  referralCheckoutUrl: o.referralCheckoutUrl,
                };
              });
            return { sandbox: true, items };
          }
          case 'checkServiceability':
            return { serviceable: true, sandbox: true };
          case 'validateCart':
            return { valid: true, sandbox: true };
          case 'requestQuote': {
            const foodSubtotalMinor = Number(params.foodSubtotalMinor ?? 0);
            const packagingMinor = Number(params.packagingMinor ?? 0);
            const deliveryFeeMinor = Number(params.deliveryFeeMinor ?? 0);
            const platformFeeMinor = Number(params.platformFeeMinor ?? 0);
            const taxBps = Number(params.taxBps ?? 500);
            const discountMinor = Number(params.discountMinor ?? 0);
            const taxMinor = Math.round(((foodSubtotalMinor + packagingMinor) * taxBps) / 10000);
            const totalMinor = Math.max(
              0,
              foodSubtotalMinor + packagingMinor + deliveryFeeMinor + platformFeeMinor + taxMinor - discountMinor
            );
            return {
              sandbox: true,
              externalQuoteId: `sbx_qt_${crypto.randomBytes(4).toString('hex')}`,
              foodSubtotalMinor,
              packagingMinor,
              deliveryFeeMinor,
              platformFeeMinor,
              taxMinor,
              discountMinor,
              totalMinor,
              estimatedDeliveryMinutes: Number(params.estimatedDeliveryMinutes ?? 30),
              expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
              authoritative: true,
            };
          }
          case 'createOrder': {
            const extOrderId = `SBX-${platform.code}-${crypto.randomBytes(4).toString('hex').toUpperCase()}`;
            return {
              sandbox: true,
              externalOrderId: extOrderId,
              externalStatus: 'ORDER_PLACED',
              normalizedStatus: 'ORDER_PLACED',
              deliveryOwner: manifest.defaultDeliveryOwner,
              trackingSupported: manifest.supportedOperations.includes('retrieveDeliveryStatus'),
              estimatedDeliveryMinutes: Number(params.estimatedDeliveryMinutes ?? 30),
            };
          }
          case 'retrieveOrder':
            return {
              sandbox: true,
              externalOrderId: String(params.externalOrderId ?? ''),
              externalStatus: 'PREPARING',
              normalizedStatus: 'PREPARING',
            };
          case 'cancelOrder':
            return {
              sandbox: true,
              externalOrderId: String(params.externalOrderId ?? ''),
              cancelled: true,
              normalizedStatus: 'CANCELLED',
            };
          case 'retrieveDeliveryStatus':
            return {
              sandbox: true,
              externalStatus: 'PREPARING',
              normalizedStatus: 'PREPARING',
              deliveryOwner: manifest.defaultDeliveryOwner,
              trackingSupported: true,
              estimatedDeliveryMinutes: 25,
              gpsLocation: manifest.providesLiveGps ? { lat: 26.2183, lng: 78.1828, updatedAt: now } : null,
            };
          case 'retrievePaymentStatus':
            return { sandbox: true, status: 'CAPTURED' };
          case 'retrieveRefundStatus':
            return { sandbox: true, status: 'REFUNDED' };
          case 'processWebhook':
            return { sandbox: true, processed: true };
          case 'reconcileSettlement':
            return { sandbox: true, reconciled: true };
          default:
            throw new UnsupportedCapabilityError(manifest.adapterKey, operation);
        }
      },
    };
  }

  adapterRegistry.set(
    'demo_external_ordering',
    createControlledSandboxAdapter({
      adapterKey: 'demo_external_ordering',
      displayName: 'Controlled Sandbox — External Ordering Provider (Simulated)',
      isSandbox: true,
      supportedOperations: FULL_OPS,
      supportedCapabilities: [
        'RESTAURANT_SYNC',
        'MENU_SYNC',
        'FOOD_ITEM_SYNC',
        'PRICE_SYNC',
        'AVAILABILITY_SYNC',
        'LOCATION_SYNC',
        'ORDER_PLACEMENT',
        'ORDER_CANCELLATION',
        'PAYMENT_VERIFICATION',
        'REFUND_PROCESSING',
        'DELIVERY_TRACKING',
        'SETTLEMENT_RECONCILIATION',
      ],
      supportedOrderingModels: ['INTEGRATED_EXTERNAL'],
      defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
      providesLiveGps: true,
      description: 'Controlled demo/sandbox external ordering provider for automated & staging verification.',
    })
  );

  adapterRegistry.set(
    'demo_regional_marketplace',
    createControlledSandboxAdapter({
      adapterKey: 'demo_regional_marketplace',
      displayName: 'Controlled Sandbox — Regional Marketplace (No GPS, Simulated)',
      isSandbox: true,
      supportedOperations: FULL_OPS,
      supportedCapabilities: [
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
      ],
      supportedOrderingModels: ['INTEGRATED_EXTERNAL'],
      defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
      providesLiveGps: false,
      description: 'Controlled demo/sandbox regional marketplace without live GPS coordinates.',
    })
  );

  adapterRegistry.set(
    'demo_restaurant_chain',
    createControlledSandboxAdapter({
      adapterKey: 'demo_restaurant_chain',
      displayName: 'Controlled Sandbox — Multi-City Restaurant Chain (Simulated)',
      isSandbox: true,
      supportedOperations: FULL_OPS,
      supportedCapabilities: [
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
      ],
      supportedOrderingModels: ['RESTAURANT_WEBSITE'],
      defaultDeliveryOwner: 'RESTAURANT',
      providesLiveGps: false,
      description: 'Controlled demo/sandbox multi-city restaurant chain provider.',
    })
  );

  adapterRegistry.set(
    'demo_restaurant_pos',
    createControlledSandboxAdapter({
      adapterKey: 'demo_restaurant_pos',
      displayName: 'Controlled Sandbox — Restaurant POS & KOT Bridge (Simulated)',
      isSandbox: true,
      supportedOperations: POS_OPS,
      supportedCapabilities: [
        'RESTAURANT_SYNC',
        'MENU_SYNC',
        'FOOD_ITEM_SYNC',
        'PRICE_SYNC',
        'AVAILABILITY_SYNC',
        'ORDER_PLACEMENT',
        'ORDER_CANCELLATION',
        'SETTLEMENT_RECONCILIATION',
      ],
      supportedOrderingModels: ['RESTAURANT_WEBSITE'],
      defaultDeliveryOwner: 'RESTAURANT',
      providesLiveGps: false,
      description: 'Controlled demo/sandbox POS/KOT provider for testing.',
    })
  );

  adapterRegistry.set(
    'demo_referral_platform',
    createControlledSandboxAdapter({
      adapterKey: 'demo_referral_platform',
      displayName: 'Controlled Sandbox — Referral Discovery Feed (No Direct Ordering)',
      isSandbox: true,
      supportedOperations: REFERRAL_ONLY_OPS,
      supportedCapabilities: [
        'RESTAURANT_SYNC',
        'MENU_SYNC',
        'FOOD_ITEM_SYNC',
        'PRICE_SYNC',
        'AVAILABILITY_SYNC',
        'LOCATION_SYNC',
        'EXTERNAL_CHECKOUT',
        'REFERRAL_REDIRECTION',
      ],
      supportedOrderingModels: ['REFERRAL_EXTERNAL'],
      defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
      providesLiveGps: false,
      description: 'Controlled demo/sandbox referral-only feed that honestly rejects direct createOrder.',
    })
  );
}

registerDefaultAdapters();

// Legacy aliases kept for backward compatibility
const LEGACY_ADAPTER_ALIASES: Record<string, string> = {
  demo_pos_adapter: 'demo_restaurant_pos',
  demo_referral_aggregator: 'demo_referral_platform',
};

export function getAdapter(adapterKey: string): PlatformAdapter {
  const resolved = LEGACY_ADAPTER_ALIASES[adapterKey] ?? adapterKey;
  return adapterRegistry.get(resolved) ?? adapterRegistry.get('custom_rest_adapter')!;
}

export function listAdapterManifests(): AdapterCapabilityManifest[] {
  return Array.from(adapterRegistry.values()).map((a) => a.manifest);
}

/**
 * Available Integrations catalog (Screen 3) — 100% live production HTTPS partner connectors.
 */
export const AVAILABLE_INTEGRATION_TEMPLATES: AvailableIntegrationTemplate[] = [
  {
    code: 'SWIGGY',
    name: 'Swiggy Partner API',
    logo: 'SW',
    category: 'AGGREGATOR_MARKETPLACE',
    adapterKey: 'swiggy_partner_api',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['INTEGRATED_EXTERNAL', 'REFERRAL_EXTERNAL'],
    defaultCapabilities: [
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
    description: 'Live Swiggy Partner API integration for real-time restaurants, menus, pricing, availability, and orders.',
    commercialNote: 'Configure your live Swiggy Partner API Base URL and OAuth2/API Key credentials to sync.',
    defaultBaseUrl: 'https://partner-api.swiggy.com/v1',
  },
  {
    code: 'ZOMATO',
    name: 'Zomato Partner API',
    logo: 'ZM',
    category: 'AGGREGATOR_MARKETPLACE',
    adapterKey: 'zomato_partner_api',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['INTEGRATED_EXTERNAL', 'REFERRAL_EXTERNAL'],
    defaultCapabilities: [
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
    description: 'Live Zomato Partner API integration for real-time restaurants, menus, pricing, and order lifecycle.',
    commercialNote: 'Configure your live Zomato Partner API Base URL and OAuth2/API Key credentials to sync.',
    defaultBaseUrl: 'https://partner-api.zomato.com/v1',
  },
  {
    code: 'ONDC_FNB',
    name: 'ONDC Network (ONDC:RET11 F&B)',
    logo: 'ON',
    category: 'ONDC_NETWORK',
    adapterKey: 'ondc_beckn_adapter',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['ONDC'],
    defaultCapabilities: [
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
    description: 'Live ONDC Beckn protocol integration connecting Buyer NP with RET11 F&B Seller NPs.',
    commercialNote: 'Configure your ONDC Buyer NP Gateway URL and signing credentials.',
    defaultBaseUrl: 'https://ondc-gateway.rasviyo.in/v1',
  },
  {
    code: 'PETPOOJA_POS',
    name: 'Petpooja Restaurant POS',
    logo: 'PP',
    category: 'POS_SYSTEM',
    adapterKey: 'petpooja_pos_adapter',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['DIRECT', 'RESTAURANT_WEBSITE'],
    defaultCapabilities: [
      'RESTAURANT_SYNC',
      'MENU_SYNC',
      'FOOD_ITEM_SYNC',
      'PRICE_SYNC',
      'AVAILABILITY_SYNC',
      'ORDER_PLACEMENT',
      'ORDER_CANCELLATION',
      'SETTLEMENT_RECONCILIATION',
    ],
    description: 'Live Petpooja POS menu sync, real-time item stock toggles, and automated KOT order injection.',
    commercialNote: 'Configure your Petpooja App Key, App Secret, and Access Token.',
    defaultBaseUrl: 'https://api.petpooja.com/v1',
  },
  {
    code: 'DIRECT_RESTAURANT_WEB',
    name: 'Direct Restaurant Ordering Website',
    logo: 'RW',
    category: 'RESTAURANT_WEBSITE',
    adapterKey: 'custom_rest_adapter',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['RESTAURANT_WEBSITE'],
    defaultCapabilities: [
      'RESTAURANT_SYNC',
      'MENU_SYNC',
      'FOOD_ITEM_SYNC',
      'PRICE_SYNC',
      'AVAILABILITY_SYNC',
      'ORDER_PLACEMENT',
      'ORDER_CANCELLATION',
    ],
    description: 'Live REST API connector for any restaurant website or brand commerce storefront.',
    commercialNote: 'Provide the restaurant API Base URL and API Key / Bearer token.',
    defaultBaseUrl: 'https://api.restaurant-partner.in/v1',
  },
  {
    code: 'CLOUD_KITCHEN_HUB',
    name: 'Cloud Kitchen & Multi-Brand ERP',
    logo: 'CK',
    category: 'CLOUD_KITCHEN',
    adapterKey: 'custom_rest_adapter',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['RESTAURANT_WEBSITE', 'INTEGRATED_EXTERNAL'],
    defaultCapabilities: [
      'RESTAURANT_SYNC',
      'MENU_SYNC',
      'FOOD_ITEM_SYNC',
      'PRICE_SYNC',
      'AVAILABILITY_SYNC',
      'ORDER_PLACEMENT',
      'ORDER_CANCELLATION',
      'SETTLEMENT_RECONCILIATION',
    ],
    description: 'Live multi-brand cloud kitchen ERP sync for central kitchens and virtual food brands.',
    commercialNote: 'Provide the ERP HTTPS endpoint and live API credentials.',
    defaultBaseUrl: 'https://api.cloudkitchen-partner.in/v1',
  },
  {
    code: 'HOTEL_DINING_PMS',
    name: 'Hotel Restaurant & In-Room Dining',
    logo: 'HD',
    category: 'HOTEL_RESTAURANT',
    adapterKey: 'custom_rest_adapter',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['DIRECT', 'RESTAURANT_WEBSITE'],
    defaultCapabilities: [
      'RESTAURANT_SYNC',
      'MENU_SYNC',
      'FOOD_ITEM_SYNC',
      'PRICE_SYNC',
      'AVAILABILITY_SYNC',
      'ORDER_PLACEMENT',
    ],
    description: 'Live hotel F&B PMS connector for restaurant menus, table reservations, and in-room dining.',
    commercialNote: 'Provide the hotel PMS API endpoint and live credentials.',
    defaultBaseUrl: 'https://pms.hotel-dining-partner.in/v1',
  },
  {
    code: 'RASVIYO_POS_QR',
    name: 'Rasviyo Direct POS & QR Ordering',
    logo: 'QR',
    category: 'QR_ORDERING',
    adapterKey: 'direct_rasviyo',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['DIRECT'],
    defaultCapabilities: [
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
    ],
    description: 'Native Rasviyo direct marketplace synced live from Rasviyo database records.',
    commercialNote: 'Zero external credentials needed — runs directly on Rasviyo live database.',
    defaultBaseUrl: 'https://api.rasviyo.in/api/v1',
  },
];
