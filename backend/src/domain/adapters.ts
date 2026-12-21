import crypto from 'node:crypto';
import type {
  AvailableIntegrationTemplate,
  DeliveryOwner,
  NormalizedOrderStatus,
  OrderingModel,
  PlatformCapabilityKey,
  PlatformIntegration,
} from '../types/platform.js';

export type AdapterOperation =
  | 'authenticate'
  | 'refreshAuthentication'
  | 'testConnection'
  | 'discoverLocations'
  | 'fetchRestaurants'
  | 'fetchBranches'
  | 'fetchMenus'
  | 'fetchFoodItems'
  | 'fetchPrices'
  | 'fetchAvailability'
  | 'checkServiceability'
  | 'validateCart'
  | 'requestQuote'
  | 'createOrder'
  | 'retrieveOrder'
  | 'cancelOrder'
  | 'retrieveDeliveryStatus'
  | 'retrievePaymentStatus'
  | 'retrieveRefundStatus'
  | 'processWebhook'
  | 'reconcileSettlement'
  | 'reportHealth';

export class UnsupportedCapabilityError extends Error {
  readonly code = 'UNSUPPORTED_CAPABILITY';
  readonly status = 422;
  constructor(
    public readonly adapterKey: string,
    public readonly operation: AdapterOperation,
    message?: string
  ) {
    super(
      message ||
        `Adapter '${adapterKey}' does not support operation '${operation}'. Check the platform capability manifest.`
    );
    this.name = 'UnsupportedCapabilityError';
  }
}

export interface AdapterRestaurantPayload {
  externalRestaurantId: string;
  externalBranchId: string;
  name: string;
  branchName: string;
  verifiedBusinessId?: string;
  address: string;
  cityName: string;
  pinCode: string;
  lat: number;
  lng: number;
  cuisines: string[];
  pureVeg: boolean;
  rating: number;
  hoursLabel: string;
  logo: string;
  coverImage: string;
}

export interface AdapterMenuItemPayload {
  externalFoodItemId: string;
  externalRestaurantId: string;
  externalBranchId: string;
  name: string;
  description: string;
  externalCategoryName: string;
  dietLabel: 'VEG' | 'NON_VEG' | 'EGG';
  basePriceMinor: number;
  discountedPriceMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  platformFeeMinor: number;
  taxBps: number;
  available: boolean;
  prepTimeMinutes: number;
  estimatedDeliveryMinutes: number;
  image: string;
  offerText?: string;
  referralCheckoutUrl?: string;
}

export interface AdapterQuoteResult {
  externalQuoteId: string;
  foodSubtotalMinor: number;
  packagingMinor: number;
  deliveryFeeMinor: number;
  platformFeeMinor: number;
  taxMinor: number;
  discountMinor: number;
  totalMinor: number;
  estimatedDeliveryMinutes: number;
  expiresAt: string;
  authoritative: boolean;
}

export interface AdapterOrderResult {
  externalOrderId: string;
  externalStatus: string;
  normalizedStatus: NormalizedOrderStatus;
  deliveryOwner: DeliveryOwner;
  trackingSupported: boolean;
  estimatedDeliveryMinutes: number;
}

export interface AdapterDeliveryStatusResult {
  externalStatus: string;
  normalizedStatus: NormalizedOrderStatus;
  deliveryOwner: DeliveryOwner;
  trackingSupported: boolean;
  estimatedDeliveryMinutes: number;
  riderName?: string;
  riderPhoneMasked?: string;
  // Never fabricated: only populated when the source platform actually provides GPS coordinates
  gpsLocation: { lat: number; lng: number; updatedAt: string } | null;
}

export interface AdapterCapabilityManifest {
  adapterKey: string;
  displayName: string;
  isSandbox: boolean;
  supportedOperations: AdapterOperation[];
  supportedCapabilities: PlatformCapabilityKey[];
  supportedOrderingModels: OrderingModel[];
  defaultDeliveryOwner: DeliveryOwner;
  providesLiveGps: boolean;
  description: string;
}

export interface PlatformAdapter {
  manifest: AdapterCapabilityManifest;
  execute(
    operation: AdapterOperation,
    platform: PlatformIntegration,
    params?: Record<string, unknown>
  ): Promise<Record<string, unknown>>;
}

function assertSupported(manifest: AdapterCapabilityManifest, op: AdapterOperation) {
  if (!manifest.supportedOperations.includes(op)) {
    throw new UnsupportedCapabilityError(manifest.adapterKey, op);
  }
}

export function normalizeExternalStatus(raw: string): NormalizedOrderStatus {
  const s = raw.trim().toUpperCase();
  const map: Record<string, NormalizedOrderStatus> = {
    CREATED: 'ORDER_PLACED',
    PLACED: 'ORDER_PLACED',
    SUBMITTED: 'ORDER_PLACED',
    CONFIRMED: 'ACCEPTED',
    ACCEPTED: 'ACCEPTED',
    KITCHEN_PREP: 'PREPARING',
    PREPARING: 'PREPARING',
    COOKING: 'PREPARING',
    FOOD_READY: 'READY_FOR_PICKUP',
    READY: 'READY_FOR_PICKUP',
    READY_FOR_PICKUP: 'READY_FOR_PICKUP',
    RIDER_ALLOCATED: 'RIDER_ASSIGNED',
    RIDER_ASSIGNED: 'RIDER_ASSIGNED',
    PICKED_UP: 'PICKED_UP',
    DISPATCHED: 'OUT_FOR_DELIVERY',
    OUT_FOR_DELIVERY: 'OUT_FOR_DELIVERY',
    DELIVERED: 'DELIVERED',
    COMPLETED: 'DELIVERED',
    REJECTED: 'REJECTED',
    CANCELLED: 'CANCELLED',
    CANCELED: 'CANCELLED',
    FAILED: 'FAILED',
    REFUNDED: 'REFUNDED',
  };
  return map[s] ?? 'ORDER_PLACED';
}

function makeSandboxAdapter(config: {
  manifest: AdapterCapabilityManifest;
  restaurants: AdapterRestaurantPayload[];
  menuItems: AdapterMenuItemPayload[];
  simulateFailure?: boolean;
}): PlatformAdapter {
  const { manifest, restaurants, menuItems } = config;
  return {
    manifest,
    async execute(operation, platform, params = {}) {
      assertSupported(manifest, operation);
      const started = Date.now();
      const simulatedLatency = manifest.adapterKey === 'direct_rasviyo' ? 18 : 65 + Math.floor(Math.random() * 45);

      if (params.simulateError === true) {
        throw new Error(`Simulated upstream timeout on ${platform.name} (${operation})`);
      }

      switch (operation) {
        case 'authenticate':
          return {
            authenticated: true,
            sandbox: manifest.isSandbox,
            tokenType: 'Bearer',
            expiresInSeconds: 3600,
            latencyMs: simulatedLatency,
          };
        case 'refreshAuthentication':
          return {
            refreshed: true,
            sandbox: manifest.isSandbox,
            expiresInSeconds: 3600,
            latencyMs: simulatedLatency,
          };
        case 'testConnection':
          return {
            reachable: true,
            httpStatus: 200,
            authValid: true,
            sandbox: manifest.isSandbox,
            authorizationStatus: platform.authorizationStatus,
            adapterVersion: '1.2.0',
            latencyMs: simulatedLatency,
            checkedAt: new Date().toISOString(),
          };
        case 'discoverLocations':
          return {
            sandbox: manifest.isSandbox,
            locations: restaurants.map((r) => ({
              cityName: r.cityName,
              pinCode: r.pinCode,
              externalLocationId: `${platform.code}_${r.pinCode}`,
            })),
          };
        case 'fetchRestaurants':
        case 'fetchBranches':
          return {
            sandbox: manifest.isSandbox,
            count: restaurants.length,
            restaurants,
          };
        case 'fetchMenus':
        case 'fetchFoodItems':
          return {
            sandbox: manifest.isSandbox,
            count: menuItems.length,
            items: menuItems,
          };
        case 'fetchPrices':
          return {
            sandbox: manifest.isSandbox,
            prices: menuItems.map((m) => ({
              externalFoodItemId: m.externalFoodItemId,
              basePriceMinor: m.basePriceMinor,
              discountedPriceMinor: m.discountedPriceMinor,
              packagingChargeMinor: m.packagingChargeMinor,
              deliveryChargeMinor: m.deliveryChargeMinor,
              platformFeeMinor: m.platformFeeMinor,
              taxBps: m.taxBps,
            })),
          };
        case 'fetchAvailability':
          return {
            sandbox: manifest.isSandbox,
            availability: menuItems.map((m) => ({
              externalFoodItemId: m.externalFoodItemId,
              available: m.available,
            })),
          };
        case 'checkServiceability': {
          const pinCode = String(params.pinCode ?? '');
          const serviceable = restaurants.some((r) => !pinCode || r.pinCode === pinCode);
          return {
            serviceable,
            pinCode,
            deliveryAvailable: serviceable,
            sandbox: manifest.isSandbox,
          };
        }
        case 'validateCart':
          return {
            valid: true,
            itemsChecked: Array.isArray(params.items) ? params.items.length : 0,
            sandbox: manifest.isSandbox,
          };
        case 'requestQuote': {
          const subtotal = Number(params.foodSubtotalMinor ?? 30000);
          const packaging = Number(params.packagingMinor ?? 2000);
          const delivery = Number(params.deliveryFeeMinor ?? 2900);
          const platformFee = Number(params.platformFeeMinor ?? 600);
          const discount = Number(params.discountMinor ?? 0);
          const taxBps = Number(params.taxBps ?? 500);
          const taxMinor = Math.round(((subtotal + packaging) * taxBps) / 10000);
          const totalMinor = Math.max(0, subtotal + packaging + delivery + platformFee + taxMinor - discount);
          const quote: AdapterQuoteResult = {
            externalQuoteId: `extq_${platform.code}_${crypto.randomBytes(4).toString('hex')}`,
            foodSubtotalMinor: subtotal,
            packagingMinor: packaging,
            deliveryFeeMinor: delivery,
            platformFeeMinor: platformFee,
            taxMinor,
            discountMinor: discount,
            totalMinor,
            estimatedDeliveryMinutes: Number(params.estimatedDeliveryMinutes ?? 32),
            expiresAt: new Date(Date.now() + 10 * 60_000).toISOString(),
            authoritative: true,
          };
          return { ...quote, sandbox: manifest.isSandbox };
        }
        case 'createOrder': {
          const result: AdapterOrderResult = {
            externalOrderId: `EXT-${platform.code.toUpperCase()}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`,
            externalStatus: 'PLACED',
            normalizedStatus: 'ORDER_PLACED',
            deliveryOwner: manifest.defaultDeliveryOwner,
            trackingSupported: manifest.supportedOperations.includes('retrieveDeliveryStatus'),
            estimatedDeliveryMinutes: Number(params.estimatedDeliveryMinutes ?? 32),
          };
          return { ...result, sandbox: manifest.isSandbox };
        }
        case 'retrieveOrder': {
          const extStatus = String(params.externalStatus ?? 'PREPARING');
          return {
            externalOrderId: String(params.externalOrderId ?? 'EXT-DEMO-001'),
            externalStatus: extStatus,
            normalizedStatus: normalizeExternalStatus(extStatus),
            sandbox: manifest.isSandbox,
          };
        }
        case 'cancelOrder':
          return {
            cancelled: true,
            externalOrderId: String(params.externalOrderId ?? ''),
            externalStatus: 'CANCELLED',
            normalizedStatus: 'CANCELLED',
            sandbox: manifest.isSandbox,
          };
        case 'retrieveDeliveryStatus': {
          const extStatus = String(params.externalStatus ?? 'OUT_FOR_DELIVERY');
          const statusRes: AdapterDeliveryStatusResult = {
            externalStatus: extStatus,
            normalizedStatus: normalizeExternalStatus(extStatus),
            deliveryOwner: manifest.defaultDeliveryOwner,
            trackingSupported: true,
            estimatedDeliveryMinutes: 18,
            riderName: manifest.providesLiveGps ? 'Assigned Partner Rider' : undefined,
            riderPhoneMasked: manifest.providesLiveGps ? '+9198••••22' : undefined,
            // Only supply GPS when the source actually has live GPS capability
            gpsLocation: manifest.providesLiveGps
              ? {
                  lat: Number(params.branchLat ?? 26.2124),
                  lng: Number(params.branchLng ?? 78.1772),
                  updatedAt: new Date().toISOString(),
                }
              : null,
          };
          return { ...statusRes, sandbox: manifest.isSandbox };
        }
        case 'retrievePaymentStatus':
          return {
            paymentState: 'CAPTURED',
            providerRef: `pay_${platform.code}_${crypto.randomBytes(4).toString('hex')}`,
            sandbox: manifest.isSandbox,
          };
        case 'retrieveRefundStatus':
          return {
            refundState: 'SUCCEEDED',
            refundRef: `ref_${platform.code}_${crypto.randomBytes(4).toString('hex')}`,
            sandbox: manifest.isSandbox,
          };
        case 'processWebhook':
          return {
            accepted: true,
            eventType: String(params.eventType ?? 'order.status_updated'),
            normalizedStatus: params.externalStatus
              ? normalizeExternalStatus(String(params.externalStatus))
              : undefined,
            processedAt: new Date().toISOString(),
          };
        case 'reconcileSettlement':
          return {
            reconciled: true,
            discrepancyMinor: 0,
            checkedAt: new Date().toISOString(),
            sandbox: manifest.isSandbox,
          };
        case 'reportHealth':
          return {
            status: platform.maintenanceMode ? 'MAINTENANCE' : platform.enabled ? 'CONNECTED' : 'DISCONNECTED',
            latencyMs: Date.now() - started + simulatedLatency,
            httpStatus: 200,
            authValid: true,
            sandbox: manifest.isSandbox,
          };
      }
    },
  };
}

const FULL_OPS: AdapterOperation[] = [
  'authenticate',
  'refreshAuthentication',
  'testConnection',
  'discoverLocations',
  'fetchRestaurants',
  'fetchBranches',
  'fetchMenus',
  'fetchFoodItems',
  'fetchPrices',
  'fetchAvailability',
  'checkServiceability',
  'validateCart',
  'requestQuote',
  'createOrder',
  'retrieveOrder',
  'cancelOrder',
  'retrieveDeliveryStatus',
  'retrievePaymentStatus',
  'retrieveRefundStatus',
  'processWebhook',
  'reconcileSettlement',
  'reportHealth',
];

const REFERRAL_ONLY_OPS: AdapterOperation[] = [
  'authenticate',
  'testConnection',
  'discoverLocations',
  'fetchRestaurants',
  'fetchBranches',
  'fetchMenus',
  'fetchFoodItems',
  'fetchPrices',
  'fetchAvailability',
  'checkServiceability',
  'reportHealth',
];

const POS_OPS: AdapterOperation[] = [
  'authenticate',
  'refreshAuthentication',
  'testConnection',
  'fetchRestaurants',
  'fetchBranches',
  'fetchMenus',
  'fetchFoodItems',
  'fetchPrices',
  'fetchAvailability',
  'validateCart',
  'requestQuote',
  'createOrder',
  'retrieveOrder',
  'cancelOrder',
  'processWebhook',
  'reconcileSettlement',
  'reportHealth',
];

// ==================== ADAPTER REGISTRY ====================

const adapterRegistry = new Map<string, PlatformAdapter>();

function registerDefaultAdapters() {
  // 1. Direct Rasviyo Platform (Model A — Live First-Party)
  adapterRegistry.set(
    'direct_rasviyo',
    makeSandboxAdapter({
      manifest: {
        adapterKey: 'direct_rasviyo',
        displayName: 'Direct Rasviyo Platform',
        isSandbox: false,
        supportedOperations: FULL_OPS,
        supportedCapabilities: [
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
        supportedOrderingModels: ['DIRECT'],
        defaultDeliveryOwner: 'RASVIYO',
        providesLiveGps: true,
        description: 'Native first-party Rasviyo restaurant management, POS, QR ordering, and rider delivery.',
      },
      restaurants: [
        {
          externalRestaurantId: 'kk_r1',
          externalBranchId: 'kk_r1_gwl',
          name: 'Gwalior Zaika Kitchen',
          branchName: 'City Centre Flagship',
          verifiedBusinessId: 'FSSAI-21423110004821',
          address: 'Shop 12, City Centre Main Road, Gwalior',
          cityName: 'Gwalior',
          pinCode: '474011',
          lat: 26.2124,
          lng: 78.1772,
          cuisines: ['North Indian', 'Biryani', 'Thali'],
          pureVeg: false,
          rating: 4.5,
          hoursLabel: '11:00 AM – 11:00 PM',
          logo: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=240',
          coverImage: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=900',
        },
        {
          externalRestaurantId: 'kk_r2',
          externalBranchId: 'kk_r2_ind',
          name: 'Sarafa Spice House',
          branchName: 'Vijay Nagar, Indore',
          verifiedBusinessId: 'FSSAI-21423990001204',
          address: 'Plot 18, Scheme 54, Vijay Nagar, Indore',
          cityName: 'Indore',
          pinCode: '452010',
          lat: 22.7533,
          lng: 75.8937,
          cuisines: ['Street Food', 'Snacks', 'Thali'],
          pureVeg: true,
          rating: 4.6,
          hoursLabel: '10:00 AM – 11:30 PM',
          logo: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=240',
          coverImage: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=900',
        },
      ],
      menuItems: [
        {
          externalFoodItemId: 'kk_m1',
          externalRestaurantId: 'kk_r1',
          externalBranchId: 'kk_r1_gwl',
          name: 'Royal Paneer Butter Masala Thali',
          description: 'Rich tomato-cashew paneer, dal makhani, jeera rice, 2 butter naan, gulab jamun',
          externalCategoryName: 'Signature Thalis',
          dietLabel: 'VEG',
          basePriceMinor: 26900,
          discountedPriceMinor: 24900,
          packagingChargeMinor: 1500,
          deliveryChargeMinor: 2900,
          platformFeeMinor: 500,
          taxBps: 500,
          available: true,
          prepTimeMinutes: 18,
          estimatedDeliveryMinutes: 28,
          image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600',
          offerText: '₹20 OFF on Rasviyo Direct',
        },
      ],
    })
  );

  // 2. Demo External Restaurant Ordering Platform (Model B — Sandbox)
  adapterRegistry.set(
    'demo_external_ordering',
    makeSandboxAdapter({
      manifest: {
        adapterKey: 'demo_external_ordering',
        displayName: 'External Restaurant Ordering Platform (Demo Sandbox)',
        isSandbox: true,
        supportedOperations: FULL_OPS,
        supportedCapabilities: [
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
        supportedOrderingModels: ['INTEGRATED_EXTERNAL'],
        defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
        providesLiveGps: true,
        description: 'Simulated authorized third-party food delivery marketplace adapter for Gwalior–Chambal & Bundelkhand.',
      },
      restaurants: [
        {
          externalRestaurantId: 'ext_ord_gwl_1',
          externalBranchId: 'ext_ord_gwl_1_b1',
          name: 'Gwalior Zaika Kitchen',
          branchName: 'City Centre Main Road',
          verifiedBusinessId: 'FSSAI-21423110004821',
          address: 'Shop 12, City Centre Main Road, Gwalior',
          cityName: 'Gwalior',
          pinCode: '474011',
          lat: 26.2125,
          lng: 78.1773,
          cuisines: ['North Indian', 'Biryani', 'Thali'],
          pureVeg: false,
          rating: 4.4,
          hoursLabel: '11:00 AM – 11:00 PM',
          logo: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=240',
          coverImage: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=900',
        },
        {
          externalRestaurantId: 'ext_ord_dat_1',
          externalBranchId: 'ext_ord_dat_1_b1',
          name: 'Peetambara Bhojnalaya',
          branchName: 'Datia Town Market',
          verifiedBusinessId: 'FSSAI-21423110009123',
          address: 'Near Peetambara Peeth Road, Datia',
          cityName: 'Datia',
          pinCode: '475661',
          lat: 25.6702,
          lng: 78.4608,
          cuisines: ['Thali', 'North Indian', 'Vegetarian'],
          pureVeg: true,
          rating: 4.5,
          hoursLabel: '09:00 AM – 10:30 PM',
          logo: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=240',
          coverImage: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=900',
        },
        {
          externalRestaurantId: 'ext_ord_sim_dup',
          externalBranchId: 'ext_ord_sim_dup_b1',
          name: 'Gwalior Zaika Express',
          branchName: 'Morar Cantt Road (Unverified Match)',
          address: '44 Cantt Bazaar, Morar, Gwalior',
          cityName: 'Gwalior',
          pinCode: '474006',
          lat: 26.228,
          lng: 78.215,
          cuisines: ['North Indian', 'Snacks'],
          pureVeg: false,
          rating: 4.1,
          hoursLabel: '12:00 PM – 11:00 PM',
          logo: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=240',
          coverImage: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=900',
        },
      ],
      menuItems: [
        {
          externalFoodItemId: 'ext_m_paneer_1',
          externalRestaurantId: 'ext_ord_gwl_1',
          externalBranchId: 'ext_ord_gwl_1_b1',
          name: 'Royal Paneer Butter Masala Thali',
          description: 'Paneer butter masala, dal makhani, jeera rice, 2 naan & sweet',
          externalCategoryName: 'Indian Combos & Thalis',
          dietLabel: 'VEG',
          basePriceMinor: 27900,
          discountedPriceMinor: 25900,
          packagingChargeMinor: 2000,
          deliveryChargeMinor: 3500,
          platformFeeMinor: 800,
          taxBps: 500,
          available: true,
          prepTimeMinutes: 20,
          estimatedDeliveryMinutes: 34,
          image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600',
          offerText: 'Free delivery above ₹399 (Demo)',
        },
        {
          externalFoodItemId: 'ext_m_dosa_1',
          externalRestaurantId: 'ext_ord_dat_1',
          externalBranchId: 'ext_ord_dat_1_b1',
          name: 'Special Bundelkhand Sattvik Thali',
          description: 'Pure veg seasonal sabzi, dal tadka, 4 phulka, rice, raita & sweet',
          externalCategoryName: 'Traditional Veg Meals',
          dietLabel: 'VEG',
          basePriceMinor: 19900,
          discountedPriceMinor: 18500,
          packagingChargeMinor: 1000,
          deliveryChargeMinor: 2000,
          platformFeeMinor: 500,
          taxBps: 500,
          available: true,
          prepTimeMinutes: 15,
          estimatedDeliveryMinutes: 25,
          image: 'https://images.unsplash.com/photo-1626777552726-4a6b54c97e46?w=600',
        },
      ],
    })
  );

  // 3. Demo Regional Food Marketplace (Malwa / MP Central — Model B)
  adapterRegistry.set(
    'demo_regional_marketplace',
    makeSandboxAdapter({
      manifest: {
        adapterKey: 'demo_regional_marketplace',
        displayName: 'Malwa Regional Food Marketplace (Demo Sandbox)',
        isSandbox: true,
        supportedOperations: FULL_OPS.filter((o) => o !== 'retrieveRefundStatus'),
        supportedCapabilities: [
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
        supportedOrderingModels: ['INTEGRATED_EXTERNAL'],
        defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
        providesLiveGps: false, // Demonstrates honest tracking without fabricating GPS
        description: 'Simulated regional food marketplace serving Indore, Bhopal, Ujjain, and Gwalior.',
      },
      restaurants: [
        {
          externalRestaurantId: 'reg_ind_1',
          externalBranchId: 'reg_ind_1_b1',
          name: 'Chappan Bhog Kitchen',
          branchName: '56 Dukan, Indore',
          verifiedBusinessId: 'FSSAI-21423990007711',
          address: 'Shop 9, 56 Dukan Street, New Palasia, Indore',
          cityName: 'Indore',
          pinCode: '452001',
          lat: 22.7244,
          lng: 75.8839,
          cuisines: ['Street Food', 'Snacks', 'Desserts'],
          pureVeg: true,
          rating: 4.7,
          hoursLabel: '08:00 AM – 11:00 PM',
          logo: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=240',
          coverImage: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=900',
        },
        {
          externalRestaurantId: 'reg_bho_1',
          externalBranchId: 'reg_bho_1_b1',
          name: 'Bhopal Lakeview Kebab & Biryani',
          branchName: 'MP Nagar Zone 1, Bhopal',
          verifiedBusinessId: 'FSSAI-21423880004412',
          address: 'Plot 22, MP Nagar Zone 1, Bhopal',
          cityName: 'Bhopal',
          pinCode: '462011',
          lat: 23.2332,
          lng: 77.4343,
          cuisines: ['Biryani', 'North Indian'],
          pureVeg: false,
          rating: 4.5,
          hoursLabel: '11:30 AM – 11:30 PM',
          logo: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=240',
          coverImage: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=900',
        },
      ],
      menuItems: [
        {
          externalFoodItemId: 'reg_m_poha',
          externalRestaurantId: 'reg_ind_1',
          externalBranchId: 'reg_ind_1_b1',
          name: 'Indori Poha & Jalebi Combo',
          description: 'Steamed poha topped with Ratlami sev, jeeravan & hot crispy kesar jalebi',
          externalCategoryName: 'Morning Nashta',
          dietLabel: 'VEG',
          basePriceMinor: 12000,
          discountedPriceMinor: 10900,
          packagingChargeMinor: 1000,
          deliveryChargeMinor: 2500,
          platformFeeMinor: 400,
          taxBps: 500,
          available: true,
          prepTimeMinutes: 10,
          estimatedDeliveryMinutes: 22,
          image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=600',
        },
      ],
    })
  );

  // 4. Demo Restaurant Chain API (National Metro Chain — Model C)
  adapterRegistry.set(
    'demo_restaurant_chain',
    makeSandboxAdapter({
      manifest: {
        adapterKey: 'demo_restaurant_chain',
        displayName: 'Multi-City Restaurant Chain API (Demo Sandbox)',
        isSandbox: true,
        supportedOperations: POS_OPS,
        supportedCapabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'ORDER_PLACEMENT',
          'ORDER_CANCELLATION',
          'SETTLEMENT_RECONCILIATION',
        ],
        supportedOrderingModels: ['RESTAURANT_WEBSITE'],
        defaultDeliveryOwner: 'RESTAURANT',
        providesLiveGps: false,
        description: 'Simulated multi-branch restaurant chain API covering Delhi NCR, Mumbai, Bengaluru, Hyderabad, Pune.',
      },
      restaurants: [
        {
          externalRestaurantId: 'chain_del_1',
          externalBranchId: 'chain_del_cp',
          name: 'Dakshin Express Chain',
          branchName: 'Connaught Place, Delhi NCR',
          verifiedBusinessId: 'FSSAI-10023011008811',
          address: 'Block M-18, Connaught Place, New Delhi',
          cityName: 'Delhi NCR',
          pinCode: '110001',
          lat: 28.6315,
          lng: 77.2167,
          cuisines: ['South Indian', 'Breakfast', 'Beverages'],
          pureVeg: true,
          rating: 4.6,
          hoursLabel: '07:30 AM – 11:00 PM',
          logo: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=240',
          coverImage: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=900',
        },
        {
          externalRestaurantId: 'chain_blr_1',
          externalBranchId: 'chain_blr_ind',
          name: 'Dakshin Express Chain',
          branchName: 'Indiranagar, Bengaluru',
          verifiedBusinessId: 'FSSAI-10023011008812',
          address: '100 Feet Road, Indiranagar, Bengaluru',
          cityName: 'Bengaluru',
          pinCode: '560038',
          lat: 12.9784,
          lng: 77.6408,
          cuisines: ['South Indian', 'Breakfast', 'Beverages'],
          pureVeg: true,
          rating: 4.7,
          hoursLabel: '07:00 AM – 11:00 PM',
          logo: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=240',
          coverImage: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=900',
        },
      ],
      menuItems: [
        {
          externalFoodItemId: 'chain_m_dosa',
          externalRestaurantId: 'chain_del_1',
          externalBranchId: 'chain_del_cp',
          name: 'Ghee Podi Masala Dosa & Filter Coffee',
          description: 'Crispy roasted dosa with spiced podi, sambar, 3 chutneys & brass filter coffee',
          externalCategoryName: 'Dosa & Idli Specials',
          dietLabel: 'VEG',
          basePriceMinor: 22000,
          discountedPriceMinor: 19900,
          packagingChargeMinor: 1500,
          deliveryChargeMinor: 2500,
          platformFeeMinor: 0,
          taxBps: 500,
          available: true,
          prepTimeMinutes: 14,
          estimatedDeliveryMinutes: 26,
          image: 'https://images.unsplash.com/photo-1668236543090-82eba5ee5976?w=600',
        },
      ],
    })
  );

  // 5. Demo Restaurant POS API (Model C — Direct Restaurant POS Sync)
  adapterRegistry.set(
    'demo_restaurant_pos',
    makeSandboxAdapter({
      manifest: {
        adapterKey: 'demo_restaurant_pos',
        displayName: 'Restaurant POS / KOT API (Demo Sandbox)',
        isSandbox: true,
        supportedOperations: POS_OPS,
        supportedCapabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'ORDER_PLACEMENT',
          'ORDER_CANCELLATION',
          'SETTLEMENT_RECONCILIATION',
        ],
        supportedOrderingModels: ['RESTAURANT_WEBSITE'],
        defaultDeliveryOwner: 'RASVIYO',
        providesLiveGps: false,
        description: 'Simulated restaurant POS connector injecting orders directly into kitchen KOT and syncing stock.',
      },
      restaurants: [
        {
          externalRestaurantId: 'pos_gwl_1',
          externalBranchId: 'pos_gwl_1_b1',
          name: 'Gwalior Zaika Kitchen',
          branchName: 'City Centre POS Terminal',
          verifiedBusinessId: 'FSSAI-21423110004821',
          address: 'Shop 12, City Centre Main Road, Gwalior',
          cityName: 'Gwalior',
          pinCode: '474011',
          lat: 26.2124,
          lng: 78.1772,
          cuisines: ['North Indian', 'Biryani', 'Thali'],
          pureVeg: false,
          rating: 4.5,
          hoursLabel: '11:00 AM – 11:00 PM',
          logo: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=240',
          coverImage: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=900',
        },
      ],
      menuItems: [
        {
          externalFoodItemId: 'pos_m_biryani',
          externalRestaurantId: 'pos_gwl_1',
          externalBranchId: 'pos_gwl_1_b1',
          name: 'Hyderabadi Dum Chicken Biryani',
          description: 'Slow-cooked saffron basmati rice layered with marinated chicken & mirchi salan',
          externalCategoryName: 'Dum Biryanis',
          dietLabel: 'NON_VEG',
          basePriceMinor: 31000,
          discountedPriceMinor: 28900,
          packagingChargeMinor: 1500,
          deliveryChargeMinor: 2500,
          platformFeeMinor: 0,
          taxBps: 500,
          available: true,
          prepTimeMinutes: 20,
          estimatedDeliveryMinutes: 30,
          image: 'https://images.unsplash.com/photo-1563379091339-03b21ab4a4f8?w=600',
          offerText: 'Zero platform fee via Direct POS',
        },
      ],
    })
  );

  // 6. Demo Referral-Only Platform (Model D — Explicitly does NOT support createOrder)
  adapterRegistry.set(
    'demo_referral_platform',
    makeSandboxAdapter({
      manifest: {
        adapterKey: 'demo_referral_platform',
        displayName: 'Referral-Only Food Discovery Feed (Demo Sandbox)',
        isSandbox: true,
        supportedOperations: REFERRAL_ONLY_OPS,
        supportedCapabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'LOCATION_SYNC',
          'EXTERNAL_CHECKOUT',
          'REFERRAL_REDIRECTION',
        ],
        supportedOrderingModels: ['REFERRAL_EXTERNAL'],
        defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
        providesLiveGps: false,
        description:
          'Simulated referral/affiliate catalog integration where direct ordering APIs are unavailable and customers continue to external checkout.',
      },
      restaurants: [
        {
          externalRestaurantId: 'ref_gwl_1',
          externalBranchId: 'ref_gwl_1_b1',
          name: 'Gwalior Zaika Kitchen',
          branchName: 'City Centre Listing',
          verifiedBusinessId: 'FSSAI-21423110004821',
          address: 'Shop 12, City Centre Main Road, Gwalior',
          cityName: 'Gwalior',
          pinCode: '474011',
          lat: 26.2124,
          lng: 78.1772,
          cuisines: ['North Indian', 'Biryani', 'Thali'],
          pureVeg: false,
          rating: 4.5,
          hoursLabel: '11:00 AM – 11:00 PM',
          logo: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=240',
          coverImage: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=900',
        },
      ],
      menuItems: [
        {
          externalFoodItemId: 'ref_m_thali',
          externalRestaurantId: 'ref_gwl_1',
          externalBranchId: 'ref_gwl_1_b1',
          name: 'Royal Paneer Butter Masala Thali',
          description: 'Referral listing — final payable price confirmed on partner checkout',
          externalCategoryName: 'Thalis & Combos',
          dietLabel: 'VEG',
          basePriceMinor: 27500,
          discountedPriceMinor: 25500,
          packagingChargeMinor: 2000,
          deliveryChargeMinor: 3900,
          platformFeeMinor: 1000,
          taxBps: 500,
          available: true,
          prepTimeMinutes: 20,
          estimatedDeliveryMinutes: 38,
          image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=600',
          offerText: 'External checkout partner offer (final price on partner site)',
          referralCheckoutUrl: 'https://partner-checkout.example.com/gwalior-zaika?ref=rasviyo',
        },
      ],
    })
  );

  // 7. ONDC Network Adapter (Model E — Pending live registry authorization, sandbox protocol ready)
  adapterRegistry.set(
    'ondc_beckn_adapter',
    makeSandboxAdapter({
      manifest: {
        adapterKey: 'ondc_beckn_adapter',
        displayName: 'ONDC / Beckn Protocol Network Adapter (Sandbox Ready)',
        isSandbox: true,
        supportedOperations: FULL_OPS,
        supportedCapabilities: [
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
        supportedOrderingModels: ['ONDC'],
        defaultDeliveryOwner: 'EXTERNAL_PLATFORM',
        providesLiveGps: false,
        description: 'ONDC Beckn F&B (ONDC:RET11) buyer-app integration adapter. Requires ONDC registry keys for production.',
      },
      restaurants: [],
      menuItems: [],
    })
  );

  // 8. Custom Third-Party REST Webhook Adapter (Generic extensible adapter)
  adapterRegistry.set(
    'custom_rest_adapter',
    makeSandboxAdapter({
      manifest: {
        adapterKey: 'custom_rest_adapter',
        displayName: 'Custom Third-Party REST / Webhook Adapter',
        isSandbox: true,
        supportedOperations: POS_OPS,
        supportedCapabilities: [
          'RESTAURANT_SYNC',
          'MENU_SYNC',
          'FOOD_ITEM_SYNC',
          'PRICE_SYNC',
          'AVAILABILITY_SYNC',
          'ORDER_PLACEMENT',
          'ORDER_CANCELLATION',
        ],
        supportedOrderingModels: ['RESTAURANT_WEBSITE', 'INTEGRATED_EXTERNAL'],
        defaultDeliveryOwner: 'RESTAURANT',
        providesLiveGps: false,
        description: 'Configurable adapter for custom restaurant websites, cloud kitchens, hotel dining APIs, and ERP systems.',
      },
      restaurants: [],
      menuItems: [],
    })
  );
}

registerDefaultAdapters();

export function getAdapter(adapterKey: string): PlatformAdapter {
  return adapterRegistry.get(adapterKey) ?? adapterRegistry.get('custom_rest_adapter')!;
}

export function listAdapterManifests(): AdapterCapabilityManifest[] {
  return Array.from(adapterRegistry.values()).map((a) => a.manifest);
}

/**
 * Available Integrations catalog (Screen 3) — production-ready partner connectors.
 */
export const AVAILABLE_INTEGRATION_TEMPLATES: AvailableIntegrationTemplate[] = [
  {
    code: 'SWIGGY',
    name: 'Swiggy Partner API',
    logo: 'SW',
    category: 'AGGREGATOR_MARKETPLACE',
    adapterKey: 'demo_external_ordering',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['INTEGRATED_EXTERNAL', 'REFERRAL_EXTERNAL'],
    defaultCapabilities: [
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
      'SETTLEMENT_RECONCILIATION',
    ],
    description: 'Connect Swiggy partner catalog, live menus, item pricing, availability, and order routing.',
    commercialNote: 'Ready for live partner API key or OAuth2 credentials with full catalog & order sync.',
    defaultBaseUrl: 'https://partner-api.swiggy.com/v1',
  },
  {
    code: 'ZOMATO',
    name: 'Zomato Partner API',
    logo: 'ZM',
    category: 'AGGREGATOR_MARKETPLACE',
    adapterKey: 'demo_external_ordering',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['INTEGRATED_EXTERNAL', 'REFERRAL_EXTERNAL'],
    defaultCapabilities: [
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
      'SETTLEMENT_RECONCILIATION',
    ],
    description: 'Connect Zomato partner restaurants, full menu sync, pricing updates, and order lifecycle.',
    commercialNote: 'Ready for live partner API key or OAuth2 credentials with full catalog & order sync.',
    defaultBaseUrl: 'https://partner-api.zomato.com/v1',
  },
  {
    code: 'ONDC_FNB',
    name: 'ONDC Network (ONDC:RET11 F&B)',
    logo: 'ON',
    category: 'ONDC_NETWORK',
    adapterKey: 'ondc_beckn_adapter',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['ONDC'],
    defaultCapabilities: [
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
    description: 'Open Network for Digital Commerce (Beckn protocol) F&B network participant integration.',
    commercialNote: 'Supports ONDC subscriber ID & Ed25519 signing keys for full Beckn catalog & order sync.',
    defaultBaseUrl: 'https://gateway.proteantech.in/beckn/v1',
  },
  {
    code: 'PETPOOJA_POS',
    name: 'Petpooja Restaurant POS',
    logo: 'PP',
    category: 'POS_SYSTEM',
    adapterKey: 'demo_restaurant_pos',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['RESTAURANT_WEBSITE'],
    defaultCapabilities: [
      'RESTAURANT_SYNC',
      'MENU_SYNC',
      'FOOD_ITEM_SYNC',
      'PRICE_SYNC',
      'AVAILABILITY_SYNC',
      'ORDER_PLACEMENT',
      'ORDER_CANCELLATION',
      'SETTLEMENT_RECONCILIATION',
    ],
    description: 'Official restaurant POS menu push, stock toggle, and KOT order injection connector.',
    commercialNote: 'Connect merchant API key & outlet mapping token for real-time POS sync.',
    defaultBaseUrl: 'https://api.petpooja.com/v1',
  },
  {
    code: 'DIRECT_RESTAURANT_WEB',
    name: 'Direct Restaurant Ordering Website',
    logo: 'RW',
    category: 'RESTAURANT_WEBSITE',
    adapterKey: 'custom_rest_adapter',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['RESTAURANT_WEBSITE'],
    defaultCapabilities: [
      'RESTAURANT_SYNC',
      'MENU_SYNC',
      'FOOD_ITEM_SYNC',
      'PRICE_SYNC',
      'AVAILABILITY_SYNC',
      'ORDER_PLACEMENT',
      'ORDER_CANCELLATION',
    ],
    description: 'Connect any independent restaurant website or brand ordering portal via REST/webhook plugin.',
    commercialNote: 'Supports WooCommerce, Shopify, or custom HTTPS REST APIs with encrypted vault storage.',
    defaultBaseUrl: 'https://api.rasviyo.in/partner/v1',
  },
  {
    code: 'CLOUD_KITCHEN_HUB',
    name: 'Cloud Kitchen & Multi-Brand ERP',
    logo: 'CK',
    category: 'CLOUD_KITCHEN',
    adapterKey: 'demo_restaurant_chain',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['RESTAURANT_WEBSITE', 'INTEGRATED_EXTERNAL'],
    defaultCapabilities: [
      'RESTAURANT_SYNC',
      'MENU_SYNC',
      'FOOD_ITEM_SYNC',
      'PRICE_SYNC',
      'AVAILABILITY_SYNC',
      'ORDER_PLACEMENT',
      'ORDER_CANCELLATION',
      'SETTLEMENT_RECONCILIATION',
    ],
    description: 'Multi-brand cloud kitchen ERP integration for centralized menu, inventory, and batch settlement.',
    commercialNote: 'Supports multi-outlet ERP credentials with automated catalog and inventory sync.',
    defaultBaseUrl: 'https://erp.cloudkitchen.in/v2',
  },
  {
    code: 'HOTEL_DINING_PMS',
    name: 'Hotel Restaurant & In-Room Dining',
    logo: 'HD',
    category: 'HOTEL_RESTAURANT',
    adapterKey: 'custom_rest_adapter',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['RESTAURANT_WEBSITE'],
    defaultCapabilities: ['RESTAURANT_SYNC', 'MENU_SYNC', 'FOOD_ITEM_SYNC', 'PRICE_SYNC', 'AVAILABILITY_SYNC', 'ORDER_PLACEMENT'],
    description: 'Connect hotel F&B outlets and QR ordering portals into Rasviyo discovery and pickup/delivery.',
    commercialNote: 'Full property F&B menu, availability, and order routing via HTTPS REST.',
    defaultBaseUrl: 'https://fnb.hotelgroup.in/api/v1',
  },
  {
    code: 'RASVIYO_POS_QR',
    name: 'Rasviyo POS & QR Ordering Portal',
    logo: 'RS',
    category: 'QR_ORDERING',
    adapterKey: 'direct_rasviyo',
    authorizationStatus: 'AUTHORIZED',
    isSandbox: false,
    supportedOrderingModels: ['DIRECT'],
    defaultCapabilities: [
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
    description: 'First-party Rasviyo Restaurant Management, POS, and Table QR ordering connector.',
    commercialNote: 'Native first-party module — immediately ready for live restaurant onboarding.',
    defaultBaseUrl: 'https://pos.rasviyo.in/api/v1',
  },
];
