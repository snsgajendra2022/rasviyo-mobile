import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  authorizeWebsiteConnection,
  cancelConnectOrder,
  ConnectDomainError,
  connectStore,
  createConnectOrder,
  discoverWebsiteConnector,
  getConnectAnalyticsReport,
  getWebsiteCredentialMetadata,
  pollConnectOrderStatus,
  processIncomingConnectWebhook,
  queryUnifiedConnectCatalog,
  recordConnectAudit,
  revokeWebsiteCredentials,
  rotateWebsiteCredentials,
  setWebsitePublished,
  syncWebsiteConnection,
  testWebsiteIntegration,
} from '../domain/rasviyoConnect.js';
import {
  analyzeAuthorizedApiDocs,
  diagnoseIntegrationError,
  generateIntegrationAdapter,
  getAiProviderStatus,
  suggestFieldMappings,
} from '../domain/rasviyoConnectAi.js';
import { fail, ok, requireAuth } from '../middleware/core.js';
import { platformDb } from '../store/platformDb.js';
import { issueKhanaKhajanaPairingCode } from './khanaKhajanaConnect.js';

export const rasviyoConnectRouter = Router();

const ADMIN_ROLES = ['SUPER_ADMIN', 'OPS_ADMIN'] as const;

function sanitizeWebsite(w: ReturnType<typeof connectStore.websites.get>) {
  if (!w) return null;
  const { apiSecretEnc: _a, webhookSecretEnc: _b, ...safe } = w;
  return safe;
}

function handleConnectError(req: Request, res: Response, err: unknown) {
  if (err instanceof ConnectDomainError) {
    return res.status(err.statusCode).json({
      error: {
        code: err.code,
        message: err.message,
        details: err.details ?? null,
        correlationId: (req as Request & { correlationId?: string }).correlationId ?? null,
      },
    });
  }
  return fail(req, res, 500, 'CONNECT_INTERNAL_ERROR', (err as Error).message || 'Unexpected Rasviyo Connect error.');
}

// ==================== 1. SUPER ADMIN WEBSITE CONNECTION DASHBOARD & WIZARD ====================

/** List all connected restaurant websites (paginated, filterable for 100+ -> 1,000+ scale) */
rasviyoConnectRouter.get('/admin/connect/websites', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const state = String(req.query.state ?? '').trim();
  const mode = String(req.query.mode ?? '').trim();
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize ?? 50)));

  let list = Array.from(connectStore.websites.values());
  if (search) {
    list = list.filter(
      (w) => w.merchantName.toLowerCase().includes(search) || w.websiteUrl.toLowerCase().includes(search) || w.id.includes(search)
    );
  }
  if (state) list = list.filter((w) => w.lifecycleState === state);
  if (mode) list = list.filter((w) => w.connectionMode === mode);

  list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const total = list.length;
  const paged = list.slice((page - 1) * pageSize, page * pageSize).map(sanitizeWebsite);
  return ok(req, res, { total, page, pageSize, websites: paged });
});

/** Step 1 & 2: Add Website URL -> Auto-detect compatible Rasviyo Connect SDK / Multi-Tenant Hub */
rasviyoConnectRouter.post('/admin/connect/discover', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z.object({ websiteUrl: z.string().url() }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_URL', 'Provide a valid restaurant websiteUrl.');
  try {
    const result = await discoverWebsiteConnector(parsed.data.websiteUrl);
    return ok(req, res, result);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Step 3: Authorize & register website connection (auto-provisions 256-bit credentials for compatible SDK sites; encrypts provider-issued secrets for 3rd-party APIs) */
rasviyoConnectRouter.post('/admin/connect/websites', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      websiteUrl: z.string().url(),
      merchantName: z.string().min(2).optional(),
      apiKey: z.string().min(4).optional(),
      apiSecret: z.string().min(8).optional(),
      webhookSecret: z.string().min(8).optional(),
      authorizationGrantCode: z.string().min(4).optional(),
      connectionMode: z.enum(['MULTI_TENANT_HUB', 'SDK_STANDARD', 'CUSTOM_AI_MAPPED']).optional(),
      platformRuntime: z.enum(['khana-khajana-hub', 'node-express', 'nextjs', 'laravel', 'pos-bridge', 'custom']).optional(),
      tenantFilterIds: z.array(z.string()).optional(),
      syncIntervalMinutes: z.number().int().min(1).max(1440).optional(),
      rateLimitPerMinute: z.number().int().min(10).max(5000).optional(),
      autoSync: z.boolean().optional(),
      autoPublish: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_PAYLOAD', parsed.error.issues.map((i) => i.message).join('; '));
  }
  try {
    const website = await authorizeWebsiteConnection({
      ...parsed.data,
      actorId: req.user!.id,
      actorRole: req.user!.roles[0] ?? 'SUPER_ADMIN',
      rasviyoPublicBaseUrl: `${req.protocol}://${req.get('host')}`,
    });
    let syncSummary: unknown = null;
    let testSummary: unknown = null;
    if (parsed.data.autoSync) {
      syncSummary = await syncWebsiteConnection(website.id, { actorId: req.user!.id });
    }
    if (parsed.data.autoPublish) {
      testSummary = await testWebsiteIntegration(website.id, req.user!.id);
      setWebsitePublished(website.id, true, req.user!.id);
    }
    return ok(req, res, { website: sanitizeWebsite(website), syncSummary, testSummary }, 201);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Inspect non-sensitive credential metadata (API Key ID, version, AES-256-GCM status — NEVER plaintext secrets) */
rasviyoConnectRouter.get('/admin/connect/websites/:id/credentials', requireAuth([...ADMIN_ROLES]), (req, res) => {
  try {
    return ok(req, res, getWebsiteCredentialMetadata(String(req.params.id)));
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Rotate 256-bit API & Webhook credentials on both Rasviyo and compatible restaurant website */
rasviyoConnectRouter.post('/admin/connect/websites/:id/credentials/rotate', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      providerIssuedApiKey: z.string().min(4).optional(),
      providerIssuedApiSecret: z.string().min(8).optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_ROTATION', parsed.error.issues.map((i) => i.message).join('; '));
  }
  try {
    const result = await rotateWebsiteCredentials({
      websiteId: String(req.params.id),
      providerIssuedApiKey: parsed.data.providerIssuedApiKey,
      providerIssuedApiSecret: parsed.data.providerIssuedApiSecret,
      actorId: req.user!.id,
      actorRole: req.user!.roles[0] ?? 'SUPER_ADMIN',
    });
    return ok(req, res, result);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Revoke credentials on both Rasviyo and compatible restaurant website and pause immediately */
rasviyoConnectRouter.post('/admin/connect/websites/:id/credentials/revoke', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const reason = String(req.body?.reason ?? 'Revoked by Super Admin');
  try {
    const result = await revokeWebsiteCredentials({
      websiteId: String(req.params.id),
      reason,
      actorId: req.user!.id,
      actorRole: req.user!.roles[0] ?? 'SUPER_ADMIN',
    });
    return ok(req, res, result);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Step 4: Trigger Full or Incremental Menu/Restaurant/Branch/Price/Stock Sync */
rasviyoConnectRouter.post('/admin/connect/websites/:id/sync', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const tenantId = req.body?.tenantId ? String(req.body.tenantId) : undefined;
  const syncType = (req.body?.syncType ?? 'FULL') as 'FULL' | 'INCREMENTAL' | 'PRICE_STOCK' | 'ORDER_STATUS';
  try {
    const result = await syncWebsiteConnection(String(req.params.id), { tenantId, syncType, actorId: req.user!.id });
    return ok(req, res, result);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Bulk Async Sync across multiple connected websites with bounded concurrency (scales to 100+ -> 1,000+) */
rasviyoConnectRouter.post('/admin/connect/websites/bulk-sync', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const websiteIds: string[] = Array.isArray(req.body?.websiteIds) && req.body.websiteIds.length > 0
    ? req.body.websiteIds
    : Array.from(connectStore.websites.keys());
  const concurrency = Math.min(25, Math.max(1, Number(req.body?.concurrency ?? 10)));

  const results: { websiteId: string; ok: boolean; itemsSynced?: number; error?: string }[] = [];
  let cursor = 0;

  async function worker() {
    while (cursor < websiteIds.length) {
      const id = websiteIds[cursor++];
      try {
        const r = await syncWebsiteConnection(id, { syncType: 'INCREMENTAL', actorId: req.user!.id });
        results.push({ websiteId: id, ok: true, itemsSynced: r.itemsSynced });
      } catch (err) {
        results.push({ websiteId: id, ok: false, error: (err as Error).message });
      }
    }
  }

  await Promise.all(Array.from({ length: Math.min(concurrency, websiteIds.length) }, () => worker()));
  return ok(req, res, {
    requested: websiteIds.length,
    succeeded: results.filter((r) => r.ok).length,
    failed: results.filter((r) => !r.ok).length,
    results,
  });
});

/** Step 5: Test Integration (live signed health + quote verification) */
rasviyoConnectRouter.post('/admin/connect/websites/:id/test', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  try {
    const result = await testWebsiteIntegration(String(req.params.id), req.user!.id);
    return ok(req, res, result);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Step 6: Publish or Pause website on Rasviyo Customer Web & Mobile App */
rasviyoConnectRouter.post('/admin/connect/websites/:id/publish', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const published = req.body?.published !== undefined ? Boolean(req.body.published) : true;
  try {
    const website = setWebsitePublished(String(req.params.id), published, req.user!.id);
    return ok(req, res, { website: sanitizeWebsite(website) });
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Reports, Analytics, Health & Audit History */
rasviyoConnectRouter.get('/admin/connect/reports', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, getConnectAnalyticsReport());
});

rasviyoConnectRouter.get('/admin/connect/audit', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const websiteId = req.query.websiteId ? String(req.query.websiteId) : null;
  const logs = websiteId
    ? connectStore.auditLog.filter((a) => a.websiteId === websiteId)
    : connectStore.auditLog;
  return ok(req, res, logs.slice(0, 100));
});

/** Issue a one-time merchant pairing grant code for our own Khana Khajana Multi-Tenant Hub (Requirement 8) */
rasviyoConnectRouter.post('/admin/connect/khana-khajana/pairing-code', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const pairing = issueKhanaKhajanaPairingCode();
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'KHANA_KHAJANA_PAIRING_ISSUED', `Issued one-time Khana Khajana pairing code (expires ${pairing.expiresAt})`);
  return ok(req, res, pairing, 201);
});

// ==================== 2. AI-ASSISTED ONBOARDING, MAPPING, ADAPTER GENERATION & DIAGNOSIS ====================

/** Safe server-side .env AI configuration status (NEVER returns AI_API_KEY) */
rasviyoConnectRouter.get('/admin/connect/ai/config', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, getAiProviderStatus());
});

rasviyoConnectRouter.post('/admin/connect/ai/analyze-docs', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      websiteUrl: z.string().url(),
      merchantName: z.string().min(2),
      openApiSpec: z.union([z.string(), z.record(z.unknown())]).optional(),
      sampleEndpoints: z.array(z.string()).optional(),
      authDescription: z.string().optional(),
      detectedTechnology: z.string().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_INPUT', 'Provide websiteUrl, merchantName, and authorized API docs or sample endpoints.');
  const result = await analyzeAuthorizedApiDocs(parsed.data);
  connectStore.aiSessions.unshift({ id: result.sessionId, websiteId: null, type: 'ONBOARDING_DOCS', result, createdAt: result.analyzedAt });
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'AI_ONBOARDING_ANALYZED', `Analyzed API docs for ${parsed.data.merchantName} (readiness ${result.readinessScore}%, provider=${result.aiProvider})`);
  return ok(req, res, result);
});

rasviyoConnectRouter.post('/admin/connect/ai/suggest-mappings', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      entityType: z.enum(['MENU_ITEM', 'RESTAURANT', 'BRANCH', 'ORDER']),
      samplePayload: z.record(z.unknown()),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_INPUT', 'Provide entityType and samplePayload JSON object.');
  const result = await suggestFieldMappings(parsed.data);
  connectStore.aiSessions.unshift({ id: result.sessionId, websiteId: null, type: 'FIELD_MAPPING', result, createdAt: result.generatedAt });
  return ok(req, res, result);
});

rasviyoConnectRouter.post('/admin/connect/ai/generate-adapter', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      websiteUrl: z.string().url(),
      merchantName: z.string().min(2),
      targetRuntime: z.enum(['node-express', 'nextjs', 'laravel']).default('node-express'),
      inferredAuthMethod: z.enum(['HMAC_SIGNED', 'OAUTH2_CLIENT_CREDENTIALS', 'BEARER_TOKEN', 'API_KEY']).optional(),
      endpoints: z.record(z.string().optional()).optional(),
      isOwnInfrastructure: z.boolean().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_INPUT', 'Provide websiteUrl, merchantName, and targetRuntime (node-express, nextjs, or laravel).');
  const result = await generateIntegrationAdapter(parsed.data);
  connectStore.aiSessions.unshift({ id: result.sessionId, websiteId: null, type: 'ADAPTER_GENERATION', result, createdAt: result.generatedAt });
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'AI_ADAPTER_GENERATED', `Generated ${result.targetRuntime} adapter (${result.fileName}) for ${parsed.data.merchantName} for developer review`);
  return ok(req, res, result);
});

rasviyoConnectRouter.post('/admin/connect/ai/diagnose-error', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      errorCode: z.string().optional(),
      httpStatus: z.number().int().optional(),
      message: z.string().min(1),
      endpoint: z.string().optional(),
      websiteUrl: z.string().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_INPUT', 'Provide error message to diagnose.');
  const result = await diagnoseIntegrationError(parsed.data);
  connectStore.aiSessions.unshift({ id: result.sessionId, websiteId: null, type: 'ERROR_DIAGNOSIS', result, createdAt: result.diagnosedAt });
  return ok(req, res, result);
});

// ==================== 3. REAL-TIME SIGNED WEBHOOK RECEIVER ====================

rasviyoConnectRouter.post('/connect/webhooks/:websiteId', (req, res) => {
  try {
    const rawBody = (req as Request & { rawBody?: string }).rawBody ?? JSON.stringify(req.body ?? {});
    const result = processIncomingConnectWebhook({
      websiteId: String(req.params.websiteId),
      timestamp: req.header('x-rasviyo-timestamp') ?? undefined,
      signature: req.header('x-rasviyo-signature') ?? undefined,
      rawBody,
    });
    return ok(req, res, result);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

// ==================== 4. UNIFIED MOBILE APP & CUSTOMER WEBSITE CATALOG + ORDER API ====================

/** Unified Catalog API serving both Rasviyo React Native App and Customer Website */
rasviyoConnectRouter.get('/connect/catalog', (req, res) => {
  const catalog = queryUnifiedConnectCatalog({
    pinCode: req.query.pinCode ? String(req.query.pinCode) : undefined,
    cityId: req.query.cityId ? String(req.query.cityId) : undefined,
    cityName: req.query.cityName ? String(req.query.cityName) : undefined,
    search: req.query.search ? String(req.query.search) : undefined,
    category: req.query.category ? String(req.query.category) : undefined,
    dietLabel: req.query.dietLabel ? String(req.query.dietLabel) : undefined,
    websiteId: req.query.websiteId ? String(req.query.websiteId) : undefined,
    onlyAvailable: req.query.onlyAvailable === 'true',
    includeUnpublished: req.query.includeUnpublished === 'true' && Boolean(req.user?.roles.some((r) => ['SUPER_ADMIN', 'OPS_ADMIN'].includes(r))),
    page: req.query.page ? Number(req.query.page) : 1,
    pageSize: req.query.pageSize ? Number(req.query.pageSize) : 24,
  });
  return ok(req, res, catalog);
});

/** Customer Order Creation inside Rasviyo -> Live-verified & routed to Restaurant POS + Kitchen TV */
rasviyoConnectRouter.post('/connect/orders', requireAuth(), async (req, res) => {
  const parsed = z
    .object({
      idempotencyKey: z.string().min(6).optional(),
      pinCode: z.string().min(4),
      fulfillmentMode: z.enum(['DELIVERY', 'PICKUP']).default('DELIVERY'),
      paymentMethod: z.enum(['UPI', 'CARD', 'COD', 'WALLET']).default('UPI'),
      paymentReference: z.string().optional(),
      customerName: z.string().optional(),
      customerPhone: z.string().optional(),
      addressLine: z.string().optional(),
      notes: z.string().optional(),
      lines: z
        .array(
          z.object({
            offerId: z.string().min(1),
            quantity: z.number().int().min(1).max(50),
            expectedUnitPriceMinor: z.number().int().min(0).optional(),
            variantIds: z.array(z.string()).optional(),
            addonIds: z.array(z.string()).optional(),
          })
        )
        .min(1),
    })
    .safeParse(req.body);
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_ORDER_PAYLOAD', parsed.error.issues.map((i) => i.message).join('; '));
  }

  const idemKey = req.header('idempotency-key') || req.header('x-idempotency-key') || parsed.data.idempotencyKey || `auto_${crypto.randomBytes(6).toString('hex')}`;
  try {
    const result = await createConnectOrder({
      idempotencyKey: idemKey,
      customerId: req.user!.id,
      customerName: parsed.data.customerName || req.user!.name || 'Rasviyo Customer',
      customerPhone: parsed.data.customerPhone || req.user!.phoneE164 || '+919999999999',
      addressLine: parsed.data.addressLine,
      pinCode: parsed.data.pinCode,
      fulfillmentMode: parsed.data.fulfillmentMode,
      paymentMethod: parsed.data.paymentMethod,
      paymentReference: parsed.data.paymentReference,
      notes: parsed.data.notes,
      lines: parsed.data.lines,
    });
    return ok(req, res, result, result.duplicatePrevented ? 200 : 201);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Retrieve centralized order + POS/KDS references + live tracking */
rasviyoConnectRouter.get('/connect/orders/:orderId', requireAuth(), async (req, res) => {
  const orderId = String(req.params.orderId);
  const order = platformDb.universalOrders.get(orderId);
  const meta = connectStore.orderMetaByOrderId.get(orderId);
  if (!order || !meta) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Connect order not found.');

  if (req.query.refresh === 'true') {
    try {
      const refreshed = await pollConnectOrderStatus(order.id);
      return ok(req, res, { order: refreshed.order, connectMeta: meta, tracking: refreshed.tracking });
    } catch (err) {
      return handleConnectError(req, res, err);
    }
  }
  return ok(req, res, { order, connectMeta: meta, tracking: meta.deliveryTracking });
});

/** Cancel order and propagate cancellation to connected restaurant system */
rasviyoConnectRouter.post('/connect/orders/:orderId/cancel', requireAuth(), async (req, res) => {
  const reason = String(req.body?.reason ?? 'Customer requested cancellation');
  try {
    const order = await cancelConnectOrder(String(req.params.orderId), reason, req.user!.id);
    return ok(req, res, { order });
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});
