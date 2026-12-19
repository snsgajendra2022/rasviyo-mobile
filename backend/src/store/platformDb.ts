import { encryptSecret, maskSecret } from '../domain/secrets.js';
import type {
  City,
  CommissionRule,
  Country,
  District,
  FieldMappingRule,
  GeoDeliveryZone,
  IntegrationAuditLog,
  IntegrationErrorRecord,
  IntegrationHealthCheck,
  IntegrationPermission,
  IntegrationSyncJob,
  IntegrationSyncLog,
  Locality,
  MenuCategory,
  PermissionMatrixEntry,
  PlatformApiConfig,
  PlatformCategoryMapping,
  PlatformCredential,
  PlatformFoodOffer,
  PlatformIntegration,
  PlatformLocationMapping,
  PlatformPriceHistoryEntry,
  PlatformRateLimitState,
  PlatformRestaurantMapping,
  PlatformSettlement,
  PlatformWebhookConfig,
  PostalCode,
  ReferralTransaction,
  RestaurantBranch,
  RestaurantMaster,
  StateRegion,
  UniversalFoodItem,
  UniversalOrder,
} from '../types/platform.js';

export const ALL_INTEGRATION_PERMISSIONS: IntegrationPermission[] = [
  'PLATFORM_INTEGRATION_MANAGE',
  'CREDENTIAL_MANAGE',
  'INTEGRATION_TEST',
  'LOCATION_MANAGE',
  'RESTAURANT_APPROVE',
  'RESTAURANT_MAPPING',
  'MENU_MAPPING',
  'SYNC_MANAGE',
  'ORDER_MANAGE',
  'PAYMENT_MANAGE',
  'COMMISSION_MANAGE',
  'SETTLEMENT_MANAGE',
  'REFUND_MANAGE',
  'REPORTING_VIEW',
  'AUDIT_VIEW',
];

const INDIA_STATES_AND_UTS: { code: string; name: string; ut?: boolean }[] = [
  { code: 'MP', name: 'Madhya Pradesh' },
  { code: 'UP', name: 'Uttar Pradesh' },
  { code: 'DL', name: 'Delhi', ut: true },
  { code: 'MH', name: 'Maharashtra' },
  { code: 'KA', name: 'Karnataka' },
  { code: 'TS', name: 'Telangana' },
  { code: 'TN', name: 'Tamil Nadu' },
  { code: 'WB', name: 'West Bengal' },
  { code: 'RJ', name: 'Rajasthan' },
  { code: 'GJ', name: 'Gujarat' },
  { code: 'HR', name: 'Haryana' },
  { code: 'PB', name: 'Punjab' },
  { code: 'BR', name: 'Bihar' },
  { code: 'CG', name: 'Chhattisgarh' },
  { code: 'JH', name: 'Jharkhand' },
  { code: 'OR', name: 'Odisha' },
  { code: 'AP', name: 'Andhra Pradesh' },
  { code: 'KL', name: 'Kerala' },
  { code: 'GA', name: 'Goa' },
  { code: 'UK', name: 'Uttarakhand' },
  { code: 'HP', name: 'Himachal Pradesh' },
  { code: 'AS', name: 'Assam' },
  { code: 'AR', name: 'Arunachal Pradesh' },
  { code: 'MN', name: 'Manipur' },
  { code: 'ML', name: 'Meghalaya' },
  { code: 'MZ', name: 'Mizoram' },
  { code: 'NL', name: 'Nagaland' },
  { code: 'SK', name: 'Sikkim' },
  { code: 'TR', name: 'Tripura' },
  { code: 'CH', name: 'Chandigarh', ut: true },
  { code: 'JK', name: 'Jammu and Kashmir', ut: true },
  { code: 'LA', name: 'Ladakh', ut: true },
  { code: 'PY', name: 'Puducherry', ut: true },
  { code: 'AN', name: 'Andaman and Nicobar Islands', ut: true },
  { code: 'DN', name: 'Dadra and Nagar Haveli and Daman and Diu', ut: true },
  { code: 'LD', name: 'Lakshadweep', ut: true },
];

const PRIORITY_CITIES: {
  id: string;
  name: string;
  districtName: string;
  stateCode: string;
  tier: City['tier'];
  lat: number;
  lng: number;
  pinCode: string;
  localityName: string;
  riders: number;
  baseFee: number;
}[] = [
  { id: 'city_gwalior', name: 'Gwalior', districtName: 'Gwalior', stateCode: 'MP', tier: 'TIER_2', lat: 26.2183, lng: 78.1828, pinCode: '474011', localityName: 'City Centre', riders: 42, baseFee: 2900 },
  { id: 'city_datia', name: 'Datia', districtName: 'Datia', stateCode: 'MP', tier: 'TIER_3', lat: 25.6702, lng: 78.4608, pinCode: '475661', localityName: 'Datia Town Market', riders: 14, baseFee: 2500 },
  { id: 'city_dabra', name: 'Dabra', districtName: 'Gwalior', stateCode: 'MP', tier: 'TOWN', lat: 25.8979, lng: 78.3347, pinCode: '475110', localityName: 'Dabra Main Bazaar', riders: 9, baseFee: 2500 },
  { id: 'city_shivpuri', name: 'Shivpuri', districtName: 'Shivpuri', stateCode: 'MP', tier: 'TIER_3', lat: 25.4232, lng: 77.6611, pinCode: '473551', localityName: 'Madhav Chowk', riders: 12, baseFee: 2500 },
  { id: 'city_morena', name: 'Morena', districtName: 'Morena', stateCode: 'MP', tier: 'TIER_3', lat: 26.4947, lng: 77.994, pinCode: '476001', localityName: 'Station Road Morena', riders: 11, baseFee: 2500 },
  { id: 'city_jhansi', name: 'Jhansi', districtName: 'Jhansi', stateCode: 'UP', tier: 'TIER_2', lat: 25.4484, lng: 78.5685, pinCode: '284001', localityName: 'Civil Lines Jhansi', riders: 28, baseFee: 2900 },
  { id: 'city_indore', name: 'Indore', districtName: 'Indore', stateCode: 'MP', tier: 'TIER_1', lat: 22.7196, lng: 75.8577, pinCode: '452010', localityName: 'Vijay Nagar', riders: 115, baseFee: 3000 },
  { id: 'city_ujjain', name: 'Ujjain', districtName: 'Ujjain', stateCode: 'MP', tier: 'TIER_2', lat: 23.1765, lng: 75.7885, pinCode: '456010', localityName: 'Freeganj', riders: 32, baseFee: 2900 },
  { id: 'city_bhopal', name: 'Bhopal', districtName: 'Bhopal', stateCode: 'MP', tier: 'TIER_1', lat: 23.2599, lng: 77.4126, pinCode: '462011', localityName: 'MP Nagar Zone 1', riders: 94, baseFee: 3000 },
  { id: 'city_delhi_ncr', name: 'Delhi NCR', districtName: 'New Delhi', stateCode: 'DL', tier: 'METRO', lat: 28.6139, lng: 77.209, pinCode: '110001', localityName: 'Connaught Place', riders: 340, baseFee: 3500 },
  { id: 'city_mumbai', name: 'Mumbai', districtName: 'Mumbai Suburban', stateCode: 'MH', tier: 'METRO', lat: 19.076, lng: 72.8777, pinCode: '400050', localityName: 'Bandra West', riders: 390, baseFee: 3900 },
  { id: 'city_bengaluru', name: 'Bengaluru', districtName: 'Bengaluru Urban', stateCode: 'KA', tier: 'METRO', lat: 12.9716, lng: 77.5946, pinCode: '560038', localityName: 'Indiranagar', riders: 360, baseFee: 3500 },
  { id: 'city_hyderabad', name: 'Hyderabad', districtName: 'Hyderabad', stateCode: 'TS', tier: 'METRO', lat: 17.385, lng: 78.4867, pinCode: '500081', localityName: 'Madhapur HITEC City', riders: 260, baseFee: 3500 },
  { id: 'city_pune', name: 'Pune', districtName: 'Pune', stateCode: 'MH', tier: 'TIER_1', lat: 18.5204, lng: 73.8567, pinCode: '411001', localityName: 'Koregaon Park', riders: 210, baseFee: 3500 },
  { id: 'city_chennai', name: 'Chennai', districtName: 'Chennai', stateCode: 'TN', tier: 'METRO', lat: 13.0827, lng: 80.2707, pinCode: '600006', localityName: 'Nungambakkam', riders: 195, baseFee: 3500 },
  { id: 'city_kolkata', name: 'Kolkata', districtName: 'Kolkata', stateCode: 'WB', tier: 'METRO', lat: 22.5726, lng: 88.3639, pinCode: '700016', localityName: 'Park Street', riders: 185, baseFee: 3200 },
];

const MASTER_CATEGORIES = [
  'North Indian',
  'South Indian',
  'Chinese',
  'Continental',
  'Fast Food',
  'Pizza',
  'Burgers',
  'Biryani',
  'Thali',
  'Snacks',
  'Street Food',
  'Desserts',
  'Beverages',
  'Bakery',
  'Healthy Food',
  'Vegetarian',
  'Non-Vegetarian',
  'Breakfast',
  'Lunch',
  'Dinner',
];

export class PlatformDatabase {
  // Geography
  countries = new Map<string, Country>();
  states = new Map<string, StateRegion>();
  districts = new Map<string, District>();
  cities = new Map<string, City>();
  localities = new Map<string, Locality>();
  postalCodes = new Map<string, PostalCode>();
  deliveryZones = new Map<string, GeoDeliveryZone>();

  // Platform Integrations
  platforms = new Map<string, PlatformIntegration>();
  credentials = new Map<string, PlatformCredential>();
  apiConfigs = new Map<string, PlatformApiConfig>();
  webhooks = new Map<string, PlatformWebhookConfig>();
  rateLimits = new Map<string, PlatformRateLimitState>();
  locationMappings = new Map<string, PlatformLocationMapping>();
  fieldMappings = new Map<string, FieldMappingRule>();

  // Master Catalog & Mapping
  restaurantMasters = new Map<string, RestaurantMaster>();
  restaurantBranches = new Map<string, RestaurantBranch>();
  restaurantMappings = new Map<string, PlatformRestaurantMapping>();
  menuCategories = new Map<string, MenuCategory>();
  categoryMappings = new Map<string, PlatformCategoryMapping>();
  foodItems = new Map<string, UniversalFoodItem>();
  foodOffers = new Map<string, PlatformFoodOffer>();
  priceHistory: PlatformPriceHistoryEntry[] = [];

  // Sync, Health, Errors
  syncJobs = new Map<string, IntegrationSyncJob>();
  syncLogs: IntegrationSyncLog[] = [];
  errors = new Map<string, IntegrationErrorRecord>();
  healthChecks: IntegrationHealthCheck[] = [];

  // Universal Orders, Referrals, Commissions, Settlements, Security
  universalOrders = new Map<string, UniversalOrder>();
  referralTransactions = new Map<string, ReferralTransaction>();
  commissionRules = new Map<string, CommissionRule>();
  settlements = new Map<string, PlatformSettlement>();
  permissionMatrix = new Map<string, PermissionMatrixEntry>();
  auditLogs: IntegrationAuditLog[] = [];
  idempotency = new Map<string, { requestHash: string; statusCode: number; body: unknown }>();

  constructor() {
    this.seed();
  }

  reset() {
    this.countries.clear();
    this.states.clear();
    this.districts.clear();
    this.cities.clear();
    this.localities.clear();
    this.postalCodes.clear();
    this.deliveryZones.clear();
    this.platforms.clear();
    this.credentials.clear();
    this.apiConfigs.clear();
    this.webhooks.clear();
    this.rateLimits.clear();
    this.locationMappings.clear();
    this.fieldMappings.clear();
    this.restaurantMasters.clear();
    this.restaurantBranches.clear();
    this.restaurantMappings.clear();
    this.menuCategories.clear();
    this.categoryMappings.clear();
    this.foodItems.clear();
    this.foodOffers.clear();
    this.priceHistory = [];
    this.syncJobs.clear();
    this.syncLogs = [];
    this.errors.clear();
    this.healthChecks = [];
    this.universalOrders.clear();
    this.referralTransactions.clear();
    this.commissionRules.clear();
    this.settlements.clear();
    this.permissionMatrix.clear();
    this.auditLogs = [];
    this.idempotency.clear();
    this.seed();
  }

  seed() {
    const now = new Date().toISOString();
    const tenantId = 'tenant_kk_in';

    // 1. Countries (India-first + ready for international expansion)
    const countries: Country[] = [
      {
        id: 'country_in',
        tenantId,
        name: 'India',
        code: 'IN',
        currency: 'INR',
        currencySymbol: '₹',
        callingCode: '+91',
        defaultLanguage: 'en',
        supportedLanguages: ['en', 'hi', 'mr', 'gu', 'ta', 'te', 'kn', 'bn'],
        timezone: 'Asia/Kolkata',
        taxRateBps: 500,
        taxLabel: 'GST 5%',
        active: true,
        enabledPlatformIds: ['plat_direct_kk', 'plat_demo_ext', 'plat_demo_regional', 'plat_demo_chain', 'plat_demo_pos', 'plat_demo_referral'],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'country_ae',
        tenantId,
        name: 'United Arab Emirates',
        code: 'AE',
        currency: 'AED',
        currencySymbol: 'د.إ',
        callingCode: '+971',
        defaultLanguage: 'en',
        supportedLanguages: ['en', 'ar', 'hi'],
        timezone: 'Asia/Dubai',
        taxRateBps: 500,
        taxLabel: 'VAT 5%',
        active: false,
        enabledPlatformIds: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'country_gb',
        tenantId,
        name: 'United Kingdom',
        code: 'GB',
        currency: 'GBP',
        currencySymbol: '£',
        callingCode: '+44',
        defaultLanguage: 'en',
        supportedLanguages: ['en'],
        timezone: 'Europe/London',
        taxRateBps: 2000,
        taxLabel: 'VAT 20%',
        active: false,
        enabledPlatformIds: [],
        createdAt: now,
        updatedAt: now,
      },
    ];
    countries.forEach((c) => this.countries.set(c.id, c));

    // 2. All 36 Indian States & UTs
    const stateIdByCode = new Map<string, string>();
    for (const s of INDIA_STATES_AND_UTS) {
      const id = `state_in_${s.code.toLowerCase()}`;
      stateIdByCode.set(s.code, id);
      this.states.set(id, {
        id,
        tenantId,
        countryId: 'country_in',
        name: s.name,
        code: s.code,
        isUnionTerritory: Boolean(s.ut),
        regionalSettings: { defaultLanguage: ['MP', 'UP', 'DL', 'RJ', 'HR', 'BR', 'CG', 'JH', 'UK', 'HP'].includes(s.code) ? 'hi' : 'en' },
        active: ['MP', 'UP', 'DL', 'MH', 'KA', 'TS', 'TN', 'WB'].includes(s.code),
        createdAt: now,
        updatedAt: now,
      });
    }

    // 3. Districts, Cities, Localities, Postal Codes, Delivery Zones
    const districtIdByKey = new Map<string, string>();
    for (const c of PRIORITY_CITIES) {
      const stateId = stateIdByCode.get(c.stateCode)!;
      const dKey = `${c.stateCode}_${c.districtName.toLowerCase().replace(/\s+/g, '_')}`;
      let districtId = districtIdByKey.get(dKey);
      if (!districtId) {
        districtId = `dist_${dKey}`;
        districtIdByKey.set(dKey, districtId);
        this.districts.set(districtId, {
          id: districtId,
          tenantId,
          countryId: 'country_in',
          stateId,
          name: c.districtName,
          active: true,
          createdAt: now,
          updatedAt: now,
        });
      }

      this.cities.set(c.id, {
        id: c.id,
        tenantId,
        countryId: 'country_in',
        stateId,
        districtId,
        name: c.name,
        tier: c.tier,
        lat: c.lat,
        lng: c.lng,
        activeDeliveryPartners: c.riders,
        pricingRule: { baseDeliveryFeeMinor: c.baseFee, minOrderMinor: 14900 },
        commissionOverrideBps: c.id === 'city_gwalior' ? 1100 : null,
        cityOffers: c.id === 'city_gwalior' ? ['KKWELCOME', 'GWALIOR20'] : ['KKWELCOME'],
        active: true,
        createdAt: now,
        updatedAt: now,
      });

      const zoneId = `geozone_${c.id.replace('city_', '')}_core`;
      const locId = `loc_${c.id.replace('city_', '')}_1`;
      this.deliveryZones.set(zoneId, {
        id: zoneId,
        tenantId,
        cityId: c.id,
        name: `${c.name} Central Delivery Zone`,
        centerLat: c.lat,
        centerLng: c.lng,
        radiusKm: 8,
        baseDeliveryFeeMinor: c.baseFee,
        codEnabled: true,
        maxCodMinor: 150000,
        active: true,
      });

      this.localities.set(locId, {
        id: locId,
        tenantId,
        cityId: c.id,
        name: c.localityName,
        lat: c.lat,
        lng: c.lng,
        pinCode: c.pinCode,
        serviceableRadiusKm: 6,
        deliveryZoneId: zoneId,
        deliveryAvailable: true,
        active: true,
        createdAt: now,
        updatedAt: now,
      });

      this.postalCodes.set(`pin_${c.pinCode}`, {
        id: `pin_${c.pinCode}`,
        tenantId,
        code: c.pinCode,
        cityId: c.id,
        localityId: locId,
        deliveryZoneId: zoneId,
        active: true,
      });
    }

    // Extra localities in Gwalior & Indore for realistic PIN coverage
    const extraLocalities: { id: string; cityId: string; name: string; pin: string; lat: number; lng: number; zoneId: string }[] = [
      { id: 'loc_gwalior_morar', cityId: 'city_gwalior', name: 'Morar Cantt', pin: '474006', lat: 26.228, lng: 78.215, zoneId: 'geozone_gwalior_core' },
      { id: 'loc_gwalior_lashkar', cityId: 'city_gwalior', name: 'Phoolbagh Lashkar', pin: '474002', lat: 26.2155, lng: 78.169, zoneId: 'geozone_gwalior_core' },
      { id: 'loc_indore_palasia', cityId: 'city_indore', name: 'New Palasia 56 Dukan', pin: '452001', lat: 22.7244, lng: 75.8839, zoneId: 'geozone_indore_core' },
    ];
    for (const el of extraLocalities) {
      this.localities.set(el.id, {
        id: el.id,
        tenantId,
        cityId: el.cityId,
        name: el.name,
        lat: el.lat,
        lng: el.lng,
        pinCode: el.pin,
        serviceableRadiusKm: 5,
        deliveryZoneId: el.zoneId,
        deliveryAvailable: true,
        active: true,
        createdAt: now,
        updatedAt: now,
      });
      this.postalCodes.set(`pin_${el.pin}`, {
        id: `pin_${el.pin}`,
        tenantId,
        code: el.pin,
        cityId: el.cityId,
        localityId: el.id,
        deliveryZoneId: el.zoneId,
        active: true,
      });
    }

    // 4. Seed 6 Platform Integrations (1 First-Party Live + 5 Clearly Marked Demo Sandbox Adapters)
    const platforms: PlatformIntegration[] = [
      {
        id: 'plat_direct_kk',
        tenantId,
        code: 'KK_DIRECT',
        name: 'Khana Khajana Direct Network',
        logo: 'KK',
        description: 'Native direct restaurant onboarding, Khana Khajana POS, QR ordering & first-party rider fleet.',
        websiteUrl: 'https://khanakhajana.in',
        supportEmail: 'partners@khanakhajana.in',
        supportPhone: '+91-1800-555-0100',
        category: 'DIRECT_KHANA_KHAJANA',
        organization: 'Khana Khajana Commerce Pvt Ltd',
        ownerName: 'Platform Operations Team',
        adapterKey: 'direct_khana_khajana',
        isSandbox: false,
        authorizationStatus: 'AUTHORIZED',
        status: 'CONNECTED',
        enabled: true,
        maintenanceMode: false,
        orderingModels: ['DIRECT'],
        capabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'LOCATION_SYNC',
          'ORDER_PLACEMENT',
          'ORDER_CANCELLATION',
          'PAYMENT_VERIFICATION',
          'REFUND_PROCESSING',
          'DELIVERY_TRACKING',
          'CUSTOMER_SUPPORT',
          'SETTLEMENT_RECONCILIATION',
        ],
        syncScheduleMinutes: 5,
        lastSyncAt: now,
        totalApiRequests: 1420,
        successfulApiRequests: 1418,
        failedApiRequests: 2,
        avgLatencyMs: 22,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'plat_demo_ext',
        tenantId,
        code: 'DEMO_EXT_ORDER',
        name: 'Chambal Eats Network (Demo Sandbox)',
        logo: 'CE',
        description: 'Simulated external restaurant ordering platform serving Gwalior, Datia, Dabra, Shivpuri, Morena, and Jhansi.',
        websiteUrl: 'https://sandbox-chambal.example.com',
        supportEmail: 'api-sandbox@chambal.example.com',
        supportPhone: '+91-751-400-0101',
        category: 'INDEPENDENT_DELIVERY_APP',
        organization: 'Chambal Eats Sandbox Corp (Demo)',
        ownerName: 'Integration Engineering',
        adapterKey: 'demo_external_ordering',
        isSandbox: true,
        authorizationStatus: 'SANDBOX_DEMO',
        status: 'CONNECTED',
        enabled: true,
        maintenanceMode: false,
        orderingModels: ['INTEGRATED_EXTERNAL'],
        capabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'LOCATION_SYNC',
          'ORDER_PLACEMENT',
          'ORDER_CANCELLATION',
          'PAYMENT_VERIFICATION',
          'REFUND_PROCESSING',
          'DELIVERY_TRACKING',
          'SETTLEMENT_RECONCILIATION',
        ],
        syncScheduleMinutes: 15,
        lastSyncAt: now,
        totalApiRequests: 612,
        successfulApiRequests: 604,
        failedApiRequests: 8,
        avgLatencyMs: 84,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'plat_demo_regional',
        tenantId,
        code: 'DEMO_MALWA_MKT',
        name: 'Malwa Regional Food Hub (Demo Sandbox)',
        logo: 'MR',
        description: 'Simulated regional food marketplace operating across Indore, Bhopal, Ujjain, and Gwalior.',
        websiteUrl: 'https://sandbox-malwa.example.com',
        supportEmail: 'tech@malwahub.example.com',
        supportPhone: '+91-731-400-0202',
        category: 'AGGREGATOR_MARKETPLACE',
        organization: 'Malwa Food Commerce (Demo)',
        ownerName: 'Regional Partnerships',
        adapterKey: 'demo_regional_marketplace',
        isSandbox: true,
        authorizationStatus: 'SANDBOX_DEMO',
        status: 'CONNECTED',
        enabled: true,
        maintenanceMode: false,
        orderingModels: ['INTEGRATED_EXTERNAL'],
        capabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'LOCATION_SYNC',
          'ORDER_PLACEMENT',
          'ORDER_CANCELLATION',
          'PAYMENT_VERIFICATION',
          'DELIVERY_TRACKING',
        ],
        syncScheduleMinutes: 20,
        lastSyncAt: now,
        totalApiRequests: 488,
        successfulApiRequests: 479,
        failedApiRequests: 9,
        avgLatencyMs: 96,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'plat_demo_chain',
        tenantId,
        code: 'DEMO_CHAIN_API',
        name: 'Dakshin Express Chain API (Demo Sandbox)',
        logo: 'DE',
        description: 'Simulated multi-city restaurant chain ordering API across Delhi NCR, Mumbai, Bengaluru, Hyderabad, Pune, Chennai, Kolkata.',
        websiteUrl: 'https://api.dakshinexpress.example.com',
        supportEmail: 'integrations@dakshinexpress.example.com',
        supportPhone: '+91-80-400-0303',
        category: 'RESTAURANT_CHAIN',
        organization: 'Dakshin Hospitality Brands (Demo)',
        ownerName: 'Enterprise Accounts',
        adapterKey: 'demo_restaurant_chain',
        isSandbox: true,
        authorizationStatus: 'SANDBOX_DEMO',
        status: 'CONNECTED',
        enabled: true,
        maintenanceMode: false,
        orderingModels: ['RESTAURANT_WEBSITE'],
        capabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'ORDER_PLACEMENT',
          'ORDER_CANCELLATION',
          'SETTLEMENT_RECONCILIATION',
        ],
        syncScheduleMinutes: 30,
        lastSyncAt: now,
        totalApiRequests: 325,
        successfulApiRequests: 322,
        failedApiRequests: 3,
        avgLatencyMs: 74,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'plat_demo_pos',
        tenantId,
        code: 'DEMO_POS_BRIDGE',
        name: 'SmartKOT Restaurant POS Bridge (Demo Sandbox)',
        logo: 'PK',
        description: 'Simulated restaurant POS / KOT connector for real-time menu, stock, and kitchen order injection.',
        websiteUrl: 'https://pos-bridge.example.com',
        supportEmail: 'pos@smartkot.example.com',
        supportPhone: '+91-751-400-0404',
        category: 'POS_SYSTEM',
        organization: 'SmartKOT POS Labs (Demo)',
        ownerName: 'POS Integration Team',
        adapterKey: 'demo_restaurant_pos',
        isSandbox: true,
        authorizationStatus: 'SANDBOX_DEMO',
        status: 'CONNECTED',
        enabled: true,
        maintenanceMode: false,
        orderingModels: ['RESTAURANT_WEBSITE'],
        capabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'ORDER_PLACEMENT',
          'ORDER_CANCELLATION',
          'SETTLEMENT_RECONCILIATION',
        ],
        syncScheduleMinutes: 10,
        lastSyncAt: now,
        totalApiRequests: 510,
        successfulApiRequests: 505,
        failedApiRequests: 5,
        avgLatencyMs: 61,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'plat_demo_referral',
        tenantId,
        code: 'DEMO_REFERRAL_FEED',
        name: 'BharatDine Referral Discovery Feed (Demo Sandbox)',
        logo: 'BD',
        description: 'Simulated referral-only partner feed where direct ordering APIs are not available and checkout redirects externally.',
        websiteUrl: 'https://bharatdine.example.com',
        supportEmail: 'affiliates@bharatdine.example.com',
        supportPhone: '+91-11-400-0505',
        category: 'AGGREGATOR_MARKETPLACE',
        organization: 'BharatDine Media Pvt Ltd (Demo)',
        ownerName: 'Affiliate Partnerships',
        adapterKey: 'demo_referral_platform',
        isSandbox: true,
        authorizationStatus: 'SANDBOX_DEMO',
        status: 'CONNECTED',
        enabled: true,
        maintenanceMode: false,
        orderingModels: ['REFERRAL_EXTERNAL'],
        capabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'LOCATION_SYNC',
          'EXTERNAL_CHECKOUT',
          'REFERRAL_REDIRECTION',
        ],
        syncScheduleMinutes: 60,
        lastSyncAt: now,
        totalApiRequests: 194,
        successfulApiRequests: 190,
        failedApiRequests: 4,
        avgLatencyMs: 112,
        createdAt: now,
        updatedAt: now,
      },
    ];

    for (const p of platforms) {
      this.platforms.set(p.id, p);

      const sampleApiKey = `kk_sandbox_key_${p.code.toLowerCase()}_9f42`;
      const sampleSecret = `kk_sandbox_sec_${p.code.toLowerCase()}_7a1c`;
      const webhookSecret = `whsec_${p.code.toLowerCase()}_e8b2`;

      this.credentials.set(`cred_${p.id}`, {
        id: `cred_${p.id}`,
        platformId: p.id,
        keyRef: `vault://platforms/${p.code.toLowerCase()}/primary`,
        label: 'Primary API Credential',
        authMethod: p.id === 'plat_direct_kk' ? 'BEARER_TOKEN' : 'OAUTH2_CLIENT_CREDENTIALS',
        clientId: `cli_${p.code.toLowerCase()}`,
        encryptedApiKey: encryptSecret(sampleApiKey),
        encryptedClientSecret: encryptSecret(sampleSecret),
        encryptedAccessToken: encryptSecret(`acc_${p.code.toLowerCase()}_live`),
        maskedPreview: maskSecret(sampleApiKey),
        tokenExpiresAt: new Date(Date.now() + 30 * 24 * 3600_000).toISOString(),
        oauthTokenUrl: `${p.websiteUrl}/oauth/token`,
        oauthScope: 'catalog:read orders:write tracking:read',
        rotatedAt: now,
        status: 'ACTIVE',
      });

      this.apiConfigs.set(p.id, {
        platformId: p.id,
        baseUrl: `${p.websiteUrl}/api/v1`,
        apiVersion: 'v1',
        authMethod: p.id === 'plat_direct_kk' ? 'BEARER_TOKEN' : 'OAUTH2_CLIENT_CREDENTIALS',
        timeoutMs: 8000,
        rateLimitPerMinute: p.id === 'plat_direct_kk' ? 600 : 120,
        retryMaxAttempts: 3,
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

      this.webhooks.set(`wh_${p.id}`, {
        id: `wh_${p.id}`,
        platformId: p.id,
        webhookUrl: `https://api.khanakhajana.in/api/v1/webhooks/platforms/${p.id}`,
        encryptedSigningSecret: encryptSecret(webhookSecret),
        maskedSecret: maskSecret(webhookSecret),
        verifySignature: true,
        subscribedEvents: ['menu.updated', 'availability.changed', 'order.status_updated', 'delivery.updated', 'settlement.ready'],
        lastReceivedAt: now,
        lastVerifiedOk: true,
        active: true,
      });

      this.rateLimits.set(p.id, {
        platformId: p.id,
        limitPerMinute: p.id === 'plat_direct_kk' ? 600 : 120,
        usedThisMinute: 12,
        windowStartedAt: now,
        throttledCount: 0,
        circuitBreakerState: 'CLOSED',
        consecutiveFailures: 0,
      });

      this.healthChecks.push({
        id: `hc_${p.id}_1`,
        platformId: p.id,
        status: p.status,
        latencyMs: p.avgLatencyMs,
        httpStatus: 200,
        authValid: true,
        message: p.isSandbox ? 'Sandbox adapter healthy' : 'First-party platform healthy',
        checkedAt: now,
      });

      // Default Field Mapping Rules
      const defaultRules: Omit<FieldMappingRule, 'id'>[] = [
        { platformId: p.id, entityType: 'RESTAURANT', sourceField: 'outlet_name', targetField: 'name', transform: 'DIRECT', required: true },
        { platformId: p.id, entityType: 'MENU_ITEM', sourceField: 'item_price_inr', targetField: 'basePriceMinor', transform: 'MINOR_UNITS_X100', required: true },
        { platformId: p.id, entityType: 'MENU_ITEM', sourceField: 'veg_flag', targetField: 'dietLabel', transform: 'DIET_ENUM', required: true },
        { platformId: p.id, entityType: 'ORDER', sourceField: 'external_state', targetField: 'status', transform: 'STATUS_ENUM', required: true },
      ];
      defaultRules.forEach((r, idx) => {
        const id = `fm_${p.id}_${idx + 1}`;
        this.fieldMappings.set(id, { id, ...r });
      });
    }

    // 5. Platform-wise Geographical Coverage Mappings (Section 8)
    const coverageDefs: {
      platformId: string;
      cityIds: string[];
      pins: string[];
      externalCheckout: boolean;
      pickup: boolean;
    }[] = [
      {
        platformId: 'plat_direct_kk',
        cityIds: ['city_gwalior', 'city_datia', 'city_dabra', 'city_indore', 'city_bhopal', 'city_delhi_ncr', 'city_mumbai', 'city_bengaluru'],
        pins: ['474011', '474006', '474002', '475661', '475110', '452010', '452001', '462011', '110001', '400050', '560038'],
        externalCheckout: false,
        pickup: true,
      },
      {
        platformId: 'plat_demo_ext',
        cityIds: ['city_gwalior', 'city_datia', 'city_dabra', 'city_shivpuri', 'city_morena', 'city_jhansi'],
        pins: ['474011', '474006', '474002', '475661', '475110', '473551', '476001', '284001'],
        externalCheckout: false,
        pickup: true,
      },
      {
        platformId: 'plat_demo_regional',
        cityIds: ['city_indore', 'city_bhopal', 'city_ujjain', 'city_gwalior'],
        pins: ['452010', '452001', '462011', '456010', '474011'],
        externalCheckout: false,
        pickup: false,
      },
      {
        platformId: 'plat_demo_chain',
        cityIds: ['city_delhi_ncr', 'city_mumbai', 'city_bengaluru', 'city_hyderabad', 'city_pune', 'city_chennai', 'city_kolkata', 'city_indore'],
        pins: ['110001', '400050', '560038', '500081', '411001', '600006', '700016', '452010'],
        externalCheckout: false,
        pickup: true,
      },
      {
        platformId: 'plat_demo_pos',
        cityIds: ['city_gwalior', 'city_datia', 'city_indore', 'city_bhopal'],
        pins: ['474011', '474002', '475661', '452010', '462011'],
        externalCheckout: false,
        pickup: true,
      },
      {
        platformId: 'plat_demo_referral',
        cityIds: PRIORITY_CITIES.map((c) => c.id),
        pins: [...PRIORITY_CITIES.map((c) => c.pinCode), '474006', '474002', '452001'],
        externalCheckout: true,
        pickup: false,
      },
    ];

    for (const cov of coverageDefs) {
      const stateIds = new Set<string>();
      const districtIds = new Set<string>();
      const localityIds = new Set<string>();
      const zoneIds = new Set<string>();
      const extMap: Record<string, string> = {};
      for (const cid of cov.cityIds) {
        const city = this.cities.get(cid);
        if (!city) continue;
        stateIds.add(city.stateId);
        districtIds.add(city.districtId);
        extMap[cid] = `${cov.platformId}_${city.name.toLowerCase().replace(/\s+/g, '_')}`;
      }
      for (const loc of this.localities.values()) {
        if (cov.pins.includes(loc.pinCode)) {
          localityIds.add(loc.id);
          zoneIds.add(loc.deliveryZoneId);
        }
      }
      this.locationMappings.set(`locmap_${cov.platformId}`, {
        id: `locmap_${cov.platformId}`,
        platformId: cov.platformId,
        countryIds: ['country_in'],
        stateIds: Array.from(stateIds),
        districtIds: Array.from(districtIds),
        cityIds: cov.cityIds,
        localityIds: Array.from(localityIds),
        pinCodes: cov.pins,
        deliveryZoneIds: Array.from(zoneIds),
        externalLocationMap: extMap,
        deliveryRadiusKm: 8,
        deliveryAvailable: true,
        pickupAvailable: cov.pickup,
        externalCheckoutAvailable: cov.externalCheckout,
        updatedAt: now,
      });
    }

    // 6. Master Food Categories (20 categories from Section 12)
    MASTER_CATEGORIES.forEach((name, idx) => {
      const slug = name.toLowerCase().replace(/[^a-z0-9]+/g, '-');
      const id = `cat_${slug}`;
      this.menuCategories.set(id, {
        id,
        name,
        slug,
        isSystemMaster: true,
        displayOrder: idx + 1,
        active: true,
      });
    });

    const catMaps: PlatformCategoryMapping[] = [
      { id: 'cm_1', platformId: 'plat_direct_kk', externalCategoryName: 'Signature Thalis', sourceClassification: 'Thali / Indian Meals', masterCategoryId: 'cat_thali', suggestedMasterCategoryId: 'cat_thali', confidence: 98, status: 'APPROVED', updatedAt: now },
      { id: 'cm_2', platformId: 'plat_demo_ext', externalCategoryName: 'Indian Combos & Thalis', sourceClassification: 'Combos', masterCategoryId: 'cat_thali', suggestedMasterCategoryId: 'cat_thali', confidence: 92, status: 'APPROVED', updatedAt: now },
      { id: 'cm_3', platformId: 'plat_demo_regional', externalCategoryName: 'Morning Nashta', sourceClassification: 'Regional Breakfast', masterCategoryId: null, suggestedMasterCategoryId: 'cat_breakfast', confidence: 84, status: 'SUGGESTED', updatedAt: now },
      { id: 'cm_4', platformId: 'plat_demo_chain', externalCategoryName: 'Dosa & Idli Specials', sourceClassification: 'South Indian Tiffin', masterCategoryId: 'cat_south-indian', suggestedMasterCategoryId: 'cat_south-indian', confidence: 96, status: 'APPROVED', updatedAt: now },
      { id: 'cm_5', platformId: 'plat_demo_pos', externalCategoryName: 'Chef Experimental Fusion', sourceClassification: 'Specials', masterCategoryId: null, suggestedMasterCategoryId: null, confidence: 20, status: 'UNMAPPED', updatedAt: now },
    ];
    catMaps.forEach((m) => this.categoryMappings.set(m.id, m));

    // 7. Universal Restaurant Master & Branches (Multi-City + Multi-Platform)
    const masters: RestaurantMaster[] = [
      {
        id: 'rm_gwalior_zaika',
        tenantId,
        brandId: 'brand_gwalior_zaika',
        name: 'Gwalior Zaika Kitchen',
        logo: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=240',
        coverImage: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=900',
        description: 'Signature North Indian curries, royal thalis, and Hyderabadi dum biryani across Gwalior.',
        cuisines: ['North Indian', 'Biryani', 'Thali'],
        verifiedBusinessId: 'FSSAI-21423110004821',
        verificationStatus: 'VERIFIED',
        pureVeg: false,
        rating: 4.5,
        ratingCount: 418,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rm_peetambara_datia',
        tenantId,
        brandId: 'brand_peetambara',
        name: 'Peetambara Bhojnalaya',
        logo: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=240',
        coverImage: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=900',
        description: 'Pure vegetarian Bundelkhand thalis and freshly made homestyle meals in Datia.',
        cuisines: ['Thali', 'North Indian', 'Vegetarian'],
        verifiedBusinessId: 'FSSAI-21423110009123',
        verificationStatus: 'VERIFIED',
        pureVeg: true,
        rating: 4.6,
        ratingCount: 230,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rm_chappan_indore',
        tenantId,
        brandId: 'brand_chappan_bhog',
        name: 'Chappan Bhog Kitchen',
        logo: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=240',
        coverImage: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=900',
        description: 'Iconic Indori poha, chaat, snacks, and vegetarian delicacies from 56 Dukan.',
        cuisines: ['Street Food', 'Snacks', 'Breakfast', 'Vegetarian'],
        verifiedBusinessId: 'FSSAI-21423990007711',
        verificationStatus: 'VERIFIED',
        pureVeg: true,
        rating: 4.7,
        ratingCount: 890,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rm_dakshin_chain',
        tenantId,
        brandId: 'brand_dakshin_express',
        name: 'Dakshin Express Chain',
        logo: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=240',
        coverImage: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=900',
        description: 'Authentic ghee podi dosas, idlis, and filter coffee across major Indian metros.',
        cuisines: ['South Indian', 'Breakfast', 'Beverages'],
        verifiedBusinessId: 'FSSAI-10023011008811',
        verificationStatus: 'VERIFIED',
        pureVeg: true,
        rating: 4.6,
        ratingCount: 1240,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'rm_bhopal_lakeview',
        tenantId,
        brandId: 'brand_bhopal_lakeview',
        name: 'Bhopal Lakeview Kebab & Biryani',
        logo: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=240',
        coverImage: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=900',
        description: 'Bhopali nawabi biryanis, seekh kebabs, and slow-cooked mughlai platters.',
        cuisines: ['Biryani', 'North Indian', 'Dinner'],
        verifiedBusinessId: 'FSSAI-21423880004412',
        verificationStatus: 'VERIFIED',
        pureVeg: false,
        rating: 4.5,
        ratingCount: 540,
        createdAt: now,
        updatedAt: now,
      },
    ];
    masters.forEach((m) => this.restaurantMasters.set(m.id, m));

    const branches: RestaurantBranch[] = [
      {
        id: 'br_gwl_zaika_cc',
        tenantId,
        restaurantMasterId: 'rm_gwalior_zaika',
        legacyOutletId: 'r1',
        branchName: 'City Centre Flagship',
        countryId: 'country_in',
        stateId: 'state_in_mp',
        districtId: 'dist_MP_gwalior',
        cityId: 'city_gwalior',
        localityId: 'loc_gwalior_1',
        pinCode: '474011',
        deliveryZoneId: 'geozone_gwalior_core',
        address: 'Shop 12, City Centre Main Road, Gwalior',
        lat: 26.2124,
        lng: 78.1772,
        hoursLabel: '11:00 AM – 11:00 PM',
        isOpen: true,
        sponsored: false,
        menuVersion: 3,
        lastSyncedAt: now,
      },
      {
        id: 'br_dat_peetambara',
        tenantId,
        restaurantMasterId: 'rm_peetambara_datia',
        branchName: 'Datia Town Market',
        countryId: 'country_in',
        stateId: 'state_in_mp',
        districtId: 'dist_MP_datia',
        cityId: 'city_datia',
        localityId: 'loc_datia_1',
        pinCode: '475661',
        deliveryZoneId: 'geozone_datia_core',
        address: 'Near Peetambara Peeth Road, Datia',
        lat: 25.6702,
        lng: 78.4608,
        hoursLabel: '09:00 AM – 10:30 PM',
        isOpen: true,
        sponsored: false,
        menuVersion: 2,
        lastSyncedAt: now,
      },
      {
        id: 'br_ind_chappan',
        tenantId,
        restaurantMasterId: 'rm_chappan_indore',
        branchName: '56 Dukan, New Palasia',
        countryId: 'country_in',
        stateId: 'state_in_mp',
        districtId: 'dist_MP_indore',
        cityId: 'city_indore',
        localityId: 'loc_indore_palasia',
        pinCode: '452001',
        deliveryZoneId: 'geozone_indore_core',
        address: 'Shop 9, 56 Dukan Street, New Palasia, Indore',
        lat: 22.7244,
        lng: 75.8839,
        hoursLabel: '08:00 AM – 11:00 PM',
        isOpen: true,
        sponsored: true,
        menuVersion: 4,
        lastSyncedAt: now,
      },
      {
        id: 'br_del_dakshin_cp',
        tenantId,
        restaurantMasterId: 'rm_dakshin_chain',
        branchName: 'Connaught Place, Delhi NCR',
        countryId: 'country_in',
        stateId: 'state_in_dl',
        districtId: 'dist_DL_new_delhi',
        cityId: 'city_delhi_ncr',
        localityId: 'loc_delhi_ncr_1',
        pinCode: '110001',
        deliveryZoneId: 'geozone_delhi_ncr_core',
        address: 'Block M-18, Connaught Place, New Delhi',
        lat: 28.6315,
        lng: 77.2167,
        hoursLabel: '07:30 AM – 11:00 PM',
        isOpen: true,
        sponsored: false,
        menuVersion: 2,
        lastSyncedAt: now,
      },
      {
        id: 'br_blr_dakshin_ind',
        tenantId,
        restaurantMasterId: 'rm_dakshin_chain',
        branchName: 'Indiranagar, Bengaluru',
        countryId: 'country_in',
        stateId: 'state_in_ka',
        districtId: 'dist_KA_bengaluru_urban',
        cityId: 'city_bengaluru',
        localityId: 'loc_bengaluru_1',
        pinCode: '560038',
        deliveryZoneId: 'geozone_bengaluru_core',
        address: '100 Feet Road, Indiranagar, Bengaluru',
        lat: 12.9784,
        lng: 77.6408,
        hoursLabel: '07:00 AM – 11:00 PM',
        isOpen: true,
        sponsored: false,
        menuVersion: 2,
        lastSyncedAt: now,
      },
      {
        id: 'br_bho_lakeview',
        tenantId,
        restaurantMasterId: 'rm_bhopal_lakeview',
        branchName: 'MP Nagar Zone 1, Bhopal',
        countryId: 'country_in',
        stateId: 'state_in_mp',
        districtId: 'dist_MP_bhopal',
        cityId: 'city_bhopal',
        localityId: 'loc_bhopal_1',
        pinCode: '462011',
        deliveryZoneId: 'geozone_bhopal_core',
        address: 'Plot 22, MP Nagar Zone 1, Bhopal',
        lat: 23.2332,
        lng: 77.4343,
        hoursLabel: '11:30 AM – 11:30 PM',
        isOpen: true,
        sponsored: false,
        menuVersion: 1,
        lastSyncedAt: now,
      },
    ];
    branches.forEach((b) => this.restaurantBranches.set(b.id, b));

    // Platform Restaurant Mappings (Gwalior Zaika exists on Direct, External Demo, POS Demo, Referral Demo + 1 Pending Duplicate Review)
    const restMappings: PlatformRestaurantMapping[] = [
      { id: 'prm_1', platformId: 'plat_direct_kk', restaurantMasterId: 'rm_gwalior_zaika', branchId: 'br_gwl_zaika_cc', externalRestaurantId: 'kk_r1', externalBranchId: 'kk_r1_gwl', matchConfidence: 100, matchSignals: ['EXACT_FSSAI', 'EXACT_GPS', 'FIRST_PARTY_ID'], status: 'APPROVED', lastSyncedAt: now },
      { id: 'prm_2', platformId: 'plat_demo_ext', restaurantMasterId: 'rm_gwalior_zaika', branchId: 'br_gwl_zaika_cc', externalRestaurantId: 'ext_ord_gwl_1', externalBranchId: 'ext_ord_gwl_1_b1', matchConfidence: 97, matchSignals: ['EXACT_FSSAI', 'GPS_WITHIN_30M', 'NAME_EXACT'], status: 'APPROVED', lastSyncedAt: now },
      { id: 'prm_3', platformId: 'plat_demo_pos', restaurantMasterId: 'rm_gwalior_zaika', branchId: 'br_gwl_zaika_cc', externalRestaurantId: 'pos_gwl_1', externalBranchId: 'pos_gwl_1_b1', matchConfidence: 99, matchSignals: ['EXACT_FSSAI', 'EXACT_ADDRESS'], status: 'APPROVED', lastSyncedAt: now },
      { id: 'prm_4', platformId: 'plat_demo_referral', restaurantMasterId: 'rm_gwalior_zaika', branchId: 'br_gwl_zaika_cc', externalRestaurantId: 'ref_gwl_1', externalBranchId: 'ref_gwl_1_b1', matchConfidence: 95, matchSignals: ['EXACT_FSSAI', 'GPS_MATCH'], status: 'APPROVED', lastSyncedAt: now },
      { id: 'prm_5', platformId: 'plat_demo_ext', restaurantMasterId: 'rm_gwalior_zaika', branchId: 'br_gwl_zaika_cc', externalRestaurantId: 'ext_ord_sim_dup', externalBranchId: 'ext_ord_sim_dup_b1', matchConfidence: 54, matchSignals: ['NAME_SIMILAR_ONLY', 'NO_FSSAI_MATCH', 'GPS_4KM_APART'], status: 'PENDING_MANUAL_REVIEW', lastSyncedAt: now },
      { id: 'prm_6', platformId: 'plat_demo_ext', restaurantMasterId: 'rm_peetambara_datia', branchId: 'br_dat_peetambara', externalRestaurantId: 'ext_ord_dat_1', externalBranchId: 'ext_ord_dat_1_b1', matchConfidence: 100, matchSignals: ['EXACT_FSSAI', 'GPS_MATCH'], status: 'APPROVED', lastSyncedAt: now },
      { id: 'prm_7', platformId: 'plat_demo_regional', restaurantMasterId: 'rm_chappan_indore', branchId: 'br_ind_chappan', externalRestaurantId: 'reg_ind_1', externalBranchId: 'reg_ind_1_b1', matchConfidence: 100, matchSignals: ['EXACT_FSSAI', 'GPS_MATCH'], status: 'APPROVED', lastSyncedAt: now },
      { id: 'prm_8', platformId: 'plat_demo_chain', restaurantMasterId: 'rm_dakshin_chain', branchId: 'br_del_dakshin_cp', externalRestaurantId: 'chain_del_1', externalBranchId: 'chain_del_cp', matchConfidence: 100, matchSignals: ['EXACT_FSSAI', 'CHAIN_ID'], status: 'APPROVED', lastSyncedAt: now },
      { id: 'prm_9', platformId: 'plat_demo_chain', restaurantMasterId: 'rm_dakshin_chain', branchId: 'br_blr_dakshin_ind', externalRestaurantId: 'chain_blr_1', externalBranchId: 'chain_blr_ind', matchConfidence: 100, matchSignals: ['EXACT_FSSAI', 'CHAIN_ID'], status: 'APPROVED', lastSyncedAt: now },
      { id: 'prm_10', platformId: 'plat_demo_regional', restaurantMasterId: 'rm_bhopal_lakeview', branchId: 'br_bho_lakeview', externalRestaurantId: 'reg_bho_1', externalBranchId: 'reg_bho_1_b1', matchConfidence: 100, matchSignals: ['EXACT_FSSAI', 'GPS_MATCH'], status: 'APPROVED', lastSyncedAt: now },
    ];
    restMappings.forEach((m) => this.restaurantMappings.set(m.id, m));

    // 8. Universal Food Items + Multi-Platform Offers (for live Price Comparison)
    const foodItems: UniversalFoodItem[] = [
      {
        id: 'ufi_paneer_thali',
        tenantId,
        restaurantMasterId: 'rm_gwalior_zaika',
        branchId: 'br_gwl_zaika_cc',
        name: 'Royal Paneer Butter Masala Thali',
        description: 'Paneer butter masala, dal makhani, jeera rice, 2 butter naan, and gulab jamun.',
        image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600',
        cuisine: 'North Indian',
        masterCategoryId: 'cat_thali',
        subcategory: 'Royal Combos',
        dietLabel: 'VEG',
        allergens: ['Dairy', 'Gluten', 'Cashew'],
        prepTimeMinutes: 18,
        variants: [
          { id: 'v_std', label: 'Regular Thali', priceDeltaMinor: 0, available: true },
          { id: 'v_dlx', label: 'Maharaja Thali (+Paneer Tikka)', priceDeltaMinor: 8000, available: true },
        ],
        addons: [
          { id: 'a_naan', label: 'Extra Butter Naan', priceDeltaMinor: 4500, available: true },
          { id: 'a_lassi', label: 'Sweet Punjabi Lassi', priceDeltaMinor: 6500, available: true },
        ],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ufi_dum_biryani',
        tenantId,
        restaurantMasterId: 'rm_gwalior_zaika',
        branchId: 'br_gwl_zaika_cc',
        name: 'Hyderabadi Dum Chicken Biryani',
        description: 'Aromatic saffron basmati layered with tender chicken, served with mirchi salan & raita.',
        image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600',
        cuisine: 'Biryani',
        masterCategoryId: 'cat_biryani',
        dietLabel: 'NON_VEG',
        allergens: ['Dairy'],
        prepTimeMinutes: 22,
        variants: [
          { id: 'v_single', label: 'Single Serve', priceDeltaMinor: 0, available: true },
          { id: 'v_family', label: 'Family Handi (Serves 3)', priceDeltaMinor: 24000, available: true },
        ],
        addons: [{ id: 'a_egg', label: 'Add Boiled Egg', priceDeltaMinor: 2500, available: true }],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ufi_sattvik_thali',
        tenantId,
        restaurantMasterId: 'rm_peetambara_datia',
        branchId: 'br_dat_peetambara',
        name: 'Special Bundelkhand Sattvik Thali',
        description: 'Pure veg seasonal sabzi, dal tadka, 4 tawa phulka, steamed rice, raita & kheer.',
        image: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=600',
        cuisine: 'North Indian',
        masterCategoryId: 'cat_thali',
        dietLabel: 'VEG',
        allergens: ['Gluten', 'Dairy'],
        prepTimeMinutes: 15,
        variants: [],
        addons: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ufi_indori_poha',
        tenantId,
        restaurantMasterId: 'rm_chappan_indore',
        branchId: 'br_ind_chappan',
        name: 'Indori Poha & Kesar Jalebi Combo',
        description: 'Steamed poha with Ratlami sev, jeeravan, pomegranate & crisp hot kesar jalebi.',
        image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600',
        cuisine: 'Street Food',
        masterCategoryId: 'cat_breakfast',
        dietLabel: 'VEG',
        allergens: ['Peanuts', 'Gluten'],
        prepTimeMinutes: 10,
        variants: [],
        addons: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ufi_ghee_dosa',
        tenantId,
        restaurantMasterId: 'rm_dakshin_chain',
        branchId: 'br_del_dakshin_cp',
        name: 'Ghee Podi Masala Dosa & Filter Coffee',
        description: 'Crisp roasted ghee dosa dusted with podi, served with sambar, 3 chutneys & filter kaapi.',
        image: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600',
        cuisine: 'South Indian',
        masterCategoryId: 'cat_south-indian',
        dietLabel: 'VEG',
        allergens: ['Dairy'],
        prepTimeMinutes: 14,
        variants: [],
        addons: [],
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ufi_bhopal_biryani',
        tenantId,
        restaurantMasterId: 'rm_bhopal_lakeview',
        branchId: 'br_bho_lakeview',
        name: 'Bhopali Nawabi Mutton Biryani',
        description: 'Slow-cooked nawabi style mutton biryani infused with kewra and whole spices.',
        image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600',
        cuisine: 'Biryani',
        masterCategoryId: 'cat_biryani',
        dietLabel: 'NON_VEG',
        allergens: ['Dairy'],
        prepTimeMinutes: 25,
        variants: [],
        addons: [],
        createdAt: now,
        updatedAt: now,
      },
    ];
    foodItems.forEach((f) => this.foodItems.set(f.id, f));

    // Platform-specific offers (Gwalior Zaika Paneer Thali has 4 distinct offers across 4 platforms for comparison!)
    const offers: PlatformFoodOffer[] = [
      {
        id: 'off_paneer_direct',
        platformId: 'plat_direct_kk',
        platformName: 'Khana Khajana Direct Network',
        platformCode: 'KK_DIRECT',
        isSandbox: false,
        orderingModel: 'DIRECT',
        foodItemId: 'ufi_paneer_thali',
        restaurantMasterId: 'rm_gwalior_zaika',
        branchId: 'br_gwl_zaika_cc',
        externalFoodItemId: 'kk_m1',
        available: true,
        basePriceMinor: 26900,
        discountedPriceMinor: 24900,
        packagingChargeMinor: 1500,
        deliveryChargeMinor: 2900,
        platformFeeMinor: 500,
        taxBps: 500,
        applicableOfferText: '₹20 Direct Kitchen Discount',
        estimatedDeliveryMinutes: 28,
        sourceAttribution: 'Direct via Khana Khajana',
        lastSyncedAt: now,
      },
      {
        id: 'off_paneer_ext',
        platformId: 'plat_demo_ext',
        platformName: 'Chambal Eats Network (Demo Sandbox)',
        platformCode: 'DEMO_EXT_ORDER',
        isSandbox: true,
        orderingModel: 'INTEGRATED_EXTERNAL',
        foodItemId: 'ufi_paneer_thali',
        restaurantMasterId: 'rm_gwalior_zaika',
        branchId: 'br_gwl_zaika_cc',
        externalFoodItemId: 'ext_m_paneer_1',
        available: true,
        basePriceMinor: 27900,
        discountedPriceMinor: 25900,
        packagingChargeMinor: 2000,
        deliveryChargeMinor: 3500,
        platformFeeMinor: 800,
        taxBps: 500,
        applicableOfferText: 'Demo External Integrated Offer',
        estimatedDeliveryMinutes: 34,
        sourceAttribution: 'Chambal Eats (Demo Sandbox)',
        lastSyncedAt: now,
      },
      {
        id: 'off_paneer_pos',
        platformId: 'plat_demo_pos',
        platformName: 'SmartKOT Restaurant POS Bridge (Demo Sandbox)',
        platformCode: 'DEMO_POS_BRIDGE',
        isSandbox: true,
        orderingModel: 'RESTAURANT_WEBSITE',
        foodItemId: 'ufi_paneer_thali',
        restaurantMasterId: 'rm_gwalior_zaika',
        branchId: 'br_gwl_zaika_cc',
        externalFoodItemId: 'pos_m_paneer',
        available: true,
        basePriceMinor: 26500,
        discountedPriceMinor: 25500,
        packagingChargeMinor: 1500,
        deliveryChargeMinor: 2500,
        platformFeeMinor: 0,
        taxBps: 500,
        applicableOfferText: 'Zero Platform Fee via Restaurant POS (Demo)',
        estimatedDeliveryMinutes: 30,
        sourceAttribution: 'Restaurant POS Direct (Demo)',
        lastSyncedAt: now,
      },
      {
        id: 'off_paneer_ref',
        platformId: 'plat_demo_referral',
        platformName: 'BharatDine Referral Discovery Feed (Demo Sandbox)',
        platformCode: 'DEMO_REFERRAL_FEED',
        isSandbox: true,
        orderingModel: 'REFERRAL_EXTERNAL',
        foodItemId: 'ufi_paneer_thali',
        restaurantMasterId: 'rm_gwalior_zaika',
        branchId: 'br_gwl_zaika_cc',
        externalFoodItemId: 'ref_m_thali',
        available: true,
        basePriceMinor: 27500,
        discountedPriceMinor: 25500,
        packagingChargeMinor: 2000,
        deliveryChargeMinor: 3900,
        platformFeeMinor: 1000,
        taxBps: 500,
        applicableOfferText: 'External Checkout — Final price confirmed on partner platform',
        estimatedDeliveryMinutes: 38,
        referralCheckoutUrl: 'https://bharatdine.example.com/checkout/gwalior-zaika?ref=khana_khajana',
        sourceAttribution: 'BharatDine Referral (Demo)',
        lastSyncedAt: now,
      },
      {
        id: 'off_biryani_pos',
        platformId: 'plat_demo_pos',
        platformName: 'SmartKOT Restaurant POS Bridge (Demo Sandbox)',
        platformCode: 'DEMO_POS_BRIDGE',
        isSandbox: true,
        orderingModel: 'RESTAURANT_WEBSITE',
        foodItemId: 'ufi_dum_biryani',
        restaurantMasterId: 'rm_gwalior_zaika',
        branchId: 'br_gwl_zaika_cc',
        externalFoodItemId: 'pos_m_biryani',
        available: true,
        basePriceMinor: 31000,
        discountedPriceMinor: 28900,
        packagingChargeMinor: 1500,
        deliveryChargeMinor: 2500,
        platformFeeMinor: 0,
        taxBps: 500,
        applicableOfferText: 'Zero Platform Fee via POS',
        estimatedDeliveryMinutes: 30,
        sourceAttribution: 'Restaurant POS Direct (Demo)',
        lastSyncedAt: now,
      },
      {
        id: 'off_sattvik_ext',
        platformId: 'plat_demo_ext',
        platformName: 'Chambal Eats Network (Demo Sandbox)',
        platformCode: 'DEMO_EXT_ORDER',
        isSandbox: true,
        orderingModel: 'INTEGRATED_EXTERNAL',
        foodItemId: 'ufi_sattvik_thali',
        restaurantMasterId: 'rm_peetambara_datia',
        branchId: 'br_dat_peetambara',
        externalFoodItemId: 'ext_m_dosa_1',
        available: true,
        basePriceMinor: 19900,
        discountedPriceMinor: 18500,
        packagingChargeMinor: 1000,
        deliveryChargeMinor: 2000,
        platformFeeMinor: 500,
        taxBps: 500,
        estimatedDeliveryMinutes: 25,
        sourceAttribution: 'Chambal Eats (Demo Sandbox)',
        lastSyncedAt: now,
      },
      {
        id: 'off_poha_reg',
        platformId: 'plat_demo_regional',
        platformName: 'Malwa Regional Food Hub (Demo Sandbox)',
        platformCode: 'DEMO_MALWA_MKT',
        isSandbox: true,
        orderingModel: 'INTEGRATED_EXTERNAL',
        foodItemId: 'ufi_indori_poha',
        restaurantMasterId: 'rm_chappan_indore',
        branchId: 'br_ind_chappan',
        externalFoodItemId: 'reg_m_poha',
        available: true,
        basePriceMinor: 12000,
        discountedPriceMinor: 10900,
        packagingChargeMinor: 1000,
        deliveryChargeMinor: 2500,
        platformFeeMinor: 400,
        taxBps: 500,
        applicableOfferText: 'Indore Morning Special',
        estimatedDeliveryMinutes: 22,
        sourceAttribution: 'Malwa Regional Food Hub (Demo)',
        lastSyncedAt: now,
      },
      {
        id: 'off_dosa_chain',
        platformId: 'plat_demo_chain',
        platformName: 'Dakshin Express Chain API (Demo Sandbox)',
        platformCode: 'DEMO_CHAIN_API',
        isSandbox: true,
        orderingModel: 'RESTAURANT_WEBSITE',
        foodItemId: 'ufi_ghee_dosa',
        restaurantMasterId: 'rm_dakshin_chain',
        branchId: 'br_del_dakshin_cp',
        externalFoodItemId: 'chain_m_dosa',
        available: true,
        basePriceMinor: 22000,
        discountedPriceMinor: 19900,
        packagingChargeMinor: 1500,
        deliveryChargeMinor: 2500,
        platformFeeMinor: 0,
        taxBps: 500,
        estimatedDeliveryMinutes: 26,
        sourceAttribution: 'Dakshin Express Direct Chain (Demo)',
        lastSyncedAt: now,
      },
      {
        id: 'off_bhopal_reg',
        platformId: 'plat_demo_regional',
        platformName: 'Malwa Regional Food Hub (Demo Sandbox)',
        platformCode: 'DEMO_MALWA_MKT',
        isSandbox: true,
        orderingModel: 'INTEGRATED_EXTERNAL',
        foodItemId: 'ufi_bhopal_biryani',
        restaurantMasterId: 'rm_bhopal_lakeview',
        branchId: 'br_bho_lakeview',
        externalFoodItemId: 'reg_m_bhopal_biryani',
        available: true,
        basePriceMinor: 34000,
        discountedPriceMinor: 31900,
        packagingChargeMinor: 2000,
        deliveryChargeMinor: 3000,
        platformFeeMinor: 600,
        taxBps: 500,
        estimatedDeliveryMinutes: 35,
        sourceAttribution: 'Malwa Regional Food Hub (Demo)',
        lastSyncedAt: now,
      },
    ];
    offers.forEach((o) => this.foodOffers.set(o.id, o));

    this.priceHistory.push({
      id: 'ph_1',
      offerId: 'off_paneer_direct',
      platformId: 'plat_direct_kk',
      foodItemId: 'ufi_paneer_thali',
      oldPriceMinor: 26900,
      newPriceMinor: 24900,
      recordedAt: now,
    });

    // 9. Commission Rules (with effective dates & precedence so rules never accidentally stack)
    const commRules: CommissionRule[] = [
      {
        id: 'comm_india_default',
        name: 'India Standard Marketplace Commission',
        revenueModel: 'ORDER_COMMISSION',
        scopeLevel: 'COUNTRY',
        scopeId: 'country_in',
        scopeLabel: 'India',
        rateBps: 1400,
        fixedFeeMinor: 0,
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        agreementRef: 'KK-STD-IN-2026',
        active: true,
        version: 1,
        createdBy: 'u_super_1',
        createdAt: now,
        history: [{ version: 1, rateBps: 1400, fixedFeeMinor: 0, changedAt: now, changedBy: 'u_super_1', note: 'Initial India rate' }],
      },
      {
        id: 'comm_gwalior_launch',
        name: 'Gwalior Pilot City Commission',
        revenueModel: 'ORDER_COMMISSION',
        scopeLevel: 'CITY',
        scopeId: 'city_gwalior',
        scopeLabel: 'Gwalior',
        rateBps: 1100,
        fixedFeeMinor: 0,
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        agreementRef: 'KK-PILOT-GWL-2026',
        active: true,
        version: 1,
        createdBy: 'u_super_1',
        createdAt: now,
        history: [{ version: 1, rateBps: 1100, fixedFeeMinor: 0, changedAt: now, changedBy: 'u_super_1', note: 'Launch incentive' }],
      },
      {
        id: 'comm_referral_demo',
        name: 'BharatDine Affiliate Referral Fee (Demo)',
        revenueModel: 'REFERRAL_COMMISSION',
        scopeLevel: 'PLATFORM',
        scopeId: 'plat_demo_referral',
        scopeLabel: 'BharatDine Referral Discovery Feed (Demo Sandbox)',
        rateBps: 450,
        fixedFeeMinor: 500,
        effectiveFrom: '2026-01-01T00:00:00.000Z',
        effectiveTo: null,
        agreementRef: 'DEMO-AFF-2026',
        active: true,
        version: 1,
        createdBy: 'u_super_1',
        createdAt: now,
        history: [{ version: 1, rateBps: 450, fixedFeeMinor: 500, changedAt: now, changedBy: 'u_super_1', note: 'Demo affiliate terms' }],
      },
    ];
    commRules.forEach((r) => this.commissionRules.set(r.id, r));

    // 10. Seed Initial Sync Job, Logs, Error Record, Universal Order, Settlement & Audit Log
    this.syncJobs.set('job_seed_1', {
      id: 'job_seed_1',
      platformId: 'plat_direct_kk',
      syncType: 'FULL',
      trigger: 'SCHEDULED',
      state: 'COMPLETED',
      progressPercent: 100,
      recordsProcessed: 18,
      recordsCreated: 6,
      recordsUpdated: 12,
      recordsFailed: 0,
      locationScope: 'India (16 Priority Cities)',
      startedAt: now,
      completedAt: now,
      triggeredBy: 'system',
      summary: 'Initial catalog & geographical baseline synced.',
    });

    this.syncLogs.push({
      id: 'slog_seed_1',
      jobId: 'job_seed_1',
      platformId: 'plat_direct_kk',
      level: 'INFO',
      operation: 'FULL_SYNC',
      message: 'Synced 6 universal food items and 9 platform offers across India priority cities.',
      httpStatus: 200,
      latencyMs: 24,
      createdAt: now,
    });

    this.errors.set('ierr_seed_1', {
      id: 'ierr_seed_1',
      platformId: 'plat_demo_regional',
      entityType: 'MENU',
      entityRef: 'reg_m_unmapped_cat',
      errorCode: 'CATEGORY_UNMAPPED',
      message: 'External category "Morning Nashta" has suggested master category Breakfast awaiting Super Admin approval.',
      retryable: true,
      retryCount: 1,
      maxRetries: 5,
      status: 'OPEN',
      createdAt: now,
      lastAttemptAt: now,
    });

    this.universalOrders.set('uord_seed_1', {
      id: 'uord_seed_1',
      publicRef: 'KK-UNI-1001',
      tenantId,
      customerId: 'u_cust_1',
      platformId: 'plat_direct_kk',
      platformName: 'Khana Khajana Direct Network',
      isSandbox: false,
      orderingModel: 'DIRECT',
      restaurantMasterId: 'rm_gwalior_zaika',
      restaurantName: 'Gwalior Zaika Kitchen',
      branchId: 'br_gwl_zaika_cc',
      branchName: 'City Centre Flagship',
      countryId: 'country_in',
      stateId: 'state_in_mp',
      districtId: 'dist_MP_gwalior',
      cityId: 'city_gwalior',
      pinCode: '474011',
      externalOrderId: 'KK-DIRECT-1001',
      status: 'DELIVERED',
      externalStatus: 'DELIVERED',
      deliveryOwner: 'KHANA_KHAJANA',
      fulfillmentMode: 'DELIVERY',
      paymentModel: 'KHANA_KHAJANA',
      paymentMethod: 'UPI',
      paymentState: 'CAPTURED',
      currency: 'INR',
      items: [
        { foodItemId: 'ufi_paneer_thali', name: 'Royal Paneer Butter Masala Thali', quantity: 2, unitPriceMinor: 24900, lineTotalMinor: 49800 },
      ],
      foodSubtotalMinor: 49800,
      packagingMinor: 1500,
      deliveryFeeMinor: 2900,
      platformFeeMinor: 500,
      taxMinor: 2565,
      discountMinor: 0,
      totalMinor: 57265,
      commissionMinor: 5478,
      commissionRuleId: 'comm_gwalior_launch',
      restaurantPayableMinor: 45822,
      externalPlatformPayableMinor: 0,
      riderPayableMinor: 2900,
      refundedMinor: 0,
      settlementStatus: 'UNSETTLED',
      estimatedDeliveryMinutes: 28,
      trackingSupported: true,
      riderInfo: {
        name: 'Vikram Singh',
        phoneMasked: '+9198••••44',
        lat: 26.2124,
        lng: 78.1772,
        locationProvidedBySource: true,
        updatedAt: now,
      },
      events: [
        { id: 'uev_1', status: 'ORDER_PLACED', externalStatus: 'SUBMITTED', note: 'Order created via Direct model', actor: 'u_cust_1', createdAt: now },
        { id: 'uev_2', status: 'DELIVERED', externalStatus: 'DELIVERED', note: 'Delivered with OTP verification', actor: 'u_rider_1', createdAt: now },
      ],
      createdAt: now,
      updatedAt: now,
    });

    this.settlements.set('pset_seed_1', {
      id: 'pset_seed_1',
      platformId: 'plat_direct_kk',
      platformName: 'Khana Khajana Direct Network',
      periodStart: '2026-12-01',
      periodEnd: '2026-12-19',
      orderCount: 1,
      grossOrderValueMinor: 57265,
      commissionMinor: 5478,
      refundsMinor: 0,
      netPayableMinor: 45822,
      currency: 'INR',
      status: 'DRAFT',
      createdAt: now,
    });

    // 11. Granular RBAC Permission Matrix (Section 29)
    const matrix: PermissionMatrixEntry[] = [
      { role: 'SUPER_ADMIN', permissions: [...ALL_INTEGRATION_PERMISSIONS] },
      {
        role: 'OPS_ADMIN',
        permissions: [
          'PLATFORM_INTEGRATION_MANAGE',
          'INTEGRATION_TEST',
          'LOCATION_MANAGE',
          'RESTAURANT_APPROVE',
          'RESTAURANT_MAPPING',
          'MENU_MAPPING',
          'SYNC_MANAGE',
          'ORDER_MANAGE',
          'REPORTING_VIEW',
          'AUDIT_VIEW',
        ],
      },
      { role: 'FINANCE', permissions: ['PAYMENT_MANAGE', 'COMMISSION_MANAGE', 'SETTLEMENT_MANAGE', 'REFUND_MANAGE', 'REPORTING_VIEW', 'AUDIT_VIEW'] },
      { role: 'SUPPORT', permissions: ['ORDER_MANAGE', 'REFUND_MANAGE', 'REPORTING_VIEW'] },
      { role: 'DISPATCH', permissions: ['ORDER_MANAGE', 'LOCATION_MANAGE'] },
    ];
    matrix.forEach((m) => this.permissionMatrix.set(m.role, m));

    this.auditLogs.push({
      id: 'iaud_seed_1',
      actorId: 'u_super_1',
      actorRole: 'SUPER_ADMIN',
      action: 'platform.ecosystem.initialized',
      resourceType: 'SYSTEM',
      resourceId: 'tenant_kk_in',
      details: 'Initialized India-first geographical hierarchy (36 states/UTs, 16 priority cities) and 6 platform adapters.',
      requestId: 'req_bootstrap',
      createdAt: now,
    });
  }
}

export const platformDb = new PlatformDatabase();
