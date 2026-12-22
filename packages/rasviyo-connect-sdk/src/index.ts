import crypto from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

export const RASVIYO_CONNECT_PROTOCOL = 'rasviyo-connect/1.0';
export const DISCOVERY_PATH = '/.well-known/rasviyo-connect.json';

export type ConnectDeploymentMode = 'SINGLE_TENANT' | 'MULTI_TENANT_HUB';
export type ConnectPlatformRuntime = 'khana-khajana-hub' | 'node-express' | 'nextjs' | 'laravel' | 'pos-bridge' | 'custom';

export interface ConnectBrandProfile {
  brandName: string;
  logoUrl?: string;
  address?: string;
  city?: string;
  state?: string;
  country?: string;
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
  protocol: typeof RASVIYO_CONNECT_PROTOCOL;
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
    webhookRegister?: string;
  };
  webhookEvents: string[];
  generatedAt: string;
}

export interface ConnectOpeningHour {
  day: 'MON' | 'TUE' | 'WED' | 'THU' | 'FRI' | 'SAT' | 'SUN';
  open: string; // HH:mm
  close: string; // HH:mm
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

export interface ConnectBranchRecord {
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
}

export interface ConnectRestaurantRecord {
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
  branches: ConnectBranchRecord[];
}

export interface ConnectCategoryRecord {
  externalCategoryId: string;
  name: string;
  sortOrder: number;
  active: boolean;
}

export interface ConnectOfferRecord {
  externalOfferId: string;
  title: string;
  code?: string;
  discountType: 'FLAT' | 'PERCENT';
  discountValue: number; // minor units for FLAT, percentage integer for PERCENT
  minOrderMinor: number;
  active: boolean;
}

export interface ConnectMenuItemRecord {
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
  stockCount: number | null; // null = unlimited
  variants: ConnectVariantOption[];
  addons: ConnectAddonOption[];
  offerText?: string;
  prepMinutes?: number;
  updatedAt: string;
}

export interface ConnectCatalogPayload {
  tenantId?: string;
  syncedAt: string;
  restaurants: ConnectRestaurantRecord[];
  categories: ConnectCategoryRecord[];
  items: ConnectMenuItemRecord[];
  offers: ConnectOfferRecord[];
}

export interface ConnectQuoteRequest {
  tenantId?: string;
  externalRestaurantId: string;
  externalBranchId: string;
  pinCode: string;
  fulfillmentMode: 'DELIVERY' | 'PICKUP';
  items: {
    externalItemId: string;
    quantity: number;
    expectedUnitPriceMinor?: number;
    variantIds?: string[];
    addonIds?: string[];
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

export interface ConnectOrderRequest {
  idempotencyKey: string;
  rasviyoOrderId: string;
  rasviyoPublicRef: string;
  tenantId?: string;
  externalRestaurantId: string;
  externalBranchId: string;
  pinCode: string;
  fulfillmentMode: 'DELIVERY' | 'PICKUP';
  paymentMethod: 'UPI' | 'CARD' | 'COD' | 'WALLET';
  paymentVerified: boolean;
  paymentReference?: string;
  customer: {
    name: string;
    phone: string;
    addressLine?: string;
  };
  items: {
    externalItemId: string;
    name: string;
    quantity: number;
    unitPriceMinor: number;
    variantIds?: string[];
    addonIds?: string[];
  }[];
  expectedTotalMinor: number;
  notes?: string;
}

export interface ConnectOrderResponse {
  externalOrderId: string;
  posTicketId?: string;
  kdsTicketId?: string;
  status: 'ORDER_PLACED' | 'ACCEPTED' | 'PREPARING' | 'READY_FOR_PICKUP' | 'OUT_FOR_DELIVERY' | 'DELIVERED' | 'REJECTED' | 'CANCELLED';
  estimatedDeliveryMinutes: number;
  authoritativeTotalMinor: number;
  duplicate?: boolean;
  acceptedAt?: string;
}

export interface ConnectOrderStatusResponse {
  externalOrderId: string;
  status: ConnectOrderResponse['status'];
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

export interface ConnectEstablishedCredentials {
  apiKey: string;
  apiSecret: string;
  webhookSecret: string;
  webhookCallbackUrl: string;
  keyVersion: number;
  establishedAt: string;
}

export interface ConnectProviderAdapter {
  merchantName: string;
  websiteUrl: string;
  platformType: ConnectPlatformRuntime;
  mode: ConnectDeploymentMode;
  brandProfile?: ConnectBrandProfile;
  isOwnInfrastructure?: boolean;
  /** Optional pre-shared secret; when omitted, established automatically via POST /api/rasviyo-connect/authorize */
  apiSecret?: string;
  apiKey?: string;
  /** One-time authorization grant code generated by the restaurant admin to approve Rasviyo pairing */
  authorizationGrantCode?: string;
  verifyAuthorizationGrant?: (grantCode: string) => Promise<boolean> | boolean;
  onCredentialsEstablished?: (creds: ConnectEstablishedCredentials) => Promise<void> | void;
  onCredentialsRevoked?: (info: { apiKey: string | null; reason: string }) => Promise<void> | void;
  webhookSecret?: string;
  capabilities?: Partial<ConnectCapabilities>;
  listTenants?: () => Promise<{ tenantId: string; name: string; domain: string; active: boolean }[]>;
  getCatalog: (params: { tenantId?: string; since?: string }) => Promise<ConnectCatalogPayload>;
  getQuote: (req: ConnectQuoteRequest) => Promise<ConnectQuoteResponse>;
  createOrder: (req: ConnectOrderRequest) => Promise<ConnectOrderResponse>;
  getOrderStatus: (externalOrderId: string, tenantId?: string) => Promise<ConnectOrderStatusResponse>;
  cancelOrder: (externalOrderId: string, reason: string, tenantId?: string) => Promise<{ cancelled: boolean; status: string; reason: string }>;
  updateOrder?: (externalOrderId: string, patch: { status?: string; prepTimeMinutes?: number; notes?: string }, tenantId?: string) => Promise<ConnectOrderStatusResponse>;
  synchronizePayment?: (externalOrderId: string, payment: { paymentStatus: string; refundStatus?: string; paymentReference?: string; amountMinor?: number }, tenantId?: string) => Promise<{ synchronized: boolean; paymentStatus: string; refundStatus?: string }>;
  findOrderByIdempotencyKey?: (idempotencyKey: string, tenantId?: string) => Promise<ConnectOrderResponse | null>;
  onPosOrder?: (order: ConnectOrderRequest, response: ConnectOrderResponse) => Promise<void> | void;
  onKitchenTvOrder?: (order: ConnectOrderRequest, response: ConnectOrderResponse) => Promise<void> | void;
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

export function buildDiscoveryManifest(adapter: ConnectProviderAdapter, basePath = '/api/rasviyo-connect'): ConnectDiscoveryManifest {
  const defaultCaps: ConnectCapabilities = {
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
    liveQuote: true,
    orderCreate: true,
    orderCancel: true,
    posIntegration: Boolean(adapter.onPosOrder ?? true),
    kitchenTvIntegration: Boolean(adapter.onKitchenTvOrder ?? true),
    deliveryTracking: true,
    webhooks: true,
    multiTenantFiltering: adapter.mode === 'MULTI_TENANT_HUB',
    autoCredentialProvisioning: true,
  };
  return {
    protocol: RASVIYO_CONNECT_PROTOCOL,
    sdkVersion: '1.1.0',
    platformType: adapter.platformType,
    mode: adapter.mode,
    merchantName: adapter.merchantName,
    websiteUrl: adapter.websiteUrl,
    brandProfile: adapter.brandProfile,
    isOwnInfrastructure: adapter.isOwnInfrastructure,
    authMethods: ['HMAC_SIGNED', 'BEARER_TOKEN'],
    capabilities: { ...defaultCaps, ...(adapter.capabilities ?? {}) },
    endpoints: {
      health: `${basePath}/health`,
      authorize: `${basePath}/authorize`,
      credentialRotate: `${basePath}/credentials/rotate`,
      credentialRevoke: `${basePath}/credentials/revoke`,
      ...(adapter.mode === 'MULTI_TENANT_HUB' ? { tenants: `${basePath}/tenants` } : {}),
      catalog: `${basePath}/catalog`,
      quote: `${basePath}/quote`,
      orders: `${basePath}/orders`,
      orderStatus: `${basePath}/orders/{externalOrderId}`,
      orderCancel: `${basePath}/orders/{externalOrderId}/cancel`,
    },
    webhookEvents: [
      'menu.item.updated',
      'menu.price.updated',
      'menu.availability.updated',
      'order.status.updated',
      'order.delivery.updated',
    ],
    generatedAt: new Date().toISOString(),
  };
}

/**
 * Sends a signed real-time webhook event from a connected restaurant website to Rasviyo.
 */
export async function emitRasviyoWebhook(params: {
  rasviyoWebhookUrl: string;
  webhookSecret: string;
  event: string;
  tenantId?: string;
  payload: Record<string, unknown>;
}): Promise<{ ok: boolean; status: number; body: unknown }> {
  const timestamp = String(Math.floor(Date.now() / 1000));
  const rawBody = JSON.stringify({
    event: params.event,
    tenantId: params.tenantId ?? null,
    emittedAt: new Date().toISOString(),
    data: params.payload,
  });
  const signature = signConnectPayload(params.webhookSecret, timestamp, rawBody);
  const res = await fetch(params.rasviyoWebhookUrl, {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-rasviyo-timestamp': timestamp,
      'x-rasviyo-signature': signature,
      'x-rasviyo-event': params.event,
    },
    body: rawBody,
  });
  let body: unknown = null;
  try {
    body = await res.json();
  } catch {
    body = await res.text();
  }
  return { ok: res.ok, status: res.status, body };
}

/**
 * Framework-agnostic request handler usable in raw Node HTTP, Express, Fastify, or Next.js App Router.
 */
export function createRasviyoConnectHandler(adapter: ConnectProviderAdapter, basePath = '/api/rasviyo-connect') {
  const seenOrders = new Map<string, ConnectOrderResponse>();
  let activeApiKey: string | null = adapter.apiKey ?? null;
  let activeApiSecret: string | null = adapter.apiSecret ?? null;
  let activeWebhookSecret: string | null = adapter.webhookSecret ?? null;
  let activeWebhookCallbackUrl: string | null = null;
  let activeKeyVersion = activeApiSecret ? 1 : 0;
  let revoked = false;
  const usedGrantCodes = new Set<string>();

  const isAuthorized = (headers: Record<string, string | string[] | undefined>, rawBody: string): { ok: boolean; reason?: string } => {
    if (revoked || !activeApiSecret) {
      return { ok: false, reason: revoked ? 'Credentials have been revoked.' : 'Connector not yet authorized.' };
    }
    const headerApiKey = headers['x-rasviyo-api-key'] ? String(headers['x-rasviyo-api-key']).trim() : null;
    if (activeApiKey && headerApiKey && headerApiKey !== activeApiKey) {
      return { ok: false, reason: 'Invalid X-Rasviyo-Api-Key.' };
    }
    const auth = String(headers['authorization'] ?? '');
    if (auth.startsWith('Bearer ') && auth.slice(7).trim() === activeApiSecret) {
      return { ok: true };
    }
    const apiKey = String(headers['x-api-key'] ?? '');
    if (apiKey && apiKey === activeApiSecret) {
      return { ok: true };
    }
    const ts = headers['x-rasviyo-timestamp'] ? String(headers['x-rasviyo-timestamp']) : undefined;
    const sig = headers['x-rasviyo-signature'] ? String(headers['x-rasviyo-signature']) : undefined;
    const verified = verifyConnectSignature(activeApiSecret, ts, sig, rawBody);
    return { ok: verified.valid, reason: verified.reason };
  };

  async function handle(input: {
    method: string;
    url: string;
    headers: Record<string, string | string[] | undefined>;
    rawBody: string;
  }): Promise<{ status: number; body: unknown }> {
    const parsedUrl = new URL(input.url, 'http://localhost');
    const pathname = parsedUrl.pathname;

    // 1. Public capability discovery manifest (no sensitive data, zero credentials)
    if (input.method === 'GET' && pathname === DISCOVERY_PATH) {
      return { status: 200, body: buildDiscoveryManifest(adapter, basePath) };
    }

    // All operational endpoints require explicit service authentication
    if (!pathname.startsWith(basePath)) {
      return { status: 404, body: { error: 'NOT_FOUND', message: `Route ${pathname} not handled by Rasviyo Connect SDK.` } };
    }

    const sub = pathname.slice(basePath.length);

    // 2. Secure Authorization Handshake — establishes Rasviyo-generated unique API Key & 256-bit Secret
    if (input.method === 'POST' && sub === '/authorize') {
      const payload = JSON.parse(input.rawBody || '{}') as {
        authorizationGrantCode?: string;
        apiKey?: string;
        apiSecret?: string;
        webhookSecret?: string;
        webhookCallbackUrl?: string;
        keyVersion?: number;
      };
      if (!payload.apiKey || !payload.apiSecret || payload.apiSecret.length < 32) {
        return { status: 400, body: { error: 'INVALID_CREDENTIALS', message: 'Valid apiKey and 256-bit apiSecret are required.' } };
      }
      // Enforce one-time authorization grant verification whenever the restaurant configured a grant code or verifier
      if (adapter.verifyAuthorizationGrant || adapter.authorizationGrantCode) {
        const supplied = String(payload.authorizationGrantCode ?? '').trim();
        if (supplied && usedGrantCodes.has(supplied)) {
          return { status: 403, body: { error: 'INVALID_AUTHORIZATION_GRANT', message: 'Authorization grant code was already used.' } };
        }
        if (!adapter.verifyAuthorizationGrant && !supplied) {
          return { status: 403, body: { error: 'INVALID_AUTHORIZATION_GRANT', message: 'Missing restaurant authorization grant code.' } };
        }
        const okGrant = adapter.verifyAuthorizationGrant
          ? await adapter.verifyAuthorizationGrant(supplied)
          : supplied === adapter.authorizationGrantCode;
        if (!okGrant) {
          return { status: 403, body: { error: 'INVALID_AUTHORIZATION_GRANT', message: 'Restaurant authorization grant code rejected.' } };
        }
        if (supplied) usedGrantCodes.add(supplied);
      }

      activeApiKey = payload.apiKey;
      activeApiSecret = payload.apiSecret;
      activeWebhookSecret = payload.webhookSecret ?? activeWebhookSecret;
      activeWebhookCallbackUrl = payload.webhookCallbackUrl ?? activeWebhookCallbackUrl;
      activeKeyVersion = payload.keyVersion ?? 1;
      revoked = false;

      const establishedAt = new Date().toISOString();
      if (adapter.onCredentialsEstablished) {
        await adapter.onCredentialsEstablished({
          apiKey: activeApiKey,
          apiSecret: activeApiSecret,
          webhookSecret: activeWebhookSecret ?? '',
          webhookCallbackUrl: payload.webhookCallbackUrl ?? '',
          keyVersion: activeKeyVersion,
          establishedAt,
        });
      }
      return {
        status: 200,
        body: {
          authorized: true,
          apiKey: activeApiKey,
          keyVersion: activeKeyVersion,
          establishedAt,
        },
      };
    }

    const authCheck = isAuthorized(input.headers, input.rawBody);
    if (!authCheck.ok) {
      return { status: 401, body: { error: 'UNAUTHORIZED', message: authCheck.reason ?? 'Unauthorized Rasviyo Connect call.' } };
    }

    // 3. Signed Credential Rotation (authenticated with previous active secret before atomic cutover)
    if (input.method === 'POST' && sub === '/credentials/rotate') {
      const payload = JSON.parse(input.rawBody || '{}') as {
        apiKey?: string;
        apiSecret?: string;
        webhookSecret?: string;
        webhookCallbackUrl?: string;
        keyVersion?: number;
      };
      if (!payload.apiKey || !payload.apiSecret || payload.apiSecret.length < 32) {
        return { status: 400, body: { error: 'INVALID_ROTATION_PAYLOAD', message: 'New apiKey and 256-bit apiSecret are required.' } };
      }
      activeApiKey = payload.apiKey;
      activeApiSecret = payload.apiSecret;
      if (payload.webhookSecret) activeWebhookSecret = payload.webhookSecret;
      activeKeyVersion = payload.keyVersion ?? activeKeyVersion + 1;
      const establishedAt = new Date().toISOString();
      if (adapter.onCredentialsEstablished) {
        await adapter.onCredentialsEstablished({
          apiKey: activeApiKey,
          apiSecret: activeApiSecret,
          webhookSecret: activeWebhookSecret ?? '',
          webhookCallbackUrl: payload.webhookCallbackUrl ?? '',
          keyVersion: activeKeyVersion,
          establishedAt,
        });
      }
      return { status: 200, body: { rotated: true, apiKey: activeApiKey, keyVersion: activeKeyVersion, rotatedAt: establishedAt } };
    }

    // 4. Signed Credential Revocation (immediately invalidates active credentials)
    if (input.method === 'POST' && sub === '/credentials/revoke') {
      const payload = JSON.parse(input.rawBody || '{}') as { reason?: string };
      const prevKey = activeApiKey;
      revoked = true;
      activeApiSecret = null;
      activeWebhookSecret = null;
      if (adapter.onCredentialsRevoked) {
        await adapter.onCredentialsRevoked({ apiKey: prevKey, reason: payload.reason ?? 'Revoked by Rasviyo Super Admin' });
      }
      return { status: 200, body: { revoked: true, apiKey: prevKey, revokedAt: new Date().toISOString() } };
    }

    const tenantId =
      parsedUrl.searchParams.get('tenantId') ||
      (input.headers['x-rasviyo-tenant-id'] ? String(input.headers['x-rasviyo-tenant-id']) : undefined);

    if (input.method === 'GET' && sub === '/health') {
      return {
        status: 200,
        body: {
          ok: true,
          protocol: RASVIYO_CONNECT_PROTOCOL,
          mode: adapter.mode,
          merchantName: adapter.merchantName,
          timestamp: new Date().toISOString(),
        },
      };
    }

    if (input.method === 'GET' && sub === '/tenants') {
      const tenants = adapter.listTenants ? await adapter.listTenants() : [];
      return { status: 200, body: { tenants } };
    }

    if (input.method === 'GET' && sub === '/catalog') {
      const since = parsedUrl.searchParams.get('since') ?? undefined;
      const catalog = await adapter.getCatalog({ tenantId, since });
      return { status: 200, body: catalog };
    }

    if (input.method === 'POST' && sub === '/quote') {
      const payload = JSON.parse(input.rawBody || '{}') as ConnectQuoteRequest;
      const quote = await adapter.getQuote({ ...payload, tenantId: payload.tenantId ?? tenantId });
      return { status: 200, body: quote };
    }

    if (input.method === 'GET' && sub === '/orders') {
      const parsedUrl = new URL(input.url, 'http://localhost');
      const idemKey = parsedUrl.searchParams.get('idempotencyKey') ?? '';
      if (!idemKey) {
        return { status: 400, body: { error: 'IDEMPOTENCY_KEY_REQUIRED', message: 'Provide idempotencyKey query parameter.' } };
      }
      const cached = seenOrders.get(idemKey) ?? (adapter.findOrderByIdempotencyKey ? await adapter.findOrderByIdempotencyKey(idemKey, tenantId) : null);
      if (!cached) return { status: 404, body: { error: 'ORDER_NOT_FOUND', message: `No order found for idempotencyKey ${idemKey}` } };
      return { status: 200, body: { ...cached, reconciled: true } };
    }

    if (input.method === 'POST' && sub === '/orders') {
      const payload = JSON.parse(input.rawBody || '{}') as ConnectOrderRequest;
      const idemKey = String(input.headers['x-rasviyo-idempotency-key'] ?? input.headers['idempotency-key'] ?? payload.idempotencyKey ?? '');
      if (idemKey && seenOrders.has(idemKey)) {
        return { status: 200, body: { ...seenOrders.get(idemKey)!, duplicate: true } };
      }
      const created = await adapter.createOrder({ ...payload, idempotencyKey: idemKey || payload.idempotencyKey, tenantId: payload.tenantId ?? tenantId });
      if (idemKey) seenOrders.set(idemKey, created);
      if (adapter.onPosOrder) await adapter.onPosOrder(payload, created);
      if (adapter.onKitchenTvOrder) await adapter.onKitchenTvOrder(payload, created);
      return { status: 201, body: created };
    }

    const paymentMatch = sub.match(/^\/orders\/([^/]+)\/payment$/);
    if (input.method === 'POST' && paymentMatch) {
      const payload = JSON.parse(input.rawBody || '{}') as { paymentStatus: string; refundStatus?: string; paymentReference?: string; amountMinor?: number };
      if (!adapter.synchronizePayment) {
        return { status: 200, body: { synchronized: true, paymentStatus: payload.paymentStatus, refundStatus: payload.refundStatus ?? 'NONE' } };
      }
      const res = await adapter.synchronizePayment(decodeURIComponent(paymentMatch[1]), payload, tenantId);
      return { status: 200, body: res };
    }

    const cancelMatch = sub.match(/^\/orders\/([^/]+)\/cancel$/);
    if (input.method === 'POST' && cancelMatch) {
      const payload = JSON.parse(input.rawBody || '{}') as { reason?: string };
      const res = await adapter.cancelOrder(decodeURIComponent(cancelMatch[1]), payload.reason ?? 'Customer requested cancellation', tenantId);
      return { status: 200, body: res };
    }

    const statusMatch = sub.match(/^\/orders\/([^/]+)$/);
    if (input.method === 'PATCH' && statusMatch) {
      const payload = JSON.parse(input.rawBody || '{}') as { status?: string; prepTimeMinutes?: number; notes?: string };
      const extId = decodeURIComponent(statusMatch[1]);
      if (!adapter.updateOrder) {
        const current = await adapter.getOrderStatus(extId, tenantId);
        return { status: 200, body: current };
      }
      const res = await adapter.updateOrder(extId, payload, tenantId);
      return { status: 200, body: res };
    }

    if (input.method === 'GET' && statusMatch) {
      const res = await adapter.getOrderStatus(decodeURIComponent(statusMatch[1]), tenantId);
      return { status: 200, body: res };
    }

    return { status: 404, body: { error: 'NOT_FOUND', message: `Unsupported Rasviyo Connect endpoint ${input.method} ${pathname}` } };
  }

  /** Node.js http.createServer listener */
  const nodeListener = async (req: IncomingMessage, res: ServerResponse) => {
    const chunks: Buffer[] = [];
    for await (const chunk of req) chunks.push(Buffer.from(chunk));
    const rawBody = Buffer.concat(chunks).toString('utf8');
    try {
      const result = await handle({
        method: req.method ?? 'GET',
        url: req.url ?? '/',
        headers: req.headers,
        rawBody,
      });
      res.writeHead(result.status, { 'content-type': 'application/json' });
      res.end(JSON.stringify(result.body));
    } catch (err) {
      const e = err as Error & { statusCode?: number; code?: string };
      res.writeHead(e.statusCode ?? 500, { 'content-type': 'application/json' });
      res.end(JSON.stringify({ error: e.code ?? 'CONNECT_SDK_ERROR', message: e.message }));
    }
  };

  /** Next.js App Router Web Request/Response handler */
  const nextJsHandler = async (request: Request): Promise<Response> => {
    const rawBody = request.method === 'GET' || request.method === 'HEAD' ? '' : await request.text();
    const headers: Record<string, string> = {};
    request.headers.forEach((v, k) => {
      headers[k.toLowerCase()] = v;
    });
    try {
      const result = await handle({ method: request.method, url: request.url, headers, rawBody });
      return new Response(JSON.stringify(result.body), {
        status: result.status,
        headers: { 'content-type': 'application/json' },
      });
    } catch (err) {
      const e = err as Error & { statusCode?: number; code?: string };
      return new Response(JSON.stringify({ error: e.code ?? 'CONNECT_SDK_ERROR', message: e.message }), {
        status: e.statusCode ?? 500,
        headers: { 'content-type': 'application/json' },
      });
    }
  };

  return {
    handle,
    nodeListener,
    nextJsHandler,
    getCredentialState: () => ({
      apiKey: activeApiKey,
      keyVersion: activeKeyVersion,
      revoked,
      hasWebhookSecret: Boolean(activeWebhookSecret),
      webhookCallbackUrl: activeWebhookCallbackUrl,
    }),
    getActiveWebhookSecret: () => activeWebhookSecret,
  };
}

export interface SignedOrderStatusWebhookPayload {
  eventId: string;
  eventType: 'order.status.updated' | 'order.payment.updated' | 'order.cancelled' | 'order.refund.updated';
  origin: 'RESTAURANT_REMOTE';
  eventVersion: number;
  rasviyoOrderId?: string;
  externalOrderId: string;
  status?: string;
  paymentStatus?: string;
  refundStatus?: string;
  prepTimeMinutes?: number;
  reason?: string;
  occurredAt: string;
}

/**
 * Signs an outbound order-status webhook event with HMAC-SHA256 and epoch timestamp
 * for replay-safe delivery to Rasviyo's /api/v1/connect/webhooks/order-status endpoint.
 */
export function signOrderStatusWebhookEvent(
  webhookSecret: string,
  payload: SignedOrderStatusWebhookPayload,
  timestampEpochSec = Math.floor(Date.now() / 1000)
): { rawBody: string; headers: Record<string, string> } {
  const rawBody = JSON.stringify(payload);
  const ts = String(timestampEpochSec);
  const sig = signConnectPayload(webhookSecret, ts, rawBody);
  return {
    rawBody,
    headers: {
      'content-type': 'application/json',
      'x-rasviyo-timestamp': ts,
      'x-rasviyo-signature': sig,
      'x-rasviyo-event-id': payload.eventId,
    },
  };
}
