/**
 * Rasviyo AI Connect — Enterprise Universal Connector Contract
 *
 * Implements the plugin-based connector registry with:
 * - All 23 supported connector types
 * - All 17 canonical capabilities (never assumed universal)
 * - All 23 clearly defined integration statuses
 * - Connector versioning, lifecycle management, validation & health monitoring
 * - Bidirectional mapping with existing V4 Rasviyo Connect modes & statuses
 */

import type { V4AuthMethod, V4ConnectionStatus, V4IntegrationMode } from './rasviyoConnectRegistry.js';

export const ENTERPRISE_CONNECTOR_TYPES = [
  'KHANA_KHAJANA_NATIVE',
  'WOOCOMMERCE',
  'SHOPIFY',
  'WORDPRESS_CUSTOM',
  'LARAVEL_CUSTOM',
  'SPRING_BOOT',
  'NODE_EXPRESS',
  'NEXTJS',
  'NESTJS',
  'DJANGO',
  'FLASK',
  'REST_API',
  'GRAPHQL_API',
  'OPENAPI_SCHEMA',
  'WEBHOOK_CONNECTOR',
  'RASVIYO_SDK',
  'AUTHORIZED_POS',
  'AUTHORIZED_MARKETPLACE',
  'CSV_EXCEL_IMPORT',
  'JSON_IMPORT',
  'AUTHORIZED_WEBSITE_CATALOG_IMPORT',
  'AI_CUSTOM_ADAPTER',
  'MANUAL_PARTNER_PORTAL',
] as const;

export type EnterpriseConnectorType = (typeof ENTERPRISE_CONNECTOR_TYPES)[number];

export const ENTERPRISE_CAPABILITIES = [
  'RESTAURANT_READ',
  'BRANCH_READ',
  'CATEGORY_READ',
  'MENU_READ',
  'IMAGE_READ',
  'VARIANT_READ',
  'ADDON_READ',
  'PRICE_READ',
  'INVENTORY_READ',
  'AVAILABILITY_READ',
  'LIVE_QUOTE',
  'ORDER_CREATE',
  'ORDER_READ',
  'ORDER_CANCEL',
  'ORDER_STATUS',
  'REFUND_STATUS',
  'WEBHOOK_RECEIVE',
] as const;

export type EnterpriseCapability = (typeof ENTERPRISE_CAPABILITIES)[number];

export const ENTERPRISE_INTEGRATION_STATUSES = [
  'NOT_CONFIGURED',
  'DETECTING',
  'PLATFORM_IDENTIFIED',
  'AUTHORIZATION_REQUIRED',
  'AUTHORIZATION_FAILED',
  'SDK_AVAILABLE',
  'SDK_NOT_DETECTED',
  'API_DOCUMENTATION_REQUIRED',
  'AI_MAPPING_REQUIRED',
  'MAPPING_REVIEW_REQUIRED',
  'TESTING',
  'CONNECTED',
  'CATALOG_ONLY',
  'MANUAL_FULFILLMENT',
  'FULL_ORDER_INTEGRATION',
  'SYNCING',
  'SYNC_DELAYED',
  'RATE_LIMITED',
  'PERMISSION_DENIED',
  'CREDENTIAL_EXPIRED',
  'PROVIDER_UNAVAILABLE',
  'DISCONNECTED',
  'MANUAL_REVIEW_REQUIRED',
] as const;

export type EnterpriseIntegrationStatus = (typeof ENTERPRISE_INTEGRATION_STATUSES)[number];

export interface ConnectorVersionRecord {
  version: string;
  protocolVersion: string;
  releasedAt: string;
  isDefault: boolean;
  deprecated: boolean;
  releaseNotes: string;
}

export interface EnterpriseConnectorPlugin {
  id: string;
  connectorType: EnterpriseConnectorType;
  displayName: string;
  category: 'FIRST_PARTY' | 'ECOMMERCE' | 'BACKEND_FRAMEWORK' | 'API_STANDARD' | 'POS_MARKETPLACE' | 'DATA_IMPORT' | 'AI_MANUAL';
  activeVersion: string;
  versions: ConnectorVersionRecord[];
  lifecycleStatus: 'ACTIVE' | 'BETA' | 'DEPRECATED' | 'DISABLED';
  v4Mode: V4IntegrationMode;
  supportedAuthMethods: V4AuthMethod[];
  capabilities: EnterpriseCapability[];
  requiresSdk: boolean;
  supportsWebhooks: boolean;
  supportsMultiTenant: boolean;
  description: string;
  sdkReferencePath?: string;
  healthScore: number;
  updatedAt: string;
}

const ALL_CAPABILITIES: EnterpriseCapability[] = [...ENTERPRISE_CAPABILITIES];

const CATALOG_AND_ORDER_CAPABILITIES: EnterpriseCapability[] = [
  'RESTAURANT_READ',
  'BRANCH_READ',
  'CATEGORY_READ',
  'MENU_READ',
  'IMAGE_READ',
  'VARIANT_READ',
  'ADDON_READ',
  'PRICE_READ',
  'INVENTORY_READ',
  'AVAILABILITY_READ',
  'LIVE_QUOTE',
  'ORDER_CREATE',
  'ORDER_READ',
  'ORDER_CANCEL',
  'ORDER_STATUS',
  'WEBHOOK_RECEIVE',
];

const CATALOG_ONLY_CAPABILITIES: EnterpriseCapability[] = [
  'RESTAURANT_READ',
  'BRANCH_READ',
  'CATEGORY_READ',
  'MENU_READ',
  'IMAGE_READ',
  'VARIANT_READ',
  'ADDON_READ',
  'PRICE_READ',
  'AVAILABILITY_READ',
];

function defaultVersions(notes: string): ConnectorVersionRecord[] {
  return [
    {
      version: '1.1.0',
      protocolVersion: 'rasviyo-connect/1.0',
      releasedAt: '2026-12-01T00:00:00.000Z',
      isDefault: true,
      deprecated: false,
      releaseNotes: notes,
    },
    {
      version: '1.0.0',
      protocolVersion: 'rasviyo-connect/1.0',
      releasedAt: '2026-09-01T00:00:00.000Z',
      isDefault: false,
      deprecated: false,
      releaseNotes: 'Initial stable release.',
    },
  ];
}

const INITIAL_CONNECTOR_PLUGINS: EnterpriseConnectorPlugin[] = [
  {
    id: 'conn_khana_khajana_native',
    connectorType: 'KHANA_KHAJANA_NATIVE',
    displayName: 'Khana Khajana Native Multi-Tenant Connector',
    category: 'FIRST_PARTY',
    activeVersion: '1.1.0',
    versions: defaultVersions('Native multi-tenant hub with POS, Kitchen TV, branch isolation, and marketplace price overrides.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'SHARED_BACKEND',
    supportedAuthMethods: ['NATIVE_PAIRING', 'SIGNED_REQUEST', 'BEARER_TOKEN'],
    capabilities: ALL_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'First-party shared backend and standalone deployment connector for Khana Khajana SaaS outlets.',
    sdkReferencePath: 'backend/src/routes/khanaKhajanaConnect.ts',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_rasviyo_sdk',
    connectorType: 'RASVIYO_SDK',
    displayName: 'Universal Rasviyo Connect SDK',
    category: 'FIRST_PARTY',
    activeVersion: '1.1.0',
    versions: defaultVersions('Exposes /.well-known/rasviyo-connect.json, one-time pairing, 256-bit credential rotation, and signed webhooks.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'NATIVE_SDK',
    supportedAuthMethods: ['NATIVE_PAIRING', 'SIGNED_REQUEST', 'BEARER_TOKEN', 'API_KEY'],
    capabilities: ALL_CAPABILITIES,
    requiresSdk: true,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Drop-in SDK with reference implementations for Node.js/TS, Laravel, Spring Boot, Django, and Generic REST.',
    sdkReferencePath: 'packages/rasviyo-connect-sdk/src/index.ts',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_woocommerce',
    connectorType: 'WOOCOMMERCE',
    displayName: 'WooCommerce REST v3 Connector',
    category: 'ECOMMERCE',
    activeVersion: '1.1.0',
    versions: defaultVersions('Supports Consumer Key/Secret, variations, add-ons, stock status, and order creation.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'WOOCOMMERCE',
    supportedAuthMethods: ['API_KEY_AND_SECRET', 'OAUTH2'],
    capabilities: CATALOG_AND_ORDER_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: false,
    description: 'Direct WooCommerce wp-json/wc/v3 catalog, stock, and order connector without requiring Rasviyo SDK.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_shopify',
    connectorType: 'SHOPIFY',
    displayName: 'Shopify Admin & Storefront Connector',
    category: 'ECOMMERCE',
    activeVersion: '1.1.0',
    versions: defaultVersions('Supports Shopify Admin API tokens, product variants, inventory levels, and order webhooks.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'SHOPIFY',
    supportedAuthMethods: ['OAUTH2', 'BEARER_TOKEN', 'API_KEY_AND_SECRET'],
    capabilities: CATALOG_AND_ORDER_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: false,
    description: 'Direct Shopify Admin/Storefront connector for restaurants selling packaged food or meals on Shopify.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_wordpress_custom',
    connectorType: 'WORDPRESS_CUSTOM',
    displayName: 'WordPress Custom Restaurant Plugin Connector',
    category: 'ECOMMERCE',
    activeVersion: '1.1.0',
    versions: defaultVersions('Supports WP REST API + custom menu post types or Rasviyo WP connector.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'REST_API',
    supportedAuthMethods: ['API_KEY', 'BEARER_TOKEN', 'OAUTH2'],
    capabilities: CATALOG_ONLY_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: false,
    supportsMultiTenant: false,
    description: 'Connects custom WordPress restaurant websites via authorized WP REST endpoints.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_laravel_custom',
    connectorType: 'LARAVEL_CUSTOM',
    displayName: 'PHP / Laravel Connector',
    category: 'BACKEND_FRAMEWORK',
    activeVersion: '1.1.0',
    versions: defaultVersions('Supports RasviyoConnectController.php or authorized Sanctum/Passport REST APIs.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'NATIVE_SDK',
    supportedAuthMethods: ['NATIVE_PAIRING', 'BEARER_TOKEN', 'API_KEY', 'SIGNED_REQUEST'],
    capabilities: ALL_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Reference Laravel controller & REST adapter for PHP restaurant platforms.',
    sdkReferencePath: 'packages/rasviyo-connect-sdk/adapters/laravel/RasviyoConnectController.php',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_spring_boot',
    connectorType: 'SPRING_BOOT',
    displayName: 'Java / Spring Boot Connector',
    category: 'BACKEND_FRAMEWORK',
    activeVersion: '1.1.0',
    versions: defaultVersions('Reference Spring Boot controller with HMAC-SHA256 verification and /.well-known/rasviyo-connect.json.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'NATIVE_SDK',
    supportedAuthMethods: ['NATIVE_PAIRING', 'SIGNED_REQUEST', 'BEARER_TOKEN', 'OAUTH2'],
    capabilities: ALL_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Enterprise Java/Spring Boot controller reference implementation.',
    sdkReferencePath: 'packages/rasviyo-connect-sdk/adapters/spring-boot/RasviyoConnectController.java',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_node_express',
    connectorType: 'NODE_EXPRESS',
    displayName: 'Node.js / Express Connector',
    category: 'BACKEND_FRAMEWORK',
    activeVersion: '1.1.0',
    versions: defaultVersions('Uses @rasviyo/connect-sdk middleware for Express/Fastify.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'NATIVE_SDK',
    supportedAuthMethods: ['NATIVE_PAIRING', 'SIGNED_REQUEST', 'BEARER_TOKEN', 'API_KEY'],
    capabilities: ALL_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'First-class Node.js & Express middleware adapter.',
    sdkReferencePath: 'packages/rasviyo-connect-sdk/src/index.ts',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_nextjs',
    connectorType: 'NEXTJS',
    displayName: 'Next.js App Router Connector',
    category: 'BACKEND_FRAMEWORK',
    activeVersion: '1.1.0',
    versions: defaultVersions('Uses rasviyoConnect.nextJsHandler route exports.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'NATIVE_SDK',
    supportedAuthMethods: ['NATIVE_PAIRING', 'SIGNED_REQUEST', 'BEARER_TOKEN'],
    capabilities: ALL_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Next.js App Router / Edge-compatible connector handler.',
    sdkReferencePath: 'packages/rasviyo-connect-sdk/src/index.ts',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_nestjs',
    connectorType: 'NESTJS',
    displayName: 'NestJS Modular Connector',
    category: 'BACKEND_FRAMEWORK',
    activeVersion: '1.1.0',
    versions: defaultVersions('Mounts @rasviyo/connect-sdk nodeListener via NestJS Express adapter.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'NATIVE_SDK',
    supportedAuthMethods: ['NATIVE_PAIRING', 'SIGNED_REQUEST', 'BEARER_TOKEN', 'OAUTH2'],
    capabilities: ALL_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'NestJS server connector built on @rasviyo/connect-sdk.',
    sdkReferencePath: 'packages/rasviyo-connect-sdk/src/index.ts',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_django',
    connectorType: 'DJANGO',
    displayName: 'Python / Django Connector',
    category: 'BACKEND_FRAMEWORK',
    activeVersion: '1.1.0',
    versions: defaultVersions('Reference Django views with HMAC-SHA256 verification and /.well-known/rasviyo-connect.json.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'NATIVE_SDK',
    supportedAuthMethods: ['NATIVE_PAIRING', 'SIGNED_REQUEST', 'BEARER_TOKEN', 'API_KEY'],
    capabilities: ALL_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Reference Django views implementation for Python restaurant backends.',
    sdkReferencePath: 'packages/rasviyo-connect-sdk/adapters/django/rasviyo_connect_views.py',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_flask',
    connectorType: 'FLASK',
    displayName: 'Python / Flask & FastAPI Connector',
    category: 'BACKEND_FRAMEWORK',
    activeVersion: '1.1.0',
    versions: defaultVersions('Lightweight REST/HMAC blueprint compatible with Flask and FastAPI.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'REST_API',
    supportedAuthMethods: ['SIGNED_REQUEST', 'BEARER_TOKEN', 'API_KEY'],
    capabilities: CATALOG_AND_ORDER_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Python Flask/FastAPI REST integration using the Rasviyo Connect OpenAPI contract.',
    sdkReferencePath: 'packages/rasviyo-connect-sdk/adapters/rest-api/rasviyo-connect-openapi.yaml',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_rest_api',
    connectorType: 'REST_API',
    displayName: 'Authorized Generic REST API Connector',
    category: 'API_STANDARD',
    activeVersion: '1.1.0',
    versions: defaultVersions('Configurable endpoints, auth headers, canonical field mappings, and live verification.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'REST_API',
    supportedAuthMethods: ['API_KEY', 'API_KEY_AND_SECRET', 'BEARER_TOKEN', 'OAUTH2', 'SIGNED_REQUEST'],
    capabilities: CATALOG_AND_ORDER_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Connects any documented authorized REST API with configurable paths and field mappings.',
    sdkReferencePath: 'packages/rasviyo-connect-sdk/adapters/rest-api/rasviyo-connect-openapi.yaml',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_graphql_api',
    connectorType: 'GRAPHQL_API',
    displayName: 'Authorized GraphQL API Connector',
    category: 'API_STANDARD',
    activeVersion: '1.1.0',
    versions: defaultVersions('Supports GraphQL query/mutation mapping with Bearer/API Key auth.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'GRAPHQL_API',
    supportedAuthMethods: ['BEARER_TOKEN', 'API_KEY', 'OAUTH2'],
    capabilities: CATALOG_AND_ORDER_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: false,
    supportsMultiTenant: true,
    description: 'Integrates GraphQL restaurant backends using authorized queries and mutations.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_openapi_schema',
    connectorType: 'OPENAPI_SCHEMA',
    displayName: 'OpenAPI / Swagger Schema Connector',
    category: 'API_STANDARD',
    activeVersion: '1.1.0',
    versions: defaultVersions('Parses authorized OpenAPI 3.x / Swagger 2.0 specs to auto-configure REST endpoints and mappings.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'REST_API',
    supportedAuthMethods: ['API_KEY', 'BEARER_TOKEN', 'OAUTH2', 'API_KEY_AND_SECRET'],
    capabilities: CATALOG_AND_ORDER_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Auto-discovers endpoints and schemas from merchant-supplied OpenAPI/Swagger specifications.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_webhook_connector',
    connectorType: 'WEBHOOK_CONNECTOR',
    displayName: 'Signed Event & Webhook Connector',
    category: 'API_STANDARD',
    activeVersion: '1.1.0',
    versions: defaultVersions('HMAC-SHA256 verified inbound/outbound webhooks with 5-minute replay protection.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'CUSTOM_WEBHOOK',
    supportedAuthMethods: ['SIGNED_REQUEST', 'BEARER_TOKEN'],
    capabilities: ['ORDER_CREATE', 'ORDER_STATUS', 'ORDER_CANCEL', 'WEBHOOK_RECEIVE', 'PRICE_READ', 'AVAILABILITY_READ'],
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Event-driven webhook bridge for real-time menu, stock, and order status updates.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_authorized_pos',
    connectorType: 'AUTHORIZED_POS',
    displayName: 'Authorized POS Bridge (Petpooja / UrbanPiper / POSist)',
    category: 'POS_MARKETPLACE',
    activeVersion: '1.1.0',
    versions: defaultVersions('Supports KOT creation, stock sync, menu sync, and restaurant order status updates.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'REST_API',
    supportedAuthMethods: ['API_KEY', 'API_KEY_AND_SECRET', 'BEARER_TOKEN', 'SERVICE_ACCOUNT'],
    capabilities: [
      'RESTAURANT_READ',
      'BRANCH_READ',
      'CATEGORY_READ',
      'MENU_READ',
      'VARIANT_READ',
      'ADDON_READ',
      'PRICE_READ',
      'INVENTORY_READ',
      'AVAILABILITY_READ',
      'ORDER_CREATE',
      'ORDER_READ',
      'ORDER_CANCEL',
      'ORDER_STATUS',
      'WEBHOOK_RECEIVE',
    ],
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Connects authorized third-party POS and KOT systems with duplicate ticket protection.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_authorized_marketplace',
    connectorType: 'AUTHORIZED_MARKETPLACE',
    displayName: 'Authorized Marketplace & Official MCP (Swiggy MCP / ONDC / Partner APIs)',
    category: 'POS_MARKETPLACE',
    activeVersion: '1.1.0',
    versions: defaultVersions('Supports OAuth 2.1 + PKCE official MCP servers and ONDC Beckn RET11 signed gateways.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'OFFICIAL_MCP',
    supportedAuthMethods: ['OAUTH2_PKCE', 'OAUTH2', 'SIGNED_REQUEST', 'API_KEY_AND_SECRET'],
    capabilities: CATALOG_AND_ORDER_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'Official marketplace partner APIs & MCP servers requiring genuine merchant/OAuth authorization.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_csv_excel_import',
    connectorType: 'CSV_EXCEL_IMPORT',
    displayName: 'Authorized CSV / Excel Catalogue Import',
    category: 'DATA_IMPORT',
    activeVersion: '1.1.0',
    versions: defaultVersions('Parses authorized CSV/spreadsheet feeds with strict validation and import review queue.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'CSV_FEED',
    supportedAuthMethods: ['NONE', 'API_KEY', 'BEARER_TOKEN'],
    capabilities: CATALOG_ONLY_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: false,
    supportsMultiTenant: false,
    description: 'Zero-code catalog import from merchant-supplied CSV or spreadsheet URLs/uploads.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_json_import',
    connectorType: 'JSON_IMPORT',
    displayName: 'Authorized JSON Catalogue Feed Import',
    category: 'DATA_IMPORT',
    activeVersion: '1.1.0',
    versions: defaultVersions('Ingests authorized JSON feeds with canonical mapping and duplicate protection.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'JSON_FEED',
    supportedAuthMethods: ['NONE', 'API_KEY', 'BEARER_TOKEN'],
    capabilities: CATALOG_ONLY_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: false,
    supportsMultiTenant: false,
    description: 'Imports structured menu catalogs from merchant-authorized JSON feeds.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_authorized_website_catalog',
    connectorType: 'AUTHORIZED_WEBSITE_CATALOG_IMPORT',
    displayName: 'Authorized Website Metadata & Structured Catalog Import',
    category: 'DATA_IMPORT',
    activeVersion: '1.1.0',
    versions: defaultVersions('Reads permitted JSON-LD / Schema.org Menu metadata without bypassing WAF/auth.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'REFERRAL_ONLY',
    supportedAuthMethods: ['NONE', 'API_KEY'],
    capabilities: ['RESTAURANT_READ', 'CATEGORY_READ', 'MENU_READ', 'IMAGE_READ', 'PRICE_READ'],
    requiresSdk: false,
    supportsWebhooks: false,
    supportsMultiTenant: false,
    description: 'Imports public Schema.org/JSON-LD menu metadata for browse-only or partner-portal fulfillment.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_ai_custom_adapter',
    connectorType: 'AI_CUSTOM_ADAPTER',
    displayName: 'AI-Assisted Custom Adapter (Review-Gated)',
    category: 'AI_MANUAL',
    activeVersion: '1.1.0',
    versions: defaultVersions('Generates reviewable field mappings and adapter scaffolds from authorized docs; never auto-deploys unreviewed code.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'AI_ASSISTED',
    supportedAuthMethods: ['API_KEY', 'API_KEY_AND_SECRET', 'BEARER_TOKEN', 'OAUTH2', 'SIGNED_REQUEST'],
    capabilities: CATALOG_AND_ORDER_CAPABILITIES,
    requiresSdk: false,
    supportsWebhooks: true,
    supportsMultiTenant: true,
    description: 'AI Integration Assistant builds proposed mappings and adapter code for engineer/admin review.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
  {
    id: 'conn_manual_partner_portal',
    connectorType: 'MANUAL_PARTNER_PORTAL',
    displayName: 'Rasviyo Partner Portal (Manual Fulfillment Fallback)',
    category: 'AI_MANUAL',
    activeVersion: '1.1.0',
    versions: defaultVersions('Fallback for restaurants without websites or APIs using the Rasviyo Partner Portal.'),
    lifecycleStatus: 'ACTIVE',
    v4Mode: 'REFERRAL_ONLY',
    supportedAuthMethods: ['NATIVE_PAIRING', 'NONE'],
    capabilities: [
      'RESTAURANT_READ',
      'BRANCH_READ',
      'CATEGORY_READ',
      'MENU_READ',
      'IMAGE_READ',
      'PRICE_READ',
      'AVAILABILITY_READ',
      'ORDER_CREATE',
      'ORDER_READ',
      'ORDER_CANCEL',
      'ORDER_STATUS',
    ],
    requiresSdk: false,
    supportsWebhooks: false,
    supportsMultiTenant: false,
    description: 'Fallback workflow for restaurants without APIs or websites; orders are accepted directly inside Partner Portal.',
    healthScore: 100,
    updatedAt: '2026-12-22T00:00:00.000Z',
  },
];

class EnterpriseConnectorRegistry {
  private plugins = new Map<EnterpriseConnectorType, EnterpriseConnectorPlugin>();

  constructor() {
    this.reset();
  }

  reset() {
    this.plugins.clear();
    for (const p of INITIAL_CONNECTOR_PLUGINS) {
      this.plugins.set(p.connectorType, structuredClone(p));
    }
  }

  list(): EnterpriseConnectorPlugin[] {
    return Array.from(this.plugins.values());
  }

  get(connectorType: EnterpriseConnectorType): EnterpriseConnectorPlugin | undefined {
    return this.plugins.get(connectorType);
  }

  supportsCapability(connectorType: EnterpriseConnectorType, capability: EnterpriseCapability): boolean {
    const plugin = this.plugins.get(connectorType);
    return Boolean(plugin && plugin.lifecycleStatus !== 'DISABLED' && plugin.capabilities.includes(capability));
  }

  setActiveVersion(connectorType: EnterpriseConnectorType, version: string, releaseNotes?: string): EnterpriseConnectorPlugin {
    const plugin = this.plugins.get(connectorType);
    if (!plugin) {
      throw new Error(`Connector type '${connectorType}' not found.`);
    }
    const existing = plugin.versions.find((v) => v.version === version);
    if (existing) {
      for (const v of plugin.versions) v.isDefault = v.version === version;
    } else {
      for (const v of plugin.versions) v.isDefault = false;
      plugin.versions.unshift({
        version,
        protocolVersion: 'rasviyo-connect/1.0',
        releasedAt: new Date().toISOString(),
        isDefault: true,
        deprecated: false,
        releaseNotes: releaseNotes || `Activated version ${version}`,
      });
    }
    plugin.activeVersion = version;
    plugin.updatedAt = new Date().toISOString();
    return plugin;
  }

  setLifecycleStatus(
    connectorType: EnterpriseConnectorType,
    lifecycleStatus: EnterpriseConnectorPlugin['lifecycleStatus']
  ): EnterpriseConnectorPlugin {
    const plugin = this.plugins.get(connectorType);
    if (!plugin) throw new Error(`Connector type '${connectorType}' not found.`);
    plugin.lifecycleStatus = lifecycleStatus;
    plugin.updatedAt = new Date().toISOString();
    return plugin;
  }
}

export const enterpriseConnectorRegistry = new EnterpriseConnectorRegistry();

/** Map V4 connection status to the 23 standardized Enterprise Integration Statuses (Section 22). */
export function mapV4StatusToEnterpriseStatus(
  v4Status: V4ConnectionStatus,
  opts?: { orderingSupported?: boolean; activationMode?: string; syncDelayed?: boolean; manualReview?: boolean }
): EnterpriseIntegrationStatus {
  if (opts?.manualReview) return 'MANUAL_REVIEW_REQUIRED';
  if (opts?.syncDelayed) return 'SYNC_DELAYED';
  switch (v4Status) {
    case 'NATIVE_CONNECTOR_AVAILABLE':
      return 'SDK_AVAILABLE';
    case 'PROVIDER_DETECTED':
      return 'PLATFORM_IDENTIFIED';
    case 'SDK_INSTALLATION_REQUIRED':
      return 'SDK_NOT_DETECTED';
    case 'API_DOCUMENTATION_REQUIRED':
      return 'API_DOCUMENTATION_REQUIRED';
    case 'AUTHORIZATION_REQUIRED':
      return 'AUTHORIZATION_REQUIRED';
    case 'PRODUCTION_APPROVAL_PENDING':
      return 'AUTHORIZATION_REQUIRED';
    case 'CATALOG_ONLY_CONNECTED':
      return 'CATALOG_ONLY';
    case 'ORDERING_NOT_SUPPORTED':
      return opts?.activationMode === 'MANUAL_FULFILLMENT' ? 'MANUAL_FULFILLMENT' : 'CATALOG_ONLY';
    case 'CONNECTION_TEST_FAILED':
      return 'AUTHORIZATION_FAILED';
    case 'RATE_LIMITED':
      return 'RATE_LIMITED';
    case 'PROVIDER_ACCESS_DENIED':
      return 'PERMISSION_DENIED';
    case 'TEMPORARILY_UNAVAILABLE':
      return 'PROVIDER_UNAVAILABLE';
    case 'CONNECTED':
      return opts?.orderingSupported ? 'FULL_ORDER_INTEGRATION' : 'CONNECTED';
    case 'DISCONNECTED':
      return 'DISCONNECTED';
    default:
      return 'NOT_CONFIGURED';
  }
}

/** Map V4 integration mode + runtime into one of the 23 Enterprise Connector Types. */
export function mapV4ModeToEnterpriseConnectorType(
  mode: V4IntegrationMode,
  runtime?: string
): EnterpriseConnectorType {
  if (mode === 'SHARED_BACKEND' || runtime === 'khana-khajana-hub') return 'KHANA_KHAJANA_NATIVE';
  if (mode === 'WOOCOMMERCE') return 'WOOCOMMERCE';
  if (mode === 'SHOPIFY') return 'SHOPIFY';
  if (mode === 'OFFICIAL_MCP') return 'AUTHORIZED_MARKETPLACE';
  if (mode === 'GRAPHQL_API') return 'GRAPHQL_API';
  if (mode === 'CUSTOM_WEBHOOK') return 'WEBHOOK_CONNECTOR';
  if (mode === 'CSV_FEED') return 'CSV_EXCEL_IMPORT';
  if (mode === 'JSON_FEED') return 'JSON_IMPORT';
  if (mode === 'AI_ASSISTED') return 'AI_CUSTOM_ADAPTER';
  if (mode === 'REFERRAL_ONLY') return 'AUTHORIZED_WEBSITE_CATALOG_IMPORT';
  if (mode === 'NATIVE_SDK') {
    if (runtime === 'laravel') return 'LARAVEL_CUSTOM';
    if (runtime === 'nextjs') return 'NEXTJS';
    if (runtime === 'node-express') return 'NODE_EXPRESS';
    if (runtime === 'pos-bridge') return 'AUTHORIZED_POS';
    return 'RASVIYO_SDK';
  }
  return 'REST_API';
}

/** Derive explicit 17-capability map from a website's ConnectCapabilities object. */
export function mapConnectCapabilitiesToEnterprise(caps: Record<string, boolean | undefined>): Record<EnterpriseCapability, boolean> {
  return {
    RESTAURANT_READ: Boolean(caps.restaurantSync),
    BRANCH_READ: Boolean(caps.branchSync),
    CATEGORY_READ: Boolean(caps.categorySync),
    MENU_READ: Boolean(caps.itemSync),
    IMAGE_READ: Boolean(caps.imageSync),
    VARIANT_READ: Boolean(caps.variantAddonSync),
    ADDON_READ: Boolean(caps.variantAddonSync),
    PRICE_READ: Boolean(caps.priceSync),
    INVENTORY_READ: Boolean(caps.stockSync),
    AVAILABILITY_READ: Boolean(caps.stockSync || caps.hoursSync),
    LIVE_QUOTE: Boolean(caps.liveQuote),
    ORDER_CREATE: Boolean(caps.orderCreate),
    ORDER_READ: Boolean(caps.orderCreate || caps.deliveryTracking),
    ORDER_CANCEL: Boolean(caps.orderCancel),
    ORDER_STATUS: Boolean(caps.orderCreate || caps.webhooks || caps.deliveryTracking),
    REFUND_STATUS: Boolean(caps.orderCancel),
    WEBHOOK_RECEIVE: Boolean(caps.webhooks),
  };
}
