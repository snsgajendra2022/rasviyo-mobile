import { Router } from 'express';

export const openapiRouter = Router();

export const OPENAPI_SPEC = {
  openapi: '3.0.3',
  info: {
    title: 'Rasviyo Universal Food Marketplace & Platform Integration API',
    version: '2.0.0',
    description:
      'Centralized multi-platform food commerce, global geographical hierarchy, universal restaurant master, multi-platform price comparison, order routing (Models A–E), sync engine, encrypted credential vault, and Super Admin analytics API.',
  },
  servers: [{ url: '/api/v1', description: 'Rasviyo API v1' }],
  components: {
    securitySchemes: {
      BearerAuth: { type: 'http', scheme: 'bearer', bearerFormat: 'SessionToken' },
    },
    schemas: {
      PlatformIntegration: {
        type: 'object',
        properties: {
          id: { type: 'string', example: 'plat_direct_kk' },
          code: { type: 'string', example: 'KK_DIRECT' },
          name: { type: 'string', example: 'Rasviyo Direct Network' },
          status: {
            type: 'string',
            enum: ['CONNECTED', 'DISCONNECTED', 'SYNCHRONIZING', 'AUTH_EXPIRED', 'CONFIG_REQUIRED', 'RATE_LIMITED', 'MAINTENANCE', 'FAILED'],
          },
          isSandbox: { type: 'boolean' },
          authorizationStatus: { type: 'string', enum: ['AUTHORIZED', 'SANDBOX_DEMO', 'PENDING_AUTHORIZATION', 'REVOKED'] },
          orderingModels: {
            type: 'array',
            items: { type: 'string', enum: ['DIRECT', 'INTEGRATED_EXTERNAL', 'RESTAURANT_WEBSITE', 'REFERRAL_EXTERNAL', 'ONDC'] },
          },
          capabilities: { type: 'array', items: { type: 'string' } },
        },
      },
      ErrorResponse: {
        type: 'object',
        properties: {
          error: {
            type: 'object',
            properties: {
              code: { type: 'string', example: 'UNSUPPORTED_CAPABILITY' },
              message: { type: 'string' },
              requestId: { type: 'string' },
              retryable: { type: 'boolean' },
            },
          },
        },
      },
    },
  },
  tags: [
    { name: 'Super Admin — Platform Integrations' },
    { name: 'Super Admin — Global Geography' },
    { name: 'Super Admin — Master Catalog & Mapping' },
    { name: 'Super Admin — Sync, Health & Errors' },
    { name: 'Super Admin — Orders, Commissions & Settlements' },
    { name: 'Super Admin — Reports, Permissions & Audit' },
    { name: 'Customer — Universal Marketplace Discovery & Ordering' },
  ],
  paths: {
    '/admin/integrations/dashboard': {
      get: {
        tags: ['Super Admin — Platform Integrations'],
        summary: 'Live Integration Dashboard KPIs & health indicators',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Dynamic dashboard metrics and platform status counts' } },
      },
    },
    '/admin/integrations/platforms': {
      get: {
        tags: ['Super Admin — Platform Integrations'],
        summary: 'List all connected integration platforms',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Array of PlatformIntegration objects' } },
      },
      post: {
        tags: ['Super Admin — Platform Integrations'],
        summary: 'Register a new platform integration (SSRF-validated, encrypted credentials)',
        security: [{ BearerAuth: [] }],
        responses: {
          '201': { description: 'Platform created' },
          '422': { description: 'SSRF_BLOCKED or invalid configuration' },
        },
      },
    },
    '/admin/integrations/available': {
      get: {
        tags: ['Super Admin — Platform Integrations'],
        summary: 'List available integration templates and adapter capability manifests',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Templates and adapter manifests' } },
      },
    },
    '/admin/integrations/platforms/{id}': {
      get: {
        tags: ['Super Admin — Platform Integrations'],
        summary: 'Get full platform overview (masked credentials, API config, webhook, coverage, manifest)',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Platform detail overview' } },
      },
      patch: {
        tags: ['Super Admin — Platform Integrations'],
        summary: 'Edit platform, toggle enable/disable, or toggle maintenance mode',
        security: [{ BearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Updated platform' } },
      },
    },
    '/admin/integrations/platforms/{id}/credentials': {
      get: {
        tags: ['Super Admin — Platform Integrations'],
        summary: 'List masked credentials for a platform (plaintext never returned)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Masked credentials' } },
      },
      post: {
        tags: ['Super Admin — Platform Integrations'],
        summary: 'Store encrypted AES-256-GCM credentials for a platform',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Credential stored' } },
      },
    },
    '/admin/integrations/platforms/{id}/test': {
      post: {
        tags: ['Super Admin — Platform Integrations'],
        summary: 'Execute an adapter operation in the Integration Testing Console',
        security: [{ BearerAuth: [] }],
        responses: {
          '200': { description: 'Adapter operation response' },
          '422': { description: 'UNSUPPORTED_CAPABILITY when adapter manifest does not support operation' },
        },
      },
    },
    '/admin/geo/hierarchy': {
      get: {
        tags: ['Super Admin — Global Geography'],
        summary: 'Full Country -> State -> District -> City -> Locality -> PIN -> Delivery Zone hierarchy',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Geographical hierarchy & platform coverage mappings' } },
      },
    },
    '/admin/geo/{level}/{id}/toggle': {
      patch: {
        tags: ['Super Admin — Global Geography'],
        summary: 'Activate or deactivate marketplace services at any geographical level',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Updated geographical entity' } },
      },
    },
    '/admin/master/restaurants': {
      get: {
        tags: ['Super Admin — Master Catalog & Mapping'],
        summary: 'List Universal Restaurant Master, branches, and duplicate review mappings',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Restaurant master records and mappings' } },
      },
    },
    '/admin/master/catalog': {
      get: {
        tags: ['Super Admin — Master Catalog & Mapping'],
        summary: 'List 20 master categories, category mappings, universal food items, platform offers, and price history',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Catalog and category mapping records' } },
      },
    },
    '/admin/integrations/sync/trigger': {
      post: {
        tags: ['Super Admin — Sync, Health & Errors'],
        summary: 'Trigger a platform synchronization job (FULL, INCREMENTAL, MENU, PRICE_ONLY, etc.)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Sync job result' } },
      },
    },
    '/admin/orders': {
      get: {
        tags: ['Super Admin — Orders, Commissions & Settlements'],
        summary: 'Universal order management with country/state/city/platform/status filters',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Orders and referral transactions' } },
      },
    },
    '/admin/commissions': {
      get: {
        tags: ['Super Admin — Orders, Commissions & Settlements'],
        summary: 'List commission rules with effective dates and history',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Commission rules' } },
      },
    },
    '/admin/settlements': {
      get: {
        tags: ['Super Admin — Orders, Commissions & Settlements'],
        summary: 'List platform settlements in integer minor units',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Settlement batches' } },
      },
    },
    '/admin/reports/analytics': {
      get: {
        tags: ['Super Admin — Reports, Permissions & Audit'],
        summary: 'Live analytics by platform, city, restaurant, API usage, and pending settlements',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Analytics payload' } },
      },
    },
    '/admin/reports/export.csv': {
      get: {
        tags: ['Super Admin — Reports, Permissions & Audit'],
        summary: 'Export orders or API usage reports as CSV',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'CSV download' } },
      },
    },
    '/marketplace/resolve-location': {
      post: {
        tags: ['Customer — Universal Marketplace Discovery & Ordering'],
        summary: 'Resolve customer GPS/PIN/City and validate strict delivery serviceability',
        responses: { '200': { description: 'Serviceability & eligible platforms' } },
      },
    },
    '/marketplace/discover': {
      get: {
        tags: ['Customer — Universal Marketplace Discovery & Ordering'],
        summary: 'Unified restaurant & food discovery across all eligible connected platforms',
        responses: { '200': { description: 'Paginated serviceable restaurants' } },
      },
    },
    '/marketplace/items/{foodItemId}/compare': {
      get: {
        tags: ['Customer — Universal Marketplace Discovery & Ordering'],
        summary: 'Multi-platform price comparison with complete fee breakdown and referral disclaimers',
        responses: { '200': { description: 'Platform offers comparison' } },
      },
    },
    '/marketplace/orders': {
      post: {
        tags: ['Customer — Universal Marketplace Discovery & Ordering'],
        summary: 'Universal Order Router (Models A–E) with Idempotency-Key & post-payment recovery',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Order placed or referral link issued' } },
      },
    },
    '/marketplace/orders/{orderId}/tracking': {
      get: {
        tags: ['Customer — Universal Marketplace Discovery & Ordering'],
        summary: 'Honest universal delivery tracking across Rasviyo, Restaurant, and External delivery owners',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Delivery tracking status & timeline' } },
      },
    },
    '/admin/connect/discover': {
      post: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'Auto-detect compatible Rasviyo Connect SDK or Multi-Tenant Hub via /.well-known/rasviyo-connect.json',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Compatibility & capability detection result' } },
      },
    },
    '/admin/connect/websites': {
      get: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'List connected restaurant websites (paginated for 100+ -> 1,000+ scale)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Connected websites list' } },
      },
      post: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'Authorize & register a restaurant website connection (auto-generates unique API key + 256-bit secret for compatible SDKs, or encrypts provider-issued third-party credentials using AES-256-GCM)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Website authorized and credentials established' } },
      },
    },
    '/admin/connect/websites/{id}/credentials': {
      get: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'Inspect non-secret credential metadata (API key, keyVersion, status, AES-256-GCM IV/authTag diagnostics — never returns plaintext secrets)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Non-secret credential metadata' } },
      },
    },
    '/admin/connect/websites/{id}/credentials/rotate': {
      post: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'Generate fresh 256-bit credentials, rotate atomically on both Rasviyo and the connected website, and log audit trail',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Credentials rotated to next version' } },
      },
    },
    '/admin/connect/websites/{id}/credentials/revoke': {
      post: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'Revoke credentials on both systems, immediately pause website & reject sync/orders/webhooks, and log audit trail',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Credentials revoked' } },
      },
    },
    '/admin/connect/websites/{id}/sync': {
      post: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'Synchronize restaurants, branches, hours, categories, items, images, prices, variants, add-ons, stock, offers & geo PIN codes',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Sync summary and job record' } },
      },
    },
    '/admin/connect/websites/{id}/test': {
      post: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'Run signed live health and authoritative quote smoke test before publishing',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Integration test verification result' } },
      },
    },
    '/admin/connect/websites/{id}/publish': {
      post: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'Publish or pause a connected restaurant website across Rasviyo Web & Mobile App',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Updated publication state' } },
      },
    },
    '/admin/connect/khana-khajana/pairing-code': {
      post: {
        tags: ['Rasviyo Connect — Universal Website Engine'],
        summary: 'Generate a secure one-time merchant pairing grant code for the native Khana Khajana Multi-Tenant Hub',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'One-time pairing grant code' } },
      },
    },
    '/admin/connect/ai/config': {
      get: {
        tags: ['Rasviyo Connect — AI Onboarding & Diagnostics'],
        summary: 'Inspect server-side .env AI provider configuration status (never returns AI_API_KEY)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'AI provider status' } },
      },
    },
    '/admin/connect/ai/generate-adapter': {
      post: {
        tags: ['Rasviyo Connect — AI Onboarding & Diagnostics'],
        summary: 'Generate a reviewable platform-specific integration adapter (Node.js/Express, Next.js, or Laravel PHP)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Generated adapter code and deployment notes for developer review' } },
      },
    },
    '/admin/connect/ai/analyze-docs': {
      post: {
        tags: ['Rasviyo Connect — AI Onboarding & Diagnostics'],
        summary: 'AI-assisted onboarding analyzer for authorized OpenAPI/API documentation',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Endpoint recommendations, readiness score, and missing capabilities' } },
      },
    },
    '/admin/connect/ai/suggest-mappings': {
      post: {
        tags: ['Rasviyo Connect — AI Onboarding & Diagnostics'],
        summary: 'AI-assisted field mapping generator from sample restaurant JSON payloads',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Canonical field mapping suggestions with confidence scores' } },
      },
    },
    '/admin/connect/ai/diagnose-error': {
      post: {
        tags: ['Rasviyo Connect — AI Onboarding & Diagnostics'],
        summary: 'AI-assisted synchronization and order error diagnosis',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Root cause, severity, and actionable remediation steps' } },
      },
    },
    '/connect/catalog': {
      get: {
        tags: ['Rasviyo Connect — Mobile & Web Unified Catalog'],
        summary: 'Location-based unified food catalog across all published connected restaurant websites',
        responses: { '200': { description: 'Paginated catalog with variants, add-ons, stock, hours & offers' } },
      },
    },
    '/connect/orders': {
      post: {
        tags: ['Rasviyo Connect — Mobile & Web Unified Catalog'],
        summary: 'Idempotent, live-verified order creation routed directly to Restaurant POS & Kitchen TV',
        security: [{ BearerAuth: [] }],
        responses: {
          '201': { description: 'Order routed to restaurant with POS & KDS ticket references' },
          '409': { description: 'STALE_PRICE or ITEM_UNAVAILABLE (catalog automatically refreshed)' },
        },
      },
    },
    '/admin/connect/connectors': {
      get: {
        tags: ['Rasviyo AI Connect — Enterprise Platform'],
        summary: 'List all 23 connector plugins, versions, 17 canonical capabilities, and 23 integration statuses',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Connector registry, versions, capabilities & statuses' } },
      },
    },
    '/admin/connect/capabilities-matrix': {
      get: {
        tags: ['Rasviyo AI Connect — Enterprise Platform'],
        summary: 'Inspect 17-capability matrix across all connected websites and connector plugins',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Capability matrix' } },
      },
    },
    '/admin/connect/field-mappings': {
      get: {
        tags: ['Rasviyo AI Connect — Enterprise Platform'],
        summary: 'List canonical field mapping rules per connector & schema version',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Canonical field mapping rules' } },
      },
      post: {
        tags: ['Rasviyo AI Connect — Enterprise Platform'],
        summary: 'Create a canonical field mapping rule (direct, nested, array, enum, currency minor)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Created mapping rule' } },
      },
    },
    '/admin/connect/import-review-queue': {
      get: {
        tags: ['Rasviyo AI Connect — Enterprise Platform'],
        summary: 'Inspect incomplete or rejected import records awaiting admin review (never silently discarded)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Import review queue items' } },
      },
    },
    '/admin/connect/sync/monitor': {
      get: {
        tags: ['Rasviyo AI Connect — Enterprise Platform'],
        summary: 'Live synchronization monitor, cursor checkpoints, dead-letter queue, and transactional outbox',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Sync monitor telemetry' } },
      },
    },
    '/admin/connect/order-lifecycles': {
      get: {
        tags: ['Rasviyo AI Connect — Enterprise Platform'],
        summary: '20-state order lifecycle state machine, immutable event history, and forwarding attempts',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Order lifecycles and forwarding attempts' } },
      },
    },
    '/admin/connect/service-areas': {
      get: {
        tags: ['Rasviyo AI Connect — Enterprise Platform'],
        summary: 'Restaurant branch service areas, delivery radii, PIN codes, opening hours, and holiday schedules',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Service areas' } },
      },
    },
    '/connect/serviceability/validate': {
      post: {
        tags: ['Rasviyo Connect — Mobile & Web Unified Catalog'],
        summary: 'Validate customer delivery address against branch radius, PIN codes, and holiday schedules before checkout',
        responses: { '200': { description: 'Serviceability validation result' } },
      },
    },
    '/admin/connect/ai/usage': {
      get: {
        tags: ['Rasviyo Connect — AI Onboarding & Diagnostics'],
        summary: 'AI usage, token counts, estimated cost, and prompt-injection flag monitoring',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'AI usage summary' } },
      },
    },
    '/admin/connect/notifications': {
      get: {
        tags: ['Rasviyo AI Connect — Enterprise Platform'],
        summary: 'System notifications for sync dead-letters, credential events, and connector health',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Notifications list' } },
      },
    },
    '/admin/connect/autonomous/start': {
      post: {
        tags: ['Rasviyo AI Connect — Autonomous URL-First Engine'],
        summary: 'Enter only Restaurant Website URL -> runs 12 live autonomous stages (discovery, strategy ranking, auth orchestration, LEVEL 0-7 classification, menu import, verification & sync)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Autonomous connection completed' }, '200': { description: 'Paused for minimal merchant authorization or fallback ready' } },
      },
    },
    '/admin/connect/autonomous/runs': {
      get: {
        tags: ['Rasviyo AI Connect — Autonomous URL-First Engine'],
        summary: 'Control center summary: autonomous runs, LEVEL 0-7 distribution, consents, reusable connector history & self-healing events',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Autonomous control center summary' } },
      },
    },
    '/admin/connect/autonomous/runs/{runId}/resume': {
      post: {
        tags: ['Rasviyo AI Connect — Autonomous URL-First Engine'],
        summary: 'Resume an autonomous connection automatically after minimal merchant authorization or consent',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Resumed autonomous run result' } },
      },
    },
    '/admin/connect/autonomous/self-heal': {
      post: {
        tags: ['Rasviyo AI Connect — Autonomous URL-First Engine'],
        summary: 'Run self-healing recovery (token refresh, DLQ replay, rate-limit backoff, lease reset, soft-delete, or human escalation)',
        security: [{ BearerAuth: [] }],
        responses: { '201': { description: 'Self-healing event record' } },
      },
    },
    '/partner/marketplace/settings': {
      get: {
        tags: ['Khana Khajana — Native Rasviyo Marketplace'],
        summary: 'Get per-branch Rasviyo Marketplace settings, selected categories/items, POS/Kitchen TV flags & price overrides',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Khana Khajana branch marketplace settings' } },
      },
    },
    '/partner/marketplace/settings/{outletId}': {
      put: {
        tags: ['Khana Khajana — Native Rasviyo Marketplace'],
        summary: 'Update Rasviyo Marketplace settings and explicit marketplace-specific price overrides for a Khana Khajana branch',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Updated marketplace settings' } },
      },
    },
    '/connect/webhooks/{websiteId}': {
      post: {
        tags: ['Rasviyo Connect — Real-Time Webhooks'],
        summary: 'HMAC-SHA256 signed real-time webhook receiver for price, stock, and order status sync',
        responses: { '200': { description: 'Webhook processed' }, '401': { description: 'Invalid HMAC signature or replay window' } },
      },
    },
    '/connect/webhooks/order-status': {
      post: {
        tags: ['Rasviyo Connect — Universal Two-Way Order Sync'],
        summary: 'HMAC-SHA256 signed bidirectional order & payment status webhook receiver with 300s replay protection and duplicate event deduplication',
        responses: {
          '200': { description: 'Order status updated or idempotently deduplicated' },
          '401': { description: 'Invalid signature or stale timestamp outside replay window' },
          '403': { description: 'Cross-tenant webhook rejected' },
        },
      },
    },
    '/orders/{id}/stream': {
      get: {
        tags: ['Customer — Universal Marketplace Discovery & Ordering'],
        summary: 'Real-time Server-Sent Events (SSE) stream for live customer order status updates',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'text/event-stream delivering initial order snapshot and real-time status/payment updates' } },
      },
    },
    '/admin/connect/order-sync/overview': {
      get: {
        tags: ['Rasviyo Connect — Universal Two-Way Order Sync'],
        summary: 'Order Sync KPIs, per-website controls, synchronized order mappings, transactional outbox, and dead-letter queue',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Full Order Sync operational overview' } },
      },
    },
    '/admin/connect/order-sync/orders/{orderId}/timeline': {
      get: {
        tags: ['Rasviyo Connect — Universal Two-Way Order Sync'],
        summary: 'Detailed per-order synchronization timeline (status history, outbound attempts, webhooks, correlation & idempotency IDs)',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Per-order synchronization timeline' } },
      },
    },
    '/admin/connect/order-sync/websites/{websiteId}/settings': {
      put: {
        tags: ['Rasviyo Connect — Universal Two-Way Order Sync'],
        summary: 'Configure order sync toggle, bidirectional status sync, webhook URL, retry policy, timeout, and backoff per connected website',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Updated website order sync settings' } },
      },
    },
    '/admin/connect/order-sync/websites/{websiteId}/test': {
      post: {
        tags: ['Rasviyo Connect — Universal Two-Way Order Sync'],
        summary: 'Run live connection health check and capability discovery for a connected restaurant website',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Live health and capability discovery result' } },
      },
    },
    '/admin/connect/order-sync/websites/{websiteId}/reconcile': {
      post: {
        tags: ['Rasviyo Connect — Universal Two-Way Order Sync'],
        summary: 'Reconcile active orders with the connected restaurant remote API to close status drift or ambiguous timeouts',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Reconciliation summary' } },
      },
    },
    '/admin/connect/order-sync/jobs/{jobId}/retry': {
      post: {
        tags: ['Rasviyo Connect — Universal Two-Way Order Sync'],
        summary: 'Manually retry a failed or dead-lettered outbox synchronization job',
        security: [{ BearerAuth: [] }],
        responses: { '200': { description: 'Updated outbox job status' } },
      },
    },
  },
};

openapiRouter.get('/openapi.json', (_req, res) => {
  res.json(OPENAPI_SPEC);
});

openapiRouter.get('/docs', (_req, res) => {
  res.setHeader('Content-Type', 'text/html; charset=utf-8');
  res.send(`<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <title>Rasviyo — OpenAPI / Swagger Docs</title>
  <link rel="stylesheet" href="https://unpkg.com/swagger-ui-dist@5/swagger-ui.css" />
  <style>body{margin:0;background:#FBF8F1;font-family:Inter,system-ui,sans-serif}.topbar-kk{background:#502B57;color:#fff;padding:14px 24px;display:flex;justify-content:space-between;align-items:center}a{color:#F4B54B;font-weight:700}</style>
</head>
<body>
  <div class="topbar-kk">
    <strong>Rasviyo Universal Platform Integration API (OpenAPI 3.0.3)</strong>
    <a href="/api/openapi.json" target="_blank">Download OpenAPI JSON</a>
  </div>
  <div id="swagger-ui"></div>
  <script src="https://unpkg.com/swagger-ui-dist@5/swagger-ui-bundle.js"></script>
  <script>
    window.onload = function() {
      if (window.SwaggerUIBundle) {
        SwaggerUIBundle({ url: '/api/openapi.json', dom_id: '#swagger-ui' });
      } else {
        fetch('/api/openapi.json').then(r=>r.json()).then(spec=>{
          document.getElementById('swagger-ui').innerHTML = '<pre style="padding:24px;overflow:auto">'+JSON.stringify(spec,null,2)+'</pre>';
        });
      }
    };
  </script>
</body>
</html>`);
});
