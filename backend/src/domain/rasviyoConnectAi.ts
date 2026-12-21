import crypto from 'node:crypto';
import type { FieldMappingRule } from '../types/platform.js';

export interface AiDocAnalysisInput {
  websiteUrl: string;
  merchantName: string;
  openApiSpec?: Record<string, unknown> | string;
  sampleEndpoints?: string[];
  authDescription?: string;
}

export interface AiDocAnalysisResult {
  sessionId: string;
  merchantName: string;
  websiteUrl: string;
  inferredAuthMethod: 'HMAC_SIGNED' | 'OAUTH2_CLIENT_CREDENTIALS' | 'BEARER_TOKEN' | 'API_KEY';
  recommendedEndpoints: {
    health?: string;
    restaurants?: string;
    menu?: string;
    quote?: string;
    orderCreate?: string;
    orderStatus?: string;
    orderCancel?: string;
  };
  detectedCapabilities: string[];
  missingCapabilities: { capability: string; impact: string; remediation: string }[];
  directOrderingReady: boolean;
  readinessScore: number; // 0..100
  authorizationReminder: string;
  recommendedNextSteps: string[];
  analyzedAt: string;
}

export interface AiFieldMappingSuggestion {
  sourceField: string;
  targetField: string;
  transform: FieldMappingRule['transform'];
  confidence: number;
  reason: string;
}

export interface AiErrorDiagnosisResult {
  sessionId: string;
  category:
    | 'AUTHENTICATION'
    | 'DISCOVERY_MISSING'
    | 'STALE_PRICE'
    | 'OUT_OF_STOCK'
    | 'RATE_LIMITED'
    | 'SCHEMA_MISMATCH'
    | 'LOCATION_UNMAPPED'
    | 'WEBHOOK_SIGNATURE'
    | 'UPSTREAM_OUTAGE'
    | 'UNKNOWN';
  severity: 'LOW' | 'MEDIUM' | 'HIGH' | 'CRITICAL';
  rootCause: string;
  safeToAutoRetry: boolean;
  recommendedActions: string[];
  diagnosedAt: string;
}

function parseSpecPaths(spec?: Record<string, unknown> | string, sampleEndpoints?: string[]): string[] {
  const found: string[] = [...(sampleEndpoints ?? [])];
  if (!spec) return found;
  let obj: Record<string, unknown> | null = null;
  if (typeof spec === 'string') {
    try {
      obj = JSON.parse(spec) as Record<string, unknown>;
    } catch {
      // Extract URL-like paths from plain-text documentation
      const matches = spec.match(/\/[a-zA-Z0-9_\-/{}.]+/g) ?? [];
      found.push(...matches);
    }
  } else {
    obj = spec;
  }
  if (obj && typeof obj.paths === 'object' && obj.paths !== null) {
    for (const [p, methods] of Object.entries(obj.paths as Record<string, unknown>)) {
      if (methods && typeof methods === 'object') {
        for (const m of Object.keys(methods as Record<string, unknown>)) {
          found.push(`${m.toUpperCase()} ${p}`);
        }
      } else {
        found.push(p);
      }
    }
  }
  return Array.from(new Set(found));
}

/**
 * AI-Assisted Integration Configuration Analyzer (Requirement 36).
 * Inspects authorized OpenAPI/API documentation, infers endpoints & auth, and
 * honestly identifies every missing capability required for live ordering.
 */
export function analyzeAuthorizedApiDocs(input: AiDocAnalysisInput): AiDocAnalysisResult {
  const paths = parseSpecPaths(input.openApiSpec, input.sampleEndpoints);
  const authText = `${input.authDescription ?? ''} ${typeof input.openApiSpec === 'string' ? input.openApiSpec : JSON.stringify(input.openApiSpec ?? {})}`.toLowerCase();

  let inferredAuthMethod: AiDocAnalysisResult['inferredAuthMethod'] = 'BEARER_TOKEN';
  if (authText.includes('hmac') || authText.includes('x-rasviyo-signature') || authText.includes('sha256')) {
    inferredAuthMethod = 'HMAC_SIGNED';
  } else if (authText.includes('oauth') || authText.includes('client_credentials')) {
    inferredAuthMethod = 'OAUTH2_CLIENT_CREDENTIALS';
  } else if (authText.includes('x-api-key') || authText.includes('api_key') || authText.includes('apikey')) {
    inferredAuthMethod = 'API_KEY';
  }

  const pick = (patterns: RegExp[]) => {
    for (const pat of patterns) {
      const hit = paths.find((p) => pat.test(p.toLowerCase()));
      if (hit) return hit.replace(/^(GET|POST|PUT|PATCH|DELETE)\s+/i, '');
    }
    return undefined;
  };

  const recommendedEndpoints: AiDocAnalysisResult['recommendedEndpoints'] = {
    health: pick([/\/health\b/, /\/ping\b/, /\/status\b/]),
    restaurants: pick([/\/restaurants?\b/, /\/outlets?\b/, /\/stores?\b/, /\/branches?\b/]),
    menu: pick([/\/catalog\b/, /\/menus?\b/, /\/items?\b/, /\/products?\b/, /\/dishes?\b/]),
    quote: pick([/\/quotes?\b/, /\/pricing\b/, /\/cart\/verify\b/, /\/checkout\/preview\b/]),
    orderCreate: pick([/post\s+.*\/orders?\b/, /\/orders\/create\b/, /\/orders?\b/]),
    orderStatus: pick([/\/orders?\/\{[^}]+\}/, /\/orders?\/status\b/]),
    orderCancel: pick([/\/orders?\/.*cancel\b/, /\/cancel\b/]),
  };

  const detectedCapabilities: string[] = [];
  const missingCapabilities: AiDocAnalysisResult['missingCapabilities'] = [];

  if (recommendedEndpoints.restaurants) detectedCapabilities.push('RESTAURANT_SYNC');
  else missingCapabilities.push({ capability: 'RESTAURANT_SYNC', impact: 'Cannot fetch restaurant name, branches, hours, or PIN serviceability.', remediation: 'Expose GET /api/rasviyo-connect/catalog or install @rasviyo/connect-sdk.' });

  if (recommendedEndpoints.menu) detectedCapabilities.push('MENU_SYNC', 'PRICE_SYNC', 'AVAILABILITY_SYNC');
  else missingCapabilities.push({ capability: 'MENU_SYNC', impact: 'Food items, prices, variants, add-ons, and stock cannot sync into Rasviyo.', remediation: 'Provide an authorized menu/catalog endpoint returning item IDs, prices, and stock.' });

  if (recommendedEndpoints.quote) detectedCapabilities.push('LIVE_QUOTE_VERIFICATION');
  else missingCapabilities.push({ capability: 'LIVE_QUOTE_VERIFICATION', impact: 'Cannot verify real-time price & stock before charging customer.', remediation: 'Add POST /quote endpoint or install @rasviyo/connect-sdk for authoritative pre-order checks.' });

  if (recommendedEndpoints.orderCreate) detectedCapabilities.push('ORDER_PLACEMENT');
  else missingCapabilities.push({ capability: 'ORDER_PLACEMENT', impact: 'Customers cannot place orders inside Rasviyo directly into restaurant POS/Kitchen TV.', remediation: 'Expose an authenticated, idempotent POST /orders endpoint wired to restaurant POS/KDS.' });

  if (recommendedEndpoints.orderStatus) detectedCapabilities.push('ORDER_STATUS_SYNC');
  else missingCapabilities.push({ capability: 'ORDER_STATUS_SYNC', impact: 'Customer order status cannot track kitchen preparation or delivery progress.', remediation: 'Add GET /orders/{id} and signed order.status.updated webhooks.' });

  if (recommendedEndpoints.orderCancel) detectedCapabilities.push('ORDER_CANCELLATION');
  else missingCapabilities.push({ capability: 'ORDER_CANCELLATION', impact: 'Cancellations cannot propagate automatically to the restaurant kitchen.', remediation: 'Expose POST /orders/{id}/cancel.' });

  const totalChecks = 6;
  const passedChecks = totalChecks - missingCapabilities.length;
  const readinessScore = Math.round((passedChecks / totalChecks) * 100);
  const directOrderingReady = Boolean(
    recommendedEndpoints.menu && recommendedEndpoints.orderCreate && recommendedEndpoints.quote
  );

  const recommendedNextSteps: string[] = [];
  if (missingCapabilities.length > 0) {
    recommendedNextSteps.push(
      'Fastest zero-config option: Install @rasviyo/connect-sdk (Node.js/Next.js) or RasviyoConnectController.php (Laravel) to expose /.well-known/rasviyo-connect.json.'
    );
  }
  recommendedNextSteps.push(
    'Obtain explicit merchant API credentials / authorization grant before enabling live sync or ordering.'
  );
  if (directOrderingReady) {
    recommendedNextSteps.push(
      'Use the AI Field Mapping generator with a sample menu JSON to verify field transforms, then run Test Integration before Publish.'
    );
  } else {
    recommendedNextSteps.push(
      'Resolve the missing capabilities listed above before publishing for direct in-app ordering.'
    );
  }

  return {
    sessionId: `ai_doc_${crypto.randomBytes(4).toString('hex')}`,
    merchantName: input.merchantName,
    websiteUrl: input.websiteUrl,
    inferredAuthMethod,
    recommendedEndpoints,
    detectedCapabilities,
    missingCapabilities,
    directOrderingReady,
    readinessScore,
    authorizationReminder:
      'A public website URL never grants permission or technical access to create orders. Explicit merchant authorization and encrypted service credentials are required.',
    recommendedNextSteps,
    analyzedAt: new Date().toISOString(),
  };
}

function flattenObjectKeys(obj: Record<string, unknown>, prefix = ''): { path: string; value: unknown }[] {
  const out: { path: string; value: unknown }[] = [];
  for (const [key, val] of Object.entries(obj)) {
    const p = prefix ? `${prefix}.${key}` : key;
    if (val && typeof val === 'object' && !Array.isArray(val)) {
      out.push(...flattenObjectKeys(val as Record<string, unknown>, p));
    } else {
      out.push({ path: p, value: val });
    }
  }
  return out;
}

const CANONICAL_RULES: {
  entityTypes: ('MENU_ITEM' | 'RESTAURANT' | 'BRANCH' | 'ORDER')[];
  targetField: string;
  patterns: RegExp[];
  transform?: FieldMappingRule['transform'];
  reason: string;
}[] = [
  { entityTypes: ['MENU_ITEM', 'RESTAURANT', 'BRANCH', 'ORDER'], targetField: 'externalId', patterns: [/^(id|item_?id|product_?id|sku|dish_?id|restaurant_?id|branch_?id|order_?id)$/i], reason: 'Matches primary external identifier' },
  { entityTypes: ['MENU_ITEM', 'RESTAURANT', 'BRANCH'], targetField: 'name', patterns: [/(^|\.)(name|title|dish_?name|item_?name|restaurant_?name|branch_?name)$/i], reason: 'Matches display title/name' },
  { entityTypes: ['MENU_ITEM'], targetField: 'description', patterns: [/(^|\.)(desc|description|short_?desc|details)$/i], reason: 'Matches item description' },
  { entityTypes: ['MENU_ITEM'], targetField: 'categoryName', patterns: [/(^|\.)(category|category_?name|section|group_?name)$/i], reason: 'Matches menu category' },
  { entityTypes: ['MENU_ITEM'], targetField: 'imageUrl', patterns: [/(^|\.)(image|img|image_?url|photo|thumbnail|media_?url)$/i], reason: 'Matches dish image URL' },
  { entityTypes: ['MENU_ITEM'], targetField: 'basePriceMinor', patterns: [/(^|\.)(mrp|base_?price|original_?price|list_?price|price)$/i], transform: 'MINOR_UNITS_X100', reason: 'Matches item price (auto-converts rupees to minor paise when float/small number)' },
  { entityTypes: ['MENU_ITEM'], targetField: 'discountedPriceMinor', patterns: [/(^|\.)(sale_?price|offer_?price|discounted_?price|selling_?price|final_?price)$/i], transform: 'MINOR_UNITS_X100', reason: 'Matches active selling/discounted price' },
  { entityTypes: ['MENU_ITEM'], targetField: 'available', patterns: [/(^|\.)(available|is_?available|in_?stock|active|enabled)$/i], transform: 'DIRECT', reason: 'Matches availability flag' },
  { entityTypes: ['MENU_ITEM'], targetField: 'stockCount', patterns: [/(^|\.)(stock|stock_?count|qty|quantity|inventory)$/i], reason: 'Matches live inventory count' },
  { entityTypes: ['MENU_ITEM'], targetField: 'dietLabel', patterns: [/(^|\.)(diet|diet_?label|food_?type|veg_?type|is_?veg)$/i], transform: 'DIET_ENUM', reason: 'Matches dietary classification (VEG/NON_VEG/EGG)' },
  { entityTypes: ['MENU_ITEM'], targetField: 'variants', patterns: [/(^|\.)(variants|sizes|portions|options)$/i], reason: 'Matches dish variants list' },
  { entityTypes: ['MENU_ITEM'], targetField: 'addons', patterns: [/(^|\.)(addons|add_?ons|extras|toppings|modifiers)$/i], reason: 'Matches dish add-ons/modifiers list' },
  { entityTypes: ['RESTAURANT', 'BRANCH'], targetField: 'pinCode', patterns: [/(^|\.)(pin|pincode|pin_?code|postal_?code|zip)$/i], reason: 'Matches postal/PIN code for geo serviceability' },
  { entityTypes: ['RESTAURANT', 'BRANCH'], targetField: 'cityName', patterns: [/(^|\.)(city|city_?name|town)$/i], reason: 'Matches city mapping' },
  { entityTypes: ['RESTAURANT', 'BRANCH'], targetField: 'openingHours', patterns: [/(^|\.)(hours|opening_?hours|timings|schedule)$/i], reason: 'Matches opening & closing schedule' },
  { entityTypes: ['ORDER'], targetField: 'externalStatus', patterns: [/(^|\.)(status|order_?status|state|kitchen_?status)$/i], transform: 'UPPERCASE', reason: 'Matches external order status' },
];

/**
 * AI-Assisted API Field Mapping Generator (Requirement 37).
 */
export function suggestFieldMappings(params: {
  entityType: 'MENU_ITEM' | 'RESTAURANT' | 'BRANCH' | 'ORDER';
  samplePayload: Record<string, unknown>;
}): { sessionId: string; entityType: string; suggestions: AiFieldMappingSuggestion[]; unmappedSourceFields: string[]; generatedAt: string } {
  const flat = flattenObjectKeys(params.samplePayload);
  const suggestions: AiFieldMappingSuggestion[] = [];
  const usedTargets = new Set<string>();
  const mappedPaths = new Set<string>();

  for (const entry of flat) {
    for (const rule of CANONICAL_RULES) {
      if (!rule.entityTypes.includes(params.entityType)) continue;
      if (usedTargets.has(rule.targetField)) continue;
      if (rule.patterns.some((pat) => pat.test(entry.path))) {
        let transform: FieldMappingRule['transform'] = rule.transform ?? 'DIRECT';
        if (transform === 'MINOR_UNITS_X100' && typeof entry.value === 'number' && entry.value >= 10000 && Number.isInteger(entry.value) && /minor|paise|cents/i.test(entry.path)) {
          transform = 'DIRECT';
        }
        suggestions.push({
          sourceField: entry.path,
          targetField: rule.targetField,
          transform,
          confidence: entry.path.includes('.') ? 0.88 : 0.96,
          reason: rule.reason,
        });
        usedTargets.add(rule.targetField);
        mappedPaths.add(entry.path);
        break;
      }
    }
  }

  return {
    sessionId: `ai_map_${crypto.randomBytes(4).toString('hex')}`,
    entityType: params.entityType,
    suggestions,
    unmappedSourceFields: flat.filter((f) => !mappedPaths.has(f.path)).map((f) => f.path),
    generatedAt: new Date().toISOString(),
  };
}

/**
 * AI-Assisted Synchronization & Order Error Diagnosis (Requirement 38).
 */
export function diagnoseIntegrationError(params: {
  errorCode?: string;
  httpStatus?: number;
  message: string;
  endpoint?: string;
  websiteUrl?: string;
}): AiErrorDiagnosisResult {
  const text = `${params.errorCode ?? ''} ${params.message} ${params.endpoint ?? ''}`.toLowerCase();
  const status = params.httpStatus ?? 0;

  let category: AiErrorDiagnosisResult['category'] = 'UNKNOWN';
  let severity: AiErrorDiagnosisResult['severity'] = 'MEDIUM';
  let rootCause = 'Unexpected integration error reported by upstream restaurant website.';
  let safeToAutoRetry = false;
  let recommendedActions: string[] = ['Inspect raw sync logs and verify upstream endpoint availability.'];

  if (status === 401 || status === 403 || text.includes('unauthorized') || text.includes('token') || text.includes('auth')) {
    category = 'AUTHENTICATION';
    severity = 'HIGH';
    rootCause = 'Restaurant API secret, Bearer token, or HMAC signing key is invalid, rotated, or expired.';
    safeToAutoRetry = false;
    recommendedActions = [
      'Rotate or re-enter the merchant API secret in Super Admin → Rasviyo Connect → Re-authorize.',
      'Confirm the restaurant server RASVIYO_CONNECT_SECRET matches the vaulted credential.',
    ];
  } else if (text.includes('signature') || text.includes('replay') || text.includes('timestamp')) {
    category = 'WEBHOOK_SIGNATURE';
    severity = 'HIGH';
    rootCause = 'Webhook HMAC-SHA256 signature mismatch or server clock skew exceeded the 5-minute replay window.';
    safeToAutoRetry = false;
    recommendedActions = [
      'Verify the webhook secret configured on the restaurant website matches the Rasviyo webhook secret.',
      'Ensure NTP clock sync is enabled on the restaurant backend server.',
    ];
  } else if (text.includes('stale_price') || text.includes('price changed') || text.includes('price mismatch')) {
    category = 'STALE_PRICE';
    severity = 'MEDIUM';
    rootCause = 'Menu item price changed on the restaurant website after the last catalog sync.';
    safeToAutoRetry = false;
    recommendedActions = [
      'Rasviyo automatically refreshed the item price in the centralized catalog.',
      'Ask the customer to confirm the updated payable amount and re-submit checkout.',
      'Enable menu.price.updated real-time webhooks on the restaurant website to prevent drift.',
    ];
  } else if (text.includes('unavailable') || text.includes('out of stock') || text.includes('sold out')) {
    category = 'OUT_OF_STOCK';
    severity = 'MEDIUM';
    rootCause = 'One or more ordered items became unavailable or reached zero stock on the restaurant POS.';
    safeToAutoRetry = false;
    recommendedActions = [
      'Rasviyo marked the item unavailable across Web & Mobile immediately.',
      'Enable menu.availability.updated webhooks for sub-second stock sync from POS.',
    ];
  } else if (status === 429 || text.includes('rate limit') || text.includes('too many requests')) {
    category = 'RATE_LIMITED';
    severity = 'MEDIUM';
    rootCause = 'Upstream restaurant website throttled incoming Rasviyo sync or order requests.';
    safeToAutoRetry = true;
    recommendedActions = [
      'Async sync queue will automatically retry with exponential backoff.',
      'Lower sync frequency or switch to webhook-first incremental updates for this connection.',
    ];
  } else if (status === 404 || text.includes('well-known') || text.includes('manifest') || text.includes('route_not_found')) {
    category = 'DISCOVERY_MISSING';
    severity = 'MEDIUM';
    rootCause = 'Standard discovery manifest (/.well-known/rasviyo-connect.json) or configured API path returned 404.';
    safeToAutoRetry = false;
    recommendedActions = [
      'Install @rasviyo/connect-sdk or mount RasviyoConnectController on the restaurant website.',
      'Or use AI-Assisted Onboarding with the restaurant’s authorized OpenAPI specification.',
    ];
  } else if (text.includes('pin') || text.includes('serviceable') || text.includes('location')) {
    category = 'LOCATION_UNMAPPED';
    severity = 'MEDIUM';
    rootCause = 'Customer PIN code or branch geography is not mapped or outside the restaurant delivery radius.';
    safeToAutoRetry = false;
    recommendedActions = [
      'Review branch serviceablePinCodes in Rasviyo Connect → Location Mapping.',
      'Re-run Branch & Geo Sync to register new PIN codes.',
    ];
  } else if (status >= 500 || text.includes('timeout') || text.includes('econnrefused') || text.includes('fetch failed') || text.includes('network')) {
    category = 'UPSTREAM_OUTAGE';
    severity = 'CRITICAL';
    rootCause = 'Restaurant website backend is unreachable, timing out, or returning 5xx server errors.';
    safeToAutoRetry = true;
    recommendedActions = [
      'Automatic retry queue will re-attempt sync using exponential backoff.',
      'Prepaid orders that fail upstream submission are automatically refunded & logged for reconciliation.',
      'Place this connection in Maintenance Mode if the restaurant server is undergoing scheduled downtime.',
    ];
  } else if (status === 400 || status === 422 || text.includes('validation') || text.includes('schema')) {
    category = 'SCHEMA_MISMATCH';
    severity = 'HIGH';
    rootCause = 'Payload structure from the restaurant website does not match expected field mappings.';
    safeToAutoRetry = false;
    recommendedActions = [
      'Paste a fresh sample JSON response into AI Field Mapping to regenerate canonical transforms.',
    ];
  }

  return {
    sessionId: `ai_err_${crypto.randomBytes(4).toString('hex')}`,
    category,
    severity,
    rootCause,
    safeToAutoRetry,
    recommendedActions,
    diagnosedAt: new Date().toISOString(),
  };
}
