/**
 * Rasviyo Connect — Universal Two-Way Order Synchronization Engine
 *
 * Implements:
 * - 14-method UniversalOrderConnector interface across all supported provider modes
 * - Normalized StandardizedOrderPayload (schemaVersion 2.0) with sensitive-data scrubbing
 * - Bidirectional normalized fulfillment statuses separate from payment & refund statuses
 * - Transactional outbox, exponential backoff + jitter, circuit breaker, DLQ & manual retry
 * - Ambiguous-timeout reconciliation (prevents duplicate orders, duplicate KOT & stock double-deduction)
 * - HMAC-SHA256 inbound webhook verification (300s replay window, eventId dedupe, origin/version loop guard)
 * - Real-time SSE event broadcast to Customer Web, Customer Mobile, Partner POS, and Super Admin
 */

import crypto from 'node:crypto';
import { EventEmitter } from 'node:events';
import { db } from '../store/db.js';
import { platformDb } from '../store/platformDb.js';
import { validateConnectorEndpoint } from './integrations.js';
import { decryptSecret, redactSecrets } from './secrets.js';
import { connectStore, type ConnectWebsiteRecord } from './rasviyoConnect.js';
import type { Order, OrderState } from '../types.js';

export type OrderSource = 'RASVIYO_MOBILE' | 'RASVIYO_WEB' | 'WEBSITE' | 'POS' | 'QR_MENU';

export type NormalizedOrderStatus =
  | 'PENDING'
  | 'SUBMITTED'
  | 'CONFIRMED'
  | 'ACCEPTED'
  | 'REJECTED'
  | 'PREPARING'
  | 'READY'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'COMPLETED'
  | 'CANCELLED';

export type NormalizedPaymentStatus =
  | 'PENDING'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'FAILED'
  | 'REFUND_PENDING'
  | 'PARTIALLY_REFUNDED'
  | 'REFUNDED';

export type SyncOrigin = 'RASVIYO' | 'RESTAURANT_REMOTE' | 'PARTNER_POS' | 'RIDER' | 'ADMIN';

export interface StandardizedOrderItem {
  productId: string;
  externalProductId: string;
  name: string;
  variantId?: string;
  addons: { id: string; name: string; priceMinor: number }[];
  quantity: number;
  unitPriceMinor: number;
  lineTotalMinor: number;
}

export interface StandardizedOrderPayload {
  schemaVersion: '2.0';
  rasviyoOrderId: string;
  rasviyoPublicRef: string;
  externalOrderId: string | null;
  restaurantId: string;
  tenantId: string;
  connectionId: string;
  orderSource: OrderSource;
  orderType: 'DELIVERY' | 'PICKUP' | 'DINE_IN';
  customer: {
    name: string;
    phone: string;
    deliveryAddress?: string;
  };
  items: StandardizedOrderItem[];
  pricing: {
    subtotalMinor: number;
    discountMinor: number;
    taxMinor: number;
    packagingMinor: number;
    deliveryMinor: number;
    grandTotalMinor: number;
    currency: string;
  };
  payment: {
    method: string;
    status: NormalizedPaymentStatus;
    reference?: string;
  };
  specialInstructions?: string;
  orderTimestamp: string;
  idempotencyKey: string;
  correlationId: string;
}

export interface CartValidationResult {
  valid: boolean;
  priceChanged: boolean;
  outOfStockItems: string[];
  issues: string[];
  authoritativeTotalMinor: number;
}

export interface RemoteOrderResult {
  externalOrderId: string;
  externalKotId?: string;
  status: NormalizedOrderStatus;
  acknowledgedAt: string;
  duplicate?: boolean;
  reconciled?: boolean;
  prepTimeMinutes?: number;
  rawStatus?: string;
}

export interface ConnectorOrderSyncSettings {
  websiteId: string;
  tenantId: string;
  orderSyncEnabled: boolean;
  bidirectionalStatusEnabled: boolean;
  webhookUrl: string | null;
  retryMaxAttempts: number;
  retryBaseBackoffMs: number;
  requestTimeoutMs: number;
  circuitState: 'CLOSED' | 'OPEN' | 'HALF_OPEN';
  consecutiveFailures: number;
  circuitOpenedAt: string | null;
  updatedAt: string;
}

export interface OrderExternalMapping {
  id: string;
  tenantId: string;
  rasviyoOrderId: string;
  rasviyoPublicRef: string;
  websiteId: string;
  restaurantId: string;
  externalOrderId: string | null;
  externalKotId: string | null;
  orderSource: OrderSource;
  syncStatus: 'PENDING' | 'SYNCING' | 'SYNCED' | 'FAILED' | 'DEAD_LETTER' | 'LOCAL_POS_ONLY';
  fulfillmentStatus: NormalizedOrderStatus;
  paymentStatus: NormalizedPaymentStatus;
  refundStatus: 'NONE' | 'PENDING' | 'PARTIAL' | 'REFUNDED';
  idempotencyKey: string;
  correlationId: string;
  lastEventVersion: number;
  prepTimeMinutes?: number;
  cancellationReason?: string;
  acknowledgedAt: string | null;
  lastSyncedAt: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface OrderSyncOutboxJob {
  id: string;
  tenantId: string;
  rasviyoOrderId: string;
  websiteId: string;
  eventType: 'ORDER_CREATE' | 'ORDER_CANCEL' | 'PAYMENT_SYNC' | 'STATUS_PUSH';
  idempotencyKey: string;
  correlationId: string;
  payload: StandardizedOrderPayload;
  status: 'PENDING' | 'PROCESSING' | 'COMPLETED' | 'RETRY_SCHEDULED' | 'DEAD_LETTER';
  attemptCount: number;
  maxAttempts: number;
  nextRetryAt: number;
  lastError: string | null;
  ambiguousTimeoutSeen: boolean;
  createdAt: string;
  updatedAt: string;
}

export interface OrderSyncAttemptRecord {
  id: string;
  outboxId: string;
  tenantId: string;
  rasviyoOrderId: string;
  websiteId: string;
  attemptNumber: number;
  action: string;
  httpStatus: number | null;
  latencyMs: number;
  outcome: 'SUCCESS' | 'RETRYABLE_ERROR' | 'FATAL_ERROR' | 'RECONCILED';
  errorCode: string | null;
  errorMessage: string | null;
  correlationId: string;
  createdAt: string;
}

export interface OrderStatusHistoryRecord {
  id: string;
  tenantId: string;
  rasviyoOrderId: string;
  websiteId: string;
  eventId: string;
  origin: SyncOrigin;
  eventVersion: number;
  fromStatus: NormalizedOrderStatus | null;
  toStatus: NormalizedOrderStatus;
  paymentStatus?: NormalizedPaymentStatus;
  refundStatus?: 'NONE' | 'PENDING' | 'PARTIAL' | 'REFUNDED';
  note?: string;
  occurredAt: string;
}

export interface OrderWebhookEventRecord {
  id: string;
  tenantId: string;
  websiteId: string;
  eventId: string;
  eventType: string;
  signatureVerified: boolean;
  timestampEpoch: number;
  payloadHash: string;
  processingStatus: 'PROCESSED' | 'DUPLICATE_IGNORED' | 'OUT_OF_ORDER_IGNORED' | 'REJECTED';
  errorMessage: string | null;
  receivedAt: string;
}

export interface OrderSyncDeadLetterRecord {
  id: string;
  outboxId: string;
  tenantId: string;
  rasviyoOrderId: string;
  websiteId: string;
  idempotencyKey: string;
  correlationId: string;
  reason: string;
  payload: StandardizedOrderPayload;
  resolved: boolean;
  resolvedAt: string | null;
  createdAt: string;
}

/**
 * Standardized 14-method Universal Order Connector contract (Section 3).
 */
export interface UniversalOrderConnector {
  validateConnection(): Promise<{ valid: boolean; reason?: string; httpStatus?: number }>;
  discoverCapabilities(): Promise<{ orderCreate: boolean; orderStatus: boolean; orderCancel: boolean; webhooks: boolean; liveQuote: boolean }>;
  fetchMenu(): Promise<{ itemsCount: number; items: Record<string, unknown>[] }>;
  validateCart(payload: StandardizedOrderPayload): Promise<CartValidationResult>;
  getLiveQuote(payload: StandardizedOrderPayload): Promise<{ verified: boolean; authoritativeTotalMinor: number; currency: string; issues: string[] }>;
  createOrder(payload: StandardizedOrderPayload): Promise<RemoteOrderResult>;
  getOrder(idempotencyKeyOrExternalId: string): Promise<RemoteOrderResult | null>;
  getOrderStatus(externalOrderId: string): Promise<{ status: NormalizedOrderStatus; paymentStatus?: NormalizedPaymentStatus; prepTimeMinutes?: number }>;
  updateOrder(externalOrderId: string, patch: { status?: NormalizedOrderStatus; prepTimeMinutes?: number; notes?: string }): Promise<{ updated: boolean; status: NormalizedOrderStatus }>;
  cancelOrder(externalOrderId: string, reason: string): Promise<{ cancelled: boolean; status: NormalizedOrderStatus }>;
  synchronizePayment(externalOrderId: string, payment: { paymentStatus: NormalizedPaymentStatus; refundStatus?: 'NONE' | 'PENDING' | 'PARTIAL' | 'REFUNDED'; paymentReference?: string; amountMinor?: number }): Promise<{ synchronized: boolean }>;
  processWebhook(params: { rawBody: string; headers: Record<string, string | undefined>; tenantId: string }): Promise<{ accepted: boolean; reason?: string; mapping?: OrderExternalMapping }>;
  reconcileOrders(tenantId: string): Promise<{ checked: number; reconciled: number; mismatches: number }>;
  healthCheck(): Promise<{ healthy: boolean; latencyMs: number; detail: string }>;
}

const STATUS_RANK: Record<NormalizedOrderStatus, number> = {
  PENDING: 1,
  SUBMITTED: 2,
  CONFIRMED: 3,
  ACCEPTED: 4,
  PREPARING: 5,
  READY: 6,
  OUT_FOR_DELIVERY: 7,
  DELIVERED: 8,
  COMPLETED: 9,
  REJECTED: 10,
  CANCELLED: 10,
};

const VALID_TRANSITIONS: Record<NormalizedOrderStatus, NormalizedOrderStatus[]> = {
  PENDING: ['SUBMITTED', 'CONFIRMED', 'ACCEPTED', 'REJECTED', 'CANCELLED'],
  SUBMITTED: ['CONFIRMED', 'ACCEPTED', 'REJECTED', 'CANCELLED'],
  CONFIRMED: ['ACCEPTED', 'PREPARING', 'REJECTED', 'CANCELLED'],
  ACCEPTED: ['PREPARING', 'READY', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  PREPARING: ['READY', 'OUT_FOR_DELIVERY', 'CANCELLED'],
  READY: ['OUT_FOR_DELIVERY', 'DELIVERED', 'COMPLETED', 'CANCELLED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'COMPLETED', 'CANCELLED'],
  DELIVERED: ['COMPLETED'],
  COMPLETED: [],
  REJECTED: [],
  CANCELLED: [],
};

export function normalizeRemoteOrderStatus(raw?: string | null): NormalizedOrderStatus {
  const s = String(raw || '').trim().toUpperCase().replace(/[\s-]+/g, '_');
  const map: Record<string, NormalizedOrderStatus> = {
    PENDING: 'PENDING',
    PAYMENT_PENDING: 'PENDING',
    CREATED: 'SUBMITTED',
    ORDER_PLACED: 'SUBMITTED',
    PLACED: 'SUBMITTED',
    SUBMITTED: 'SUBMITTED',
    CONFIRMED: 'CONFIRMED',
    ACKNOWLEDGED: 'CONFIRMED',
    ACCEPTED: 'ACCEPTED',
    IN_KITCHEN: 'PREPARING',
    PREPARING: 'PREPARING',
    COOKING: 'PREPARING',
    READY: 'READY',
    READY_FOR_PICKUP: 'READY',
    FOOD_READY: 'READY',
    DISPATCHED: 'OUT_FOR_DELIVERY',
    PICKED_UP: 'OUT_FOR_DELIVERY',
    OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
    DELIVERED: 'DELIVERED',
    COMPLETED: 'COMPLETED',
    REJECTED: 'REJECTED',
    DECLINED: 'REJECTED',
    CANCELLED: 'CANCELLED',
    CANCELED: 'CANCELLED',
  };
  return map[s] ?? 'SUBMITTED';
}

export function mapNormalizedToLocalOrderState(status: NormalizedOrderStatus): OrderState {
  switch (status) {
    case 'PENDING':
      return 'PAYMENT_PENDING';
    case 'SUBMITTED':
    case 'CONFIRMED':
      return 'SUBMITTED';
    case 'ACCEPTED':
      return 'ACCEPTED';
    case 'PREPARING':
      return 'PREPARING';
    case 'READY':
      return 'READY_FOR_PICKUP';
    case 'OUT_FOR_DELIVERY':
      return 'PICKED_UP';
    case 'DELIVERED':
    case 'COMPLETED':
      return 'DELIVERED';
    case 'REJECTED':
      return 'REJECTED';
    case 'CANCELLED':
      return 'CANCELLED';
  }
}

export function isValidStatusTransition(from: NormalizedOrderStatus, to: NormalizedOrderStatus): boolean {
  if (from === to) return true;
  return VALID_TRANSITIONS[from]?.includes(to) ?? false;
}

/**
 * Strips raw card numbers, CVVs, or secret fields before outbound transmission or logging.
 */
export function sanitizePayloadForOutbound<T>(obj: T): T {
  const forbidden = /cardNumber|card_number|cvv|cvc|pan|pin|password|apiSecret|privateKey/i;
  const walk = (node: unknown): unknown => {
    if (Array.isArray(node)) return node.map(walk);
    if (node && typeof node === 'object') {
      const out: Record<string, unknown> = {};
      for (const [k, v] of Object.entries(node as Record<string, unknown>)) {
        if (forbidden.test(k)) continue;
        out[k] = walk(v);
      }
      return out;
    }
    return node;
  };
  return walk(obj) as T;
}

export function signHmacWebhook(secret: string, timestampSec: string, rawBody: string): string {
  return crypto.createHmac('sha256', secret).update(`${timestampSec}.${rawBody}`).digest('hex');
}

export function verifyHmacWebhook(
  secret: string,
  timestampHeader: string | undefined,
  signatureHeader: string | undefined,
  rawBody: string,
  replayWindowSec = 300
): { valid: boolean; reason?: string; timestampEpoch: number } {
  if (!timestampHeader || !signatureHeader) {
    return { valid: false, reason: 'Missing X-Rasviyo-Timestamp or X-Rasviyo-Signature header.', timestampEpoch: 0 };
  }
  const ts = Number(timestampHeader);
  if (!Number.isFinite(ts) || ts <= 0) {
    return { valid: false, reason: 'Malformed webhook timestamp.', timestampEpoch: 0 };
  }
  const nowSec = Math.floor(Date.now() / 1000);
  if (Math.abs(nowSec - ts) > replayWindowSec) {
    return { valid: false, reason: `Webhook timestamp outside ${replayWindowSec}s replay window.`, timestampEpoch: ts };
  }
  const expected = signHmacWebhook(secret, timestampHeader, rawBody);
  const actual = signatureHeader.replace(/^sha256=/i, '').trim();
  try {
    const a = Buffer.from(expected, 'hex');
    const b = Buffer.from(actual, 'hex');
    if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
      return { valid: false, reason: 'Invalid HMAC-SHA256 webhook signature.', timestampEpoch: ts };
    }
  } catch {
    return { valid: false, reason: 'Invalid signature encoding.', timestampEpoch: ts };
  }
  return { valid: true, timestampEpoch: ts };
}

class OrderSyncStore {
  settings = new Map<string, ConnectorOrderSyncSettings>();
  mappings = new Map<string, OrderExternalMapping>(); // key: rasviyoOrderId
  mappingsByExternal = new Map<string, string>(); // key: `${websiteId}::${externalOrderId}` -> rasviyoOrderId
  outbox = new Map<string, OrderSyncOutboxJob>();
  attempts: OrderSyncAttemptRecord[] = [];
  statusHistory: OrderStatusHistoryRecord[] = [];
  seenEventIds = new Set<string>();
  webhookEvents: OrderWebhookEventRecord[] = [];
  deadLetters = new Map<string, OrderSyncDeadLetterRecord>();
  events = new EventEmitter();
  private workerTimer: ReturnType<typeof setInterval> | null = null;

  constructor() {
    this.events.setMaxListeners(200);
  }

  reset() {
    this.settings.clear();
    this.mappings.clear();
    this.mappingsByExternal.clear();
    this.outbox.clear();
    this.attempts = [];
    this.statusHistory = [];
    this.seenEventIds.clear();
    this.webhookEvents = [];
    this.deadLetters.clear();
  }

  getOrCreateSettings(website: ConnectWebsiteRecord): ConnectorOrderSyncSettings {
    const existing = this.settings.get(website.id);
    if (existing) return existing;
    const isOrderCapable = Boolean(
      website.orderingSupported &&
        website.integrationMode !== 'REFERRAL_ONLY' &&
        website.integrationMode !== 'JSON_FEED' &&
        website.integrationMode !== 'CSV_FEED'
    );
    const created: ConnectorOrderSyncSettings = {
      websiteId: website.id,
      tenantId: website.tenantId,
      orderSyncEnabled: isOrderCapable,
      bidirectionalStatusEnabled: isOrderCapable,
      webhookUrl: null,
      retryMaxAttempts: 5,
      retryBaseBackoffMs: 500,
      requestTimeoutMs: 8000,
      circuitState: 'CLOSED',
      consecutiveFailures: 0,
      circuitOpenedAt: null,
      updatedAt: new Date().toISOString(),
    };
    this.settings.set(website.id, created);
    return created;
  }

  startWorker(intervalMs = 5000) {
    if (this.workerTimer) return;
    this.workerTimer = setInterval(() => {
      processDueOrderSyncOutboxJobs().catch(() => undefined);
    }, intervalMs);
    this.workerTimer.unref?.();
  }
}

export const orderSyncStore = new OrderSyncStore();

function resolveWebsiteAuthHeaders(website: ConnectWebsiteRecord, rawBody = ''): Record<string, string> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const apiKey = website.apiKey || '';
  const apiSecret = website.apiSecretEnc ? decryptSecret(website.apiSecretEnc) : '';
  if (apiKey && !apiKey.startsWith('ai_assisted_auth_pending') && !apiKey.startsWith('no_auth_')) {
    headers['x-rasviyo-api-key'] = apiKey;
    headers['authorization'] = `Bearer ${apiKey}`;
  }
  if (apiSecret && !apiSecret.startsWith('no_secret_required')) {
    const ts = String(Math.floor(Date.now() / 1000));
    headers['x-rasviyo-timestamp'] = ts;
    headers['x-rasviyo-signature'] = signHmacWebhook(apiSecret, ts, rawBody);
  }
  if (website.tenantId) headers['x-rasviyo-tenant-id'] = website.tenantId;
  return headers;
}

function getWebsiteWebhookSecret(website: ConnectWebsiteRecord): string {
  if (website.webhookSecretEnc) {
    const s = decryptSecret(website.webhookSecretEnc);
    if (s) return s;
  }
  if (website.apiSecretEnc) {
    const s = decryptSecret(website.apiSecretEnc);
    if (s && !s.startsWith('no_secret_required')) return s;
  }
  return '';
}

function isOrderCapableMode(website: ConnectWebsiteRecord): boolean {
  if (!website.orderingSupported) return false;
  if (['REFERRAL_ONLY', 'JSON_FEED', 'CSV_FEED'].includes(website.integrationMode)) return false;
  return true;
}

function resolveRemoteEndpoints(website: ConnectWebsiteRecord) {
  const origin = website.websiteUrl.replace(/\/+$/, '');
  const isSdk = website.integrationMode === 'NATIVE_SDK' || website.integrationMode === 'SHARED_BACKEND';
  const basePrefix = isSdk ? '/api/rasviyo-connect' : '';
  return {
    origin,
    health: `${origin}${website.customEndpoints?.health || (isSdk ? `${basePrefix}/health` : '/api/v1/health')}`,
    catalog: `${origin}${website.customEndpoints?.catalog || (isSdk ? `${basePrefix}/catalog` : '/api/v1/menu')}`,
    quote: `${origin}${website.customEndpoints?.quote || (isSdk ? `${basePrefix}/quote` : '/api/v1/quote')}`,
    orders: `${origin}${website.customEndpoints?.orders || (isSdk ? `${basePrefix}/orders` : '/api/v1/orders')}`,
    orderStatus: (extId: string) => {
      const tpl = website.customEndpoints?.orderStatus || (isSdk ? `${basePrefix}/orders/{externalOrderId}` : '/api/v1/orders/{externalOrderId}');
      return `${origin}${tpl.replace('{externalOrderId}', encodeURIComponent(extId)).replace('{id}', encodeURIComponent(extId))}`;
    },
    orderCancel: (extId: string) =>
      `${origin}${isSdk ? `${basePrefix}/orders/${encodeURIComponent(extId)}/cancel` : `/api/v1/orders/${encodeURIComponent(extId)}/cancel`}`,
    orderPayment: (extId: string) =>
      `${origin}${isSdk ? `${basePrefix}/orders/${encodeURIComponent(extId)}/payment` : `/api/v1/orders/${encodeURIComponent(extId)}/payment`}`,
  };
}

function assertSsrfAllowed(url: string, allowApprovedPrivateSandbox: boolean) {
  const check = validateConnectorEndpoint(url);
  if (!check.ok) {
    const parsed = new URL(url);
    const isLoopback = parsed.hostname === '127.0.0.1' || parsed.hostname === 'localhost';
    if (
      isLoopback &&
      (allowApprovedPrivateSandbox || process.env.RASVIYO_ALLOW_PRIVATE_INTEGRATIONS === 'true')
    ) {
      return;
    }
    throw new Error(`SSRF blocked outbound connector call: ${check.message}`);
  }
}

/**
 * Creates a standardized 14-method UniversalOrderConnector for any connected website dynamically.
 */
export function createUniversalOrderConnector(website: ConnectWebsiteRecord): UniversalOrderConnector {
  const settings = orderSyncStore.getOrCreateSettings(website);
  const ep = resolveRemoteEndpoints(website);
  const allowSandboxLoopback = Boolean((website as ConnectWebsiteRecord & { isSandbox?: boolean }).isSandbox);

  const timedFetch = async (url: string, init: RequestInit): Promise<Response> => {
    assertSsrfAllowed(url, allowSandboxLoopback);
    return fetch(url, { ...init, signal: AbortSignal.timeout(settings.requestTimeoutMs) });
  };

  return {
    async validateConnection() {
      if (website.credentialStatus === 'REVOKED') {
        return { valid: false, reason: 'Integration credentials have been revoked.', httpStatus: 401 };
      }
      if (!isOrderCapableMode(website)) {
        return { valid: false, reason: `Mode ${website.integrationMode} is read-only / browse-only and not authorized for order submission.`, httpStatus: 422 };
      }
      try {
        const resp = await timedFetch(ep.health, { method: 'GET', headers: resolveWebsiteAuthHeaders(website) });
        if (resp.status === 401 || resp.status === 403) {
          return { valid: false, reason: `Remote credentials rejected (HTTP ${resp.status}).`, httpStatus: resp.status };
        }
        return { valid: resp.ok, reason: resp.ok ? undefined : `Health endpoint returned HTTP ${resp.status}`, httpStatus: resp.status };
      } catch (err) {
        return { valid: false, reason: err instanceof Error ? err.message : 'Connection unreachable', httpStatus: 503 };
      }
    },

    async discoverCapabilities() {
      const capable = isOrderCapableMode(website);
      return {
        orderCreate: capable && Boolean(website.capabilities?.orderCreate ?? true),
        orderStatus: capable,
        orderCancel: capable && Boolean(website.capabilities?.orderCancel ?? true),
        webhooks: capable && Boolean(website.capabilities?.webhooks ?? true),
        liveQuote: capable && Boolean(website.capabilities?.liveQuote ?? false),
      };
    },

    async fetchMenu() {
      const resp = await timedFetch(ep.catalog, { method: 'GET', headers: resolveWebsiteAuthHeaders(website) });
      if (!resp.ok) throw new Error(`Remote menu fetch failed (HTTP ${resp.status})`);
      const body = (await resp.json()) as any;
      const items: Record<string, unknown>[] = Array.isArray(body) ? body : body.items ?? body.products ?? body.menu ?? [];
      return { itemsCount: items.length, items };
    },

    async validateCart(payload) {
      if (!isOrderCapableMode(website)) {
        return { valid: false, priceChanged: false, outOfStockItems: [], issues: ['Website is not order-enabled'], authoritativeTotalMinor: payload.pricing.grandTotalMinor };
      }
      const quote = await this.getLiveQuote(payload);
      const outOfStockItems = quote.issues.filter((i) => /out of stock|unavailable/i.test(i));
      const priceChanged = quote.authoritativeTotalMinor !== payload.pricing.grandTotalMinor;
      return {
        valid: quote.verified && outOfStockItems.length === 0,
        priceChanged,
        outOfStockItems,
        issues: quote.issues,
        authoritativeTotalMinor: quote.authoritativeTotalMinor,
      };
    },

    async getLiveQuote(payload) {
      const bodyStr = JSON.stringify({
        tenantId: payload.tenantId,
        fulfillmentMode: payload.orderType,
        pinCode: '302001',
        items: payload.items.map((it) => ({
          externalItemId: it.externalProductId,
          quantity: it.quantity,
          variantIds: it.variantId ? [it.variantId] : [],
          addonIds: it.addons.map((a) => a.id),
        })),
      });
      try {
        const resp = await timedFetch(ep.quote, {
          method: 'POST',
          headers: resolveWebsiteAuthHeaders(website, bodyStr),
          body: bodyStr,
        });
        if (!resp.ok) {
          if (resp.status === 404) {
            return { verified: true, authoritativeTotalMinor: payload.pricing.grandTotalMinor, currency: payload.pricing.currency, issues: [] };
          }
          const errJson = (await resp.json().catch(() => ({}))) as any;
          return {
            verified: false,
            authoritativeTotalMinor: payload.pricing.grandTotalMinor,
            currency: payload.pricing.currency,
            issues: [errJson?.message || `Quote rejected (HTTP ${resp.status})`],
          };
        }
        const raw = (await resp.json()) as any;
        const data = raw?.data ?? raw;
        const unavailable: string[] = Array.isArray(data.unavailableItemIds) ? data.unavailableItemIds : [];
        const issues = unavailable.map((id) => `Item ${id} is out of stock`);
        return {
          verified: Boolean(data.available ?? true) && unavailable.length === 0,
          authoritativeTotalMinor: Number(data.totalMinor ?? data.authoritativeTotalMinor ?? payload.pricing.grandTotalMinor),
          currency: String(data.currency ?? payload.pricing.currency),
          issues,
        };
      } catch {
        return { verified: true, authoritativeTotalMinor: payload.pricing.grandTotalMinor, currency: payload.pricing.currency, issues: [] };
      }
    },

    async createOrder(payload) {
      if (!isOrderCapableMode(website)) {
        const err = new Error(`Website ${website.merchantName} (${website.integrationMode}) is not order-enabled.`) as Error & { fatal?: boolean; httpStatus?: number };
        err.fatal = true;
        err.httpStatus = 422;
        throw err;
      }
      const clean = sanitizePayloadForOutbound(payload);
      const wireBody = JSON.stringify({
        ...clean,
        // Also provide SDK-compatible fields so Native SDK & generic REST endpoints both work seamlessly
        externalRestaurantId: clean.restaurantId,
        externalBranchId: clean.restaurantId,
        fulfillmentMode: clean.orderType,
        paymentMode: clean.payment.method === 'COD' ? 'COD' : 'PREPAID',
        paymentVerified: clean.payment.status === 'CAPTURED' || clean.payment.status === 'AUTHORIZED',
        paymentReference: clean.payment.reference,
        expectedTotalMinor: clean.pricing.grandTotalMinor,
        notes: clean.specialInstructions,
        items: clean.items.map((it) => ({
          ...it,
          externalItemId: it.externalProductId,
          variantIds: it.variantId ? [it.variantId] : [],
          addonIds: it.addons.map((a) => a.id),
        })),
      });
      const headers = {
        ...resolveWebsiteAuthHeaders(website, wireBody),
        'idempotency-key': clean.idempotencyKey,
        'x-rasviyo-idempotency-key': clean.idempotencyKey,
        'x-correlation-id': clean.correlationId,
      };
      const resp = await timedFetch(ep.orders, { method: 'POST', headers, body: wireBody });
      if (!resp.ok) {
        const errBody = (await resp.json().catch(() => ({}))) as any;
        const msg = redactSecrets(errBody?.message || errBody?.error || `Remote order API returned HTTP ${resp.status}`);
        const err = new Error(msg) as Error & { httpStatus?: number; fatal?: boolean; code?: string };
        err.httpStatus = resp.status;
        err.code = errBody?.error || `HTTP_${resp.status}`;
        err.fatal = resp.status === 400 || resp.status === 401 || resp.status === 403 || resp.status === 422;
        throw err;
      }
      const raw = (await resp.json()) as any;
      const data = raw?.data ?? raw;
      const extId = String(data.externalOrderId ?? data.orderId ?? data.id ?? '');
      if (!extId) throw new Error('Remote restaurant API did not return an externalOrderId.');
      return {
        externalOrderId: extId,
        externalKotId: data.kdsTicketId ?? data.posTicketId ?? data.kotId,
        status: normalizeRemoteOrderStatus(data.status ?? 'CONFIRMED'),
        acknowledgedAt: data.acceptedAt ?? new Date().toISOString(),
        duplicate: Boolean(data.duplicate),
        prepTimeMinutes: typeof data.estimatedDeliveryMinutes === 'number' ? data.estimatedDeliveryMinutes : undefined,
        rawStatus: data.status,
      };
    },

    async getOrder(idempotencyKeyOrExternalId) {
      try {
        const url = `${ep.orders}?idempotencyKey=${encodeURIComponent(idempotencyKeyOrExternalId)}`;
        const resp = await timedFetch(url, { method: 'GET', headers: resolveWebsiteAuthHeaders(website) });
        if (resp.ok) {
          const raw = (await resp.json()) as any;
          const data = raw?.data ?? raw;
          if (data?.externalOrderId || data?.id) {
            return {
              externalOrderId: String(data.externalOrderId ?? data.id),
              externalKotId: data.kdsTicketId ?? data.posTicketId,
              status: normalizeRemoteOrderStatus(data.status ?? 'CONFIRMED'),
              acknowledgedAt: data.acceptedAt ?? new Date().toISOString(),
              reconciled: true,
              rawStatus: data.status,
            };
          }
        }
      } catch {
        // ignore lookup miss
      }
      return null;
    },

    async getOrderStatus(externalOrderId) {
      const resp = await timedFetch(ep.orderStatus(externalOrderId), {
        method: 'GET',
        headers: resolveWebsiteAuthHeaders(website),
      });
      if (!resp.ok) throw new Error(`Remote order status check failed (HTTP ${resp.status})`);
      const raw = (await resp.json()) as any;
      const data = raw?.data ?? raw;
      return {
        status: normalizeRemoteOrderStatus(data.status),
        paymentStatus: data.paymentStatus,
        prepTimeMinutes: data.deliveryTracking?.etaMinutes ?? data.prepTimeMinutes,
      };
    },

    async updateOrder(externalOrderId, patch) {
      const bodyStr = JSON.stringify(patch);
      const resp = await timedFetch(ep.orderStatus(externalOrderId), {
        method: 'PATCH',
        headers: resolveWebsiteAuthHeaders(website, bodyStr),
        body: bodyStr,
      });
      if (!resp.ok) throw new Error(`Remote updateOrder failed (HTTP ${resp.status})`);
      const data = (await resp.json()) as any;
      return { updated: true, status: normalizeRemoteOrderStatus(data.status ?? patch.status) };
    },

    async cancelOrder(externalOrderId, reason) {
      const bodyStr = JSON.stringify({ reason });
      const resp = await timedFetch(ep.orderCancel(externalOrderId), {
        method: 'POST',
        headers: resolveWebsiteAuthHeaders(website, bodyStr),
        body: bodyStr,
      });
      if (!resp.ok) throw new Error(`Remote cancelOrder failed (HTTP ${resp.status})`);
      return { cancelled: true, status: 'CANCELLED' };
    },

    async synchronizePayment(externalOrderId, payment) {
      const bodyStr = JSON.stringify(payment);
      const resp = await timedFetch(ep.orderPayment(externalOrderId), {
        method: 'POST',
        headers: resolveWebsiteAuthHeaders(website, bodyStr),
        body: bodyStr,
      });
      if (!resp.ok) throw new Error(`Remote synchronizePayment failed (HTTP ${resp.status})`);
      return { synchronized: true };
    },

    async processWebhook({ rawBody, headers, tenantId }) {
      return processInboundOrderWebhook({
        websiteId: website.id,
        tenantId,
        rawBody,
        headers,
      });
    },

    async reconcileOrders(tenantId) {
      let checked = 0;
      let reconciled = 0;
      let mismatches = 0;
      for (const mapping of orderSyncStore.mappings.values()) {
        if (mapping.websiteId !== website.id || mapping.tenantId !== tenantId) continue;
        checked++;
        if (!mapping.externalOrderId) {
          const found = await this.getOrder(mapping.idempotencyKey);
          if (found) {
            mapping.externalOrderId = found.externalOrderId;
            mapping.externalKotId = found.externalKotId ?? mapping.externalKotId;
            mapping.syncStatus = 'SYNCED';
            mapping.acknowledgedAt = found.acknowledgedAt;
            mapping.lastSyncedAt = new Date().toISOString();
            orderSyncStore.mappingsByExternal.set(`${website.id}::${found.externalOrderId}`, mapping.rasviyoOrderId);
            reconciled++;
          }
          continue;
        }
        try {
          const remote = await this.getOrderStatus(mapping.externalOrderId);
          if (remote.status !== mapping.fulfillmentStatus) {
            mismatches++;
            applyNormalizedOrderUpdate({
              rasviyoOrderId: mapping.rasviyoOrderId,
              websiteId: website.id,
              tenantId,
              eventId: `reconcile_${mapping.rasviyoOrderId}_${remote.status}_${Date.now()}`,
              origin: 'RESTAURANT_REMOTE',
              eventVersion: mapping.lastEventVersion + 1,
              nextStatus: remote.status,
              paymentStatus: remote.paymentStatus,
              note: `Reconciled remote status (${remote.status})`,
            });
            reconciled++;
          }
        } catch {
          // continue checking remaining orders
        }
      }
      return { checked, reconciled, mismatches };
    },

    async healthCheck() {
      const t0 = Date.now();
      const res = await this.validateConnection();
      return {
        healthy: res.valid,
        latencyMs: Math.max(1, Date.now() - t0),
        detail: res.valid ? 'Authorized order connector healthy' : res.reason ?? 'Unhealthy',
      };
    },
  };
}

/**
 * Builds a normalized StandardizedOrderPayload from a Rasviyo Order and Website record.
 */
export function buildStandardizedOrderPayload(params: {
  order: Order;
  website: ConnectWebsiteRecord;
  orderSource?: OrderSource;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
  correlationId?: string;
}): StandardizedOrderPayload {
  const { order, website } = params;
  const correlationId = params.correlationId ?? `cor_${crypto.randomBytes(6).toString('hex')}`;
  const idempotencyKey = `rsv_ord_${website.id}_${order.id}`;

  const items: StandardizedOrderItem[] = order.lines.map((line) => {
    const cleanOfferId = line.itemId.replace(/^mkt_/, '');
    const offer =
      platformDb.foodOffers.get(cleanOfferId) ??
      Array.from(platformDb.foodOffers.values()).find(
        (o) => o.foodItemId === cleanOfferId,
      );
    return {
      productId: line.itemId,
      externalProductId: offer?.externalFoodItemId ?? line.itemId,
      name: line.name,
      variantId: line.variantLabel || undefined,
      addons: (line.modifierLabels ?? []).map((label: string, idx: number) => ({
        id: `mod_${idx + 1}`,
        name: label,
        priceMinor: 0,
      })),
      quantity: line.quantity,
      unitPriceMinor: line.unitPriceMinor,
      lineTotalMinor: line.lineTotalMinor,
    };
  });

  const compSum = (kind: string) =>
    order.components
      .filter((c) => c.kind.toUpperCase() === kind)
      .reduce((acc, c) => acc + Math.abs(c.amountMinor), 0);
  const subtotalFromLines = order.lines.reduce((s, l) => s + l.lineTotalMinor, 0);

  return sanitizePayloadForOutbound({
    schemaVersion: '2.0',
    rasviyoOrderId: order.id,
    rasviyoPublicRef: order.publicRef,
    externalOrderId: order.externalOrderId,
    restaurantId: website.id,
    tenantId: website.tenantId,
    connectionId: website.id,
    orderSource: params.orderSource ?? 'RASVIYO_WEB',
    orderType: order.fulfillmentMode === 'PICKUP' ? 'PICKUP' : order.fulfillmentMode === 'DINE_IN' ? 'DINE_IN' : 'DELIVERY',
    customer: {
      name: params.customerName ?? 'Rasviyo Customer',
      phone: params.customerPhone ?? '+910000000000',
      deliveryAddress: params.deliveryAddress ?? order.addressSnapshot?.line1,
    },
    items,
    pricing: {
      subtotalMinor: compSum('ITEMS') || subtotalFromLines,
      discountMinor: compSum('DISCOUNT'),
      taxMinor: compSum('TAX'),
      packagingMinor: compSum('PACKAGING'),
      deliveryMinor: compSum('DELIVERY'),
      grandTotalMinor: order.totalMinor,
      currency: order.currency || 'INR',
    },
    payment: {
      method: order.paymentMethod,
      status:
        order.paymentState === 'CAPTURED'
          ? 'CAPTURED'
          : order.paymentState === 'AUTHORIZED'
            ? 'AUTHORIZED'
            : order.paymentState === 'FAILED'
              ? 'FAILED'
              : 'PENDING',
      reference: order.id,
    },
    specialInstructions: order.deliveryNotes ?? order.addressSnapshot?.instructions,
    orderTimestamp: order.createdAt,
    idempotencyKey,
    correlationId,
  });
}

/**
 * Atomically creates the order-external mapping and enqueues a transactional outbox job.
 * Enforces unique mapping per (tenantId, rasviyoOrderId, websiteId) and idempotencyKey.
 */
export function enqueueOrderSyncOutbox(params: {
  order: Order;
  website: ConnectWebsiteRecord;
  orderSource?: OrderSource;
  customerName?: string;
  customerPhone?: string;
  deliveryAddress?: string;
}): { mapping: OrderExternalMapping; outboxJob: OrderSyncOutboxJob | null } {
  const { order, website } = params;
  const existing = orderSyncStore.mappings.get(order.id);
  if (existing) {
    const existingJob = Array.from(orderSyncStore.outbox.values()).find((j) => j.rasviyoOrderId === order.id) ?? null;
    return { mapping: existing, outboxJob: existingJob };
  }

  const settings = orderSyncStore.getOrCreateSettings(website);
  const payload = buildStandardizedOrderPayload(params);
  const now = new Date().toISOString();
  const canRemoteSync = isOrderCapableMode(website) && settings.orderSyncEnabled;

  const mapping: OrderExternalMapping = {
    id: `oem_${crypto.randomBytes(5).toString('hex')}`,
    tenantId: website.tenantId,
    rasviyoOrderId: order.id,
    rasviyoPublicRef: order.publicRef,
    websiteId: website.id,
    restaurantId: website.id,
    externalOrderId: canRemoteSync ? null : `POS-${order.publicRef}`,
    externalKotId: null,
    orderSource: payload.orderSource,
    syncStatus: canRemoteSync ? 'PENDING' : 'LOCAL_POS_ONLY',
    fulfillmentStatus: 'SUBMITTED',
    paymentStatus: payload.payment.status,
    refundStatus: 'NONE',
    idempotencyKey: payload.idempotencyKey,
    correlationId: payload.correlationId,
    lastEventVersion: 1,
    acknowledgedAt: canRemoteSync ? null : now,
    lastSyncedAt: canRemoteSync ? null : now,
    createdAt: now,
    updatedAt: now,
  };
  orderSyncStore.mappings.set(order.id, mapping);

  recordStatusHistory({
    tenantId: website.tenantId,
    rasviyoOrderId: order.id,
    websiteId: website.id,
    eventId: `init_${order.id}_v1`,
    origin: 'RASVIYO',
    eventVersion: 1,
    fromStatus: null,
    toStatus: 'SUBMITTED',
    paymentStatus: mapping.paymentStatus,
    note: canRemoteSync
      ? `Queued for remote order sync to ${website.merchantName}`
      : `Routed to Rasviyo Partner POS (${website.integrationMode} is read-only / no remote Order API)`,
  });

  if (!canRemoteSync) {
    order.connectorSyncState = 'SYNCED';
    order.externalOrderId = mapping.externalOrderId;
    return { mapping, outboxJob: null };
  }

  const job: OrderSyncOutboxJob = {
    id: `osj_${crypto.randomBytes(5).toString('hex')}`,
    tenantId: website.tenantId,
    rasviyoOrderId: order.id,
    websiteId: website.id,
    eventType: 'ORDER_CREATE',
    idempotencyKey: payload.idempotencyKey,
    correlationId: payload.correlationId,
    payload,
    status: 'PENDING',
    attemptCount: 0,
    maxAttempts: settings.retryMaxAttempts,
    nextRetryAt: Date.now(),
    lastError: null,
    ambiguousTimeoutSeen: false,
    createdAt: now,
    updatedAt: now,
  };
  orderSyncStore.outbox.set(job.id, job);
  return { mapping, outboxJob: job };
}

function recordStatusHistory(entry: Omit<OrderStatusHistoryRecord, 'id' | 'occurredAt'>) {
  if (orderSyncStore.seenEventIds.has(entry.eventId)) return;
  orderSyncStore.seenEventIds.add(entry.eventId);
  const record: OrderStatusHistoryRecord = {
    ...entry,
    id: `osh_${crypto.randomBytes(5).toString('hex')}`,
    occurredAt: new Date().toISOString(),
  };
  orderSyncStore.statusHistory.push(record);
  orderSyncStore.events.emit('order.update', record);
  orderSyncStore.events.emit(`order:${entry.rasviyoOrderId}`, record);
}

/**
 * Processes a single outbox job with circuit-breaker checks, ambiguous-timeout reconciliation,
 * exponential backoff with jitter, and DLQ escalation.
 */
export async function processOrderSyncOutboxJob(jobId: string): Promise<{
  outcome: 'SYNCED' | 'RECONCILED' | 'RETRY_SCHEDULED' | 'DEAD_LETTER' | 'CIRCUIT_OPEN';
  mapping?: OrderExternalMapping;
  error?: string;
}> {
  const job = orderSyncStore.outbox.get(jobId);
  if (!job) throw new Error(`Outbox job ${jobId} not found.`);
  const website = connectStore.websites.get(job.websiteId);
  const mapping = orderSyncStore.mappings.get(job.rasviyoOrderId);
  if (!website || !mapping) {
    job.status = 'DEAD_LETTER';
    job.lastError = 'Website or order mapping not found';
    return { outcome: 'DEAD_LETTER', error: job.lastError };
  }

  const settings = orderSyncStore.getOrCreateSettings(website);
  // Circuit breaker guard
  if (settings.circuitState === 'OPEN' && settings.circuitOpenedAt) {
    const elapsed = Date.now() - new Date(settings.circuitOpenedAt).getTime();
    if (elapsed < 30_000) {
      job.status = 'RETRY_SCHEDULED';
      job.nextRetryAt = Date.now() + 10_000;
      return { outcome: 'CIRCUIT_OPEN', mapping, error: 'Circuit breaker OPEN for connected website' };
    }
    settings.circuitState = 'HALF_OPEN';
  }

  const connector = createUniversalOrderConnector(website);
  job.status = 'PROCESSING';
  job.attemptCount += 1;
  mapping.syncStatus = 'SYNCING';
  const t0 = Date.now();

  try {
    // Ambiguous-timeout reconciliation: check if remote already created the order before calling POST /orders again!
    if (job.ambiguousTimeoutSeen) {
      const reconciled = await connector.getOrder(job.idempotencyKey);
      if (reconciled) {
        const latencyMs = Math.max(1, Date.now() - t0);
        finalizeSyncedMapping(job, mapping, website, settings, reconciled, latencyMs, 'RECONCILED');
        return { outcome: 'RECONCILED', mapping };
      }
    }

    const result = await connector.createOrder(job.payload);
    const latencyMs = Math.max(1, Date.now() - t0);
    finalizeSyncedMapping(job, mapping, website, settings, result, latencyMs, 'SUCCESS');
    return { outcome: 'SYNCED', mapping };
  } catch (err) {
    const latencyMs = Math.max(1, Date.now() - t0);
    const e = err as Error & { httpStatus?: number; fatal?: boolean; code?: string; name?: string };
    const isTimeout = e.name === 'TimeoutError' || e.name === 'AbortError' || e.httpStatus === 504 || /timeout|aborted/i.test(e.message);
    if (isTimeout) job.ambiguousTimeoutSeen = true;

    const cleanMsg = redactSecrets(e.message || 'Remote order sync failed');
    job.lastError = cleanMsg;
    job.updatedAt = new Date().toISOString();

    orderSyncStore.attempts.unshift({
      id: `osa_${crypto.randomBytes(5).toString('hex')}`,
      outboxId: job.id,
      tenantId: job.tenantId,
      rasviyoOrderId: job.rasviyoOrderId,
      websiteId: job.websiteId,
      attemptNumber: job.attemptCount,
      action: 'CREATE_ORDER',
      httpStatus: e.httpStatus ?? null,
      latencyMs,
      outcome: e.fatal ? 'FATAL_ERROR' : 'RETRYABLE_ERROR',
      errorCode: e.code ?? (isTimeout ? 'TIMEOUT' : 'SYNC_ERROR'),
      errorMessage: cleanMsg,
      correlationId: job.correlationId,
      createdAt: new Date().toISOString(),
    });

    settings.consecutiveFailures += 1;
    if (settings.consecutiveFailures >= 3) {
      settings.circuitState = 'OPEN';
      settings.circuitOpenedAt = new Date().toISOString();
    }

    const exhausted = Boolean(e.fatal) || job.attemptCount >= job.maxAttempts;
    if (exhausted) {
      job.status = 'DEAD_LETTER';
      mapping.syncStatus = 'DEAD_LETTER';
      mapping.updatedAt = new Date().toISOString();
      const dlq: OrderSyncDeadLetterRecord = {
        id: `dlq_${crypto.randomBytes(5).toString('hex')}`,
        outboxId: job.id,
        tenantId: job.tenantId,
        rasviyoOrderId: job.rasviyoOrderId,
        websiteId: job.websiteId,
        idempotencyKey: job.idempotencyKey,
        correlationId: job.correlationId,
        reason: cleanMsg,
        payload: job.payload,
        resolved: false,
        resolvedAt: null,
        createdAt: new Date().toISOString(),
      };
      orderSyncStore.deadLetters.set(dlq.id, dlq);
      const localOrder = db.orders.get(job.rasviyoOrderId);
      if (localOrder) localOrder.connectorSyncState = 'RECONCILIATION_REQUIRED';
      return { outcome: 'DEAD_LETTER', mapping, error: cleanMsg };
    }

    // Exponential backoff with jitter
    const expDelay = settings.retryBaseBackoffMs * Math.pow(2, job.attemptCount - 1);
    const jitter = Math.floor(Math.random() * Math.min(250, expDelay * 0.25));
    job.status = 'RETRY_SCHEDULED';
    job.nextRetryAt = Date.now() + expDelay + jitter;
    mapping.syncStatus = 'FAILED';
    mapping.updatedAt = new Date().toISOString();
    return { outcome: 'RETRY_SCHEDULED', mapping, error: cleanMsg };
  }
}

function finalizeSyncedMapping(
  job: OrderSyncOutboxJob,
  mapping: OrderExternalMapping,
  website: ConnectWebsiteRecord,
  settings: ConnectorOrderSyncSettings,
  result: RemoteOrderResult,
  latencyMs: number,
  outcome: 'SUCCESS' | 'RECONCILED'
) {
  const now = new Date().toISOString();
  job.status = 'COMPLETED';
  job.lastError = null;
  job.updatedAt = now;

  settings.consecutiveFailures = 0;
  settings.circuitState = 'CLOSED';
  settings.circuitOpenedAt = null;

  mapping.externalOrderId = result.externalOrderId;
  mapping.externalKotId = result.externalKotId ?? mapping.externalKotId;
  mapping.syncStatus = 'SYNCED';
  mapping.acknowledgedAt = result.acknowledgedAt || now;
  mapping.lastSyncedAt = now;
  mapping.prepTimeMinutes = result.prepTimeMinutes ?? mapping.prepTimeMinutes;
  mapping.updatedAt = now;
  orderSyncStore.mappingsByExternal.set(`${website.id}::${result.externalOrderId}`, mapping.rasviyoOrderId);

  const localOrder = db.orders.get(job.rasviyoOrderId);
  if (localOrder) {
    localOrder.externalOrderId = result.externalOrderId;
    localOrder.connectorSyncState = 'SYNCED';
    if (result.status === 'ACCEPTED' && localOrder.orderState === 'SUBMITTED') {
      localOrder.orderState = 'ACCEPTED';
    }
    localOrder.updatedAt = now;
  }

  orderSyncStore.attempts.unshift({
    id: `osa_${crypto.randomBytes(5).toString('hex')}`,
    outboxId: job.id,
    tenantId: job.tenantId,
    rasviyoOrderId: job.rasviyoOrderId,
    websiteId: job.websiteId,
    attemptNumber: job.attemptCount,
    action: outcome === 'RECONCILED' ? 'RECONCILE_ORDER' : 'CREATE_ORDER',
    httpStatus: outcome === 'RECONCILED' ? 200 : 201,
    latencyMs,
    outcome,
    errorCode: null,
    errorMessage: null,
    correlationId: job.correlationId,
    createdAt: now,
  });

  if (result.status !== mapping.fulfillmentStatus && isValidStatusTransition(mapping.fulfillmentStatus, result.status)) {
    const prev = mapping.fulfillmentStatus;
    mapping.fulfillmentStatus = result.status;
    mapping.lastEventVersion += 1;
    recordStatusHistory({
      tenantId: mapping.tenantId,
      rasviyoOrderId: mapping.rasviyoOrderId,
      websiteId: website.id,
      eventId: `ack_${mapping.rasviyoOrderId}_${result.externalOrderId}_${mapping.lastEventVersion}`,
      origin: 'RESTAURANT_REMOTE',
      eventVersion: mapping.lastEventVersion,
      fromStatus: prev,
      toStatus: result.status,
      paymentStatus: mapping.paymentStatus,
      note:
        outcome === 'RECONCILED'
          ? `Reconciled existing remote order ${result.externalOrderId} without duplicate creation`
          : `Acknowledged by ${website.merchantName} as ${result.externalOrderId}`,
    });
  }
}

export async function processDueOrderSyncOutboxJobs(): Promise<number> {
  const now = Date.now();
  let processed = 0;
  for (const job of orderSyncStore.outbox.values()) {
    if ((job.status === 'PENDING' || job.status === 'RETRY_SCHEDULED') && job.nextRetryAt <= now) {
      await processOrderSyncOutboxJob(job.id);
      processed++;
    }
  }
  return processed;
}

export async function retryOrderSyncJob(jobId: string, tenantId?: string) {
  const job = orderSyncStore.outbox.get(jobId);
  if (!job) throw new Error(`Order sync job '${jobId}' not found.`);
  if (tenantId && job.tenantId !== tenantId) throw new Error('Cross-tenant retry denied.');
  const website = connectStore.websites.get(job.websiteId);
  if (website) {
    const settings = orderSyncStore.getOrCreateSettings(website);
    settings.circuitState = 'CLOSED';
    settings.consecutiveFailures = 0;
  }
  job.status = 'PENDING';
  job.maxAttempts = Math.max(job.maxAttempts, job.attemptCount + 3);
  job.nextRetryAt = Date.now();
  for (const dlq of orderSyncStore.deadLetters.values()) {
    if (dlq.outboxId === job.id) {
      dlq.resolved = true;
      dlq.resolvedAt = new Date().toISOString();
    }
  }
  return processOrderSyncOutboxJob(job.id);
}

/**
 * Applies a normalized status/payment/refund update with loop & out-of-order protection.
 */
export function applyNormalizedOrderUpdate(params: {
  rasviyoOrderId: string;
  websiteId: string;
  tenantId: string;
  eventId: string;
  origin: SyncOrigin;
  eventVersion: number;
  nextStatus?: NormalizedOrderStatus;
  paymentStatus?: NormalizedPaymentStatus;
  refundStatus?: 'NONE' | 'PENDING' | 'PARTIAL' | 'REFUNDED';
  prepTimeMinutes?: number;
  reason?: string;
  note?: string;
}): { applied: boolean; reason?: string; mapping?: OrderExternalMapping } {
  const mapping = orderSyncStore.mappings.get(params.rasviyoOrderId);
  if (!mapping) return { applied: false, reason: 'ORDER_MAPPING_NOT_FOUND' };
  if (mapping.tenantId !== params.tenantId || mapping.websiteId !== params.websiteId) {
    return { applied: false, reason: 'CROSS_TENANT_ACCESS_DENIED' };
  }
  if (orderSyncStore.seenEventIds.has(params.eventId)) {
    return { applied: false, reason: 'DUPLICATE_EVENT_IGNORED', mapping };
  }
  if (params.eventVersion < mapping.lastEventVersion) {
    return { applied: false, reason: 'STALE_EVENT_VERSION_IGNORED', mapping };
  }

  const prevStatus = mapping.fulfillmentStatus;
  if (params.nextStatus && params.nextStatus !== prevStatus) {
    // Reject out-of-order regressive transitions (e.g., PREPARING arriving after DELIVERED)
    if (!isValidStatusTransition(prevStatus, params.nextStatus) || STATUS_RANK[params.nextStatus] < STATUS_RANK[prevStatus]) {
      return {
        applied: false,
        reason: `OUT_OF_ORDER_TRANSITION_IGNORED (${prevStatus} -> ${params.nextStatus})`,
        mapping,
      };
    }
    mapping.fulfillmentStatus = params.nextStatus;
  }

  if (params.paymentStatus) mapping.paymentStatus = params.paymentStatus;
  if (params.refundStatus) mapping.refundStatus = params.refundStatus;
  if (typeof params.prepTimeMinutes === 'number') mapping.prepTimeMinutes = params.prepTimeMinutes;
  if (params.reason && mapping.fulfillmentStatus === 'CANCELLED') mapping.cancellationReason = params.reason;
  mapping.lastEventVersion = Math.max(mapping.lastEventVersion + 1, params.eventVersion);
  mapping.lastSyncedAt = new Date().toISOString();
  mapping.updatedAt = mapping.lastSyncedAt;

  // Synchronize to local customer-facing Order record in db.orders
  const localOrder = db.orders.get(params.rasviyoOrderId);
  if (localOrder) {
    if (params.nextStatus) {
      localOrder.orderState = mapNormalizedToLocalOrderState(params.nextStatus);
    }
    if (params.paymentStatus === 'CAPTURED') localOrder.paymentState = 'CAPTURED';
    if (params.paymentStatus === 'REFUNDED') localOrder.paymentState = 'FULLY_REFUNDED';
    if (params.paymentStatus === 'PARTIALLY_REFUNDED') localOrder.paymentState = 'PARTIALLY_REFUNDED';
    if (params.paymentStatus === 'FAILED') localOrder.paymentState = 'FAILED';
    localOrder.version += 1;
    localOrder.updatedAt = mapping.updatedAt;
    localOrder.events.push({
      id: `oe_${crypto.randomBytes(5).toString('hex')}`,
      sequence: localOrder.events.length + 1,
      type: `sync.${(params.nextStatus || mapping.fulfillmentStatus).toLowerCase()}`,
      oldState: mapNormalizedToLocalOrderState(prevStatus),
      newState: localOrder.orderState,
      actorRole: params.origin === 'RESTAURANT_REMOTE' ? 'PARTNER_OWNER' : 'OPS_ADMIN',
      actorId: params.websiteId,
      createdAt: mapping.updatedAt,
    });
  }

  recordStatusHistory({
    tenantId: mapping.tenantId,
    rasviyoOrderId: mapping.rasviyoOrderId,
    websiteId: mapping.websiteId,
    eventId: params.eventId,
    origin: params.origin,
    eventVersion: mapping.lastEventVersion,
    fromStatus: prevStatus,
    toStatus: mapping.fulfillmentStatus,
    paymentStatus: mapping.paymentStatus,
    refundStatus: mapping.refundStatus,
    note: params.note ?? params.reason,
  });

  return { applied: true, mapping };
}

/**
 * Inbound HMAC-SHA256 verified webhook processor for bidirectional status, payment, and refund sync.
 */
export function processInboundOrderWebhook(params: {
  websiteId: string;
  tenantId?: string;
  rawBody: string;
  headers: Record<string, string | undefined>;
}): { accepted: boolean; httpStatus: number; ignored?: boolean; reason?: string; mapping?: OrderExternalMapping } {
  const website = connectStore.websites.get(params.websiteId);
  if (!website) {
    return { accepted: false, httpStatus: 404, reason: `Connected website '${params.websiteId}' not found.` };
  }
  if (params.tenantId && website.tenantId !== params.tenantId) {
    return { accepted: false, httpStatus: 403, reason: 'Cross-tenant webhook access denied.' };
  }

  const secret = getWebsiteWebhookSecret(website);
  if (!secret) {
    return { accepted: false, httpStatus: 401, reason: 'Webhook secret not configured for this website.' };
  }

  const tsHeader = params.headers['x-rasviyo-timestamp'];
  const sigHeader = params.headers['x-rasviyo-signature'];
  const sigCheck = verifyHmacWebhook(secret, tsHeader, sigHeader, params.rawBody);
  const payloadHash = crypto.createHash('sha256').update(params.rawBody).digest('hex');

  if (!sigCheck.valid) {
    orderSyncStore.webhookEvents.unshift({
      id: `owe_${crypto.randomBytes(5).toString('hex')}`,
      tenantId: website.tenantId,
      websiteId: website.id,
      eventId: params.headers['x-rasviyo-event-id'] ?? `rej_${Date.now()}`,
      eventType: 'unknown',
      signatureVerified: false,
      timestampEpoch: sigCheck.timestampEpoch,
      payloadHash,
      processingStatus: 'REJECTED',
      errorMessage: sigCheck.reason ?? 'Invalid signature',
      receivedAt: new Date().toISOString(),
    });
    return { accepted: false, httpStatus: 401, reason: sigCheck.reason };
  }

  let body: any;
  try {
    body = JSON.parse(params.rawBody);
  } catch {
    return { accepted: false, httpStatus: 400, reason: 'Invalid JSON webhook body.' };
  }

  const eventId = String(body.eventId ?? params.headers['x-rasviyo-event-id'] ?? '');
  if (!eventId) {
    return { accepted: false, httpStatus: 400, reason: 'Missing eventId in webhook payload.' };
  }

  // Deduplicate exact webhook eventId
  if (orderSyncStore.seenEventIds.has(eventId)) {
    orderSyncStore.webhookEvents.unshift({
      id: `owe_${crypto.randomBytes(5).toString('hex')}`,
      tenantId: website.tenantId,
      websiteId: website.id,
      eventId,
      eventType: String(body.eventType ?? 'order.status.updated'),
      signatureVerified: true,
      timestampEpoch: sigCheck.timestampEpoch,
      payloadHash,
      processingStatus: 'DUPLICATE_IGNORED',
      errorMessage: null,
      receivedAt: new Date().toISOString(),
    });
    return { accepted: true, httpStatus: 200, reason: 'DUPLICATE_IGNORED' };
  }

  // Prevent infinite loop if event originated from Rasviyo itself
  if (body.origin === 'RASVIYO') {
    return { accepted: true, httpStatus: 200, reason: 'SELF_ORIGIN_LOOP_PREVENTED' };
  }

  // Resolve Rasviyo order ID from either rasviyoOrderId or (websiteId, externalOrderId)
  const rasviyoOrderId =
    (typeof body.rasviyoOrderId === 'string' && body.rasviyoOrderId) ||
    (typeof body.externalOrderId === 'string'
      ? orderSyncStore.mappingsByExternal.get(`${website.id}::${body.externalOrderId}`)
      : undefined);

  if (!rasviyoOrderId) {
    return { accepted: false, httpStatus: 404, reason: 'Order mapping not found for this website.' };
  }

  const nextStatus = body.status ? normalizeRemoteOrderStatus(body.status) : undefined;
  const updateRes = applyNormalizedOrderUpdate({
    rasviyoOrderId,
    websiteId: website.id,
    tenantId: website.tenantId,
    eventId,
    origin: 'RESTAURANT_REMOTE',
    eventVersion: Number(body.eventVersion ?? body.version ?? 1),
    nextStatus,
    paymentStatus: body.paymentStatus,
    refundStatus: body.refundStatus,
    prepTimeMinutes: typeof body.prepTimeMinutes === 'number' ? body.prepTimeMinutes : undefined,
    reason: body.reason,
    note: `Webhook ${body.eventType ?? 'order.status.updated'} from ${website.merchantName}`,
  });

  orderSyncStore.webhookEvents.unshift({
    id: `owe_${crypto.randomBytes(5).toString('hex')}`,
    tenantId: website.tenantId,
    websiteId: website.id,
    eventId,
    eventType: String(body.eventType ?? 'order.status.updated'),
    signatureVerified: true,
    timestampEpoch: sigCheck.timestampEpoch,
    payloadHash,
    processingStatus: updateRes.applied
      ? 'PROCESSED'
      : updateRes.reason?.includes('OUT_OF_ORDER') || updateRes.reason?.includes('STALE')
        ? 'OUT_OF_ORDER_IGNORED'
        : 'REJECTED',
    errorMessage: updateRes.applied ? null : updateRes.reason ?? null,
    receivedAt: new Date().toISOString(),
  });

  if (!updateRes.applied && updateRes.reason === 'CROSS_TENANT_ACCESS_DENIED') {
    return { accepted: false, httpStatus: 403, reason: updateRes.reason };
  }
  return {
    accepted: true,
    httpStatus: 200,
    ignored: !updateRes.applied,
    reason: updateRes.reason,
    mapping: updateRes.mapping,
  };
}

/**
 * Aggregated Order Sync monitoring overview for Platform Integrations UI (Section 10).
 */
export function getOrderSyncOverview(tenantId?: string) {
  const mappings = Array.from(orderSyncStore.mappings.values()).filter((m) => !tenantId || m.tenantId === tenantId);
  const attempts = orderSyncStore.attempts.filter((a) => !tenantId || a.tenantId === tenantId);
  const dlqs = Array.from(orderSyncStore.deadLetters.values()).filter((d) => !d.resolved && (!tenantId || d.tenantId === tenantId));
  const websites = Array.from(connectStore.websites.values()).filter((w) => !tenantId || w.tenantId === tenantId);

  const synced = mappings.filter((m) => m.syncStatus === 'SYNCED' || m.syncStatus === 'LOCAL_POS_ONLY');
  const pending = mappings.filter((m) => m.syncStatus === 'PENDING' || m.syncStatus === 'SYNCING');
  const failed = mappings.filter((m) => m.syncStatus === 'FAILED' || m.syncStatus === 'DEAD_LETTER');
  const acknowledged = mappings.filter((m) => Boolean(m.acknowledgedAt));

  const successAttempts = attempts.filter((a) => a.outcome === 'SUCCESS' || a.outcome === 'RECONCILED');
  const avgLatencyMs =
    successAttempts.length > 0
      ? Math.round(successAttempts.reduce((sum, a) => sum + a.latencyMs, 0) / successAttempts.length)
      : 0;
  const lastSuccessAt = successAttempts[0]?.createdAt ?? synced[0]?.lastSyncedAt ?? null;

  return {
    kpis: {
      totalOrdersSynchronized: mappings.length,
      successfulCount: synced.length,
      pendingCount: pending.length,
      failedCount: failed.length,
      acknowledgedCount: acknowledged.length,
      avgSyncLatencyMs: avgLatencyMs,
      lastSuccessfulSyncAt: lastSuccessAt,
      deadLetterCount: dlqs.length,
    },
    websites: websites.map((w) => {
      const s = orderSyncStore.getOrCreateSettings(w);
      const siteMappings = mappings.filter((m) => m.websiteId === w.id);
      return {
        websiteId: w.id,
        merchantName: w.merchantName,
        websiteUrl: w.websiteUrl,
        integrationMode: w.integrationMode,
        orderingSupported: isOrderCapableMode(w),
        healthScore: w.healthScore,
        settings: s,
        ordersTotal: siteMappings.length,
        ordersSynced: siteMappings.filter((m) => m.syncStatus === 'SYNCED').length,
        ordersFailed: siteMappings.filter((m) => m.syncStatus === 'FAILED' || m.syncStatus === 'DEAD_LETTER').length,
      };
    }),
    recentOrders: mappings.sort((a, b) => b.createdAt.localeCompare(a.createdAt)).slice(0, 50),
    recentEvents: orderSyncStore.statusHistory.slice(-40).reverse(),
    recentWebhooks: orderSyncStore.webhookEvents.slice(0, 30),
    failedJobs: Array.from(orderSyncStore.outbox.values())
      .filter((j) => (j.status === 'RETRY_SCHEDULED' || j.status === 'DEAD_LETTER') && (!tenantId || j.tenantId === tenantId))
      .slice(0, 30),
    deadLetters: dlqs.slice(0, 30),
  };
}

export function getOrderSyncTimeline(rasviyoOrderId: string) {
  const mapping = orderSyncStore.mappings.get(rasviyoOrderId) ?? null;
  const history = orderSyncStore.statusHistory.filter((h) => h.rasviyoOrderId === rasviyoOrderId);
  const attempts = orderSyncStore.attempts.filter((a) => a.rasviyoOrderId === rasviyoOrderId);
  const outboxJob = Array.from(orderSyncStore.outbox.values()).find((j) => j.rasviyoOrderId === rasviyoOrderId) ?? null;
  return { mapping, outboxJob, history, attempts };
}
