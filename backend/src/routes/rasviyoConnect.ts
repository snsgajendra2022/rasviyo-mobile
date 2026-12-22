import crypto from 'node:crypto';
import { Router, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  authorizeWebsiteConnection,
  cancelConnectOrder,
  ConnectDomainError,
  connectStore,
  createConnectOrder,
  deleteWebsiteConnection,
  discoverWebsiteConnector,
  getConnectAnalyticsReport,
  getConnectOperationalTelemetry,
  getProviderProfile,
  getWebsiteCredentialMetadata,
  pollConnectOrderStatus,
  processIncomingConnectWebhook,
  PROVIDER_REGISTRY,
  queryUnifiedConnectCatalog,
  recordConnectAudit,
  revokeWebsiteCredentials,
  rotateWebsiteCredentials,
  setWebsitePublished,
  syncWebsiteConnection,
  testWebsiteIntegration,
  V4_STATUS_RESOLUTIONS,
  type V4IntegrationMode,
} from '../domain/rasviyoConnect.js';
import { buildSwiggyOAuthPkceFlow } from '../domain/rasviyoConnectAdapters.js';
import {
  clearSwiggyMcpSession,
  createSwiggyPkceChallenge,
  getSwiggyMcpOverview,
  invokeSwiggyMcpTool,
  saveSwiggyMcpSession,
  updateSwiggyCartContext,
  type SwiggyMcpServerId,
} from '../domain/swiggyMcp.js';
import {
  analyzeAuthorizedApiDocs,
  diagnoseIntegrationError,
  discoverCatalogWithAiFallback,
  generateIntegrationAdapter,
  generateIntegrationTestCases,
  getAiProviderStatus,
  suggestFieldMappings,
  validateCatalogResponseStructure,
} from '../domain/rasviyoConnectAi.js';
import {
  createUniversalOrderConnector,
  getOrderSyncOverview,
  getOrderSyncTimeline,
  orderSyncStore,
  processInboundOrderWebhook,
  retryOrderSyncJob,
} from '../domain/orderSyncEngine.js';
import { fail, ok, requireAuth } from '../middleware/core.js';
import { platformDb } from '../store/platformDb.js';
import { issueKhanaKhajanaPairingCode } from './khanaKhajanaConnect.js';
import {
  ENTERPRISE_CAPABILITIES,
  ENTERPRISE_CONNECTOR_TYPES,
  ENTERPRISE_INTEGRATION_STATUSES,
  enterpriseConnectorRegistry,
  mapConnectCapabilitiesToEnterprise,
  mapV4ModeToEnterpriseConnectorType,
  mapV4StatusToEnterpriseStatus,
  type EnterpriseConnectorType,
} from '../domain/connectorContract.js';
import {
  ENTERPRISE_ORDER_STATES,
  ENTERPRISE_SYNC_TYPES,
  acquireSyncLock,
  appendOutboxEvent,
  applyCanonicalFieldMapping,
  checkStaleCatalogGuard,
  completeSyncCheckpoint,
  enqueueEnterpriseSyncJob,
  enterpriseStore,
  getAiUsageSummary,
  initOrderLifecycle,
  pushSystemNotification,
  recordSyncJobFailure,
  replayDeadLetterSyncJob,
  transitionEnterpriseOrderState,
  validateDeliveryAddressServiceability,
  type CanonicalFieldMappingRule,
  type EnterpriseOrderState,
  type EnterpriseSyncType,
} from '../domain/enterpriseConnectEngine.js';
import {
  autonomousStore,
  enrollPartnerPortalFallback,
  generateAutonomousPairingCredentials,
  getAutonomousControlCenterSummary,
  grantMerchantConsent,
  resumeAutonomousConnection,
  startAutonomousConnection,
  triggerSelfHealingIncident,
  type SelfHealingIncidentType,
} from '../domain/autonomousConnect.js';

export const rasviyoConnectRouter = Router();

const ADMIN_ROLES = ['SUPER_ADMIN', 'OPS_ADMIN'] as const;
const POS_AND_ADMIN_ROLES = ['SUPER_ADMIN', 'OPS_ADMIN', 'PARTNER_OWNER', 'PARTNER_MANAGER', 'PARTNER_KITCHEN'] as const;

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

/** Centralized V4 Provider Registry (14 provider profiles + status resolution guide) */
rasviyoConnectRouter.get('/admin/connect/providers', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, {
    total: PROVIDER_REGISTRY.length,
    providers: PROVIDER_REGISTRY,
    statusResolutions: V4_STATUS_RESOLUTIONS,
  });
});

rasviyoConnectRouter.get('/admin/connect/providers/:providerId', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const profile = getProviderProfile(String(req.params.providerId));
  if (!profile) return fail(req, res, 404, 'PROVIDER_NOT_FOUND', `Provider "${req.params.providerId}" not found.`);
  return ok(req, res, profile);
});

/** Generate OAuth 2.1 + PKCE handshake URL for Official Swiggy Food MCP */
rasviyoConnectRouter.post('/admin/connect/providers/swiggy/pkce', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const clientId = String(req.body?.clientId ?? '').trim();
  const redirectUri = String(req.body?.redirectUri ?? `${req.protocol}://${req.get('host')}/integrations/#connect`).trim();
  if (!clientId) return fail(req, res, 400, 'CLIENT_ID_REQUIRED', 'Provide your approved Swiggy MCP OAuth clientId.');
  const flow = buildSwiggyOAuthPkceFlow({ clientId, redirectUri });
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'SWIGGY_MCP_PKCE_INITIATED', `Prepared Swiggy Food MCP OAuth 2.1 PKCE handshake for client ${clientId}`);
  return ok(req, res, flow);
});

/** V4 Operational Telemetry: Health, Errors, Order Routing, Webhooks, API Usage, Credentials, Audits */
rasviyoConnectRouter.get('/admin/connect/operations', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, getConnectOperationalTelemetry());
});

/** List all connected restaurant websites (paginated, filterable for 100+ -> 1,000+ scale) */
rasviyoConnectRouter.get('/admin/connect/websites', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const search = String(req.query.search ?? '').trim().toLowerCase();
  const state = String(req.query.state ?? '').trim();
  const mode = String(req.query.mode ?? '').trim();
  const integrationMode = String(req.query.integrationMode ?? '').trim();
  const providerId = String(req.query.providerId ?? '').trim();
  const v4Status = String(req.query.v4Status ?? '').trim();
  const page = Math.max(1, Number(req.query.page ?? 1));
  const pageSize = Math.min(200, Math.max(1, Number(req.query.pageSize ?? 50)));

  let list = Array.from(connectStore.websites.values());
  if (search) {
    list = list.filter(
      (w) =>
        w.merchantName.toLowerCase().includes(search) ||
        w.websiteUrl.toLowerCase().includes(search) ||
        w.providerName.toLowerCase().includes(search) ||
        w.id.includes(search)
    );
  }
  if (state) list = list.filter((w) => w.lifecycleState === state);
  if (mode) list = list.filter((w) => w.connectionMode === mode);
  if (integrationMode) list = list.filter((w) => w.integrationMode === integrationMode);
  if (providerId) list = list.filter((w) => w.providerId === providerId);
  if (v4Status) list = list.filter((w) => w.v4Status === v4Status);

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

/** Step 3: V4 Universal Authorization across all 12 modes & 8 dynamic authentication methods */
rasviyoConnectRouter.post('/admin/connect/websites', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      websiteUrl: z.string().url(),
      merchantName: z.string().min(2).optional(),
      providerId: z.string().min(2).optional(),
      integrationMode: z
        .enum([
          'NATIVE_SDK',
          'SHARED_BACKEND',
          'OFFICIAL_MCP',
          'REST_API',
          'GRAPHQL_API',
          'WOOCOMMERCE',
          'SHOPIFY',
          'CUSTOM_WEBHOOK',
          'JSON_FEED',
          'CSV_FEED',
          'AI_ASSISTED',
          'REFERRAL_ONLY',
        ])
        .optional(),
      authMethod: z
        .enum([
          'NATIVE_PAIRING',
          'API_KEY',
          'API_KEY_AND_SECRET',
          'BEARER_TOKEN',
          'OAUTH2',
          'OAUTH2_PKCE',
          'SIGNED_REQUEST',
          'SERVICE_ACCOUNT',
          'NONE',
        ])
        .optional(),
      activationMode: z
        .enum([
          'RESTAURANT_INFO_ONLY',
          'CATALOG_SYNC_ONLY',
          'CATALOG_AND_LIVE_PRICING',
          'CATALOG_AND_ORDERING',
          'FULL_ORDERING_AND_TRACKING',
          'EXTERNAL_CHECKOUT',
          'REFERRAL_ORDERING',
        ])
        .optional(),
      apiKey: z.string().min(1).optional(),
      apiSecret: z.string().min(1).optional(),
      bearerToken: z.string().min(1).optional(),
      oauthAccessToken: z.string().min(1).optional(),
      consumerKey: z.string().min(1).optional(),
      consumerSecret: z.string().min(1).optional(),
      serviceAccountJson: z.string().min(1).optional(),
      webhookSecret: z.string().min(8).optional(),
      authorizationGrantCode: z.string().min(4).optional(),
      mcpEndpoint: z.string().url().optional(),
      feedUrl: z.string().url().optional(),
      referralUrl: z.string().url().optional(),
      customEndpoints: z
        .object({
          health: z.string().optional(),
          catalog: z.string().optional(),
          quote: z.string().optional(),
          orders: z.string().optional(),
          orderStatus: z.string().optional(),
          graphql: z.string().optional(),
        })
        .optional(),
      customAuthHeaderName: z.string().optional(),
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

/** Remove a website connection (cleans up duplicate/test entries) */
rasviyoConnectRouter.delete('/admin/connect/websites/:id', requireAuth([...ADMIN_ROLES]), (req, res) => {
  try {
    return ok(req, res, deleteWebsiteConnection(String(req.params.id), req.user!.id));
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

rasviyoConnectRouter.post('/admin/connect/ai/auto-detect', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z.object({ websiteUrl: z.string().url() }).safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'VALIDATION_ERROR', parsed.error.issues[0]?.message ?? 'Valid websiteUrl required.');
  try {
    const origin = new URL(parsed.data.websiteUrl).origin;
    let merchantName = new URL(origin).hostname.replace(/^www\./, '');
    try {
      const home = await fetch(`${origin}/`, {
        headers: { 'user-agent': 'Rasviyo-AI-Connect/4.0', accept: 'text/html' },
        signal: AbortSignal.timeout(6000),
      });
      if (home.ok) {
        const html = await home.text();
        const title = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i)?.[1]?.replace(/\s+/g, ' ').trim();
        if (title) merchantName = title.split(/[|—–-]/)[0].trim() || merchantName;
      }
    } catch {
      // keep hostname fallback
    }

    const discovered = await discoverCatalogWithAiFallback({
      websiteUrl: origin,
      merchantName,
    });
    const endpointPath = (() => {
      try {
        return new URL(discovered.discoveredEndpoint).pathname || '/';
      } catch {
        return '/';
      }
    })();
    return ok(req, res, {
      websiteUrl: origin,
      merchantName,
      sourceType: discovered.sourceType,
      discoveredEndpoint: discovered.discoveredEndpoint,
      endpointsText: [endpointPath, ...discovered.menuPdfUrls].join('\n'),
      sampleMenuJson: discovered.products.slice(0, 5),
      totalItemsFound: discovered.products.length,
      menuPdfUrls: discovered.menuPdfUrls,
      note: discovered.note,
    });
  } catch (err) {
    return fail(req, res, 400, 'AUTO_DETECT_FAILED', err instanceof Error ? err.message : 'Auto-detect failed.');
  }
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

/** V4 AI Integration Test Case Generator (Section 4) */
rasviyoConnectRouter.post('/admin/connect/ai/generate-tests', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      websiteUrl: z.string().url(),
      merchantName: z.string().min(2),
      integrationMode: z.string().min(2).default('REST_API'),
      endpoints: z.record(z.string().optional()).optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_INPUT', 'Provide websiteUrl, merchantName, and integrationMode.');
  const result = await generateIntegrationTestCases(parsed.data);
  connectStore.aiSessions.unshift({ id: result.sessionId, websiteId: null, type: 'TEST_GENERATION', result, createdAt: result.generatedAt });
  return ok(req, res, result);
});

/** V4 AI Response Structure Validator & Inconsistency Detector (Section 4) */
rasviyoConnectRouter.post('/admin/connect/ai/validate-response', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const payload = req.body?.payload;
  if (payload === undefined) return fail(req, res, 400, 'INVALID_INPUT', 'Provide JSON payload to validate.');
  return ok(req, res, validateCatalogResponseStructure(payload));
});

// ==================== 3. REAL-TIME SIGNED WEBHOOK RECEIVER ====================

/** Inbound HMAC-SHA256 verified bidirectional order-status & payment/refund webhook (MUST be mounted before /:websiteId) */
rasviyoConnectRouter.post('/connect/webhooks/order-status', (req, res) => {
  const bodyObj = (req.body && typeof req.body === 'object' ? req.body : {}) as Record<string, unknown>;
  const websiteId = String(req.headers['x-rasviyo-website-id'] ?? req.query.websiteId ?? bodyObj.websiteId ?? '');
  const tenantId =
    typeof req.headers['x-rasviyo-tenant-id'] === 'string'
      ? req.headers['x-rasviyo-tenant-id']
      : typeof bodyObj.tenantId === 'string'
        ? bodyObj.tenantId
        : undefined;
  if (!websiteId) return fail(req, res, 400, 'WEBSITE_ID_REQUIRED', 'Provide X-Rasviyo-Website-Id header, websiteId query param, or payload websiteId.');
  const rawBody = typeof req.body === 'string' ? req.body : JSON.stringify(req.body ?? {});
  const result = processInboundOrderWebhook({
    websiteId,
    tenantId,
    rawBody,
    headers: {
      'x-rasviyo-timestamp': typeof req.headers['x-rasviyo-timestamp'] === 'string' ? req.headers['x-rasviyo-timestamp'] : undefined,
      'x-rasviyo-signature': typeof req.headers['x-rasviyo-signature'] === 'string' ? req.headers['x-rasviyo-signature'] : undefined,
      'x-rasviyo-event-id': typeof req.headers['x-rasviyo-event-id'] === 'string' ? req.headers['x-rasviyo-event-id'] : undefined,
    },
  });
  if (!result.accepted) {
    return fail(req, res, result.httpStatus, 'WEBHOOK_REJECTED', result.reason ?? 'Webhook verification failed.');
  }
  return ok(req, res, result);
});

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

/** Unified Catalog API serving both Rasviyo React Native App and Customer Website (Full Geo Hierarchy + V4 Provider Filters) */
rasviyoConnectRouter.get('/connect/catalog', (req, res) => {
  const catalog = queryUnifiedConnectCatalog({
    countryCode: req.query.countryCode ? String(req.query.countryCode) : undefined,
    stateName: req.query.stateName ? String(req.query.stateName) : undefined,
    districtName: req.query.districtName ? String(req.query.districtName) : undefined,
    pinCode: req.query.pinCode ? String(req.query.pinCode) : undefined,
    cityId: req.query.cityId ? String(req.query.cityId) : undefined,
    cityName: req.query.cityName ? String(req.query.cityName) : undefined,
    localityName: req.query.localityName ? String(req.query.localityName) : undefined,
    search: req.query.search ? String(req.query.search) : undefined,
    category: req.query.category ? String(req.query.category) : undefined,
    dietLabel: req.query.dietLabel ? String(req.query.dietLabel) : undefined,
    websiteId: req.query.websiteId ? String(req.query.websiteId) : undefined,
    providerId: req.query.providerId ? String(req.query.providerId) : undefined,
    integrationMode: req.query.integrationMode ? (String(req.query.integrationMode) as V4IntegrationMode) : undefined,
    orderingSupported:
      req.query.orderingSupported === 'true'
        ? true
        : req.query.orderingSupported === 'false'
          ? false
          : undefined,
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

// ==================== 5. SWIGGY MCP BUILDERS CLUB (FOOD · INSTAMART · DINEOUT · SCENES) + POS ====================

rasviyoConnectRouter.get('/connect/swiggy-mcp/overview', requireAuth([...POS_AND_ADMIN_ROLES]), (req, res) => {
  return ok(req, res, getSwiggyMcpOverview());
});

rasviyoConnectRouter.post('/connect/swiggy-mcp/pkce', requireAuth([...POS_AND_ADMIN_ROLES]), (req, res) => {
  const clientId = String(req.body?.clientId ?? '').trim();
  const redirectUri = String(req.body?.redirectUri ?? `${req.protocol}://${req.get('host')}/integrations/#swiggy-mcp`).trim();
  const flow = createSwiggyPkceChallenge({ clientId: clientId || undefined, redirectUri });
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'SWIGGY_MCP_PKCE_CREATED', `Generated OAuth 2.1 PKCE challenge for Swiggy MCP`);
  return ok(req, res, flow);
});

rasviyoConnectRouter.post('/connect/swiggy-mcp/session', requireAuth([...POS_AND_ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      clientId: z.string().optional(),
      redirectUri: z.string().url().optional(),
      accessToken: z.string().min(6).optional(),
      environment: z.enum(['LOCALHOST_DEV', 'PRODUCTION_ALLOWLISTED']).optional(),
      customEndpoints: z
        .object({
          food: z.string().url().optional(),
          instamart: z.string().url().optional(),
          dineout: z.string().url().optional(),
          scenes: z.string().url().optional(),
        })
        .optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_SWIGGY_SESSION', parsed.error.issues.map((i) => i.message).join('; '));
  }
  const session = saveSwiggyMcpSession(parsed.data);
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'SWIGGY_MCP_SESSION_SAVED', `Updated Swiggy MCP OAuth 2.1 session (authorized=${session.authorized}, env=${session.environment})`);
  return ok(req, res, session);
});

rasviyoConnectRouter.delete('/connect/swiggy-mcp/session', requireAuth([...POS_AND_ADMIN_ROLES]), (req, res) => {
  const session = clearSwiggyMcpSession();
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'SWIGGY_MCP_SESSION_CLEARED', 'Cleared Swiggy MCP OAuth 2.1 token from encrypted vault');
  return ok(req, res, session);
});

rasviyoConnectRouter.post('/connect/swiggy-mcp/cart-context', requireAuth([...POS_AND_ADMIN_ROLES]), (req, res) => {
  const patch = req.body ?? {};
  const updated = updateSwiggyCartContext({
    selectedAddressId: patch.selectedAddressId !== undefined ? (patch.selectedAddressId ? String(patch.selectedAddressId) : null) : undefined,
    selectedRestaurantId: patch.selectedRestaurantId !== undefined ? (patch.selectedRestaurantId ? String(patch.selectedRestaurantId) : null) : undefined,
    activeCartId: patch.activeCartId !== undefined ? (patch.activeCartId ? String(patch.activeCartId) : null) : undefined,
    activeOrderId: patch.activeOrderId !== undefined ? (patch.activeOrderId ? String(patch.activeOrderId) : null) : undefined,
    activeBookingId: patch.activeBookingId !== undefined ? (patch.activeBookingId ? String(patch.activeBookingId) : null) : undefined,
    paymentState: patch.paymentState ?? undefined,
  });
  return ok(req, res, updated);
});

rasviyoConnectRouter.post('/connect/swiggy-mcp/invoke', requireAuth([...POS_AND_ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      serverId: z.enum(['food', 'instamart', 'dineout', 'scenes']),
      toolName: z.string().min(2),
      args: z.record(z.unknown()).optional(),
      overrideEndpoint: z.string().url().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_MCP_CALL', 'Provide valid serverId (food|instamart|dineout|scenes) and toolName.');
  }
  try {
    const result = await invokeSwiggyMcpTool({
      serverId: parsed.data.serverId as SwiggyMcpServerId,
      toolName: parsed.data.toolName,
      args: parsed.data.args,
      overrideEndpoint: parsed.data.overrideEndpoint,
    });
    recordConnectAudit(
      req.user!.id,
      req.user!.roles[0] ?? 'SUPER_ADMIN',
      'SWIGGY_MCP_TOOL_INVOKED',
      `Swiggy MCP ${parsed.data.serverId}.${parsed.data.toolName} -> ok=${result.ok} (HTTP ${result.httpStatus}, ${result.latencyMs}ms)`
    );
    return ok(req, res, result, result.ok ? 200 : result.httpStatus === 401 ? 401 : 200);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

// ==================== 6. ENTERPRISE CONNECTOR REGISTRY, 17-CAPABILITY MATRIX & VERSIONING ====================

rasviyoConnectRouter.get('/admin/connect/connectors', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const plugins = enterpriseConnectorRegistry.list();
  return ok(req, res, {
    total: plugins.length,
    connectorTypes: ENTERPRISE_CONNECTOR_TYPES,
    allCapabilities: ENTERPRISE_CAPABILITIES,
    allStatuses: ENTERPRISE_INTEGRATION_STATUSES,
    connectors: plugins,
  });
});

rasviyoConnectRouter.post('/admin/connect/connectors/:connectorType/version', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const connectorType = String(req.params.connectorType) as EnterpriseConnectorType;
  if (!ENTERPRISE_CONNECTOR_TYPES.includes(connectorType)) {
    return fail(req, res, 404, 'CONNECTOR_NOT_FOUND', `Unknown connector type '${connectorType}'.`);
  }
  const parsed = z.object({ version: z.string().min(1), releaseNotes: z.string().optional() }).safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_VERSION', 'Provide version string (e.g. 1.2.0).');
  const updated = enterpriseConnectorRegistry.setActiveVersion(connectorType, parsed.data.version, parsed.data.releaseNotes);
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'CONNECTOR_VERSION_UPDATED', `${connectorType} -> v${updated.activeVersion}`);
  return ok(req, res, updated);
});

rasviyoConnectRouter.patch('/admin/connect/connectors/:connectorType/lifecycle', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const connectorType = String(req.params.connectorType) as EnterpriseConnectorType;
  if (!ENTERPRISE_CONNECTOR_TYPES.includes(connectorType)) {
    return fail(req, res, 404, 'CONNECTOR_NOT_FOUND', `Unknown connector type '${connectorType}'.`);
  }
  const parsed = z.object({ lifecycleStatus: z.enum(['ACTIVE', 'BETA', 'DEPRECATED', 'DISABLED']) }).safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_LIFECYCLE', 'Provide lifecycleStatus (ACTIVE|BETA|DEPRECATED|DISABLED).');
  const updated = enterpriseConnectorRegistry.setLifecycleStatus(connectorType, parsed.data.lifecycleStatus);
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'CONNECTOR_LIFECYCLE_UPDATED', `${connectorType} -> ${updated.lifecycleStatus}`);
  return ok(req, res, updated);
});

rasviyoConnectRouter.get('/admin/connect/capabilities-matrix', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const websites = Array.from(connectStore.websites.values()).map((w) => ({
    websiteId: w.id,
    merchantName: w.merchantName,
    websiteUrl: w.websiteUrl,
    connectorType: mapV4ModeToEnterpriseConnectorType(w.integrationMode, w.platformRuntime),
    enterpriseStatus: mapV4StatusToEnterpriseStatus(w.v4Status, {
      orderingSupported: w.capabilities.orderCreate,
      activationMode: w.activationMode,
    }),
    capabilities: mapConnectCapabilitiesToEnterprise(w.capabilities as unknown as Record<string, boolean | undefined>),
  }));
  return ok(req, res, {
    allCapabilities: ENTERPRISE_CAPABILITIES,
    totalWebsites: websites.length,
    websites,
    connectorPlugins: enterpriseConnectorRegistry.list().map((p) => ({
      connectorType: p.connectorType,
      displayName: p.displayName,
      activeVersion: p.activeVersion,
      lifecycleStatus: p.lifecycleStatus,
      capabilities: ENTERPRISE_CAPABILITIES.reduce<Record<string, boolean>>((acc, cap) => {
        acc[cap] = p.capabilities.includes(cap);
        return acc;
      }, {}),
    })),
  });
});

// ==================== 7. CANONICAL FIELD MAPPINGS & IMPORT REVIEW QUEUE ====================

rasviyoConnectRouter.get('/admin/connect/field-mappings', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const connectorId = req.query.connectorId ? String(req.query.connectorId) : null;
  let rules = Array.from(enterpriseStore.fieldMappings.values());
  if (connectorId) rules = rules.filter((r) => r.connectorId === connectorId);
  return ok(req, res, { total: rules.length, rules });
});

rasviyoConnectRouter.post('/admin/connect/field-mappings', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      connectorId: z.string().min(2),
      schemaVersion: z.string().default('1.0'),
      entityType: z.enum(['RESTAURANT', 'BRANCH', 'CATEGORY', 'MENU_ITEM', 'ORDER']),
      sourcePath: z.string().min(1),
      targetField: z.string().min(1),
      transformType: z.enum(['DIRECT', 'NESTED', 'ARRAY', 'ENUM', 'CURRENCY_MINOR', 'BOOLEAN', 'NUMBER']).default('DIRECT'),
      transformConfig: z.record(z.unknown()).optional(),
      required: z.boolean().default(false),
      aiSuggested: z.boolean().default(false),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_MAPPING_RULE', parsed.error.issues.map((i) => i.message).join('; '));
  const now = new Date().toISOString();
  const rule: CanonicalFieldMappingRule = {
    id: `fm_${crypto.randomBytes(5).toString('hex')}`,
    ...parsed.data,
    transformConfig: parsed.data.transformConfig as CanonicalFieldMappingRule['transformConfig'],
    reviewStatus: parsed.data.aiSuggested ? 'PENDING_REVIEW' : 'APPROVED',
    reviewedBy: parsed.data.aiSuggested ? undefined : req.user!.id,
    createdAt: now,
    updatedAt: now,
  };
  enterpriseStore.fieldMappings.set(rule.id, rule);
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'FIELD_MAPPING_CREATED', `${rule.connectorId}: ${rule.sourcePath} -> ${rule.targetField}`);
  return ok(req, res, rule, 201);
});

rasviyoConnectRouter.post('/admin/connect/field-mappings/:id/review', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const rule = enterpriseStore.fieldMappings.get(String(req.params.id));
  if (!rule) return fail(req, res, 404, 'MAPPING_NOT_FOUND', 'Field mapping rule not found.');
  const parsed = z.object({ decision: z.enum(['APPROVED', 'REJECTED']) }).safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_DECISION', 'Provide decision APPROVED or REJECTED.');
  rule.reviewStatus = parsed.data.decision;
  rule.reviewedBy = req.user!.id;
  rule.updatedAt = new Date().toISOString();
  return ok(req, res, rule);
});

rasviyoConnectRouter.post('/admin/connect/field-mappings/apply', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      integrationId: z.string().min(2),
      tenantId: z.string().default('ten_rasviyo'),
      connectorId: z.string().optional(),
      entityType: z.enum(['RESTAURANT', 'BRANCH', 'CATEGORY', 'MENU_ITEM', 'ORDER']).default('MENU_ITEM'),
      records: z.array(z.record(z.unknown())).min(1),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_IMPORT_BATCH', 'Provide integrationId and records array.');
  const result = applyCanonicalFieldMapping(parsed.data);
  return ok(req, res, result);
});

rasviyoConnectRouter.get('/admin/connect/import-review-queue', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const status = req.query.status ? String(req.query.status) : null;
  let items = Array.from(enterpriseStore.importReviewQueue.values());
  if (status) items = items.filter((i) => i.status === status);
  items.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok(req, res, { total: items.length, pending: items.filter((i) => i.status === 'PENDING_REVIEW').length, items });
});

rasviyoConnectRouter.post('/admin/connect/import-review-queue/:id/resolve', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const item = enterpriseStore.importReviewQueue.get(String(req.params.id));
  if (!item) return fail(req, res, 404, 'REVIEW_ITEM_NOT_FOUND', 'Import review item not found.');
  const parsed = z
    .object({
      status: z.enum(['APPROVED_FIXED', 'DISMISSED']),
      resolutionNote: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_RESOLUTION', 'Provide status APPROVED_FIXED or DISMISSED.');
  item.status = parsed.data.status;
  item.resolvedBy = req.user!.id;
  item.resolutionNote = parsed.data.resolutionNote ?? '';
  item.updatedAt = new Date().toISOString();
  return ok(req, res, item);
});

// ==================== 8. LIVE SYNC MONITOR, CHECKPOINTS, DLQ REPLAY & TRANSACTIONAL OUTBOX ====================

rasviyoConnectRouter.get('/admin/connect/sync/monitor', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const jobs = Array.from(enterpriseStore.syncJobs.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  const checkpoints = Array.from(enterpriseStore.syncCheckpoints.values());
  const outbox = Array.from(enterpriseStore.outboxEvents.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok(req, res, {
    syncTypes: ENTERPRISE_SYNC_TYPES,
    summary: {
      totalJobs: jobs.length,
      queued: jobs.filter((j) => j.state === 'QUEUED').length,
      running: jobs.filter((j) => j.state === 'RUNNING').length,
      completed: jobs.filter((j) => j.state === 'COMPLETED').length,
      retrying: jobs.filter((j) => j.state === 'RETRY_SCHEDULED').length,
      deadLetter: jobs.filter((j) => j.state === 'DEAD_LETTER').length,
      pendingOutbox: outbox.filter((o) => o.status === 'PENDING' || o.status === 'FAILED').length,
    },
    checkpoints,
    jobs: jobs.slice(0, 100),
    outbox: outbox.slice(0, 100),
  });
});

rasviyoConnectRouter.post('/admin/connect/sync/enqueue', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      integrationId: z.string().min(2),
      syncType: z.enum(ENTERPRISE_SYNC_TYPES).default('INCREMENTAL'),
      priority: z.enum(['HIGH', 'NORMAL', 'LOW']).default('NORMAL'),
      executeNow: z.boolean().default(false),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_SYNC_JOB', parsed.error.issues.map((i) => i.message).join('; '));

  const job = enqueueEnterpriseSyncJob({
    integrationId: parsed.data.integrationId,
    syncType: parsed.data.syncType as EnterpriseSyncType,
    priority: parsed.data.priority,
    triggeredBy: req.user!.id,
  });

  if (parsed.data.executeNow && connectStore.websites.has(parsed.data.integrationId)) {
    const lock = acquireSyncLock(parsed.data.integrationId, parsed.data.syncType, req.user!.id);
    if (!lock.acquired) {
      return fail(req, res, 409, 'SYNC_LOCKED', 'A synchronization lock is already active for this integration.');
    }
    job.state = 'RUNNING';
    job.startedAt = new Date().toISOString();
    try {
      const syncRes = await syncWebsiteConnection(parsed.data.integrationId, { actorId: req.user!.id });
      job.state = 'COMPLETED';
      job.recordsProcessed = syncRes.itemsSynced;
      job.completedAt = new Date().toISOString();
      completeSyncCheckpoint({
        integrationId: parsed.data.integrationId,
        syncType: parsed.data.syncType,
        cursorToken: `cur_${Date.now()}`,
        recordsSynced: syncRes.itemsSynced,
      });
    } catch (err) {
      recordSyncJobFailure(job.id, (err as Error).message);
    }
  }
  return ok(req, res, job, 201);
});

rasviyoConnectRouter.post('/admin/connect/sync/jobs/:jobId/replay', requireAuth([...ADMIN_ROLES]), (req, res) => {
  try {
    const replayed = replayDeadLetterSyncJob(String(req.params.jobId), req.user!.id);
    return ok(req, res, replayed);
  } catch (err) {
    return fail(req, res, 404, 'JOB_NOT_FOUND', (err as Error).message);
  }
});

rasviyoConnectRouter.get('/admin/connect/sync/stale-check/:integrationId', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const maxMin = req.query.maxMinutes ? Number(req.query.maxMinutes) : undefined;
  return ok(req, res, checkStaleCatalogGuard(String(req.params.integrationId), maxMin));
});

rasviyoConnectRouter.post('/admin/connect/outbox/process', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, enterpriseStore.processDueOutboxEvents());
});

// ==================== 9. 20-STATE ORDER LIFECYCLE & FORWARDING ATTEMPTS ====================

rasviyoConnectRouter.get('/admin/connect/order-lifecycles', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const state = req.query.state ? String(req.query.state) : null;
  let lifecycles = Array.from(enterpriseStore.orderLifecycles.values());
  if (state) lifecycles = lifecycles.filter((l) => l.state === state);
  lifecycles.sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return ok(req, res, {
    supportedStates: ENTERPRISE_ORDER_STATES,
    total: lifecycles.length,
    manualReviewCount: lifecycles.filter((l) => l.state === 'MANUAL_REVIEW_REQUIRED').length,
    failedCount: lifecycles.filter((l) => l.state === 'FORWARDING_FAILED' || l.state === 'PAYMENT_FAILED').length,
    lifecycles: lifecycles.slice(0, 100),
    forwardingAttempts: enterpriseStore.forwardingAttempts.slice(0, 100),
  });
});

rasviyoConnectRouter.post('/admin/connect/order-lifecycles', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      orderId: z.string().min(2),
      tenantId: z.string().default('ten_rasviyo'),
      integrationId: z.string().min(2),
      branchId: z.string().min(1),
      initialState: z.enum(ENTERPRISE_ORDER_STATES).optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_ORDER_LIFECYCLE', 'Provide orderId, integrationId, and branchId.');
  const lc = initOrderLifecycle({ ...parsed.data, actorId: req.user!.id });
  appendOutboxEvent({
    aggregateType: 'ORDER',
    aggregateId: lc.orderId,
    eventType: 'ORDER_LIFECYCLE_INITIALIZED',
    idempotencyKey: `obx_init_${lc.orderId}`,
    payload: { orderId: lc.orderId, integrationId: lc.integrationId, state: lc.state },
  });
  return ok(req, res, lc, 201);
});

rasviyoConnectRouter.post('/admin/connect/order-lifecycles/:orderId/transition', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      toState: z.enum(ENTERPRISE_ORDER_STATES),
      note: z.string().default('Manual admin state transition'),
      externalEventId: z.string().optional(),
      externalStatus: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_STATE', 'Provide valid toState from 20-state order machine.');
  const tr = transitionEnterpriseOrderState({
    orderId: String(req.params.orderId),
    toState: parsed.data.toState as EnterpriseOrderState,
    actorId: req.user!.id,
    actorRole: req.user!.roles[0] ?? 'SUPER_ADMIN',
    note: parsed.data.note,
    externalEventId: parsed.data.externalEventId,
    externalStatus: parsed.data.externalStatus,
  });
  if (!tr.ok) return fail(req, res, tr.code === 'ORDER_NOT_FOUND' ? 404 : 409, tr.code, tr.error);
  return ok(req, res, tr);
});

// ==================== 10. GEOGRAPHIC SERVICE AREAS, AI USAGE & SYSTEM NOTIFICATIONS ====================

rasviyoConnectRouter.get('/admin/connect/service-areas', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, Array.from(enterpriseStore.serviceAreas.values()));
});

rasviyoConnectRouter.put('/admin/connect/service-areas/:branchId', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const branchId = String(req.params.branchId);
  const parsed = z
    .object({
      restaurantMasterId: z.string().default(branchId),
      countryCode: z.string().default('IN'),
      stateName: z.string().min(2),
      cityName: z.string().min(2),
      centerLat: z.number(),
      centerLng: z.number(),
      deliveryRadiusKm: z.number().min(0.5).max(100),
      serviceablePinCodes: z.array(z.string()).default([]),
      holidayDates: z.array(z.string()).default([]),
      prepTimeMinutes: z.number().int().min(5).max(180).default(20),
      deliveryEnabled: z.boolean().default(true),
      pickupEnabled: z.boolean().default(true),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_SERVICE_AREA', parsed.error.issues.map((i) => i.message).join('; '));
  const area = {
    id: `sa_${branchId}`,
    branchId,
    ...parsed.data,
    openingHours: [],
    updatedAt: new Date().toISOString(),
  };
  enterpriseStore.serviceAreas.set(area.id, area);
  return ok(req, res, area);
});

rasviyoConnectRouter.post('/connect/serviceability/validate', (req, res) => {
  const parsed = z
    .object({
      branchId: z.string().min(1),
      pinCode: z.string().optional(),
      lat: z.number().optional(),
      lng: z.number().optional(),
      dateIso: z.string().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_ADDRESS_CHECK', 'Provide branchId and optional pinCode/lat/lng.');
  return ok(req, res, validateDeliveryAddressServiceability(parsed.data));
});

rasviyoConnectRouter.get('/admin/connect/ai/usage', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, getAiUsageSummary());
});

rasviyoConnectRouter.get('/admin/connect/notifications', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, {
    unread: enterpriseStore.notifications.filter((n) => !n.acknowledged).length,
    notifications: enterpriseStore.notifications,
  });
});

rasviyoConnectRouter.post('/admin/connect/notifications', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      severity: z.enum(['INFO', 'WARNING', 'CRITICAL']).default('INFO'),
      category: z.string().min(2),
      title: z.string().min(2),
      message: z.string().min(2),
      relatedEntityId: z.string().nullable().default(null),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_NOTIFICATION', 'Provide category, title, and message.');
  return ok(req, res, pushSystemNotification(parsed.data), 201);
});

rasviyoConnectRouter.post('/admin/connect/notifications/:id/acknowledge', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const n = enterpriseStore.notifications.find((item) => item.id === String(req.params.id));
  if (!n) return fail(req, res, 404, 'NOTIFICATION_NOT_FOUND', 'Notification not found.');
  n.acknowledged = true;
  return ok(req, res, n);
});

// ==================== 11. AUTONOMOUS URL-FIRST INTEGRATION ENGINE ====================

/** Single-input URL-first autonomous connection — no manual dropdowns required */
rasviyoConnectRouter.post('/admin/connect/autonomous/start', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      websiteUrl: z.string().url(),
      overrides: z
        .object({
          merchantName: z.string().optional(),
          integrationMode: z.string().optional(),
          authMethod: z.string().optional(),
          apiKey: z.string().optional(),
          apiSecret: z.string().optional(),
          bearerToken: z.string().optional(),
          oauthAccessToken: z.string().optional(),
          consumerKey: z.string().optional(),
          consumerSecret: z.string().optional(),
          feedUrl: z.string().url().optional(),
          customEndpoints: z
            .object({
              catalog: z.string().optional(),
              orders: z.string().optional(),
              quote: z.string().optional(),
              graphql: z.string().optional(),
            })
            .optional(),
          autoPublish: z.boolean().optional(),
        })
        .optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) {
    return fail(req, res, 400, 'INVALID_URL', 'Provide a valid restaurant websiteUrl (e.g. https://restaurant.com).');
  }
  try {
    const run = await startAutonomousConnection({
      websiteUrl: parsed.data.websiteUrl,
      overrides: parsed.data.overrides as Parameters<typeof startAutonomousConnection>[0]['overrides'],
      actorId: req.user!.id,
      actorRole: req.user!.roles[0] ?? 'SUPER_ADMIN',
      rasviyoPublicBaseUrl: `${req.protocol}://${req.get('host')}`,
    });
    return ok(req, res, run, run.status === 'COMPLETED' ? 201 : 200);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

rasviyoConnectRouter.get('/admin/connect/autonomous/runs', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, getAutonomousControlCenterSummary());
});

rasviyoConnectRouter.get('/admin/connect/autonomous/runs/:runId', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const run = autonomousStore.runs.get(String(req.params.runId));
  if (!run) return fail(req, res, 404, 'RUN_NOT_FOUND', 'Autonomous connection run not found.');
  return ok(req, res, run);
});

rasviyoConnectRouter.post('/admin/connect/autonomous/runs/:runId/resume', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const parsed = z
    .object({
      apiKey: z.string().optional(),
      apiSecret: z.string().optional(),
      bearerToken: z.string().optional(),
      oauthAccessToken: z.string().optional(),
      consumerKey: z.string().optional(),
      consumerSecret: z.string().optional(),
      feedUrl: z.string().url().optional(),
      grantMerchantConsent: z.boolean().optional(),
      autoPublish: z.boolean().optional(),
      websiteUrl: z.string().url().optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_RESUME_PAYLOAD', parsed.error.issues.map((i) => i.message).join('; '));
  try {
    const run = await resumeAutonomousConnection({
      runId: String(req.params.runId),
      ...parsed.data,
      actorId: req.user!.id,
      actorRole: req.user!.roles[0] ?? 'SUPER_ADMIN',
      rasviyoPublicBaseUrl: `${req.protocol}://${req.get('host')}`,
    });
    return ok(req, res, run);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** Auto-generate 256-bit Rasviyo-issued pairing credentials for @rasviyo/connect-sdk or webhook setup */
rasviyoConnectRouter.post('/admin/connect/autonomous/runs/:runId/generate-credentials', requireAuth([...ADMIN_ROLES]), (req, res) => {
  try {
    const kit = generateAutonomousPairingCredentials({
      runId: String(req.params.runId),
      websiteUrl: typeof req.body?.websiteUrl === 'string' ? req.body.websiteUrl : undefined,
      merchantName: typeof req.body?.merchantName === 'string' ? req.body.merchantName : undefined,
      actorId: req.user!.id,
      actorRole: req.user!.roles[0] ?? 'SUPER_ADMIN',
    });
    return ok(req, res, kit, 201);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

/** One-click Rasviyo Partner Portal fallback enrollment (no external API key required) */
rasviyoConnectRouter.post('/admin/connect/autonomous/runs/:runId/enroll-partner-portal', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  try {
    const run = await enrollPartnerPortalFallback({
      runId: String(req.params.runId),
      websiteUrl: typeof req.body?.websiteUrl === 'string' ? req.body.websiteUrl : undefined,
      actorId: req.user!.id,
      actorRole: req.user!.roles[0] ?? 'SUPER_ADMIN',
      rasviyoPublicBaseUrl: `${req.protocol}://${req.get('host')}`,
    });
    return ok(req, res, run, 201);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});

rasviyoConnectRouter.post('/admin/connect/autonomous/consent', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      verifiedDomain: z.string().min(3),
      outletId: z.string().nullable().optional(),
      domainVerificationMethod: z
        .enum(['FIRST_PARTY_OWNED', 'DNS_TXT', 'WELL_KNOWN_TOKEN', 'MERCHANT_PORTAL_SIGNIN'])
        .default('MERCHANT_PORTAL_SIGNIN'),
      consentScope: z.array(z.string()).optional(),
      autoPublishApproved: z.boolean().default(false),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_CONSENT', 'Provide verifiedDomain and verification method.');
  const rec = grantMerchantConsent({ ...parsed.data, grantedBy: req.user!.id });
  recordConnectAudit(req.user!.id, req.user!.roles[0] ?? 'SUPER_ADMIN', 'MERCHANT_CONSENT_GRANTED', `Verified consent for ${rec.verifiedDomain} (${rec.domainVerificationMethod})`);
  return ok(req, res, rec, 201);
});

rasviyoConnectRouter.post('/admin/connect/autonomous/self-heal', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const parsed = z
    .object({
      websiteId: z.string().min(2),
      incidentType: z.enum([
        'EXPIRED_REFRESHABLE_TOKEN',
        'TRANSIENT_NETWORK_FAILURE',
        'PROVIDER_OUTAGE',
        'RATE_LIMIT_429',
        'FAILED_SYNC_JOB',
        'DUPLICATE_WEBHOOK',
        'SCHEMA_MAPPING_DRIFT',
        'EXPIRED_CONNECTOR_LEASE',
        'INVALID_SYNC_CHECKPOINT',
        'MISSING_EXTERNAL_RECORDS',
        'INCONSISTENT_ORDER_STATUS',
        'UNKNOWN_ERROR',
      ]),
      details: z.record(z.unknown()).optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_SELF_HEAL', 'Provide websiteId and incidentType.');
  const ev = triggerSelfHealingIncident({
    websiteId: parsed.data.websiteId,
    incidentType: parsed.data.incidentType as SelfHealingIncidentType,
    details: parsed.data.details,
  });
  return ok(req, res, ev, 201);
});

// ==================== UNIVERSAL TWO-WAY ORDER SYNCHRONIZATION ====================

rasviyoConnectRouter.get('/admin/connect/order-sync/overview', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const tenantId = typeof req.query.tenantId === 'string' ? req.query.tenantId : undefined;
  return ok(req, res, getOrderSyncOverview(tenantId));
});

rasviyoConnectRouter.get('/admin/connect/order-sync/orders/:orderId/timeline', requireAuth([...ADMIN_ROLES]), (req, res) => {
  return ok(req, res, getOrderSyncTimeline(String(req.params.orderId)));
});

rasviyoConnectRouter.get('/admin/connect/order-sync/stream', requireAuth([...ADMIN_ROLES]), (req, res) => {
  res.writeHead(200, {
    'content-type': 'text/event-stream',
    'cache-control': 'no-cache',
    connection: 'keep-alive',
  });
  res.write(`event: snapshot\ndata: ${JSON.stringify(getOrderSyncOverview().kpis)}\n\n`);
  const onUpdate = (evt: unknown) => {
    res.write(`event: order.update\ndata: ${JSON.stringify(evt)}\n\n`);
  };
  orderSyncStore.events.on('order.update', onUpdate);
  req.on('close', () => {
    orderSyncStore.events.off('order.update', onUpdate);
  });
});

rasviyoConnectRouter.post('/admin/connect/order-sync/websites/:websiteId/settings', requireAuth([...ADMIN_ROLES]), (req, res) => {
  const website = connectStore.websites.get(String(req.params.websiteId));
  if (!website) return fail(req, res, 404, 'WEBSITE_NOT_FOUND', `Website '${req.params.websiteId}' not found.`);
  const parsed = z
    .object({
      orderSyncEnabled: z.boolean().optional(),
      bidirectionalStatusEnabled: z.boolean().optional(),
      webhookUrl: z.string().url().nullable().optional(),
      retryMaxAttempts: z.number().int().min(1).max(15).optional(),
      retryBaseBackoffMs: z.number().int().min(100).max(60000).optional(),
      requestTimeoutMs: z.number().int().min(1000).max(30000).optional(),
    })
    .safeParse(req.body ?? {});
  if (!parsed.success) return fail(req, res, 400, 'INVALID_SETTINGS', parsed.error.issues[0]?.message ?? 'Invalid order sync settings.');
  const settings = orderSyncStore.getOrCreateSettings(website);
  if (parsed.data.orderSyncEnabled !== undefined) {
    if (parsed.data.orderSyncEnabled && !website.orderingSupported) {
      return fail(req, res, 422, 'ORDERING_NOT_CAPABLE', 'Cannot enable remote order sync on a read-only / catalog-only website.');
    }
    settings.orderSyncEnabled = parsed.data.orderSyncEnabled;
  }
  if (parsed.data.bidirectionalStatusEnabled !== undefined) settings.bidirectionalStatusEnabled = parsed.data.bidirectionalStatusEnabled;
  if (parsed.data.webhookUrl !== undefined) settings.webhookUrl = parsed.data.webhookUrl;
  if (parsed.data.retryMaxAttempts !== undefined) settings.retryMaxAttempts = parsed.data.retryMaxAttempts;
  if (parsed.data.retryBaseBackoffMs !== undefined) settings.retryBaseBackoffMs = parsed.data.retryBaseBackoffMs;
  if (parsed.data.requestTimeoutMs !== undefined) settings.requestTimeoutMs = parsed.data.requestTimeoutMs;
  settings.updatedAt = new Date().toISOString();
  return ok(req, res, settings);
});

rasviyoConnectRouter.post('/admin/connect/order-sync/websites/:websiteId/test', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const website = connectStore.websites.get(String(req.params.websiteId));
  if (!website) return fail(req, res, 404, 'WEBSITE_NOT_FOUND', `Website '${req.params.websiteId}' not found.`);
  const connector = createUniversalOrderConnector(website);
  const [validation, capabilities, health] = await Promise.all([
    connector.validateConnection(),
    connector.discoverCapabilities(),
    connector.healthCheck(),
  ]);
  return ok(req, res, { websiteId: website.id, validation, capabilities, health });
});

rasviyoConnectRouter.post('/admin/connect/order-sync/websites/:websiteId/reconcile', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  const website = connectStore.websites.get(String(req.params.websiteId));
  if (!website) return fail(req, res, 404, 'WEBSITE_NOT_FOUND', `Website '${req.params.websiteId}' not found.`);
  const connector = createUniversalOrderConnector(website);
  const report = await connector.reconcileOrders(website.tenantId);
  return ok(req, res, { websiteId: website.id, ...report });
});

rasviyoConnectRouter.post('/admin/connect/order-sync/jobs/:jobId/retry', requireAuth([...ADMIN_ROLES]), async (req, res) => {
  try {
    const result = await retryOrderSyncJob(String(req.params.jobId));
    return ok(req, res, result);
  } catch (err) {
    return handleConnectError(req, res, err);
  }
});
