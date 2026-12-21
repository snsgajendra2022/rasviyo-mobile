import crypto from 'node:crypto';
import { Router, type NextFunction, type Request, type Response } from 'express';
import { z } from 'zod';
import {
  AVAILABLE_INTEGRATION_TEMPLATES,
  getAdapter,
  listAdapterManifests,
  normalizeExternalStatus,
  PartnerApiError,
  UnsupportedCapabilityError,
  type AdapterOperation,
} from '../domain/adapters.js';
import { validateConnectorEndpoint, verifyWebhookSignature } from '../domain/integrations.js';
import { decryptSecret, encryptSecret, maskSecret } from '../domain/secrets.js';
import { runPlatformSync } from '../domain/syncEngine.js';
import { fail, ok, requireAuth } from '../middleware/core.js';
import { ALL_INTEGRATION_PERMISSIONS, platformDb } from '../store/platformDb.js';
import type {
  CommissionRule,
  IntegrationPermission,
  PlatformCapabilityKey,
  PlatformCredential,
  PlatformIntegration,
  SyncType,
} from '../types/platform.js';

export const platformAdminRouter = Router();

function userHasPermission(req: Request, permission: IntegrationPermission): boolean {
  const roles = req.user?.roles ?? [];
  if (roles.includes('SUPER_ADMIN')) return true;
  for (const role of roles) {
    const entry = platformDb.permissionMatrix.get(role);
    if (entry && entry.permissions.includes(permission)) return true;
  }
  return false;
}

function requirePermission(permission: IntegrationPermission) {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return fail(req, res, 401, 'SESSION_EXPIRED', 'Please sign in to continue.');
    if (!userHasPermission(req, permission)) {
      return fail(req, res, 403, 'PERMISSION_DENIED', `Missing required permission: ${permission}`);
    }
    return next();
  };
}

function auditIntegration(
  req: Request,
  action: string,
  resourceType: string,
  resourceId: string,
  details?: string,
  platformId?: string
) {
  platformDb.auditLogs.unshift({
    id: `iaud_${crypto.randomBytes(5).toString('hex')}`,
    actorId: req.user?.id ?? 'system',
    actorRole: req.user?.roles[0] ?? 'OPS_ADMIN',
    platformId,
    action,
    resourceType,
    resourceId,
    details,
    requestId: req.requestId,
    createdAt: new Date().toISOString(),
  });
}

function sanitizeCredential(c: PlatformCredential) {
  const {
    encryptedApiKey: _k,
    encryptedClientSecret: _s,
    encryptedAccessToken: _a,
    encryptedRefreshToken: _r,
    ...safe
  } = c;
  return {
    ...safe,
    hasApiKey: Boolean(c.encryptedApiKey),
    hasClientSecret: Boolean(c.encryptedClientSecret),
    hasAccessToken: Boolean(c.encryptedAccessToken),
    hasRefreshToken: Boolean(c.encryptedRefreshToken),
  };
}

// ==================== SCREEN 1: INTEGRATION DASHBOARD ====================
platformAdminRouter.get(
  '/admin/integrations/dashboard',
  requireAuth(['SUPER_ADMIN', 'OPS_ADMIN', 'FINANCE', 'SUPPORT']),
  (req, res) => {
    const platforms = Array.from(platformDb.platforms.values());
    const activePlatforms = platforms.filter((p) => p.enabled && !p.maintenanceMode && p.status === 'CONNECTED');
    const inactivePlatforms = platforms.filter((p) => !p.enabled || p.status === 'DISCONNECTED');
    const attentionPlatforms = platforms.filter((p) =>
      ['AUTH_EXPIRED', 'CONFIG_REQUIRED', 'RATE_LIMITED', 'MAINTENANCE', 'FAILED'].includes(p.status)
    );

    const countries = Array.from(platformDb.countries.values()).filter((c) => c.active);
    const states = Array.from(platformDb.states.values()).filter((s) => s.active);
    const cities = Array.from(platformDb.cities.values()).filter((c) => c.active);
    const pins = Array.from(platformDb.postalCodes.values()).filter((p) => p.active);

    const todayIso = new Date().toISOString().slice(0, 10);
    const orders = Array.from(platformDb.universalOrders.values());
    const todaysOrders = orders.filter((o) => o.createdAt.startsWith(todayIso));
    const totalMarketplaceOrderValueMinor = orders.reduce((s, o) => s + o.totalMinor, 0);
    const platformCommissionRevenueMinor = orders.reduce((s, o) => s + o.commissionMinor, 0);

    const successfulApiRequests = platforms.reduce((s, p) => s + p.successfulApiRequests, 0);
    const failedApiRequests = platforms.reduce((s, p) => s + p.failedApiRequests, 0);
    const pendingSyncJobs = Array.from(platformDb.syncJobs.values()).filter((j) =>
      ['QUEUED', 'RUNNING', 'PAUSED'].includes(j.state)
    ).length;

    const lastSyncTimes = platforms
      .map((p) => p.lastSyncAt)
      .filter((x): x is string => Boolean(x))
      .sort()
      .reverse();

    const statusCounts: Record<string, number> = {
      CONNECTED: 0,
      DISCONNECTED: 0,
      SYNCHRONIZING: 0,
      AUTH_EXPIRED: 0,
      CONFIG_REQUIRED: 0,
      RATE_LIMITED: 0,
      MAINTENANCE: 0,
      FAILED: 0,
    };
    for (const p of platforms) statusCounts[p.status] = (statusCounts[p.status] ?? 0) + 1;

    return ok(req, res, {
      metrics: {
        totalConnectedPlatforms: platforms.length,
        activePlatforms: activePlatforms.length,
        inactivePlatforms: inactivePlatforms.length,
        platformsRequiringAttention: attentionPlatforms.length,
        totalConnectedRestaurants: platformDb.restaurantMasters.size,
        totalRestaurantBranches: platformDb.restaurantBranches.size,
        totalSynchronizedFoodItems: platformDb.foodItems.size,
        totalPlatformOffers: platformDb.foodOffers.size,
        totalSupportedCountries: countries.length,
        totalSupportedStates: states.length,
        totalSupportedCities: cities.length,
        totalServiceablePinCodes: pins.length,
        todaysSynchronizedOrders: todaysOrders.length,
        totalUniversalOrders: orders.length,
        successfulApiRequests,
        failedApiRequests,
        pendingSyncJobs,
        totalMarketplaceOrderValueMinor,
        platformCommissionRevenueMinor,
        lastSynchronizationTime: lastSyncTimes[0] ?? null,
      },
      statusCounts,
      healthSummary: platforms.map((p) => {
        const rl = platformDb.rateLimits.get(p.id);
        return {
          id: p.id,
          code: p.code,
          name: p.name,
          status: p.status,
          isSandbox: p.isSandbox,
          authorizationStatus: p.authorizationStatus,
          avgLatencyMs: p.avgLatencyMs,
          successRatePct:
            p.totalApiRequests > 0 ? Math.round((p.successfulApiRequests / p.totalApiRequests) * 1000) / 10 : 100,
          circuitBreakerState: rl?.circuitBreakerState ?? 'CLOSED',
          lastSyncAt: p.lastSyncAt,
        };
      }),
    });
  }
);

// ==================== SCREENS 2, 3, 4, 5, 6, 31, 32, 35: PLATFORMS CRUD & LIFECYCLE ====================
platformAdminRouter.get(
  '/admin/integrations/platforms',
  requireAuth(['SUPER_ADMIN', 'OPS_ADMIN', 'FINANCE', 'SUPPORT']),
  (req, res) => {
    const platforms = Array.from(platformDb.platforms.values()).map((p) => ({
      ...p,
      apiConfig: platformDb.apiConfigs.get(p.id) ?? null,
      rateLimit: platformDb.rateLimits.get(p.id) ?? null,
      locationMapping: Array.from(platformDb.locationMappings.values()).find((m) => m.platformId === p.id) ?? null,
      webhook: (() => {
        const wh = Array.from(platformDb.webhooks.values()).find((w) => w.platformId === p.id);
        if (!wh) return null;
        const { encryptedSigningSecret: _ignored, ...safeWh } = wh;
        return safeWh;
      })(),
    }));
    return ok(req, res, platforms);
  }
);

platformAdminRouter.get(
  '/admin/integrations/available',
  requireAuth(['SUPER_ADMIN', 'OPS_ADMIN']),
  (req, res) => {
    return ok(req, res, {
      templates: AVAILABLE_INTEGRATION_TEMPLATES,
      adapters: listAdapterManifests(),
    });
  }
);

platformAdminRouter.get(
  '/admin/integrations/platforms/:id',
  requireAuth(['SUPER_ADMIN', 'OPS_ADMIN', 'FINANCE', 'SUPPORT']),
  (req, res) => {
    const p = platformDb.platforms.get(String(req.params.id));
    if (!p) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Integration platform not found.');
    const creds = Array.from(platformDb.credentials.values())
      .filter((c) => c.platformId === p.id)
      .map(sanitizeCredential);
    const wh = Array.from(platformDb.webhooks.values()).find((w) => w.platformId === p.id);
    const safeWh = wh ? (({ encryptedSigningSecret: _s, ...rest }) => rest)(wh) : null;
    const locMap = Array.from(platformDb.locationMappings.values()).find((m) => m.platformId === p.id) ?? null;
    const fieldMaps = Array.from(platformDb.fieldMappings.values()).filter((f) => f.platformId === p.id);
    const adapter = getAdapter(p.adapterKey);

    return ok(req, res, {
      platform: p,
      apiConfig: platformDb.apiConfigs.get(p.id) ?? null,
      credentials: creds,
      webhook: safeWh,
      rateLimit: platformDb.rateLimits.get(p.id) ?? null,
      locationMapping: locMap,
      fieldMappings: fieldMaps,
      adapterManifest: adapter.manifest,
      recentHealthChecks: platformDb.healthChecks.filter((h) => h.platformId === p.id).slice(0, 10),
    });
  }
);

const createPlatformSchema = z.object({
  name: z.string().min(2).max(160),
  code: z.string().min(2).max(48).regex(/^[A-Za-z0-9_-]+$/),
  logo: z.string().max(12).default('PL'),
  description: z.string().max(600).default(''),
  websiteUrl: z.string().url(),
  supportEmail: z.string().email(),
  supportPhone: z.string().min(6).max(32),
  category: z.string(),
  organization: z.string().min(2).max(160),
  ownerName: z.string().min(2).max(120),
  adapterKey: z.string().default('custom_rest_adapter'),
  isSandbox: z.boolean().default(true),
  authorizationStatus: z.enum(['AUTHORIZED', 'SANDBOX_DEMO', 'PENDING_AUTHORIZATION', 'REVOKED']).default('SANDBOX_DEMO'),
  orderingModels: z.array(z.enum(['DIRECT', 'INTEGRATED_EXTERNAL', 'RESTAURANT_WEBSITE', 'REFERRAL_EXTERNAL', 'ONDC'])).min(1),
  capabilities: z.array(z.string()).min(1),
  apiBaseUrl: z.string().url(),
  apiVersion: z.string().default('v1'),
  authMethod: z.enum(['API_KEY', 'OAUTH2_CLIENT_CREDENTIALS', 'BEARER_TOKEN', 'HMAC_SIGNED', 'MTLS', 'NONE']).default('API_KEY'),
  apiKey: z.string().optional(),
  clientId: z.string().optional(),
  clientSecret: z.string().optional(),
  timeoutMs: z.number().int().min(1000).max(60000).default(8000),
  rateLimitPerMinute: z.number().int().min(10).max(10000).default(120),
  retryMaxAttempts: z.number().int().min(0).max(10).default(3),
  webhookUrl: z.string().url().optional(),
  webhookSecret: z.string().optional(),
  cityIds: z.array(z.string()).default(['city_gwalior']),
  pinCodes: z.array(z.string()).default(['474011']),
});

platformAdminRouter.post(
  '/admin/integrations/platforms',
  requirePermission('PLATFORM_INTEGRATION_MANAGE'),
  (req, res) => {
    const parsed = createPlatformSchema.safeParse(req.body);
    if (!parsed.success) {
      return fail(req, res, 400, 'INVALID_PLATFORM_CONFIG', 'Provide valid platform fields, HTTPS URLs, and capabilities.', false, {
        issues: parsed.error.issues,
      });
    }
    const d = parsed.data;
    const ssrfBase = validateConnectorEndpoint(d.apiBaseUrl);
    if (!ssrfBase.ok) return fail(req, res, 422, 'SSRF_BLOCKED', ssrfBase.message);
    if (d.webhookUrl) {
      const ssrfWh = validateConnectorEndpoint(d.webhookUrl);
      if (!ssrfWh.ok) return fail(req, res, 422, 'SSRF_BLOCKED', ssrfWh.message);
    }

    const codeUpper = d.code.toUpperCase();
    for (const existing of platformDb.platforms.values()) {
      if (existing.code === codeUpper) {
        return fail(req, res, 409, 'PLATFORM_CODE_EXISTS', `Platform code ${codeUpper} already exists.`);
      }
    }

    const now = new Date().toISOString();
    const id = `plat_${crypto.randomBytes(5).toString('hex')}`;
    const status = d.authorizationStatus === 'PENDING_AUTHORIZATION' ? 'CONFIG_REQUIRED' : 'CONNECTED';

    const platform: PlatformIntegration = {
      id,
      tenantId: 'tenant_kk_in',
      code: codeUpper,
      name: d.name.trim(),
      logo: d.logo.slice(0, 4).toUpperCase(),
      description: d.description.trim(),
      websiteUrl: d.websiteUrl,
      supportEmail: d.supportEmail,
      supportPhone: d.supportPhone,
      category: d.category as PlatformIntegration['category'],
      organization: d.organization.trim(),
      ownerName: d.ownerName.trim(),
      adapterKey: d.adapterKey,
      isSandbox: d.isSandbox,
      authorizationStatus: d.authorizationStatus,
      status,
      enabled: status === 'CONNECTED',
      maintenanceMode: false,
      orderingModels: d.orderingModels,
      capabilities: d.capabilities as PlatformCapabilityKey[],
      syncScheduleMinutes: 15,
      lastSyncAt: null,
      totalApiRequests: 0,
      successfulApiRequests: 0,
      failedApiRequests: 0,
      avgLatencyMs: 0,
      createdAt: now,
      updatedAt: now,
    };
    platformDb.platforms.set(id, platform);

    platformDb.apiConfigs.set(id, {
      platformId: id,
      baseUrl: d.apiBaseUrl,
      apiVersion: d.apiVersion,
      authMethod: d.authMethod,
      timeoutMs: d.timeoutMs,
      rateLimitPerMinute: d.rateLimitPerMinute,
      retryMaxAttempts: d.retryMaxAttempts,
      retryBackoffMs: 1500,
      endpoints: {
        health: '/health',
        restaurants: '/restaurants',
        menus: '/menus',
        prices: '/prices',
        availability: '/availability',
        quote: '/quotes',
        orders: '/orders',
        tracking: '/delivery/tracking',
      },
    });

    const rawKey = d.apiKey || `kk_gen_${crypto.randomBytes(12).toString('hex')}`;
    const credId = `cred_${crypto.randomBytes(4).toString('hex')}`;
    platformDb.credentials.set(credId, {
      id: credId,
      platformId: id,
      keyRef: `vault://platforms/${codeUpper.toLowerCase()}/primary`,
      label: 'Primary Credential',
      authMethod: d.authMethod,
      clientId: d.clientId,
      encryptedApiKey: encryptSecret(rawKey),
      encryptedClientSecret: d.clientSecret ? encryptSecret(d.clientSecret) : undefined,
      maskedPreview: maskSecret(rawKey),
      rotatedAt: now,
      status: 'ACTIVE',
    });

    const whSecret = d.webhookSecret || `whsec_${crypto.randomBytes(12).toString('hex')}`;
    platformDb.webhooks.set(`wh_${id}`, {
      id: `wh_${id}`,
      platformId: id,
      webhookUrl: d.webhookUrl || `https://api.rasviyo.in/api/v1/webhooks/platforms/${id}`,
      encryptedSigningSecret: encryptSecret(whSecret),
      maskedSecret: maskSecret(whSecret),
      verifySignature: true,
      subscribedEvents: ['menu.updated', 'availability.changed', 'order.status_updated', 'delivery.updated'],
      active: true,
    });

    platformDb.rateLimits.set(id, {
      platformId: id,
      limitPerMinute: d.rateLimitPerMinute,
      usedThisMinute: 0,
      windowStartedAt: now,
      throttledCount: 0,
      circuitBreakerState: 'CLOSED',
      consecutiveFailures: 0,
    });

    const stateIds = new Set<string>();
    const districtIds = new Set<string>();
    for (const cid of d.cityIds) {
      const city = platformDb.cities.get(cid);
      if (city) {
        stateIds.add(city.stateId);
        districtIds.add(city.districtId);
      }
    }
    platformDb.locationMappings.set(`locmap_${id}`, {
      id: `locmap_${id}`,
      platformId: id,
      countryIds: ['country_in'],
      stateIds: Array.from(stateIds),
      districtIds: Array.from(districtIds),
      cityIds: d.cityIds,
      localityIds: [],
      pinCodes: d.pinCodes,
      deliveryZoneIds: [],
      externalLocationMap: {},
      deliveryRadiusKm: 8,
      deliveryAvailable: true,
      pickupAvailable: true,
      externalCheckoutAvailable: d.orderingModels.includes('REFERRAL_EXTERNAL'),
      updatedAt: now,
    });

    auditIntegration(req, 'platform.registered', 'PLATFORM', id, `Registered ${platform.name} (${platform.code})`, id);
    return ok(req, res, platform, 201);
  }
);

platformAdminRouter.patch(
  '/admin/integrations/platforms/:id',
  requirePermission('PLATFORM_INTEGRATION_MANAGE'),
  (req, res) => {
    const p = platformDb.platforms.get(String(req.params.id));
    if (!p) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Integration platform not found.');

    const b = req.body ?? {};
    if (typeof b.name === 'string' && b.name.trim()) p.name = b.name.trim();
    if (typeof b.description === 'string') p.description = b.description.trim();
    if (typeof b.websiteUrl === 'string') p.websiteUrl = b.websiteUrl;
    if (typeof b.supportEmail === 'string') p.supportEmail = b.supportEmail;
    if (typeof b.supportPhone === 'string') p.supportPhone = b.supportPhone;
    if (typeof b.organization === 'string') p.organization = b.organization;
    if (typeof b.ownerName === 'string') p.ownerName = b.ownerName;
    if (Array.isArray(b.capabilities)) p.capabilities = b.capabilities;
    if (Array.isArray(b.orderingModels) && b.orderingModels.length > 0) p.orderingModels = b.orderingModels;
    if (typeof b.syncScheduleMinutes === 'number') p.syncScheduleMinutes = b.syncScheduleMinutes;
    if (typeof b.authorizationStatus === 'string') p.authorizationStatus = b.authorizationStatus;
    if (typeof b.enabled === 'boolean') {
      p.enabled = b.enabled;
      p.status = !p.enabled ? 'DISCONNECTED' : p.maintenanceMode ? 'MAINTENANCE' : 'CONNECTED';
    }
    if (typeof b.maintenanceMode === 'boolean') {
      p.maintenanceMode = b.maintenanceMode;
      p.maintenanceMessage = typeof b.maintenanceMessage === 'string' ? b.maintenanceMessage : undefined;
      p.status = p.maintenanceMode ? 'MAINTENANCE' : p.enabled ? 'CONNECTED' : 'DISCONNECTED';
    }
    p.updatedAt = new Date().toISOString();

    auditIntegration(req, 'platform.updated', 'PLATFORM', p.id, `Updated ${p.name} (status=${p.status})`, p.id);
    return ok(req, res, p);
  }
);

// ==================== SCREENS 7, 8, 9, 10: AUTH, CREDENTIALS, ENDPOINTS, WEBHOOKS ====================
platformAdminRouter.get(
  '/admin/integrations/platforms/:id/credentials',
  requirePermission('CREDENTIAL_MANAGE'),
  (req, res) => {
    const pid = String(req.params.id);
    const list = Array.from(platformDb.credentials.values())
      .filter((c) => c.platformId === pid)
      .map(sanitizeCredential);
    return ok(req, res, list);
  }
);

platformAdminRouter.post(
  '/admin/integrations/platforms/:id/credentials',
  requirePermission('CREDENTIAL_MANAGE'),
  (req, res) => {
    const pid = String(req.params.id);
    const p = platformDb.platforms.get(pid);
    if (!p) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Platform not found.');

    const parsed = z
      .object({
        label: z.string().min(2).max(120).default('Rotated Credential'),
        authMethod: z.enum(['API_KEY', 'OAUTH2_CLIENT_CREDENTIALS', 'BEARER_TOKEN', 'HMAC_SIGNED', 'MTLS', 'NONE']).default('API_KEY'),
        clientId: z.string().optional(),
        apiKey: z.string().min(6).optional(),
        clientSecret: z.string().min(6).optional(),
        accessToken: z.string().optional(),
        refreshToken: z.string().optional(),
        oauthTokenUrl: z.string().url().optional(),
        oauthScope: z.string().optional(),
      })
      .safeParse(req.body);
    if (!parsed.success) return fail(req, res, 400, 'INVALID_CREDENTIAL', 'Provide valid credential values.');

    if (parsed.data.oauthTokenUrl) {
      const ssrf = validateConnectorEndpoint(parsed.data.oauthTokenUrl);
      if (!ssrf.ok) return fail(req, res, 422, 'SSRF_BLOCKED', ssrf.message);
    }

    const now = new Date().toISOString();
    const rawPreviewSource = parsed.data.apiKey || parsed.data.clientSecret || parsed.data.accessToken || crypto.randomBytes(8).toString('hex');
    const cred: PlatformCredential = {
      id: `cred_${crypto.randomBytes(4).toString('hex')}`,
      platformId: pid,
      keyRef: `vault://platforms/${p.code.toLowerCase()}/${Date.now()}`,
      label: parsed.data.label,
      authMethod: parsed.data.authMethod,
      clientId: parsed.data.clientId,
      encryptedApiKey: parsed.data.apiKey ? encryptSecret(parsed.data.apiKey) : undefined,
      encryptedClientSecret: parsed.data.clientSecret ? encryptSecret(parsed.data.clientSecret) : undefined,
      encryptedAccessToken: parsed.data.accessToken ? encryptSecret(parsed.data.accessToken) : undefined,
      encryptedRefreshToken: parsed.data.refreshToken ? encryptSecret(parsed.data.refreshToken) : undefined,
      maskedPreview: maskSecret(rawPreviewSource),
      oauthTokenUrl: parsed.data.oauthTokenUrl,
      oauthScope: parsed.data.oauthScope,
      tokenExpiresAt: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(),
      rotatedAt: now,
      status: 'ACTIVE',
    };
    platformDb.credentials.set(cred.id, cred);
    auditIntegration(req, 'credential.created', 'CREDENTIAL', cred.id, `Encrypted credential added (${cred.keyRef})`, pid);
    return ok(req, res, sanitizeCredential(cred), 201);
  }
);

platformAdminRouter.post(
  '/admin/integrations/credentials/:credId/revoke',
  requirePermission('CREDENTIAL_MANAGE'),
  (req, res) => {
    const cred = platformDb.credentials.get(String(req.params.credId));
    if (!cred) return fail(req, res, 404, 'CREDENTIAL_NOT_FOUND', 'Credential not found.');
    cred.status = 'REVOKED';
    cred.revokedAt = new Date().toISOString();
    auditIntegration(req, 'credential.revoked', 'CREDENTIAL', cred.id, `Revoked ${cred.keyRef}`, cred.platformId);
    return ok(req, res, sanitizeCredential(cred));
  }
);

platformAdminRouter.patch(
  '/admin/integrations/platforms/:id/api-config',
  requirePermission('PLATFORM_INTEGRATION_MANAGE'),
  (req, res) => {
    const pid = String(req.params.id);
    const existing = platformDb.apiConfigs.get(pid);
    if (!existing) return fail(req, res, 404, 'API_CONFIG_NOT_FOUND', 'API configuration not found.');

    if (typeof req.body?.baseUrl === 'string') {
      const ssrf = validateConnectorEndpoint(req.body.baseUrl);
      if (!ssrf.ok) return fail(req, res, 422, 'SSRF_BLOCKED', ssrf.message);
      existing.baseUrl = req.body.baseUrl;
    }
    if (typeof req.body?.apiVersion === 'string') existing.apiVersion = req.body.apiVersion;
    if (typeof req.body?.authMethod === 'string') existing.authMethod = req.body.authMethod;
    if (typeof req.body?.timeoutMs === 'number') existing.timeoutMs = req.body.timeoutMs;
    if (typeof req.body?.rateLimitPerMinute === 'number') {
      existing.rateLimitPerMinute = req.body.rateLimitPerMinute;
      const rl = platformDb.rateLimits.get(pid);
      if (rl) rl.limitPerMinute = req.body.rateLimitPerMinute;
    }
    if (typeof req.body?.retryMaxAttempts === 'number') existing.retryMaxAttempts = req.body.retryMaxAttempts;
    if (req.body?.endpoints && typeof req.body.endpoints === 'object') {
      existing.endpoints = { ...existing.endpoints, ...req.body.endpoints };
    }

    auditIntegration(req, 'api_config.updated', 'API_CONFIG', pid, `Updated endpoint base ${existing.baseUrl}`, pid);
    return ok(req, res, existing);
  }
);

platformAdminRouter.patch(
  '/admin/integrations/platforms/:id/webhook',
  requirePermission('PLATFORM_INTEGRATION_MANAGE'),
  (req, res) => {
    const pid = String(req.params.id);
    const wh = Array.from(platformDb.webhooks.values()).find((w) => w.platformId === pid);
    if (!wh) return fail(req, res, 404, 'WEBHOOK_NOT_FOUND', 'Webhook config not found.');

    if (typeof req.body?.webhookUrl === 'string') {
      const ssrf = validateConnectorEndpoint(req.body.webhookUrl);
      if (!ssrf.ok) return fail(req, res, 422, 'SSRF_BLOCKED', ssrf.message);
      wh.webhookUrl = req.body.webhookUrl;
    }
    if (typeof req.body?.signingSecret === 'string' && req.body.signingSecret.length >= 8) {
      wh.encryptedSigningSecret = encryptSecret(req.body.signingSecret);
      wh.maskedSecret = maskSecret(req.body.signingSecret);
    }
    if (typeof req.body?.verifySignature === 'boolean') wh.verifySignature = req.body.verifySignature;
    if (Array.isArray(req.body?.subscribedEvents)) wh.subscribedEvents = req.body.subscribedEvents;
    if (typeof req.body?.active === 'boolean') wh.active = req.body.active;

    auditIntegration(req, 'webhook.updated', 'WEBHOOK', wh.id, `Updated webhook ${wh.webhookUrl}`, pid);
    const { encryptedSigningSecret: _ignored, ...safe } = wh;
    return ok(req, res, safe);
  }
);

// Inbound platform webhook receiver with real HMAC signature verification
platformAdminRouter.post('/webhooks/platforms/:platformId', (req, res) => {
  const pid = String(req.params.platformId);
  const wh = Array.from(platformDb.webhooks.values()).find((w) => w.platformId === pid && w.active);
  if (!wh) return fail(req, res, 404, 'WEBHOOK_NOT_FOUND', 'Active webhook not configured for platform.');

  const rawBody = JSON.stringify(req.body ?? {});
  const sig = req.header('x-platform-signature') ?? req.header('x-webhook-signature');
  if (wh.verifySignature) {
    const secret = decryptSecret(wh.encryptedSigningSecret);
    if (!verifyWebhookSignature(rawBody, sig, secret)) {
      wh.lastReceivedAt = new Date().toISOString();
      wh.lastVerifiedOk = false;
      return fail(req, res, 401, 'INVALID_WEBHOOK_SIGNATURE', 'Webhook HMAC signature verification failed.');
    }
  }

  wh.lastReceivedAt = new Date().toISOString();
  wh.lastVerifiedOk = true;

  // Apply order status sync if order event
  const externalOrderId = req.body?.externalOrderId;
  const externalStatus = req.body?.externalStatus;
  if (externalOrderId && externalStatus) {
    const order = Array.from(platformDb.universalOrders.values()).find(
      (o) => o.platformId === pid && o.externalOrderId === externalOrderId
    );
    if (order) {
      const normalized = normalizeExternalStatus(String(externalStatus));
      order.externalStatus = String(externalStatus);
      order.status = normalized;
      order.updatedAt = new Date().toISOString();
      order.events.push({
        id: `uev_${crypto.randomBytes(4).toString('hex')}`,
        status: normalized,
        externalStatus: String(externalStatus),
        note: 'Synchronized via verified platform webhook',
        actor: 'webhook',
        createdAt: order.updatedAt,
      });
    }
  }

  platformDb.syncLogs.unshift({
    id: `slog_${crypto.randomBytes(4).toString('hex')}`,
    platformId: pid,
    level: 'INFO',
    operation: 'WEBHOOK_RECEIVED',
    message: `Verified webhook event: ${req.body?.eventType ?? 'generic'}`,
    httpStatus: 200,
    createdAt: new Date().toISOString(),
  });
  return ok(req, res, { accepted: true, verified: true });
});

// ==================== SCREEN 33: INTEGRATION TESTING CONSOLE & HEALTH CHECK ====================
platformAdminRouter.post(
  '/admin/integrations/platforms/:id/test',
  requirePermission('INTEGRATION_TEST'),
  async (req, res) => {
    const p = platformDb.platforms.get(String(req.params.id));
    if (!p) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Platform not found.');

    const op = String(req.body?.operation ?? 'testConnection') as AdapterOperation;
    const params = (req.body?.params && typeof req.body.params === 'object' ? req.body.params : {}) as Record<string, unknown>;
    const adapter = getAdapter(p.adapterKey);
    const started = Date.now();

    try {
      const result = await adapter.execute(op, p, params);
      const latencyMs = Math.max(10, Date.now() - started);
      p.totalApiRequests += 1;
      p.successfulApiRequests += 1;
      if (op === 'testConnection' || op === 'reportHealth') {
        platformDb.healthChecks.unshift({
          id: `hc_${crypto.randomBytes(4).toString('hex')}`,
          platformId: p.id,
          status: p.status,
          latencyMs,
          httpStatus: 200,
          authValid: true,
          message: `Test operation '${op}' succeeded`,
          checkedAt: new Date().toISOString(),
        });
      }
      auditIntegration(req, 'integration.tested', 'PLATFORM', p.id, `Executed ${op} (OK)`, p.id);
      return ok(req, res, {
        operation: op,
        adapterKey: p.adapterKey,
        isSandbox: p.isSandbox,
        authorizationStatus: p.authorizationStatus,
        latencyMs,
        result,
      });
    } catch (err) {
      if (err instanceof UnsupportedCapabilityError) {
        return fail(req, res, 422, 'UNSUPPORTED_CAPABILITY', err.message, false, {
          adapterKey: err.adapterKey,
          operation: err.operation,
          supportedOperations: adapter.manifest.supportedOperations,
        });
      }
      if (err instanceof PartnerApiError) {
        p.totalApiRequests += 1;
        p.failedApiRequests += 1;
        return fail(req, res, err.status, err.code, err.message, err.status >= 500 || err.status === 429, {
          httpStatus: err.httpStatus,
          endpoint: err.endpoint,
        });
      }
      p.totalApiRequests += 1;
      p.failedApiRequests += 1;
      return fail(req, res, 502, 'ADAPTER_TEST_FAILED', (err as Error).message, true);
    }
  }
);

// ==================== SCREEN 11: FIELD MAPPING ====================
platformAdminRouter.get('/admin/integrations/field-mappings', requirePermission('MENU_MAPPING'), (req, res) => {
  const pid = req.query.platformId ? String(req.query.platformId) : null;
  let list = Array.from(platformDb.fieldMappings.values());
  if (pid) list = list.filter((f) => f.platformId === pid);
  return ok(req, res, list);
});

platformAdminRouter.post('/admin/integrations/field-mappings', requirePermission('MENU_MAPPING'), (req, res) => {
  const parsed = z
    .object({
      platformId: z.string(),
      entityType: z.enum(['RESTAURANT', 'MENU_ITEM', 'CATEGORY', 'ORDER', 'PRICE']),
      sourceField: z.string().min(1),
      targetField: z.string().min(1),
      transform: z.enum(['DIRECT', 'MINOR_UNITS_X100', 'UPPERCASE', 'DIET_ENUM', 'STATUS_ENUM']).default('DIRECT'),
      required: z.boolean().default(true),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_FIELD_MAPPING', 'Provide valid field mapping rule.');
  const id = `fm_${crypto.randomBytes(4).toString('hex')}`;
  const rule = { id, ...parsed.data };
  platformDb.fieldMappings.set(id, rule);
  auditIntegration(req, 'field_mapping.created', 'FIELD_MAPPING', id, `${rule.sourceField} -> ${rule.targetField}`, rule.platformId);
  return ok(req, res, rule, 201);
});

// ==================== SCREEN 15 & SECTION 6: GLOBAL GEOGRAPHY & LOCATION MAPPING ====================
platformAdminRouter.get('/admin/geo/hierarchy', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN', 'DISPATCH', 'FINANCE']), (req, res) => {
  return ok(req, res, {
    countries: Array.from(platformDb.countries.values()),
    states: Array.from(platformDb.states.values()),
    districts: Array.from(platformDb.districts.values()),
    cities: Array.from(platformDb.cities.values()),
    localities: Array.from(platformDb.localities.values()),
    postalCodes: Array.from(platformDb.postalCodes.values()),
    deliveryZones: Array.from(platformDb.deliveryZones.values()),
    platformLocationMappings: Array.from(platformDb.locationMappings.values()),
  });
});

platformAdminRouter.post('/admin/geo/countries', requirePermission('LOCATION_MANAGE'), (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(2),
      code: z.string().min(2).max(4),
      currency: z.string().min(3).max(4),
      currencySymbol: z.string().min(1).max(4),
      callingCode: z.string().min(2).max(8),
      defaultLanguage: z.string().default('en'),
      timezone: z.string().default('UTC'),
      taxRateBps: z.number().int().min(0).max(5000).default(500),
      taxLabel: z.string().default('Tax'),
      active: z.boolean().default(true),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_COUNTRY', 'Provide valid country details.');
  const now = new Date().toISOString();
  const id = `country_${parsed.data.code.toLowerCase()}`;
  const country = {
    id,
    tenantId: 'tenant_kk_in',
    ...parsed.data,
    code: parsed.data.code.toUpperCase(),
    supportedLanguages: [parsed.data.defaultLanguage],
    enabledPlatformIds: [],
    createdAt: now,
    updatedAt: now,
  };
  platformDb.countries.set(id, country);
  auditIntegration(req, 'geo.country.created', 'COUNTRY', id, country.name);
  return ok(req, res, country, 201);
});

platformAdminRouter.post('/admin/geo/cities', requirePermission('LOCATION_MANAGE'), (req, res) => {
  const parsed = z
    .object({
      countryId: z.string().default('country_in'),
      stateId: z.string(),
      districtName: z.string().min(2),
      name: z.string().min(2),
      tier: z.enum(['METRO', 'TIER_1', 'TIER_2', 'TIER_3', 'TOWN', 'VILLAGE']).default('TIER_2'),
      lat: z.number(),
      lng: z.number(),
      pinCode: z.string().min(4).max(12),
      localityName: z.string().min(2),
      baseDeliveryFeeMinor: z.number().int().min(0).default(2900),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_CITY', 'Provide valid city, state, coordinates, and PIN code.');
  const d = parsed.data;
  const now = new Date().toISOString();
  const slug = d.name.toLowerCase().replace(/[^a-z0-9]+/g, '_');
  const distId = `dist_${slug}_${crypto.randomBytes(2).toString('hex')}`;
  platformDb.districts.set(distId, {
    id: distId,
    tenantId: 'tenant_kk_in',
    countryId: d.countryId,
    stateId: d.stateId,
    name: d.districtName,
    active: true,
    createdAt: now,
    updatedAt: now,
  });
  const cityId = `city_${slug}_${crypto.randomBytes(2).toString('hex')}`;
  const city = {
    id: cityId,
    tenantId: 'tenant_kk_in',
    countryId: d.countryId,
    stateId: d.stateId,
    districtId: distId,
    name: d.name,
    tier: d.tier,
    lat: d.lat,
    lng: d.lng,
    activeDeliveryPartners: 10,
    pricingRule: { baseDeliveryFeeMinor: d.baseDeliveryFeeMinor, minOrderMinor: 14900 },
    cityOffers: [],
    active: true,
    createdAt: now,
    updatedAt: now,
  };
  platformDb.cities.set(cityId, city);

  const zoneId = `geozone_${slug}_core`;
  platformDb.deliveryZones.set(zoneId, {
    id: zoneId,
    tenantId: 'tenant_kk_in',
    cityId,
    name: `${d.name} Central Zone`,
    centerLat: d.lat,
    centerLng: d.lng,
    radiusKm: 8,
    baseDeliveryFeeMinor: d.baseDeliveryFeeMinor,
    codEnabled: true,
    maxCodMinor: 150000,
    active: true,
  });

  const locId = `loc_${slug}_1`;
  platformDb.localities.set(locId, {
    id: locId,
    tenantId: 'tenant_kk_in',
    cityId,
    name: d.localityName,
    lat: d.lat,
    lng: d.lng,
    pinCode: d.pinCode,
    serviceableRadiusKm: 6,
    deliveryZoneId: zoneId,
    deliveryAvailable: true,
    active: true,
    createdAt: now,
    updatedAt: now,
  });
  platformDb.postalCodes.set(`pin_${d.pinCode}`, {
    id: `pin_${d.pinCode}`,
    tenantId: 'tenant_kk_in',
    code: d.pinCode,
    cityId,
    localityId: locId,
    deliveryZoneId: zoneId,
    active: true,
  });

  auditIntegration(req, 'geo.city.created', 'CITY', cityId, `${d.name} (${d.pinCode})`);
  return ok(req, res, { city, localityId: locId, zoneId }, 201);
});

platformAdminRouter.patch('/admin/geo/:level/:id/toggle', requirePermission('LOCATION_MANAGE'), (req, res) => {
  const level = String(req.params.level);
  const id = String(req.params.id);
  const active = Boolean(req.body?.active);
  const now = new Date().toISOString();

  const mapByLevel: Record<string, Map<string, any>> = {
    country: platformDb.countries,
    state: platformDb.states,
    district: platformDb.districts,
    city: platformDb.cities,
    locality: platformDb.localities,
    postal: platformDb.postalCodes,
    zone: platformDb.deliveryZones,
  };
  const store = mapByLevel[level];
  if (!store) return fail(req, res, 400, 'INVALID_GEO_LEVEL', 'Unsupported geographical level.');
  const entity = store.get(id);
  if (!entity) return fail(req, res, 404, 'GEO_NOT_FOUND', `${level} '${id}' not found.`);

  entity.active = active;
  if ('updatedAt' in entity) entity.updatedAt = now;
  auditIntegration(req, `geo.${level}.toggled`, level.toUpperCase(), id, `active=${active}`);
  return ok(req, res, entity);
});

platformAdminRouter.put(
  '/admin/integrations/platforms/:id/location-mapping',
  requirePermission('LOCATION_MANAGE'),
  (req, res) => {
    const pid = String(req.params.id);
    if (!platformDb.platforms.has(pid)) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Platform not found.');
    const existing = Array.from(platformDb.locationMappings.values()).find((m) => m.platformId === pid);
    const id = existing?.id ?? `locmap_${pid}`;
    const updated = {
      id,
      platformId: pid,
      countryIds: Array.isArray(req.body?.countryIds) ? req.body.countryIds : existing?.countryIds ?? ['country_in'],
      stateIds: Array.isArray(req.body?.stateIds) ? req.body.stateIds : existing?.stateIds ?? [],
      districtIds: Array.isArray(req.body?.districtIds) ? req.body.districtIds : existing?.districtIds ?? [],
      cityIds: Array.isArray(req.body?.cityIds) ? req.body.cityIds : existing?.cityIds ?? [],
      localityIds: Array.isArray(req.body?.localityIds) ? req.body.localityIds : existing?.localityIds ?? [],
      pinCodes: Array.isArray(req.body?.pinCodes) ? req.body.pinCodes : existing?.pinCodes ?? [],
      deliveryZoneIds: Array.isArray(req.body?.deliveryZoneIds) ? req.body.deliveryZoneIds : existing?.deliveryZoneIds ?? [],
      externalLocationMap:
        req.body?.externalLocationMap && typeof req.body.externalLocationMap === 'object'
          ? req.body.externalLocationMap
          : existing?.externalLocationMap ?? {},
      deliveryRadiusKm: Number(req.body?.deliveryRadiusKm ?? existing?.deliveryRadiusKm ?? 8),
      deliveryAvailable: Boolean(req.body?.deliveryAvailable ?? existing?.deliveryAvailable ?? true),
      pickupAvailable: Boolean(req.body?.pickupAvailable ?? existing?.pickupAvailable ?? true),
      externalCheckoutAvailable: Boolean(req.body?.externalCheckoutAvailable ?? existing?.externalCheckoutAvailable ?? false),
      updatedAt: new Date().toISOString(),
    };
    platformDb.locationMappings.set(id, updated);
    auditIntegration(req, 'location_mapping.updated', 'LOCATION_MAPPING', id, `Updated coverage (${updated.cityIds.length} cities)`, pid);
    return ok(req, res, updated);
  }
);

// ==================== SCREENS 12, 13, 14, 16, 17: MASTER RESTAURANTS, MENUS, CATEGORIES, PRICES, INVENTORY ====================
platformAdminRouter.get('/admin/master/restaurants', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN']), (req, res) => {
  return ok(req, res, {
    masters: Array.from(platformDb.restaurantMasters.values()),
    branches: Array.from(platformDb.restaurantBranches.values()),
    mappings: Array.from(platformDb.restaurantMappings.values()),
  });
});

platformAdminRouter.post(
  '/admin/master/restaurant-mappings/:id/decision',
  requirePermission('RESTAURANT_MAPPING'),
  (req, res) => {
    const mapping = platformDb.restaurantMappings.get(String(req.params.id));
    if (!mapping) return fail(req, res, 404, 'MAPPING_NOT_FOUND', 'Restaurant mapping not found.');
    const decision = String(req.body?.decision ?? '');
    if (!['APPROVED', 'REJECTED'].includes(decision)) {
      return fail(req, res, 400, 'INVALID_DECISION', 'Decision must be APPROVED or REJECTED.');
    }
    mapping.status = decision as 'APPROVED' | 'REJECTED';
    if (typeof req.body?.restaurantMasterId === 'string' && platformDb.restaurantMasters.has(req.body.restaurantMasterId)) {
      mapping.restaurantMasterId = req.body.restaurantMasterId;
    }
    mapping.lastSyncedAt = new Date().toISOString();
    auditIntegration(req, `restaurant_mapping.${decision.toLowerCase()}`, 'RESTAURANT_MAPPING', mapping.id, `External ${mapping.externalRestaurantId}`, mapping.platformId);
    return ok(req, res, mapping);
  }
);

platformAdminRouter.get('/admin/master/catalog', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN']), (req, res) => {
  return ok(req, res, {
    categories: Array.from(platformDb.menuCategories.values()),
    categoryMappings: Array.from(platformDb.categoryMappings.values()),
    foodItems: Array.from(platformDb.foodItems.values()),
    offers: Array.from(platformDb.foodOffers.values()),
    priceHistory: platformDb.priceHistory.slice(0, 100),
  });
});

platformAdminRouter.post('/admin/master/categories', requirePermission('MENU_MAPPING'), (req, res) => {
  const name = String(req.body?.name ?? '').trim();
  if (name.length < 2) return fail(req, res, 400, 'INVALID_CATEGORY', 'Category name required.');
  const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const id = `cat_${slug}`;
  if (platformDb.menuCategories.has(id)) {
    return fail(req, res, 409, 'DUPLICATE_CATEGORY', `Category '${name}' already exists.`);
  }
  const cat = { id, name, slug, isSystemMaster: false, displayOrder: platformDb.menuCategories.size + 1, active: true };
  platformDb.menuCategories.set(id, cat);
  auditIntegration(req, 'category.created', 'CATEGORY', id, name);
  return ok(req, res, cat, 201);
});

platformAdminRouter.patch('/admin/master/category-mappings/:id', requirePermission('MENU_MAPPING'), (req, res) => {
  const cm = platformDb.categoryMappings.get(String(req.params.id));
  if (!cm) return fail(req, res, 404, 'CATEGORY_MAPPING_NOT_FOUND', 'Category mapping not found.');
  const masterCategoryId = String(req.body?.masterCategoryId ?? '');
  if (!platformDb.menuCategories.has(masterCategoryId)) {
    return fail(req, res, 400, 'INVALID_MASTER_CATEGORY', 'Select a valid master food category.');
  }
  // Preserves sourceClassification unchanged while approving mapping
  cm.masterCategoryId = masterCategoryId;
  cm.status = 'APPROVED';
  cm.updatedAt = new Date().toISOString();
  auditIntegration(req, 'category_mapping.approved', 'CATEGORY_MAPPING', cm.id, `${cm.externalCategoryName} -> ${masterCategoryId}`, cm.platformId);
  return ok(req, res, cm);
});

platformAdminRouter.patch('/admin/master/offers/:offerId', requirePermission('MENU_MAPPING'), (req, res) => {
  const offer = platformDb.foodOffers.get(String(req.params.offerId));
  if (!offer) return fail(req, res, 404, 'OFFER_NOT_FOUND', 'Platform food offer not found.');
  const now = new Date().toISOString();
  if (typeof req.body?.discountedPriceMinor === 'number' && req.body.discountedPriceMinor !== offer.discountedPriceMinor) {
    platformDb.priceHistory.unshift({
      id: `ph_${crypto.randomBytes(4).toString('hex')}`,
      offerId: offer.id,
      platformId: offer.platformId,
      foodItemId: offer.foodItemId,
      oldPriceMinor: offer.discountedPriceMinor,
      newPriceMinor: req.body.discountedPriceMinor,
      recordedAt: now,
    });
    offer.discountedPriceMinor = req.body.discountedPriceMinor;
  }
  if (typeof req.body?.available === 'boolean') offer.available = req.body.available;
  if (typeof req.body?.deliveryChargeMinor === 'number') offer.deliveryChargeMinor = req.body.deliveryChargeMinor;
  offer.lastSyncedAt = now;
  auditIntegration(req, 'offer.updated', 'FOOD_OFFER', offer.id, `price=${offer.discountedPriceMinor}, available=${offer.available}`, offer.platformId);
  return ok(req, res, offer);
});

// ==================== SCREENS 21, 22, 23, 24, 34: SYNC ENGINE, LOGS, ERRORS, RETRY, HEALTH ====================
platformAdminRouter.get('/admin/integrations/sync/jobs', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN']), (req, res) => {
  const jobs = Array.from(platformDb.syncJobs.values()).sort((a, b) => b.startedAt.localeCompare(a.startedAt));
  return ok(req, res, jobs);
});

platformAdminRouter.post('/admin/integrations/sync/trigger', requirePermission('SYNC_MANAGE'), async (req, res) => {
  const platformId = String(req.body?.platformId ?? '');
  const platform = platformDb.platforms.get(platformId);
  if (!platform) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Platform not found.');
  const syncType = String(req.body?.syncType ?? 'FULL') as SyncType;
  const locationScope = req.body?.locationScope ? String(req.body.locationScope) : undefined;
  const simulateError = Boolean(req.body?.simulateError);

  const job = await runPlatformSync({
    platform,
    syncType,
    trigger: 'MANUAL',
    triggeredBy: req.user!.id,
    locationScope,
    simulateError,
  });
  auditIntegration(req, 'sync.triggered', 'SYNC_JOB', job.id, `${syncType} on ${platform.code} -> ${job.state}`, platform.id);
  return ok(req, res, job, 201);
});

platformAdminRouter.post('/admin/integrations/sync/jobs/:jobId/:action', requirePermission('SYNC_MANAGE'), async (req, res) => {
  const job = platformDb.syncJobs.get(String(req.params.jobId));
  if (!job) return fail(req, res, 404, 'JOB_NOT_FOUND', 'Sync job not found.');
  const action = String(req.params.action);

  if (action === 'pause') {
    job.state = 'PAUSED';
    return ok(req, res, job);
  }
  if (action === 'cancel') {
    job.state = 'CANCELLED';
    job.completedAt = new Date().toISOString();
    return ok(req, res, job);
  }
  if (action === 'retry') {
    const platform = platformDb.platforms.get(job.platformId);
    if (!platform) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Platform not found.');
    const retried = await runPlatformSync({
      platform,
      syncType: job.syncType,
      trigger: 'RETRY',
      triggeredBy: req.user!.id,
      locationScope: job.locationScope,
    });
    return ok(req, res, retried, 201);
  }
  return fail(req, res, 400, 'INVALID_JOB_ACTION', 'Action must be pause, cancel, or retry.');
});

platformAdminRouter.get('/admin/integrations/logs', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN']), (req, res) => {
  const pid = req.query.platformId ? String(req.query.platformId) : null;
  const level = req.query.level ? String(req.query.level) : null;
  let logs = platformDb.syncLogs;
  if (pid) logs = logs.filter((l) => l.platformId === pid);
  if (level) logs = logs.filter((l) => l.level === level);
  return ok(req, res, logs.slice(0, 150));
});

platformAdminRouter.get('/admin/integrations/errors', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN']), (req, res) => {
  const list = Array.from(platformDb.errors.values()).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok(req, res, list);
});

platformAdminRouter.post('/admin/integrations/errors/:errId/retry', requirePermission('SYNC_MANAGE'), async (req, res) => {
  const rec = platformDb.errors.get(String(req.params.errId));
  if (!rec) return fail(req, res, 404, 'ERROR_NOT_FOUND', 'Error record not found.');
  rec.retryCount += 1;
  rec.lastAttemptAt = new Date().toISOString();
  if (rec.retryCount > rec.maxRetries) {
    rec.status = 'DEAD_LETTER';
  } else {
    rec.status = 'RESOLVED';
  }
  auditIntegration(req, 'error.retried', 'INTEGRATION_ERROR', rec.id, `status=${rec.status}, retries=${rec.retryCount}`, rec.platformId);
  return ok(req, res, rec);
});

platformAdminRouter.get('/admin/integrations/health', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN']), (req, res) => {
  return ok(req, res, {
    rateLimits: Array.from(platformDb.rateLimits.values()),
    checks: platformDb.healthChecks.slice(0, 80),
  });
});

platformAdminRouter.post('/admin/integrations/platforms/:id/circuit/reset', requirePermission('SYNC_MANAGE'), (req, res) => {
  const pid = String(req.params.id);
  const rl = platformDb.rateLimits.get(pid);
  const p = platformDb.platforms.get(pid);
  if (!rl || !p) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Platform not found.');
  rl.circuitBreakerState = 'CLOSED';
  rl.consecutiveFailures = 0;
  rl.usedThisMinute = 0;
  p.status = p.maintenanceMode ? 'MAINTENANCE' : p.enabled ? 'CONNECTED' : 'DISCONNECTED';
  auditIntegration(req, 'circuit_breaker.reset', 'PLATFORM', pid, 'Circuit reset to CLOSED', pid);
  return ok(req, res, { rateLimit: rl, status: p.status });
});

// ==================== SCREENS 18, 19, 20: UNIVERSAL ORDERS, PAYMENTS & DELIVERY TRACKING ====================
platformAdminRouter.get('/admin/orders', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN', 'SUPPORT', 'FINANCE', 'DISPATCH']), (req, res) => {
  let list = Array.from(platformDb.universalOrders.values());
  const { platformId, countryId, stateId, cityId, status, orderingModel } = req.query;
  if (platformId) list = list.filter((o) => o.platformId === String(platformId));
  if (countryId) list = list.filter((o) => o.countryId === String(countryId));
  if (stateId) list = list.filter((o) => o.stateId === String(stateId));
  if (cityId) list = list.filter((o) => o.cityId === String(cityId));
  if (status) list = list.filter((o) => o.status === String(status));
  if (orderingModel) list = list.filter((o) => o.orderingModel === String(orderingModel));
  list.sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  return ok(req, res, {
    orders: list,
    referrals: Array.from(platformDb.referralTransactions.values()),
  });
});

platformAdminRouter.post('/admin/orders/:orderId/sync-status', requirePermission('ORDER_MANAGE'), async (req, res) => {
  const order = platformDb.universalOrders.get(String(req.params.orderId));
  if (!order) return fail(req, res, 404, 'ORDER_NOT_FOUND', 'Universal order not found.');
  const externalStatus = String(req.body?.externalStatus ?? 'OUT_FOR_DELIVERY');
  const normalized = normalizeExternalStatus(externalStatus);
  order.externalStatus = externalStatus;
  order.status = normalized;
  order.updatedAt = new Date().toISOString();
  order.events.push({
    id: `uev_${crypto.randomBytes(4).toString('hex')}`,
    status: normalized,
    externalStatus,
    note: req.body?.note ? String(req.body.note) : 'Status synchronized from platform',
    actor: req.user!.id,
    createdAt: order.updatedAt,
  });
  auditIntegration(req, 'order.status_synced', 'ORDER', order.id, `${externalStatus} -> ${normalized}`, order.platformId);
  return ok(req, res, order);
});

// ==================== SCREENS 25 & 26: COMMISSIONS & SETTLEMENTS ====================
platformAdminRouter.get('/admin/commissions', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN', 'FINANCE']), (req, res) => {
  return ok(req, res, Array.from(platformDb.commissionRules.values()));
});

platformAdminRouter.post('/admin/commissions', requirePermission('COMMISSION_MANAGE'), (req, res) => {
  const parsed = z
    .object({
      name: z.string().min(2),
      revenueModel: z.enum(['ORDER_COMMISSION', 'SUBSCRIPTION', 'FIXED_INTEGRATION_FEE', 'REFERRAL_COMMISSION', 'PROMOTIONAL']),
      scopeLevel: z.enum(['RESTAURANT', 'PLATFORM', 'CITY', 'STATE', 'COUNTRY']),
      scopeId: z.string().min(1),
      scopeLabel: z.string().min(1),
      rateBps: z.number().int().min(0).max(5000),
      fixedFeeMinor: z.number().int().min(0).default(0),
      effectiveFrom: z.string(),
      effectiveTo: z.string().nullable().default(null),
      agreementRef: z.string().optional(),
    })
    .safeParse(req.body);
  if (!parsed.success) return fail(req, res, 400, 'INVALID_COMMISSION_RULE', 'Provide valid commission rule configuration.');

  const now = new Date().toISOString();
  const id = `comm_${crypto.randomBytes(4).toString('hex')}`;
  const rule: CommissionRule = {
    id,
    ...parsed.data,
    active: true,
    version: 1,
    createdBy: req.user!.id,
    createdAt: now,
    history: [
      {
        version: 1,
        rateBps: parsed.data.rateBps,
        fixedFeeMinor: parsed.data.fixedFeeMinor,
        changedAt: now,
        changedBy: req.user!.id,
        note: 'Created commission rule',
      },
    ],
  };
  platformDb.commissionRules.set(id, rule);
  auditIntegration(req, 'commission_rule.created', 'COMMISSION_RULE', id, `${rule.name} (${rule.rateBps} bps)`);
  return ok(req, res, rule, 201);
});

platformAdminRouter.get('/admin/settlements', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN', 'FINANCE']), (req, res) => {
  return ok(req, res, Array.from(platformDb.settlements.values()));
});

platformAdminRouter.post('/admin/settlements/generate', requirePermission('SETTLEMENT_MANAGE'), (req, res) => {
  const platformId = String(req.body?.platformId ?? '');
  const p = platformDb.platforms.get(platformId);
  if (!p) return fail(req, res, 404, 'PLATFORM_NOT_FOUND', 'Platform not found.');

  // Prevent duplicate settlements: only include UNSETTLED delivered/placed orders
  const eligible = Array.from(platformDb.universalOrders.values()).filter(
    (o) => o.platformId === platformId && o.settlementStatus === 'UNSETTLED' && o.status !== 'FAILED'
  );
  if (eligible.length === 0) {
    return fail(req, res, 409, 'NO_UNSETTLED_ORDERS', 'No unsettled orders available for this platform.');
  }

  const gross = eligible.reduce((s, o) => s + o.totalMinor, 0);
  const comm = eligible.reduce((s, o) => s + o.commissionMinor, 0);
  const refunds = eligible.reduce((s, o) => s + o.refundedMinor, 0);
  const net = Math.max(0, gross - comm - refunds);

  const now = new Date().toISOString();
  const id = `pset_${crypto.randomBytes(4).toString('hex')}`;
  const settlement = {
    id,
    platformId,
    platformName: p.name,
    periodStart: String(req.body?.periodStart ?? now.slice(0, 10)),
    periodEnd: String(req.body?.periodEnd ?? now.slice(0, 10)),
    orderCount: eligible.length,
    grossOrderValueMinor: gross,
    commissionMinor: comm,
    refundsMinor: refunds,
    netPayableMinor: net,
    currency: 'INR' as const,
    status: 'APPROVED' as const,
    reconciledBy: req.user!.id,
    createdAt: now,
  };
  for (const o of eligible) o.settlementStatus = 'PENDING_BATCH';
  platformDb.settlements.set(id, settlement);
  auditIntegration(req, 'settlement.generated', 'SETTLEMENT', id, `${eligible.length} orders, net=${net} paise`, platformId);
  return ok(req, res, settlement, 201);
});

platformAdminRouter.post('/admin/settlements/:id/settle', requirePermission('SETTLEMENT_MANAGE'), (req, res) => {
  const s = platformDb.settlements.get(String(req.params.id));
  if (!s) return fail(req, res, 404, 'SETTLEMENT_NOT_FOUND', 'Settlement not found.');
  if (s.status === 'SETTLED') return fail(req, res, 409, 'ALREADY_SETTLED', 'Settlement batch is already settled.');
  s.status = 'SETTLED';
  s.settledAt = new Date().toISOString();
  for (const o of platformDb.universalOrders.values()) {
    if (o.platformId === s.platformId && o.settlementStatus === 'PENDING_BATCH') o.settlementStatus = 'SETTLED';
  }
  auditIntegration(req, 'settlement.settled', 'SETTLEMENT', s.id, `Settled ${s.netPayableMinor} paise`, s.platformId);
  return ok(req, res, s);
});

// ==================== SCREENS 27 & 28: REPORTS, ANALYTICS & CSV EXPORT ====================
platformAdminRouter.get('/admin/reports/analytics', requirePermission('REPORTING_VIEW'), (req, res) => {
  const orders = Array.from(platformDb.universalOrders.values());
  const platforms = Array.from(platformDb.platforms.values());

  const byPlatform = platforms.map((p) => {
    const pOrders = orders.filter((o) => o.platformId === p.id);
    const gross = pOrders.reduce((s, o) => s + o.totalMinor, 0);
    const comm = pOrders.reduce((s, o) => s + o.commissionMinor, 0);
    const refunds = pOrders.reduce((s, o) => s + o.refundedMinor, 0);
    const cancelled = pOrders.filter((o) => ['CANCELLED', 'REJECTED', 'FAILED'].includes(o.status)).length;
    return {
      platformId: p.id,
      platformName: p.name,
      code: p.code,
      isSandbox: p.isSandbox,
      orders: pOrders.length,
      grossOrderValueMinor: gross,
      commissionRevenueMinor: comm,
      refundsMinor: refunds,
      cancelledOrders: cancelled,
      totalApiRequests: p.totalApiRequests,
      successfulApiRequests: p.successfulApiRequests,
      failedApiRequests: p.failedApiRequests,
      availabilityPct:
        p.totalApiRequests > 0 ? Math.round((p.successfulApiRequests / p.totalApiRequests) * 1000) / 10 : 100,
    };
  });

  const byCityMap = new Map<string, { cityId: string; cityName: string; orders: number; gmvMinor: number; commissionMinor: number }>();
  for (const o of orders) {
    const city = platformDb.cities.get(o.cityId);
    const row = byCityMap.get(o.cityId) ?? {
      cityId: o.cityId,
      cityName: city?.name ?? o.cityId,
      orders: 0,
      gmvMinor: 0,
      commissionMinor: 0,
    };
    row.orders += 1;
    row.gmvMinor += o.totalMinor;
    row.commissionMinor += o.commissionMinor;
    byCityMap.set(o.cityId, row);
  }

  const byRestaurantMap = new Map<string, { restaurantMasterId: string; restaurantName: string; orders: number; salesMinor: number }>();
  for (const o of orders) {
    const row = byRestaurantMap.get(o.restaurantMasterId) ?? {
      restaurantMasterId: o.restaurantMasterId,
      restaurantName: o.restaurantName,
      orders: 0,
      salesMinor: 0,
    };
    row.orders += 1;
    row.salesMinor += o.totalMinor;
    byRestaurantMap.set(o.restaurantMasterId, row);
  }

  const pendingSettlementsMinor = Array.from(platformDb.settlements.values())
    .filter((s) => s.status !== 'SETTLED')
    .reduce((sum, s) => sum + s.netPayableMinor, 0);

  return ok(req, res, {
    byPlatform,
    byCity: Array.from(byCityMap.values()),
    byRestaurant: Array.from(byRestaurantMap.values()),
    pendingSettlementsMinor,
    syncFailuresCount: Array.from(platformDb.errors.values()).filter((e) => e.status !== 'RESOLVED').length,
    referralsCount: platformDb.referralTransactions.size,
  });
});

platformAdminRouter.get('/admin/reports/export.csv', requirePermission('REPORTING_VIEW'), (req, res) => {
  const type = String(req.query.type ?? 'orders');
  res.setHeader('Content-Type', 'text/csv; charset=utf-8');
  res.setHeader('Content-Disposition', `attachment; filename="rasviyo-${type}.csv"`);

  if (type === 'api-usage') {
    const header = 'PlatformCode,PlatformName,Status,IsSandbox,TotalRequests,Successful,Failed,AvgLatencyMs\n';
    const rows = Array.from(platformDb.platforms.values())
      .map(
        (p) =>
          `"${p.code}","${p.name.replace(/"/g, '""')}","${p.status}",${p.isSandbox},${p.totalApiRequests},${p.successfulApiRequests},${p.failedApiRequests},${p.avgLatencyMs}`
      )
      .join('\n');
    return res.send(header + rows + '\n');
  }

  const header = 'OrderRef,Platform,OrderingModel,Restaurant,CityId,PinCode,Status,ExternalStatus,TotalINR,CommissionINR,CreatedAt\n';
  const rows = Array.from(platformDb.universalOrders.values())
    .map(
      (o) =>
        `"${o.publicRef}","${o.platformName.replace(/"/g, '""')}","${o.orderingModel}","${o.restaurantName.replace(/"/g, '""')}","${o.cityId}","${o.pinCode}","${o.status}","${o.externalStatus ?? ''}",${(o.totalMinor / 100).toFixed(2)},${(o.commissionMinor / 100).toFixed(2)},"${o.createdAt}"`
    )
    .join('\n');
  return res.send(header + rows + '\n');
});

// ==================== SCREENS 29 & 30: PERMISSIONS & AUDIT HISTORY ====================
platformAdminRouter.get('/admin/permissions', requireAuth(['SUPER_ADMIN', 'OPS_ADMIN']), (req, res) => {
  return ok(req, res, {
    allPermissions: ALL_INTEGRATION_PERMISSIONS,
    matrix: Array.from(platformDb.permissionMatrix.values()),
  });
});

platformAdminRouter.put('/admin/permissions/:role', requireAuth(['SUPER_ADMIN']), (req, res) => {
  const role = String(req.params.role) as any;
  const permissions = Array.isArray(req.body?.permissions) ? req.body.permissions : [];
  platformDb.permissionMatrix.set(role, { role, permissions });
  auditIntegration(req, 'permissions.updated', 'ROLE', role, `Assigned ${permissions.length} permissions`);
  return ok(req, res, { role, permissions });
});

platformAdminRouter.get('/admin/integrations/audit', requirePermission('AUDIT_VIEW'), (req, res) => {
  const pid = req.query.platformId ? String(req.query.platformId) : null;
  let logs = platformDb.auditLogs;
  if (pid) logs = logs.filter((a) => a.platformId === pid);
  return ok(req, res, logs.slice(0, 200));
});
