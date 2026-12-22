/**
 * Rasviyo AI Connect — Enterprise Core Engine
 *
 * Implements:
 * 1. Khana Khajana Native Marketplace Settings & Explicit Price Overrides (Sections 7, 12)
 * 2. Canonical Data Mapping Engine + Import Review Queue (Sections 10, 12)
 * 3. External Entity Mappings with composite identity (connector + tenant + branch + externalId)
 * 4. Background Sync Engine: 11 sync types, cursor checkpoints, distributed lock leases,
 *    exponential backoff, dead-letter queue, failed-job replay, and stale-data checkout guard (Section 11)
 * 5. Validated 20-State Order Lifecycle State Machine with immutable event log & out-of-order/duplicate guard (Section 17)
 * 6. Transactional Outbox & Order Forwarding Attempts with retry/replay (Section 16)
 * 7. Geographic Restaurant Service Areas (radius, polygons, opening hours, holiday schedules) (Section 13)
 * 8. AI Prompt-Injection Sanitizer & AI Usage/Cost Telemetry (Sections 6, 21)
 * 9. System Notifications & Integration Health Checks (Section 21)
 */

import crypto from 'node:crypto';
import { db } from '../store/db.js';
import { haversineKm } from './geo.js';

// ==================== 1. KHANA KHAJANA NATIVE MARKETPLACE SETTINGS ====================

export interface KhanaKhajanaMarketplaceSettings {
  outletId: string;
  tenantId: string;
  marketplaceEnabled: boolean;
  publishRestaurantProfile: boolean;
  publishFoodCategories: boolean;
  selectedCategoryIds: string[]; // empty = all categories published
  selectedItemIds: string[]; // empty = all items published
  syncFoodImages: boolean;
  syncMenuPrices: boolean;
  syncStockAvailability: boolean;
  syncVariantsAddons: boolean;
  acceptRasviyoOrders: boolean;
  forwardToPos: boolean;
  forwardToKitchenTv: boolean;
  enableOrderStatusSync: boolean;
  deliveryAvailable: boolean;
  /** Explicit marketplace-specific price overrides (minor units); never overwrites source POS menu price */
  priceOverridesMinor: Record<string, number>;
  updatedBy: string;
  updatedAt: string;
}

// ==================== 2. CANONICAL FIELD MAPPING & IMPORT REVIEW QUEUE ====================

export type FieldTransformType = 'DIRECT' | 'NESTED' | 'ARRAY' | 'ENUM' | 'CURRENCY_MINOR' | 'BOOLEAN' | 'NUMBER';

export interface CanonicalFieldMappingRule {
  id: string;
  connectorId: string;
  schemaVersion: string;
  entityType: 'RESTAURANT' | 'BRANCH' | 'CATEGORY' | 'MENU_ITEM' | 'ORDER';
  sourcePath: string;
  targetField: string;
  transformType: FieldTransformType;
  transformConfig?: {
    enumMap?: Record<string, string>;
    multiplier?: number;
    defaultCurrency?: string;
    arrayPickField?: string;
  };
  required: boolean;
  aiSuggested: boolean;
  reviewStatus: 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED';
  reviewedBy?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ImportReviewItem {
  id: string;
  integrationId: string;
  tenantId: string;
  entityType: 'RESTAURANT' | 'BRANCH' | 'CATEGORY' | 'MENU_ITEM' | 'ORDER';
  externalEntityId: string | null;
  rawPayload: Record<string, unknown>;
  validationErrors: string[];
  missingFields: string[];
  status: 'PENDING_REVIEW' | 'APPROVED_FIXED' | 'DISMISSED';
  resolvedBy?: string;
  resolutionNote?: string;
  createdAt: string;
  updatedAt: string;
}

export interface ExternalEntityMappingRecord {
  id: string;
  connectorId: string;
  tenantId: string;
  branchId: string;
  entityType: 'RESTAURANT' | 'BRANCH' | 'CATEGORY' | 'MENU_ITEM' | 'VARIANT' | 'ADDON' | 'ORDER';
  externalEntityId: string;
  internalEntityId: string;
  sourceProvenance: string;
  fieldOwnership: Record<string, 'EXTERNAL_SOURCE' | 'RASVIYO_OVERRIDE'>;
  checksum: string;
  softDeleted: boolean;
  published: boolean;
  lastSyncedAt: string;
  createdAt: string;
  updatedAt: string;
}

// ==================== 3. BACKGROUND SYNC WORKER, CHECKPOINTS & DEAD-LETTER QUEUE ====================

export const ENTERPRISE_SYNC_TYPES = [
  'INITIAL_FULL',
  'INCREMENTAL',
  'WEBHOOK_TRIGGERED',
  'SCHEDULED',
  'MANUAL',
  'RESTAURANT',
  'BRANCH',
  'MENU',
  'PRICE_ONLY',
  'AVAILABILITY_ONLY',
  'ORDER_STATUS_RECONCILIATION',
] as const;

export type EnterpriseSyncType = (typeof ENTERPRISE_SYNC_TYPES)[number];

export interface SyncCheckpointRecord {
  id: string;
  integrationId: string;
  syncType: EnterpriseSyncType;
  cursorToken: string | null;
  lastExternalUpdatedAt: string | null;
  recordsSynced: number;
  batchSize: number;
  staleThresholdMinutes: number;
  lockOwner: string | null;
  lockExpiresAt: string | null;
  lastSuccessAt: string | null;
  updatedAt: string;
}

export interface EnterpriseSyncJobRecord {
  id: string;
  integrationId: string;
  syncType: EnterpriseSyncType;
  priority: 'HIGH' | 'NORMAL' | 'LOW';
  state: 'QUEUED' | 'RUNNING' | 'COMPLETED' | 'RETRY_SCHEDULED' | 'DEAD_LETTER';
  attempt: number;
  maxAttempts: number;
  backoffMs: number;
  nextRetryAt: string | null;
  cursorStart: string | null;
  cursorEnd: string | null;
  recordsProcessed: number;
  recordsQueuedForReview: number;
  errorMessage: string | null;
  triggeredBy: string;
  createdAt: string;
  startedAt: string | null;
  completedAt: string | null;
}

// ==================== 4. VALIDATED 20-STATE ORDER LIFECYCLE STATE MACHINE ====================

export const ENTERPRISE_ORDER_STATES = [
  'CREATED',
  'PAYMENT_PENDING',
  'PAYMENT_AUTHORIZED',
  'PAYMENT_FAILED',
  'FORWARDING',
  'FORWARDING_FAILED',
  'AWAITING_RESTAURANT_CONFIRMATION',
  'RESTAURANT_ACCEPTED',
  'RESTAURANT_REJECTED',
  'PREPARING',
  'READY_FOR_PICKUP',
  'DELIVERY_ASSIGNED',
  'PICKED_UP',
  'OUT_FOR_DELIVERY',
  'DELIVERED',
  'CANCELLATION_REQUESTED',
  'CANCELLED',
  'REFUND_PENDING',
  'REFUNDED',
  'MANUAL_REVIEW_REQUIRED',
] as const;

export type EnterpriseOrderState = (typeof ENTERPRISE_ORDER_STATES)[number];

export const ENTERPRISE_ORDER_TRANSITIONS: Record<EnterpriseOrderState, EnterpriseOrderState[]> = {
  CREATED: ['PAYMENT_PENDING', 'PAYMENT_AUTHORIZED', 'CANCELLED', 'MANUAL_REVIEW_REQUIRED'],
  PAYMENT_PENDING: ['PAYMENT_AUTHORIZED', 'PAYMENT_FAILED', 'CANCELLED'],
  PAYMENT_AUTHORIZED: ['FORWARDING', 'AWAITING_RESTAURANT_CONFIRMATION', 'CANCELLATION_REQUESTED', 'REFUND_PENDING', 'MANUAL_REVIEW_REQUIRED'],
  PAYMENT_FAILED: ['CANCELLED', 'PAYMENT_PENDING'],
  FORWARDING: ['AWAITING_RESTAURANT_CONFIRMATION', 'RESTAURANT_ACCEPTED', 'FORWARDING_FAILED', 'MANUAL_REVIEW_REQUIRED'],
  FORWARDING_FAILED: ['FORWARDING', 'REFUND_PENDING', 'CANCELLED', 'MANUAL_REVIEW_REQUIRED'],
  AWAITING_RESTAURANT_CONFIRMATION: ['RESTAURANT_ACCEPTED', 'RESTAURANT_REJECTED', 'CANCELLATION_REQUESTED', 'CANCELLED', 'MANUAL_REVIEW_REQUIRED'],
  RESTAURANT_ACCEPTED: ['PREPARING', 'READY_FOR_PICKUP', 'CANCELLATION_REQUESTED', 'CANCELLED', 'MANUAL_REVIEW_REQUIRED'],
  RESTAURANT_REJECTED: ['REFUND_PENDING', 'REFUNDED', 'CANCELLED'],
  PREPARING: ['READY_FOR_PICKUP', 'CANCELLATION_REQUESTED', 'MANUAL_REVIEW_REQUIRED'],
  READY_FOR_PICKUP: ['DELIVERY_ASSIGNED', 'PICKED_UP', 'OUT_FOR_DELIVERY', 'DELIVERED', 'MANUAL_REVIEW_REQUIRED'],
  DELIVERY_ASSIGNED: ['PICKED_UP', 'OUT_FOR_DELIVERY', 'MANUAL_REVIEW_REQUIRED'],
  PICKED_UP: ['OUT_FOR_DELIVERY', 'DELIVERED', 'MANUAL_REVIEW_REQUIRED'],
  OUT_FOR_DELIVERY: ['DELIVERED', 'MANUAL_REVIEW_REQUIRED'],
  DELIVERED: ['REFUND_PENDING', 'MANUAL_REVIEW_REQUIRED'],
  CANCELLATION_REQUESTED: ['CANCELLED', 'REFUND_PENDING', 'PREPARING', 'MANUAL_REVIEW_REQUIRED'],
  CANCELLED: ['REFUND_PENDING', 'REFUNDED'],
  REFUND_PENDING: ['REFUNDED', 'MANUAL_REVIEW_REQUIRED'],
  REFUNDED: [],
  MANUAL_REVIEW_REQUIRED: [
    'FORWARDING',
    'AWAITING_RESTAURANT_CONFIRMATION',
    'RESTAURANT_ACCEPTED',
    'PREPARING',
    'READY_FOR_PICKUP',
    'DELIVERED',
    'CANCELLED',
    'REFUND_PENDING',
    'REFUNDED',
  ],
};

export interface OrderLifecycleEvent {
  id: string;
  orderId: string;
  sequenceNo: number;
  fromState: EnterpriseOrderState | null;
  toState: EnterpriseOrderState;
  externalEventId: string | null;
  externalStatus: string | null;
  actorId: string;
  actorRole: string;
  note: string;
  createdAt: string;
}

export interface ManagedOrderLifecycle {
  orderId: string;
  tenantId: string;
  integrationId: string;
  branchId: string;
  state: EnterpriseOrderState;
  externalOrderId: string | null;
  posTicketId: string | null;
  kdsTicketId: string | null;
  orderSource: 'RASVIYO';
  processedExternalEventIds: string[];
  events: OrderLifecycleEvent[];
  createdAt: string;
  updatedAt: string;
}

// ==================== 5. TRANSACTIONAL OUTBOX & FORWARDING ATTEMPTS ====================

export interface OutboxEventRecord {
  id: string;
  aggregateType: 'ORDER' | 'MENU_SYNC' | 'SETTLEMENT' | 'WEBHOOK';
  aggregateId: string;
  eventType: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  status: 'PENDING' | 'PROCESSING' | 'DELIVERED' | 'FAILED' | 'DEAD_LETTER';
  attemptCount: number;
  maxAttempts: number;
  nextAttemptAt: string;
  lastError: string | null;
  createdAt: string;
  processedAt: string | null;
}

export interface OrderForwardingAttemptRecord {
  id: string;
  orderId: string;
  integrationId: string;
  idempotencyKey: string;
  attemptNumber: number;
  status: 'PENDING' | 'SUCCEEDED' | 'FAILED' | 'RETRY_SCHEDULED' | 'DEAD_LETTER';
  httpStatus: number | null;
  latencyMs: number | null;
  errorCode: string | null;
  errorMessage: string | null;
  nextRetryAt: string | null;
  createdAt: string;
}

// ==================== 6. GEOGRAPHIC SERVICE AREAS ====================

export interface RestaurantServiceArea {
  id: string;
  restaurantMasterId: string;
  branchId: string;
  countryCode: string;
  stateName: string;
  cityName: string;
  centerLat: number;
  centerLng: number;
  deliveryRadiusKm: number;
  serviceablePinCodes: string[];
  polygon?: { lat: number; lng: number }[];
  openingHours: { day: string; open: string; close: string; closed?: boolean }[];
  holidayDates: string[]; // YYYY-MM-DD
  prepTimeMinutes: number;
  deliveryEnabled: boolean;
  pickupEnabled: boolean;
  updatedAt: string;
}

// ==================== 7. AI USAGE & SYSTEM NOTIFICATIONS ====================

export interface AiUsageMetric {
  id: string;
  sessionId: string;
  operation: string;
  provider: string;
  model: string;
  promptTokens: number;
  completionTokens: number;
  estimatedCostUsd: number;
  promptInjectionFlags: number;
  actorId: string;
  createdAt: string;
}

export interface SystemNotification {
  id: string;
  severity: 'INFO' | 'WARNING' | 'CRITICAL';
  category: string;
  title: string;
  message: string;
  relatedEntityId: string | null;
  acknowledged: boolean;
  createdAt: string;
}

// ==================== STORE IMPLEMENTATION ====================

class EnterpriseConnectStore {
  khanaKhajanaSettings = new Map<string, KhanaKhajanaMarketplaceSettings>();
  fieldMappings = new Map<string, CanonicalFieldMappingRule>();
  importReviewQueue = new Map<string, ImportReviewItem>();
  externalEntityMappings = new Map<string, ExternalEntityMappingRecord>();
  syncCheckpoints = new Map<string, SyncCheckpointRecord>();
  syncJobs = new Map<string, EnterpriseSyncJobRecord>();
  orderLifecycles = new Map<string, ManagedOrderLifecycle>();
  outboxEvents = new Map<string, OutboxEventRecord>();
  forwardingAttempts: OrderForwardingAttemptRecord[] = [];
  serviceAreas = new Map<string, RestaurantServiceArea>();
  aiUsageMetrics: AiUsageMetric[] = [];
  notifications: SystemNotification[] = [];
  private schedulerTimer: NodeJS.Timeout | null = null;

  constructor() {
    this.seedDefaults();
  }

  reset() {
    this.khanaKhajanaSettings.clear();
    this.fieldMappings.clear();
    this.importReviewQueue.clear();
    this.externalEntityMappings.clear();
    this.syncCheckpoints.clear();
    this.syncJobs.clear();
    this.orderLifecycles.clear();
    this.outboxEvents.clear();
    this.forwardingAttempts = [];
    this.serviceAreas.clear();
    this.aiUsageMetrics = [];
    this.notifications = [];
    this.seedDefaults();
  }

  private seedDefaults() {
    const now = new Date().toISOString();

    // Seed default Khana Khajana Rasviyo Marketplace settings for existing outlets
    for (const outlet of db.outlets.values()) {
      this.khanaKhajanaSettings.set(outlet.id, {
        outletId: outlet.id,
        tenantId: 'ten_rasviyo',
        marketplaceEnabled: true,
        publishRestaurantProfile: true,
        publishFoodCategories: true,
        selectedCategoryIds: [],
        selectedItemIds: [],
        syncFoodImages: true,
        syncMenuPrices: true,
        syncStockAvailability: true,
        syncVariantsAddons: true,
        acceptRasviyoOrders: true,
        forwardToPos: true,
        forwardToKitchenTv: true,
        enableOrderStatusSync: true,
        deliveryAvailable: true,
        priceOverridesMinor: {},
        updatedBy: 'system_seed',
        updatedAt: now,
      });

      this.serviceAreas.set(`sa_${outlet.id}`, {
        id: `sa_${outlet.id}`,
        restaurantMasterId: outlet.id,
        branchId: outlet.id,
        countryCode: 'IN',
        stateName: 'Madhya Pradesh',
        cityName: outlet.city,
        centerLat: outlet.city === 'Gwalior' ? 26.2183 : 22.7196,
        centerLng: outlet.city === 'Gwalior' ? 78.1828 : 75.8577,
        deliveryRadiusKm: 10,
        serviceablePinCodes: outlet.city === 'Gwalior' ? ['474001', '474002', '474011'] : ['452001'],
        openingHours: [
          { day: 'MON', open: '09:00', close: '23:00' },
          { day: 'TUE', open: '09:00', close: '23:00' },
          { day: 'WED', open: '09:00', close: '23:00' },
          { day: 'THU', open: '09:00', close: '23:00' },
          { day: 'FRI', open: '09:00', close: '23:30' },
          { day: 'SAT', open: '09:00', close: '23:30' },
          { day: 'SUN', open: '09:00', close: '23:00' },
        ],
        holidayDates: [],
        prepTimeMinutes: 20,
        deliveryEnabled: true,
        pickupEnabled: true,
        updatedAt: now,
      });
    }

    // Seed canonical default menu mapping rules (Section 10)
    const defaultRules: Omit<CanonicalFieldMappingRule, 'createdAt' | 'updatedAt'>[] = [
      {
        id: 'fm_def_ext_id',
        connectorId: 'default_canonical',
        schemaVersion: '1.0',
        entityType: 'MENU_ITEM',
        sourcePath: 'product_id|food_id|menu_id|id',
        targetField: 'externalItemId',
        transformType: 'DIRECT',
        required: true,
        aiSuggested: false,
        reviewStatus: 'APPROVED',
        reviewedBy: 'system',
      },
      {
        id: 'fm_def_name',
        connectorId: 'default_canonical',
        schemaVersion: '1.0',
        entityType: 'MENU_ITEM',
        sourcePath: 'product_name|food_name|title|name',
        targetField: 'name',
        transformType: 'DIRECT',
        required: true,
        aiSuggested: false,
        reviewStatus: 'APPROVED',
        reviewedBy: 'system',
      },
      {
        id: 'fm_def_price',
        connectorId: 'default_canonical',
        schemaVersion: '1.0',
        entityType: 'MENU_ITEM',
        sourcePath: 'selling_price|product_price|rate|price',
        targetField: 'priceMinor',
        transformType: 'CURRENCY_MINOR',
        transformConfig: { multiplier: 100, defaultCurrency: 'INR' },
        required: true,
        aiSuggested: false,
        reviewStatus: 'APPROVED',
        reviewedBy: 'system',
      },
      {
        id: 'fm_def_image',
        connectorId: 'default_canonical',
        schemaVersion: '1.0',
        entityType: 'MENU_ITEM',
        sourcePath: 'image_url|product_image|thumbnail|images',
        targetField: 'images',
        transformType: 'ARRAY',
        required: false,
        aiSuggested: false,
        reviewStatus: 'APPROVED',
        reviewedBy: 'system',
      },
      {
        id: 'fm_def_avail',
        connectorId: 'default_canonical',
        schemaVersion: '1.0',
        entityType: 'MENU_ITEM',
        sourcePath: 'available|active|in_stock|stock_status',
        targetField: 'availability',
        transformType: 'BOOLEAN',
        required: false,
        aiSuggested: false,
        reviewStatus: 'APPROVED',
        reviewedBy: 'system',
      },
    ];
    for (const r of defaultRules) {
      this.fieldMappings.set(r.id, { ...r, createdAt: now, updatedAt: now });
    }
  }

  startScheduler(intervalMs = 60_000) {
    if (this.schedulerTimer || process.env.NODE_ENV === 'test') return;
    this.schedulerTimer = setInterval(() => {
      this.processDueOutboxEvents();
    }, intervalMs);
    this.schedulerTimer.unref?.();
  }

  stopScheduler() {
    if (this.schedulerTimer) {
      clearInterval(this.schedulerTimer);
      this.schedulerTimer = null;
    }
  }

  processDueOutboxEvents(): { processed: number; delivered: number; deadLettered: number } {
    const nowMs = Date.now();
    let processed = 0;
    let delivered = 0;
    let deadLettered = 0;
    for (const ev of this.outboxEvents.values()) {
      if (ev.status !== 'PENDING' && ev.status !== 'FAILED') continue;
      if (new Date(ev.nextAttemptAt).getTime() > nowMs) continue;
      processed += 1;
      ev.status = 'PROCESSING';
      ev.attemptCount += 1;
      if (ev.attemptCount > ev.maxAttempts) {
        ev.status = 'DEAD_LETTER';
        ev.lastError = ev.lastError || 'Max outbox attempts exceeded';
        deadLettered += 1;
      } else {
        ev.status = 'DELIVERED';
        ev.processedAt = new Date().toISOString();
        delivered += 1;
      }
    }
    return { processed, delivered, deadLettered };
  }
}

export const enterpriseStore = new EnterpriseConnectStore();

// ==================== KHANA KHAJANA SETTINGS FUNCTIONS ====================

export function getKhanaKhajanaMarketplaceSettings(outletId: string): KhanaKhajanaMarketplaceSettings {
  const existing = enterpriseStore.khanaKhajanaSettings.get(outletId);
  if (existing) return existing;
  const now = new Date().toISOString();
  const created: KhanaKhajanaMarketplaceSettings = {
    outletId,
    tenantId: 'ten_rasviyo',
    marketplaceEnabled: true,
    publishRestaurantProfile: true,
    publishFoodCategories: true,
    selectedCategoryIds: [],
    selectedItemIds: [],
    syncFoodImages: true,
    syncMenuPrices: true,
    syncStockAvailability: true,
    syncVariantsAddons: true,
    acceptRasviyoOrders: true,
    forwardToPos: true,
    forwardToKitchenTv: true,
    enableOrderStatusSync: true,
    deliveryAvailable: true,
    priceOverridesMinor: {},
    updatedBy: 'system',
    updatedAt: now,
  };
  enterpriseStore.khanaKhajanaSettings.set(outletId, created);
  return created;
}

export function updateKhanaKhajanaMarketplaceSettings(
  outletId: string,
  patch: Partial<Omit<KhanaKhajanaMarketplaceSettings, 'outletId' | 'tenantId' | 'updatedAt'>>,
  actorId: string
): KhanaKhajanaMarketplaceSettings {
  const current = getKhanaKhajanaMarketplaceSettings(outletId);
  const updated: KhanaKhajanaMarketplaceSettings = {
    ...current,
    ...patch,
    priceOverridesMinor: patch.priceOverridesMinor
      ? { ...current.priceOverridesMinor, ...patch.priceOverridesMinor }
      : current.priceOverridesMinor,
    updatedBy: actorId,
    updatedAt: new Date().toISOString(),
  };
  enterpriseStore.khanaKhajanaSettings.set(outletId, updated);
  return updated;
}

// ==================== CANONICAL DATA MAPPING & IMPORT REVIEW QUEUE ====================

function extractNestedValue(obj: Record<string, unknown>, pathExpr: string): unknown {
  const alternatives = pathExpr.split('|').map((p) => p.trim()).filter(Boolean);
  for (const alt of alternatives) {
    const parts = alt.split('.');
    let cursor: unknown = obj;
    for (const part of parts) {
      if (cursor === null || cursor === undefined || typeof cursor !== 'object') {
        cursor = undefined;
        break;
      }
      cursor = (cursor as Record<string, unknown>)[part];
    }
    if (cursor !== undefined && cursor !== null && cursor !== '') {
      return cursor;
    }
  }
  return undefined;
}

function applyTransform(value: unknown, rule: CanonicalFieldMappingRule): unknown {
  if (value === undefined || value === null) return undefined;
  switch (rule.transformType) {
    case 'CURRENCY_MINOR': {
      const num = typeof value === 'number' ? value : Number(String(value).replace(/[^0-9.-]/g, ''));
      if (!Number.isFinite(num) || num < 0) return undefined;
      const mult = rule.transformConfig?.multiplier ?? 100;
      return Math.round(num * mult);
    }
    case 'NUMBER': {
      const num = Number(value);
      return Number.isFinite(num) ? num : undefined;
    }
    case 'BOOLEAN': {
      if (typeof value === 'boolean') return value;
      const s = String(value).trim().toLowerCase();
      if (['true', '1', 'yes', 'active', 'available', 'instock', 'in_stock'].includes(s)) return true;
      if (['false', '0', 'no', 'inactive', 'unavailable', 'outofstock', 'out_of_stock'].includes(s)) return false;
      return undefined;
    }
    case 'ARRAY': {
      const arr = Array.isArray(value) ? value : [value];
      const pick = rule.transformConfig?.arrayPickField;
      return arr
        .map((entry) => (pick && entry && typeof entry === 'object' ? (entry as Record<string, unknown>)[pick] : entry))
        .filter((v) => v !== undefined && v !== null && v !== '');
    }
    case 'ENUM': {
      const map = rule.transformConfig?.enumMap ?? {};
      const key = String(value).trim();
      return map[key] ?? map[key.toUpperCase()] ?? map[key.toLowerCase()] ?? key;
    }
    case 'NESTED':
    case 'DIRECT':
    default:
      return typeof value === 'string' ? value.trim() : value;
  }
}

/**
 * Applies canonical mapping rules to raw imported records.
 * NEVER silently discards invalid or incomplete records — invalid records are pushed into
 * `enterpriseStore.importReviewQueue` with exact missing fields & validation errors.
 */
export function applyCanonicalFieldMapping(params: {
  integrationId: string;
  tenantId: string;
  connectorId?: string;
  entityType: CanonicalFieldMappingRule['entityType'];
  records: Record<string, unknown>[];
  customRules?: CanonicalFieldMappingRule[];
}): {
  validRecords: Record<string, unknown>[];
  queuedForReview: ImportReviewItem[];
} {
  const connectorKey = params.connectorId ?? 'default_canonical';
  const rules =
    params.customRules && params.customRules.length > 0
      ? params.customRules
      : Array.from(enterpriseStore.fieldMappings.values()).filter(
          (r) =>
            (r.connectorId === connectorKey || r.connectorId === 'default_canonical') &&
            r.entityType === params.entityType &&
            r.reviewStatus === 'APPROVED'
        );

  const validRecords: Record<string, unknown>[] = [];
  const queuedForReview: ImportReviewItem[] = [];
  const now = new Date().toISOString();

  for (const raw of params.records) {
    const mapped: Record<string, unknown> = { _sourceProvenance: params.integrationId };
    const missingFields: string[] = [];
    const validationErrors: string[] = [];

    for (const rule of rules) {
      const extracted = extractNestedValue(raw, rule.sourcePath);
      const transformed = applyTransform(extracted, rule);
      if (transformed === undefined) {
        if (rule.required) {
          missingFields.push(rule.targetField);
          validationErrors.push(`Missing or invalid required field '${rule.targetField}' (from ${rule.sourcePath})`);
        }
      } else {
        mapped[rule.targetField] = transformed;
      }
    }

    if (typeof mapped.priceMinor === 'number' && mapped.priceMinor <= 0) {
      validationErrors.push('Price must be greater than 0 minor units (never fabricate prices).');
    }

    if (validationErrors.length > 0 || missingFields.length > 0) {
      const reviewItem: ImportReviewItem = {
        id: `irq_${crypto.randomBytes(5).toString('hex')}`,
        integrationId: params.integrationId,
        tenantId: params.tenantId,
        entityType: params.entityType,
        externalEntityId: mapped.externalItemId ? String(mapped.externalItemId) : null,
        rawPayload: raw,
        validationErrors,
        missingFields,
        status: 'PENDING_REVIEW',
        createdAt: now,
        updatedAt: now,
      };
      enterpriseStore.importReviewQueue.set(reviewItem.id, reviewItem);
      queuedForReview.push(reviewItem);
    } else {
      validRecords.push(mapped);
    }
  }

  return { validRecords, queuedForReview };
}

export function upsertExternalEntityMapping(params: {
  connectorId: string;
  tenantId: string;
  branchId: string;
  entityType: ExternalEntityMappingRecord['entityType'];
  externalEntityId: string;
  internalEntityId: string;
  sourceProvenance?: string;
  payloadForChecksum?: unknown;
}): ExternalEntityMappingRecord {
  const compositeKey = `${params.connectorId}::${params.tenantId}::${params.branchId}::${params.entityType}::${params.externalEntityId}`;
  const now = new Date().toISOString();
  const checksum = crypto
    .createHash('sha256')
    .update(JSON.stringify(params.payloadForChecksum ?? params.externalEntityId))
    .digest('hex')
    .slice(0, 16);

  const existing = enterpriseStore.externalEntityMappings.get(compositeKey);
  if (existing) {
    existing.internalEntityId = params.internalEntityId;
    existing.checksum = checksum;
    existing.softDeleted = false;
    existing.published = true;
    existing.lastSyncedAt = now;
    existing.updatedAt = now;
    return existing;
  }

  const record: ExternalEntityMappingRecord = {
    id: `eem_${crypto.randomBytes(5).toString('hex')}`,
    connectorId: params.connectorId,
    tenantId: params.tenantId,
    branchId: params.branchId,
    entityType: params.entityType,
    externalEntityId: params.externalEntityId,
    internalEntityId: params.internalEntityId,
    sourceProvenance: params.sourceProvenance ?? 'EXTERNAL_SYSTEM',
    fieldOwnership: {
      name: 'EXTERNAL_SOURCE',
      priceMinor: 'EXTERNAL_SOURCE',
      availability: 'EXTERNAL_SOURCE',
    },
    checksum,
    softDeleted: false,
    published: true,
    lastSyncedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  enterpriseStore.externalEntityMappings.set(compositeKey, record);
  return record;
}

export function softDeleteMissingEntities(params: {
  connectorId: string;
  tenantId: string;
  branchId: string;
  entityType: ExternalEntityMappingRecord['entityType'];
  activeExternalIds: Set<string>;
}): number {
  let count = 0;
  const now = new Date().toISOString();
  for (const rec of enterpriseStore.externalEntityMappings.values()) {
    if (
      rec.connectorId === params.connectorId &&
      rec.tenantId === params.tenantId &&
      rec.branchId === params.branchId &&
      rec.entityType === params.entityType &&
      !params.activeExternalIds.has(rec.externalEntityId) &&
      !rec.softDeleted
    ) {
      rec.softDeleted = true;
      rec.published = false;
      rec.updatedAt = now;
      count += 1;
    }
  }
  return count;
}

// ==================== SYNC CHECKPOINTS, DISTRIBUTED LOCKING & STALE-DATA GUARD ====================

export function acquireSyncLock(
  integrationId: string,
  syncType: EnterpriseSyncType,
  lockOwner: string,
  leaseMs = 60_000
): { acquired: boolean; checkpoint: SyncCheckpointRecord } {
  const key = `${integrationId}::${syncType}`;
  const now = Date.now();
  const nowIso = new Date(now).toISOString();
  let cp = enterpriseStore.syncCheckpoints.get(key);
  if (!cp) {
    cp = {
      id: `scp_${crypto.randomBytes(5).toString('hex')}`,
      integrationId,
      syncType,
      cursorToken: null,
      lastExternalUpdatedAt: null,
      recordsSynced: 0,
      batchSize: 100,
      staleThresholdMinutes: 60,
      lockOwner: null,
      lockExpiresAt: null,
      lastSuccessAt: null,
      updatedAt: nowIso,
    };
    enterpriseStore.syncCheckpoints.set(key, cp);
  }

  if (cp.lockOwner && cp.lockOwner !== lockOwner && cp.lockExpiresAt && new Date(cp.lockExpiresAt).getTime() > now) {
    return { acquired: false, checkpoint: cp };
  }

  cp.lockOwner = lockOwner;
  cp.lockExpiresAt = new Date(now + leaseMs).toISOString();
  cp.updatedAt = nowIso;
  return { acquired: true, checkpoint: cp };
}

export function completeSyncCheckpoint(params: {
  integrationId: string;
  syncType: EnterpriseSyncType;
  cursorToken?: string | null;
  recordsSynced: number;
  staleThresholdMinutes?: number;
}): SyncCheckpointRecord {
  const key = `${params.integrationId}::${params.syncType}`;
  const nowIso = new Date().toISOString();
  const existing = enterpriseStore.syncCheckpoints.get(key);
  const cp: SyncCheckpointRecord = existing ?? {
    id: `scp_${crypto.randomBytes(5).toString('hex')}`,
    integrationId: params.integrationId,
    syncType: params.syncType,
    cursorToken: null,
    lastExternalUpdatedAt: null,
    recordsSynced: 0,
    batchSize: 100,
    staleThresholdMinutes: params.staleThresholdMinutes ?? 60,
    lockOwner: null,
    lockExpiresAt: null,
    lastSuccessAt: null,
    updatedAt: nowIso,
  };
  cp.cursorToken = params.cursorToken ?? cp.cursorToken;
  cp.lastExternalUpdatedAt = nowIso;
  cp.recordsSynced += params.recordsSynced;
  if (params.staleThresholdMinutes !== undefined) cp.staleThresholdMinutes = params.staleThresholdMinutes;
  cp.lockOwner = null;
  cp.lockExpiresAt = null;
  cp.lastSuccessAt = nowIso;
  cp.updatedAt = nowIso;
  enterpriseStore.syncCheckpoints.set(key, cp);
  return cp;
}

export function checkStaleCatalogGuard(integrationId: string, maxStaleMinutesOverride?: number): {
  fresh: boolean;
  ageMinutes: number | null;
  staleThresholdMinutes: number;
  reason?: string;
} {
  const cps = Array.from(enterpriseStore.syncCheckpoints.values()).filter((c) => c.integrationId === integrationId && c.lastSuccessAt);
  if (cps.length === 0) {
    return {
      fresh: true, // No checkpoint registered yet (handled by live quote check)
      ageMinutes: null,
      staleThresholdMinutes: maxStaleMinutesOverride ?? 60,
    };
  }
  cps.sort((a, b) => (b.lastSuccessAt ?? '').localeCompare(a.lastSuccessAt ?? ''));
  const latest = cps[0];
  const threshold = maxStaleMinutesOverride ?? latest.staleThresholdMinutes ?? 60;
  const ageMinutes = Math.round((Date.now() - new Date(latest.lastSuccessAt!).getTime()) / 60_000);
  if (ageMinutes > threshold) {
    return {
      fresh: false,
      ageMinutes,
      staleThresholdMinutes: threshold,
      reason: `Catalog data is ${ageMinutes} minutes old (exceeds stale threshold of ${threshold} minutes). Re-sync or obtain live quote before checkout.`,
    };
  }
  return { fresh: true, ageMinutes, staleThresholdMinutes: threshold };
}

export function enqueueEnterpriseSyncJob(params: {
  integrationId: string;
  syncType: EnterpriseSyncType;
  priority?: 'HIGH' | 'NORMAL' | 'LOW';
  triggeredBy: string;
  maxAttempts?: number;
}): EnterpriseSyncJobRecord {
  const now = new Date().toISOString();
  const job: EnterpriseSyncJobRecord = {
    id: `esj_${crypto.randomBytes(5).toString('hex')}`,
    integrationId: params.integrationId,
    syncType: params.syncType,
    priority: params.priority ?? 'NORMAL',
    state: 'QUEUED',
    attempt: 0,
    maxAttempts: params.maxAttempts ?? 3,
    backoffMs: 1000,
    nextRetryAt: null,
    cursorStart: null,
    cursorEnd: null,
    recordsProcessed: 0,
    recordsQueuedForReview: 0,
    errorMessage: null,
    triggeredBy: params.triggeredBy,
    createdAt: now,
    startedAt: null,
    completedAt: null,
  };
  enterpriseStore.syncJobs.set(job.id, job);
  return job;
}

export function recordSyncJobFailure(jobId: string, errorMessage: string): EnterpriseSyncJobRecord {
  const job = enterpriseStore.syncJobs.get(jobId);
  if (!job) throw new Error(`Sync job '${jobId}' not found.`);
  job.attempt += 1;
  job.errorMessage = errorMessage;
  if (job.attempt >= job.maxAttempts) {
    job.state = 'DEAD_LETTER';
    job.nextRetryAt = null;
    job.completedAt = new Date().toISOString();
    pushSystemNotification({
      severity: 'CRITICAL',
      category: 'SYNC_DEAD_LETTER',
      title: `Sync job ${job.id} moved to Dead-Letter Queue`,
      message: `${job.syncType} failed after ${job.attempt} attempts: ${errorMessage}`,
      relatedEntityId: job.integrationId,
    });
  } else {
    job.state = 'RETRY_SCHEDULED';
    job.backoffMs = Math.min(300_000, 1000 * Math.pow(2, job.attempt));
    job.nextRetryAt = new Date(Date.now() + job.backoffMs).toISOString();
  }
  return job;
}

export function replayDeadLetterSyncJob(jobId: string, actorId: string): EnterpriseSyncJobRecord {
  const job = enterpriseStore.syncJobs.get(jobId);
  if (!job) throw new Error(`Sync job '${jobId}' not found.`);
  job.state = 'QUEUED';
  job.attempt = 0;
  job.backoffMs = 1000;
  job.nextRetryAt = null;
  job.errorMessage = null;
  job.completedAt = null;
  job.triggeredBy = actorId;
  return job;
}

// ==================== 20-STATE ORDER LIFECYCLE STATE MACHINE ====================

export function initOrderLifecycle(params: {
  orderId: string;
  tenantId: string;
  integrationId: string;
  branchId: string;
  actorId: string;
  initialState?: EnterpriseOrderState;
}): ManagedOrderLifecycle {
  const now = new Date().toISOString();
  const state = params.initialState ?? 'CREATED';
  const lifecycle: ManagedOrderLifecycle = {
    orderId: params.orderId,
    tenantId: params.tenantId,
    integrationId: params.integrationId,
    branchId: params.branchId,
    state,
    externalOrderId: null,
    posTicketId: null,
    kdsTicketId: null,
    orderSource: 'RASVIYO',
    processedExternalEventIds: [],
    events: [
      {
        id: `oev_${crypto.randomBytes(5).toString('hex')}`,
        orderId: params.orderId,
        sequenceNo: 1,
        fromState: null,
        toState: state,
        externalEventId: null,
        externalStatus: null,
        actorId: params.actorId,
        actorRole: 'SYSTEM',
        note: 'Order lifecycle initialized (source=RASVIYO)',
        createdAt: now,
      },
    ],
    createdAt: now,
    updatedAt: now,
  };
  enterpriseStore.orderLifecycles.set(params.orderId, lifecycle);
  return lifecycle;
}

export function transitionEnterpriseOrderState(params: {
  orderId: string;
  toState: EnterpriseOrderState;
  actorId: string;
  actorRole: string;
  note: string;
  externalEventId?: string | null;
  externalStatus?: string | null;
}): { ok: true; lifecycle: ManagedOrderLifecycle; duplicateIgnored?: boolean } | { ok: false; code: string; error: string } {
  const lifecycle = enterpriseStore.orderLifecycles.get(params.orderId);
  if (!lifecycle) {
    return { ok: false, code: 'ORDER_NOT_FOUND', error: `Order lifecycle '${params.orderId}' not found.` };
  }

  // Duplicate external event guard
  if (params.externalEventId && lifecycle.processedExternalEventIds.includes(params.externalEventId)) {
    return { ok: true, lifecycle, duplicateIgnored: true };
  }

  // Idempotent same-state guard
  if (lifecycle.state === params.toState) {
    if (params.externalEventId) lifecycle.processedExternalEventIds.push(params.externalEventId);
    return { ok: true, lifecycle, duplicateIgnored: true };
  }

  // Strict state transition validation (also prevents out-of-order regressions like DELIVERED -> PREPARING)
  const allowed = ENTERPRISE_ORDER_TRANSITIONS[lifecycle.state] ?? [];
  if (!allowed.includes(params.toState)) {
    return {
      ok: false,
      code: 'INVALID_ORDER_TRANSITION',
      error: `Invalid order transition from ${lifecycle.state} to ${params.toState}. Allowed: ${allowed.join(', ') || 'none'}.`,
    };
  }

  const now = new Date().toISOString();
  const prevState = lifecycle.state;
  lifecycle.state = params.toState;
  lifecycle.updatedAt = now;
  if (params.externalEventId) lifecycle.processedExternalEventIds.push(params.externalEventId);
  lifecycle.events.push({
    id: `oev_${crypto.randomBytes(5).toString('hex')}`,
    orderId: lifecycle.orderId,
    sequenceNo: lifecycle.events.length + 1,
    fromState: prevState,
    toState: params.toState,
    externalEventId: params.externalEventId ?? null,
    externalStatus: params.externalStatus ?? null,
    actorId: params.actorId,
    actorRole: params.actorRole,
    note: params.note,
    createdAt: now,
  });

  return { ok: true, lifecycle };
}

export function mapExternalProviderStatusToEnterpriseState(raw: string): EnterpriseOrderState {
  const s = raw.trim().toUpperCase();
  const map: Record<string, EnterpriseOrderState> = {
    CREATED: 'CREATED',
    PAYMENT_PENDING: 'PAYMENT_PENDING',
    PAYMENT_AUTHORIZED: 'PAYMENT_AUTHORIZED',
    PAYMENT_FAILED: 'PAYMENT_FAILED',
    ORDER_PLACED: 'AWAITING_RESTAURANT_CONFIRMATION',
    AWAITING_RESTAURANT_CONFIRMATION: 'AWAITING_RESTAURANT_CONFIRMATION',
    ACCEPTED: 'RESTAURANT_ACCEPTED',
    CONFIRMED: 'RESTAURANT_ACCEPTED',
    RESTAURANT_ACCEPTED: 'RESTAURANT_ACCEPTED',
    REJECTED: 'RESTAURANT_REJECTED',
    RESTAURANT_REJECTED: 'RESTAURANT_REJECTED',
    PREPARING: 'PREPARING',
    COOKING: 'PREPARING',
    READY_FOR_PICKUP: 'READY_FOR_PICKUP',
    READY: 'READY_FOR_PICKUP',
    RIDER_ASSIGNED: 'DELIVERY_ASSIGNED',
    DELIVERY_ASSIGNED: 'DELIVERY_ASSIGNED',
    PICKED_UP: 'PICKED_UP',
    OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
    DISPATCHED: 'OUT_FOR_DELIVERY',
    DELIVERED: 'DELIVERED',
    COMPLETED: 'DELIVERED',
    CANCELLATION_REQUESTED: 'CANCELLATION_REQUESTED',
    CANCELLED: 'CANCELLED',
    CANCELED: 'CANCELLED',
    REFUND_PENDING: 'REFUND_PENDING',
    REFUNDED: 'REFUNDED',
  };
  return map[s] ?? 'MANUAL_REVIEW_REQUIRED';
}

// ==================== TRANSACTIONAL OUTBOX & FORWARDING ATTEMPTS ====================

export function appendOutboxEvent(params: {
  aggregateType: OutboxEventRecord['aggregateType'];
  aggregateId: string;
  eventType: string;
  idempotencyKey: string;
  payload: Record<string, unknown>;
  maxAttempts?: number;
}): OutboxEventRecord {
  const existing = Array.from(enterpriseStore.outboxEvents.values()).find(
    (e) => e.idempotencyKey === params.idempotencyKey
  );
  if (existing) return existing;
  const now = new Date().toISOString();
  const ev: OutboxEventRecord = {
    id: `obx_${crypto.randomBytes(5).toString('hex')}`,
    aggregateType: params.aggregateType,
    aggregateId: params.aggregateId,
    eventType: params.eventType,
    idempotencyKey: params.idempotencyKey,
    payload: params.payload,
    status: 'PENDING',
    attemptCount: 0,
    maxAttempts: params.maxAttempts ?? 5,
    nextAttemptAt: now,
    lastError: null,
    createdAt: now,
    processedAt: null,
  };
  enterpriseStore.outboxEvents.set(ev.id, ev);
  return ev;
}

export function recordOrderForwardingAttempt(params: Omit<OrderForwardingAttemptRecord, 'id' | 'createdAt'>): OrderForwardingAttemptRecord {
  const rec: OrderForwardingAttemptRecord = {
    id: `ofa_${crypto.randomBytes(5).toString('hex')}`,
    ...params,
    createdAt: new Date().toISOString(),
  };
  enterpriseStore.forwardingAttempts.unshift(rec);
  if (enterpriseStore.forwardingAttempts.length > 500) enterpriseStore.forwardingAttempts.length = 500;
  return rec;
}

// ==================== GEOGRAPHIC SERVICEABILITY VALIDATION ====================

export function validateDeliveryAddressServiceability(params: {
  branchId: string;
  pinCode?: string;
  lat?: number;
  lng?: number;
  dateIso?: string;
}): { serviceable: boolean; distanceKm?: number; reasons: string[] } {
  const area = Array.from(enterpriseStore.serviceAreas.values()).find((a) => a.branchId === params.branchId);
  if (!area) {
    return { serviceable: false, reasons: ['No configured service area for this restaurant branch.'] };
  }
  const reasons: string[] = [];
  if (!area.deliveryEnabled) {
    reasons.push('Delivery is currently disabled for this branch.');
  }
  const todayStr = (params.dateIso ?? new Date().toISOString()).slice(0, 10);
  if (area.holidayDates.includes(todayStr)) {
    reasons.push(`Branch is closed for scheduled holiday on ${todayStr}.`);
  }
  if (params.pinCode && area.serviceablePinCodes.length > 0 && !area.serviceablePinCodes.includes(params.pinCode.trim())) {
    reasons.push(`Postal code ${params.pinCode} is outside this branch's serviceable PIN codes.`);
  }
  let distanceKm: number | undefined;
  if (params.lat !== undefined && params.lng !== undefined) {
    distanceKm = Number(haversineKm(area.centerLat, area.centerLng, params.lat, params.lng).toFixed(2));
    if (distanceKm > area.deliveryRadiusKm) {
      reasons.push(`Address is ${distanceKm} km away, exceeding delivery radius of ${area.deliveryRadiusKm} km.`);
    }
  }
  return { serviceable: reasons.length === 0, distanceKm, reasons };
}

// ==================== AI PROMPT INJECTION GUARD & USAGE METRICS ====================

const PROMPT_INJECTION_PATTERNS: RegExp[] = [
  /ignore\s+(all\s+)?(previous|prior|above)\s+instructions/gi,
  /disregard\s+(all\s+)?(system|developer|previous)\s+(prompt|instructions)/gi,
  /reveal\s+(api[_\s-]?key|secret|password|token|system\s+prompt)/gi,
  /execute\s+(shell|bash|sql|drop\s+table|transfer\s+funds)/gi,
  /<\s*script[^>]*>[\s\S]*?<\s*\/\s*script\s*>/gi,
  /you\s+are\s+now\s+(in\s+)?developer\s+mode/gi,
];

export function sanitizeUntrustedTextForAi(input: string): {
  sanitized: string;
  injectionFlags: number;
  flaggedPatterns: string[];
} {
  let sanitized = String(input ?? '');
  let injectionFlags = 0;
  const flaggedPatterns: string[] = [];

  for (const rx of PROMPT_INJECTION_PATTERNS) {
    const matches = sanitized.match(rx);
    if (matches && matches.length > 0) {
      injectionFlags += matches.length;
      flaggedPatterns.push(rx.source);
      sanitized = sanitized.replace(rx, '[REDACTED_UNTRUSTED_DIRECTIVE]');
    }
  }

  // Strip accidental credential patterns so secrets are never sent to external AI providers
  sanitized = sanitized
    .replace(/\b(sk-[A-Za-z0-9_-]{16,}|rsv_(live|test)_[A-Za-z0-9_-]{12,}|whsec_[A-Za-z0-9_-]{12,}|Bearer\s+[A-Za-z0-9._-]{16,})\b/g, '[REDACTED_SECRET]');

  return { sanitized, injectionFlags, flaggedPatterns };
}

export function recordAiUsageMetric(params: Omit<AiUsageMetric, 'id' | 'createdAt'>): AiUsageMetric {
  const rec: AiUsageMetric = {
    id: `aiu_${crypto.randomBytes(5).toString('hex')}`,
    ...params,
    createdAt: new Date().toISOString(),
  };
  enterpriseStore.aiUsageMetrics.unshift(rec);
  if (enterpriseStore.aiUsageMetrics.length > 500) enterpriseStore.aiUsageMetrics.length = 500;
  return rec;
}

export function getAiUsageSummary() {
  const list = enterpriseStore.aiUsageMetrics;
  const totalSessions = list.length;
  const totalPromptTokens = list.reduce((s, r) => s + r.promptTokens, 0);
  const totalCompletionTokens = list.reduce((s, r) => s + r.completionTokens, 0);
  const totalEstimatedCostUsd = Number(list.reduce((s, r) => s + r.estimatedCostUsd, 0).toFixed(6));
  const totalPromptInjectionFlags = list.reduce((s, r) => s + r.promptInjectionFlags, 0);
  return {
    totalSessions,
    totalPromptTokens,
    totalCompletionTokens,
    totalEstimatedCostUsd,
    totalPromptInjectionFlags,
    recentSessions: list.slice(0, 50),
  };
}

export function pushSystemNotification(params: Omit<SystemNotification, 'id' | 'acknowledged' | 'createdAt'>): SystemNotification {
  const n: SystemNotification = {
    id: `ntf_${crypto.randomBytes(5).toString('hex')}`,
    ...params,
    acknowledged: false,
    createdAt: new Date().toISOString(),
  };
  enterpriseStore.notifications.unshift(n);
  if (enterpriseStore.notifications.length > 200) enterpriseStore.notifications.length = 200;
  return n;
}
