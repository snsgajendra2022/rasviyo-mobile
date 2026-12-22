/**
 * Rasviyo Connect V4.0 — Centralized Integration Provider Registry, Modes, Auth Methods,
 * Capability-Based Partial Activation Modes, and Meaningful V4 Statuses.
 */

export type V4IntegrationMode =
  | 'NATIVE_SDK'
  | 'SHARED_BACKEND'
  | 'OFFICIAL_MCP'
  | 'REST_API'
  | 'GRAPHQL_API'
  | 'WOOCOMMERCE'
  | 'SHOPIFY'
  | 'CUSTOM_WEBHOOK'
  | 'JSON_FEED'
  | 'CSV_FEED'
  | 'AI_ASSISTED'
  | 'REFERRAL_ONLY';

export type V4AuthMethod =
  | 'NATIVE_PAIRING'
  | 'API_KEY'
  | 'API_KEY_AND_SECRET'
  | 'BEARER_TOKEN'
  | 'OAUTH2'
  | 'OAUTH2_PKCE'
  | 'SIGNED_REQUEST'
  | 'SERVICE_ACCOUNT'
  | 'NONE';

export type V4ActivationMode =
  | 'RESTAURANT_INFO_ONLY'
  | 'CATALOG_SYNC_ONLY'
  | 'CATALOG_AND_LIVE_PRICING'
  | 'CATALOG_AND_ORDERING'
  | 'FULL_ORDERING_AND_TRACKING'
  | 'EXTERNAL_CHECKOUT'
  | 'REFERRAL_ORDERING';

export type V4ConnectionStatus =
  | 'PROVIDER_DETECTED'
  | 'NATIVE_CONNECTOR_AVAILABLE'
  | 'SDK_INSTALLATION_REQUIRED'
  | 'API_DOCUMENTATION_REQUIRED'
  | 'AUTHORIZATION_REQUIRED'
  | 'PRODUCTION_APPROVAL_PENDING'
  | 'CATALOG_ONLY_CONNECTED'
  | 'ORDERING_NOT_SUPPORTED'
  | 'CONNECTION_TEST_FAILED'
  | 'RATE_LIMITED'
  | 'PROVIDER_ACCESS_DENIED'
  | 'TEMPORARILY_UNAVAILABLE'
  | 'CONNECTED'
  | 'DISCONNECTED';

export type V4DiscoveryFailureKind =
  | 'NONE'
  | 'MANIFEST_MISSING'
  | 'ACCESS_DENIED'
  | 'REQUEST_TIMEOUT'
  | 'DNS_FAILURE'
  | 'INVALID_RESPONSE'
  | 'UNSUPPORTED_CAPABILITY'
  | 'UNREACHABLE';

export interface ProviderProfile {
  id: string;
  providerName: string;
  supportedDomains: string[];
  integrationType:
    | 'FIRST_PARTY_NATIVE'
    | 'SHARED_MULTI_TENANT'
    | 'OFFICIAL_MCP_MARKETPLACE'
    | 'THIRD_PARTY_MARKETPLACE'
    | 'OPEN_NETWORK'
    | 'ECOMMERCE_CMS'
    | 'WEB_FRAMEWORK'
    | 'CUSTOM_API';
  recommendedMode: V4IntegrationMode;
  supportedModes: V4IntegrationMode[];
  officialApiDocumentationUrl: string;
  mcpEndpoint?: string;
  authMethods: V4AuthMethod[];
  availableOperations: string[];
  requiredAuthorization: string;
  supportedCurrencies: string[];
  supportedRegions: string[];
  catalogAccessCapability: boolean;
  orderSubmissionCapability: boolean;
  paymentCapability: boolean;
  trackingCapability: boolean;
  webhookCapability: boolean;
  apiRateLimits: string;
  dataRetentionRequirements: string;
  productionActivationRequirements: string;
  sdkRequired: boolean;
  adapterImplemented: boolean;
  defaultActivationMode: V4ActivationMode;
}

export const V4_STATUS_RESOLUTIONS: Record<V4ConnectionStatus, string> = {
  PROVIDER_DETECTED: 'Select the recommended integration mode and complete provider-specific authorization.',
  NATIVE_CONNECTOR_AVAILABLE: 'Click 1-Click Connect, Sync & Activate to auto-provision 256-bit AES-256-GCM credentials.',
  SDK_INSTALLATION_REQUIRED: 'Install @rasviyo/connect-sdk or RasviyoConnectController.php on your server, or connect via REST API / JSON Feed / Referral-Only mode.',
  API_DOCUMENTATION_REQUIRED: 'Provide authorized OpenAPI / REST / GraphQL documentation in AI Studio, configure a JSON/CSV catalog feed, or activate as Referral-Only.',
  AUTHORIZATION_REQUIRED: 'Complete merchant pairing, OAuth 2.0/2.1 PKCE login, or supply provider-issued API credentials.',
  PRODUCTION_APPROVAL_PENDING: 'Complete provider commercial/production partner approval before enabling live ordering; browse/catalog mode may be tested in sandbox.',
  CATALOG_ONLY_CONNECTED: 'Catalog is live for customer browsing. Ordering is shown as browse-only or referral until authorized order APIs are verified.',
  ORDERING_NOT_SUPPORTED: 'Provider does not expose authorized order creation. Restaurant is displayed honestly as browse-only or referral-only.',
  CONNECTION_TEST_FAILED: 'Inspect the failing health/catalog/order check, verify credentials and endpoint paths, and re-run Test Connection.',
  RATE_LIMITED: 'Upstream API rate limit reached. Lower sync frequency or enable webhook-first incremental updates.',
  PROVIDER_ACCESS_DENIED: 'Remote website WAF or API denied access (HTTP 401/403). Use official partner API / MCP endpoint or whitelist Rasviyo gateway IPs.',
  TEMPORARILY_UNAVAILABLE: 'Remote website or API endpoint timed out or returned 5xx. Retry once the upstream service recovers.',
  CONNECTED: 'Integration is verified and live across Rasviyo Web & Mobile App.',
  DISCONNECTED: 'Integration is paused or credentials were revoked. Re-authorize or activate to resume.',
};

export const PROVIDER_REGISTRY: ProviderProfile[] = [
  {
    id: 'rasviyo_native',
    providerName: 'Rasviyo Native Restaurants',
    supportedDomains: ['rasviyo.in', '*.rasviyo.in', 'rasviyo.com', '*.rasviyo.com'],
    integrationType: 'FIRST_PARTY_NATIVE',
    recommendedMode: 'NATIVE_SDK',
    supportedModes: ['NATIVE_SDK', 'SHARED_BACKEND'],
    officialApiDocumentationUrl: '/api/docs',
    authMethods: ['NATIVE_PAIRING', 'SIGNED_REQUEST'],
    availableOperations: ['discover', 'catalog', 'quote', 'createOrder', 'orderStatus', 'cancelOrder', 'webhooks'],
    requiredAuthorization: 'Automatic first-party merchant pairing with 256-bit AES-256-GCM credentials.',
    supportedCurrencies: ['INR'],
    supportedRegions: ['IN'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: true,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: '1,000 req/min per tenant',
    dataRetentionRequirements: 'Standard Rasviyo ledger & order retention (7 years financial compliance).',
    productionActivationRequirements: 'Pass live health, catalog, quote, and order verification.',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'FULL_ORDERING_AND_TRACKING',
  },
  {
    id: 'khana_khajana',
    providerName: 'Khana Khajana Restaurant Websites',
    supportedDomains: ['khanakhajana.in', '*.khanakhajana.in'],
    integrationType: 'SHARED_MULTI_TENANT',
    recommendedMode: 'SHARED_BACKEND',
    supportedModes: ['SHARED_BACKEND', 'NATIVE_SDK'],
    officialApiDocumentationUrl: '/api/docs',
    authMethods: ['NATIVE_PAIRING', 'SIGNED_REQUEST'],
    availableOperations: ['discover', 'tenants', 'catalog', 'quote', 'createOrder', 'orderStatus', 'cancelOrder', 'webhooks', 'posRouting', 'kdsRouting'],
    requiredAuthorization: 'Single centralized multi-tenant pairing (optional one-time grant code). Zero manual secret setup.',
    supportedCurrencies: ['INR'],
    supportedRegions: ['IN'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: true,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: '1,000 req/min shared hub',
    dataRetentionRequirements: 'First-party platform data ownership; AES-256-GCM encrypted credentials.',
    productionActivationRequirements: 'Verify health, multi-tenant catalog access, live quote, and POS order routing.',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'FULL_ORDERING_AND_TRACKING',
  },
  {
    id: 'swiggy',
    providerName: 'Swiggy (Official Food MCP)',
    supportedDomains: ['swiggy.com', '*.swiggy.com', 'mcp.swiggy.com'],
    integrationType: 'OFFICIAL_MCP_MARKETPLACE',
    recommendedMode: 'OFFICIAL_MCP',
    supportedModes: ['OFFICIAL_MCP', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: 'https://mcp.swiggy.com/builders/docs/',
    mcpEndpoint: 'https://mcp.swiggy.com/food',
    authMethods: ['OAUTH2_PKCE', 'BEARER_TOKEN'],
    availableOperations: ['mcpInitialize', 'listTools', 'searchRestaurants', 'fetchMenu', 'manageCart', 'verifyPrice', 'createOrder', 'trackDelivery'],
    requiredAuthorization: 'Swiggy Official MCP OAuth 2.1 with PKCE (or approved Partner Bearer token) + commercial production approval.',
    supportedCurrencies: ['INR'],
    supportedRegions: ['IN'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: true,
    trackingCapability: true,
    webhookCapability: false,
    apiRateLimits: 'Per Swiggy MCP builder tier & user-scoped token quota',
    dataRetentionRequirements: 'Strictly obey Swiggy MCP branding, attribution, no-scraping, and ephemeral menu/price cache retention limits.',
    productionActivationRequirements: 'Swiggy MCP Builder commercial/production approval + verified live MCP session at https://mcp.swiggy.com/food.',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'FULL_ORDERING_AND_TRACKING',
  },
  {
    id: 'zomato',
    providerName: 'Zomato (Authorized Partner API / Referral)',
    supportedDomains: ['zomato.com', '*.zomato.com'],
    integrationType: 'THIRD_PARTY_MARKETPLACE',
    recommendedMode: 'REST_API',
    supportedModes: ['REST_API', 'REFERRAL_ONLY', 'AI_ASSISTED'],
    officialApiDocumentationUrl: 'https://www.zomato.com/partners',
    authMethods: ['OAUTH2', 'API_KEY', 'BEARER_TOKEN'],
    availableOperations: ['fetchRestaurants', 'fetchMenus', 'referralLink'],
    requiredAuthorization: 'Official Zomato commercial partner agreement & provider-issued OAuth2/API credentials (subject to availability).',
    supportedCurrencies: ['INR', 'AED'],
    supportedRegions: ['IN', 'AE'],
    catalogAccessCapability: true,
    orderSubmissionCapability: false,
    paymentCapability: false,
    trackingCapability: false,
    webhookCapability: false,
    apiRateLimits: 'Provider-enforced partner quota',
    dataRetentionRequirements: 'Adhere to Zomato partner licensing & attribution terms; never scrape public pages.',
    productionActivationRequirements: 'Verified Zomato partner authorization (or activate as REFERRAL_ONLY without unauthorized ordering).',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'REFERRAL_ORDERING',
  },
  {
    id: 'ondc',
    providerName: 'ONDC-Compatible Providers (Beckn Protocol)',
    supportedDomains: ['ondc.org', '*.ondc.org'],
    integrationType: 'OPEN_NETWORK',
    recommendedMode: 'REST_API',
    supportedModes: ['REST_API', 'CUSTOM_WEBHOOK'],
    officialApiDocumentationUrl: 'https://developers.ondc.org/',
    authMethods: ['SIGNED_REQUEST', 'SERVICE_ACCOUNT'],
    availableOperations: ['search', 'select', 'init', 'confirm', 'status', 'track', 'cancel', 'on_callbacks'],
    requiredAuthorization: 'ONDC Network Participant registration + Ed25519/Blake2b Beckn signing key pair.',
    supportedCurrencies: ['INR'],
    supportedRegions: ['IN'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: true,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: 'Per ONDC Seller NP SLA',
    dataRetentionRequirements: 'ONDC IGM / RSP reconciliation & audit log retention compliance.',
    productionActivationRequirements: 'ONDC pre-prod certification + signed registry entry + verified /search & /select callbacks.',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'FULL_ORDERING_AND_TRACKING',
  },
  {
    id: 'wordpress',
    providerName: 'WordPress Restaurant Websites',
    supportedDomains: [],
    integrationType: 'ECOMMERCE_CMS',
    recommendedMode: 'REST_API',
    supportedModes: ['REST_API', 'JSON_FEED', 'CSV_FEED', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: 'https://developer.wordpress.org/rest-api/',
    authMethods: ['API_KEY_AND_SECRET', 'BEARER_TOKEN', 'API_KEY'],
    availableOperations: ['fetchCatalog', 'fetchPosts', 'referralLink'],
    requiredAuthorization: 'WordPress Application Password or JWT Bearer token (or public authorized JSON/CSV menu feed).',
    supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
    supportedRegions: ['GLOBAL'],
    catalogAccessCapability: true,
    orderSubmissionCapability: false,
    paymentCapability: false,
    trackingCapability: false,
    webhookCapability: false,
    apiRateLimits: '60–120 req/min depending on host',
    dataRetentionRequirements: 'Refresh catalog on schedule; respect merchant site terms.',
    productionActivationRequirements: 'Verify read access to /wp-json/ or feed URL; enable as catalog/referral unless WooCommerce is installed.',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'CATALOG_SYNC_ONLY',
  },
  {
    id: 'woocommerce',
    providerName: 'WooCommerce Restaurant Stores',
    supportedDomains: [],
    integrationType: 'ECOMMERCE_CMS',
    recommendedMode: 'WOOCOMMERCE',
    supportedModes: ['WOOCOMMERCE', 'REST_API', 'CUSTOM_WEBHOOK', 'JSON_FEED', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: 'https://woocommerce.github.io/woocommerce-rest-api-docs/',
    authMethods: ['API_KEY_AND_SECRET', 'OAUTH2'],
    availableOperations: ['fetchCategories', 'fetchProducts', 'fetchVariations', 'createOrder', 'getOrderStatus', 'webhooks'],
    requiredAuthorization: 'WooCommerce REST API Consumer Key (ck_...) & Consumer Secret (cs_...) with Read/Write permissions.',
    supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
    supportedRegions: ['GLOBAL'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: false,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: '120 req/min recommended',
    dataRetentionRequirements: 'Encrypted Consumer Secret (AES-256-GCM); sync inventory before checkout.',
    productionActivationRequirements: 'Verify live GET /wp-json/wc/v3/products and order permissions.',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'CATALOG_AND_ORDERING',
  },
  {
    id: 'shopify',
    providerName: 'Shopify Food & Bakery Stores',
    supportedDomains: ['*.myshopify.com', 'shopify.com'],
    integrationType: 'ECOMMERCE_CMS',
    recommendedMode: 'SHOPIFY',
    supportedModes: ['SHOPIFY', 'GRAPHQL_API', 'REST_API', 'CUSTOM_WEBHOOK', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: 'https://shopify.dev/docs/api',
    authMethods: ['OAUTH2', 'BEARER_TOKEN', 'API_KEY'],
    availableOperations: ['fetchProducts', 'fetchVariants', 'fetchInventory', 'externalCheckout', 'webhooks'],
    requiredAuthorization: 'Shopify Admin API Access Token (shpat_...) or Storefront API Token via authorized Shopify App.',
    supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP', 'CAD', 'AUD'],
    supportedRegions: ['GLOBAL'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: false,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: 'Shopify Leaky Bucket (2 req/sec REST, 50 pts/sec GraphQL)',
    dataRetentionRequirements: 'Shopify App Partner privacy & GDPR webhook compliance.',
    productionActivationRequirements: 'Verify authorized Shopify Admin/Storefront token and product read access.',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'EXTERNAL_CHECKOUT',
  },
  {
    id: 'nextjs_restaurant',
    providerName: 'Next.js Restaurant Websites',
    supportedDomains: [],
    integrationType: 'WEB_FRAMEWORK',
    recommendedMode: 'NATIVE_SDK',
    supportedModes: ['NATIVE_SDK', 'REST_API', 'GRAPHQL_API', 'JSON_FEED', 'AI_ASSISTED', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: '/api/docs',
    authMethods: ['NATIVE_PAIRING', 'BEARER_TOKEN', 'API_KEY', 'SIGNED_REQUEST'],
    availableOperations: ['catalog', 'quote', 'createOrder', 'orderStatus', 'cancelOrder', 'webhooks'],
    requiredAuthorization: 'Mount @rasviyo/connect-sdk nextJsHandler (auto 256-bit pairing) OR connect existing authorized Next.js API routes.',
    supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
    supportedRegions: ['GLOBAL'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: true,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: '300 req/min default',
    dataRetentionRequirements: 'Encrypted credentials; idempotency keys preserved 24h+.',
    productionActivationRequirements: 'Verify catalog access & order API (or activate catalog/referral-only).',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'FULL_ORDERING_AND_TRACKING',
  },
  {
    id: 'nodejs_restaurant',
    providerName: 'Node.js Restaurant Backends',
    supportedDomains: [],
    integrationType: 'WEB_FRAMEWORK',
    recommendedMode: 'NATIVE_SDK',
    supportedModes: ['NATIVE_SDK', 'REST_API', 'GRAPHQL_API', 'JSON_FEED', 'AI_ASSISTED', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: '/api/docs',
    authMethods: ['NATIVE_PAIRING', 'API_KEY', 'BEARER_TOKEN', 'SIGNED_REQUEST'],
    availableOperations: ['catalog', 'quote', 'createOrder', 'orderStatus', 'cancelOrder', 'webhooks'],
    requiredAuthorization: 'Mount @rasviyo/connect-sdk nodeListener (auto 256-bit pairing) OR connect authorized REST/GraphQL endpoints.',
    supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
    supportedRegions: ['GLOBAL'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: true,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: '300 req/min default',
    dataRetentionRequirements: 'AES-256-GCM vaulted secrets; signed HMAC webhooks.',
    productionActivationRequirements: 'Verify catalog & order connectivity.',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'FULL_ORDERING_AND_TRACKING',
  },
  {
    id: 'laravel_restaurant',
    providerName: 'Laravel Restaurant Websites',
    supportedDomains: [],
    integrationType: 'WEB_FRAMEWORK',
    recommendedMode: 'NATIVE_SDK',
    supportedModes: ['NATIVE_SDK', 'REST_API', 'JSON_FEED', 'CSV_FEED', 'AI_ASSISTED', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: '/api/docs',
    authMethods: ['NATIVE_PAIRING', 'BEARER_TOKEN', 'API_KEY', 'API_KEY_AND_SECRET'],
    availableOperations: ['catalog', 'quote', 'createOrder', 'orderStatus', 'cancelOrder', 'webhooks'],
    requiredAuthorization: 'Deploy RasviyoConnectController.php (auto 256-bit pairing) OR connect authorized Laravel Sanctum/Passport REST API.',
    supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
    supportedRegions: ['GLOBAL'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: true,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: '300 req/min default',
    dataRetentionRequirements: 'AES-256-GCM vaulted secrets; never store plaintext secrets in client code.',
    productionActivationRequirements: 'Verify live catalog access (and order endpoint if enabling integrated ordering).',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'FULL_ORDERING_AND_TRACKING',
  },
  {
    id: 'django_restaurant',
    providerName: 'Django Restaurant Websites',
    supportedDomains: [],
    integrationType: 'WEB_FRAMEWORK',
    recommendedMode: 'REST_API',
    supportedModes: ['REST_API', 'GRAPHQL_API', 'JSON_FEED', 'CSV_FEED', 'AI_ASSISTED', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: 'https://www.django-rest-framework.org/',
    authMethods: ['BEARER_TOKEN', 'API_KEY', 'OAUTH2'],
    availableOperations: ['catalog', 'quote', 'createOrder', 'orderStatus', 'webhooks'],
    requiredAuthorization: 'Authorized Django REST Framework token, JWT Bearer token, or OAuth2 client.',
    supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
    supportedRegions: ['GLOBAL'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: false,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: '200 req/min default',
    dataRetentionRequirements: 'AES-256-GCM vaulted credentials.',
    productionActivationRequirements: 'Verify authorized catalog endpoint (and order API for integrated ordering).',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'CATALOG_AND_ORDERING',
  },
  {
    id: 'spring_boot_restaurant',
    providerName: 'Spring Boot Restaurant Systems',
    supportedDomains: [],
    integrationType: 'WEB_FRAMEWORK',
    recommendedMode: 'REST_API',
    supportedModes: ['REST_API', 'GRAPHQL_API', 'CUSTOM_WEBHOOK', 'AI_ASSISTED', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: 'https://springdoc.org/',
    authMethods: ['OAUTH2', 'BEARER_TOKEN', 'API_KEY', 'SERVICE_ACCOUNT'],
    availableOperations: ['catalog', 'quote', 'createOrder', 'orderStatus', 'cancelOrder', 'webhooks'],
    requiredAuthorization: 'Authorized Spring Security OAuth2 / JWT Bearer or API key credential.',
    supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
    supportedRegions: ['GLOBAL'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: true,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: '500 req/min default',
    dataRetentionRequirements: 'Enterprise audit log & encrypted secret vault.',
    productionActivationRequirements: 'Verify OpenAPI/REST catalog & order endpoints.',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'CATALOG_AND_ORDERING',
  },
  {
    id: 'custom_ordering_api',
    providerName: 'Custom Restaurant Ordering APIs & Feeds',
    supportedDomains: [],
    integrationType: 'CUSTOM_API',
    recommendedMode: 'REST_API',
    supportedModes: ['REST_API', 'GRAPHQL_API', 'JSON_FEED', 'CSV_FEED', 'CUSTOM_WEBHOOK', 'AI_ASSISTED', 'REFERRAL_ONLY'],
    officialApiDocumentationUrl: '/api/docs',
    authMethods: ['API_KEY', 'API_KEY_AND_SECRET', 'BEARER_TOKEN', 'OAUTH2', 'OAUTH2_PKCE', 'SIGNED_REQUEST', 'SERVICE_ACCOUNT'],
    availableOperations: ['catalog', 'quote', 'createOrder', 'orderStatus', 'webhooks', 'feedImport', 'referralLink'],
    requiredAuthorization: 'Provider-issued API credentials or authorized catalog feed URL (or none for Referral-Only).',
    supportedCurrencies: ['INR', 'USD', 'EUR', 'GBP'],
    supportedRegions: ['GLOBAL'],
    catalogAccessCapability: true,
    orderSubmissionCapability: true,
    paymentCapability: false,
    trackingCapability: true,
    webhookCapability: true,
    apiRateLimits: 'Configurable per connection',
    dataRetentionRequirements: 'Encrypted credentials; adhere to merchant API agreement.',
    productionActivationRequirements: 'Verify read/catalog access (or activate as REFERRAL_ONLY / CATALOG_SYNC_ONLY).',
    sdkRequired: false,
    adapterImplemented: true,
    defaultActivationMode: 'CATALOG_SYNC_ONLY',
  },
];

export function getProviderProfile(providerId: string): ProviderProfile | undefined {
  return PROVIDER_REGISTRY.find((p) => p.id === providerId);
}

export function matchDomainPattern(hostname: string, pattern: string): boolean {
  const host = hostname.toLowerCase();
  const pat = pattern.toLowerCase();
  if (pat.startsWith('*.')) {
    const suffix = pat.slice(2);
    return host === suffix || host.endsWith(`.${suffix}`);
  }
  return host === pat;
}

export function matchKnownProviderByHostname(hostname: string): ProviderProfile | null {
  const h = hostname.toLowerCase();
  for (const profile of PROVIDER_REGISTRY) {
    if (profile.supportedDomains.some((pat) => matchDomainPattern(h, pat))) {
      return profile;
    }
  }
  return null;
}

export function matchProviderByTechnology(tech: string): ProviderProfile {
  const t = tech.toLowerCase();
  if (t.includes('khana khajana')) return getProviderProfile('khana_khajana')!;
  if (t.includes('rasviyo')) return getProviderProfile('rasviyo_native')!;
  if (t.includes('woocommerce')) return getProviderProfile('woocommerce')!;
  if (t.includes('wordpress')) return getProviderProfile('wordpress')!;
  if (t.includes('shopify')) return getProviderProfile('shopify')!;
  if (t.includes('next.js') || t.includes('nextjs')) return getProviderProfile('nextjs_restaurant')!;
  if (t.includes('laravel')) return getProviderProfile('laravel_restaurant')!;
  if (t.includes('django')) return getProviderProfile('django_restaurant')!;
  if (t.includes('spring')) return getProviderProfile('spring_boot_restaurant')!;
  if (t.includes('node') || t.includes('express')) return getProviderProfile('nodejs_restaurant')!;
  return getProviderProfile('custom_ordering_api')!;
}

/**
 * Determines the honest capability-based partial activation mode (Section 8).
 * Never claims integrated ordering when order creation is unsupported.
 */
export function resolveActivationMode(params: {
  integrationMode: V4IntegrationMode;
  catalogVerified: boolean;
  quoteVerified: boolean;
  orderVerified: boolean;
  trackingSupported: boolean;
  requestedMode?: V4ActivationMode;
}): {
  activationMode: V4ActivationMode;
  orderingSupported: boolean;
  browseOnly: boolean;
} {
  if (params.integrationMode === 'REFERRAL_ONLY' || params.requestedMode === 'REFERRAL_ORDERING') {
    return { activationMode: 'REFERRAL_ORDERING', orderingSupported: false, browseOnly: true };
  }
  if (params.integrationMode === 'JSON_FEED' || params.integrationMode === 'CSV_FEED') {
    return { activationMode: 'CATALOG_SYNC_ONLY', orderingSupported: false, browseOnly: true };
  }
  if (params.integrationMode === 'SHOPIFY' && !params.orderVerified) {
    return { activationMode: 'EXTERNAL_CHECKOUT', orderingSupported: false, browseOnly: true };
  }
  if (params.orderVerified && params.trackingSupported) {
    return { activationMode: 'FULL_ORDERING_AND_TRACKING', orderingSupported: true, browseOnly: false };
  }
  if (params.orderVerified) {
    return { activationMode: 'CATALOG_AND_ORDERING', orderingSupported: true, browseOnly: false };
  }
  if (params.catalogVerified && params.quoteVerified) {
    return { activationMode: 'CATALOG_AND_LIVE_PRICING', orderingSupported: false, browseOnly: true };
  }
  if (params.catalogVerified) {
    return { activationMode: 'CATALOG_SYNC_ONLY', orderingSupported: false, browseOnly: true };
  }
  return { activationMode: 'RESTAURANT_INFO_ONLY', orderingSupported: false, browseOnly: true };
}
