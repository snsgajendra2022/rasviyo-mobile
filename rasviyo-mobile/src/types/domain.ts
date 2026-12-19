export type Locale = 'en' | 'hi';

export type FulfillmentMode = 'DELIVERY' | 'PICKUP';

export type DietType = 'VEG' | 'NON_VEG' | 'EGG';

export type OrderStatus =
  | 'PAYMENT_PENDING'
  | 'SUBMITTED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'RIDER_ASSIGNED'
  | 'PICKED_UP'
  | 'OUT_FOR_DELIVERY'
  | 'DELIVERED'
  | 'DELAYED'
  | 'DELIVERY_FAILED'
  | 'CANCELLED'
  | 'REJECTED';

export type PaymentMethod = 'UPI' | 'CARD' | 'COD' | 'WALLET';

export type OrderingModel =
  | 'DIRECT'
  | 'INTEGRATED_EXTERNAL'
  | 'RESTAURANT_WEBSITE'
  | 'REFERRAL_EXTERNAL'
  | 'ONDC';

export interface UserProfile {
  id: string;
  name: string;
  email?: string;
  phoneE164: string;
  locale: Locale;
  avatarUrl?: string;
  roles: string[];
  loyaltyPoints?: number;
  membershipTier?: 'NONE' | 'RASVIYO_PLUS' | 'RASVIYO_GOLD';
}

export interface GeoHierarchy {
  country: { id: string; code: string; name: string };
  state: { id: string; name: string };
  district: { id: string; name: string };
  city: { id: string; name: string; tier?: string };
  locality?: { id: string; name: string };
  pinCode?: string;
  zoneId?: string;
  serviceable: boolean;
  reason?: string;
}

export interface SavedAddress {
  id: string;
  label: 'Home' | 'Work' | 'Other';
  line1: string;
  line2?: string;
  landmark?: string;
  apartmentGate?: string;
  locality: string;
  city: string;
  district: string;
  state: string;
  country: string;
  pinCode: string;
  zoneId: string;
  lat?: number;
  lng?: number;
  instructions?: string;
  serviceable: boolean;
  isDefault?: boolean;
}

export interface CuisineCategory {
  id: string;
  name: string;
  nameHi: string;
  imageKey: string;
  itemCount: number;
}

export interface ConnectedPlatform {
  id: string;
  code: string;
  name: string;
  orderingModel: OrderingModel;
  isSandbox: boolean;
  status: 'ACTIVE' | 'DEGRADED' | 'UNAVAILABLE';
  description: string;
  supportedCities: string[];
  avgEtaMinutes: number;
  capabilities: {
    supportsDirectOrder: boolean;
    supportsLiveTracking: boolean;
    supportsCoupons: boolean;
    supportsExternalCheckout: boolean;
  };
}

export interface PlatformOffer {
  offerId: string;
  foodItemId: string;
  platformId: string;
  platformCode: string;
  platformName: string;
  isSandbox: boolean;
  orderingModel: OrderingModel;
  sourceAttribution: string;
  available: boolean;
  basePricePaise: number;
  discountedPricePaise: number;
  packagingChargePaise: number;
  deliveryChargePaise: number;
  platformFeePaise: number;
  taxPaise: number;
  finalPayablePaise: number;
  estimatedDeliveryMinutes: number;
  applicableOfferText?: string;
  referralCheckoutUrl?: string;
  pricingDisclaimer: string;
  isLowestCompletePayable: boolean;
}

export interface FoodVariant {
  id: string;
  label: string;
  priceDeltaPaise: number;
  inStock: boolean;
}

export interface FoodAddon {
  id: string;
  label: string;
  pricePaise: number;
  dietType: DietType;
  inStock: boolean;
}

export interface FoodAddonGroup {
  id: string;
  title: string;
  minSelect: number;
  maxSelect: number;
  options: FoodAddon[];
}

export interface MenuItem {
  id: string;
  restaurantId: string;
  categoryId: string;
  categoryName: string;
  name: string;
  nameHi?: string;
  description: string;
  imageKey: string;
  imageUrl?: string;
  gallery?: string[];
  pricePaise: number;
  originalPricePaise?: number;
  dietType: DietType;
  rating: number;
  ratingCount: number;
  bestseller?: boolean;
  recommended?: boolean;
  inStock: boolean;
  allergens: string[];
  nutrition?: { calories: number; proteinG: number; carbsG: number; fatG: number };
  variants?: FoodVariant[];
  addonGroups?: FoodAddonGroup[];
  platformOffers?: PlatformOffer[];
}

export interface Restaurant {
  id: string;
  masterId?: string;
  name: string;
  nameHi?: string;
  cuisines: string[];
  rating: number;
  ratingCount: number;
  etaMinMinutes: number;
  etaMaxMinutes: number;
  distanceKm: number;
  costForTwoPaise: number;
  deliveryFeePaise: number;
  packagingFeePaise: number;
  minOrderPaise: number;
  imageKey: string;
  imageUrl?: string;
  photos: string[];
  city: string;
  locality: string;
  address: string;
  pinCode: string;
  zoneId: string;
  fssaiLicense: string;
  hoursLabel: string;
  isOpen: boolean;
  pausedReason?: string;
  pureVeg: boolean;
  isChain?: boolean;
  isCloudKitchen?: boolean;
  isFeatured?: boolean;
  isSponsored?: boolean;
  isNewlyAdded?: boolean;
  isPremium?: boolean;
  isBudgetFriendly?: boolean;
  offerBadge?: string;
  sourceLabel: string;
  platformIds: string[];
  phone?: string;
  lat: number;
  lng: number;
}

export interface CartItem {
  lineId: string;
  restaurantId: string;
  restaurantName: string;
  platformId: string;
  platformCode: string;
  orderingModel: OrderingModel;
  itemId: string;
  name: string;
  imageKey: string;
  dietType: DietType;
  basePricePaise: number;
  selectedVariant?: FoodVariant;
  selectedAddons: FoodAddon[];
  unitTotalPaise: number;
  quantity: number;
  lineTotalPaise: number;
  specialInstructions?: string;
}

export interface Coupon {
  code: string;
  title: string;
  description: string;
  discountType: 'FLAT' | 'PERCENT';
  discountValue: number; // paise for FLAT, percent for PERCENT
  maxDiscountPaise?: number;
  minOrderPaise: number;
  validUntil: string;
  platformCode?: string;
}

export interface OrderRecord {
  id: string;
  publicRef: string;
  restaurantId: string;
  restaurantName: string;
  restaurantAddress: string;
  restaurantPhone: string;
  platformId: string;
  platformName: string;
  orderingModel: OrderingModel;
  fulfillmentMode: FulfillmentMode;
  status: OrderStatus;
  createdAt: string;
  etaMinutes: number;
  scheduledSlot?: string;
  deliveryAddress: string;
  deliveryInstructions?: string;
  contactlessDelivery: boolean;
  verificationCode: string;
  items: CartItem[];
  subtotalPaise: number;
  discountPaise: number;
  packagingPaise: number;
  deliveryFeePaise: number;
  platformFeePaise: number;
  taxPaise: number;
  tipPaise: number;
  finalPayablePaise: number;
  paymentMethod: PaymentMethod;
  paymentStatus: 'PAID' | 'PENDING' | 'FAILED' | 'COD_DUE' | 'REFUNDED';
  couponCode?: string;
  rider?: {
    name: string;
    phone: string;
    rating: number;
    vehicleLabel: string;
    liveCoordinatesAvailable: boolean;
    lat?: number;
    lng?: number;
    isSimulated?: boolean;
  };
  timeline: {
    status: OrderStatus;
    label: string;
    timestamp?: string;
    completed: boolean;
    current?: boolean;
  }[];
  ratingSubmitted?: boolean;
  refundStatus?: {
    id: string;
    amountPaise: number;
    state: 'INITIATED' | 'PROCESSING' | 'CREDITED';
    updatedAt: string;
    reason: string;
  };
}

export interface AppNotification {
  id: string;
  title: string;
  body: string;
  category: 'ORDER' | 'OFFER' | 'ACCOUNT' | 'PLATFORM';
  createdAt: string;
  read: boolean;
  targetOrderId?: string;
}

export interface SupportTicket {
  id: string;
  orderId?: string;
  subject: string;
  category: 'MISSING_ITEM' | 'LATE_DELIVERY' | 'PAYMENT' | 'QUALITY' | 'GENERAL';
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED';
  createdAt: string;
  messages: { id: string; sender: 'CUSTOMER' | 'SUPPORT'; text: string; createdAt: string }[];
}

export interface RestaurantReview {
  id: string;
  restaurantId: string;
  authorName: string;
  rating: number;
  foodRating: number;
  deliveryRating?: number;
  comment: string;
  createdAt: string;
  verifiedOrder: boolean;
}

export type ScreenApprovalStatus =
  | 'Not Started'
  | 'In Progress'
  | 'Implemented'
  | 'Tested'
  | 'Blocked'
  | 'Awaiting Client Approval'
  | 'Approved';

export interface ScreenInventoryItem {
  id: string; // R001..R200
  group: 'A' | 'B' | 'C' | 'D' | 'E' | 'F' | 'G' | 'H' | 'I' | 'J';
  groupTitle: string;
  name: string;
  route: string;
  params?: Record<string, unknown>;
  sourceFile: string;
  mode: 'route' | 'state' | 'modal';
  status: ScreenApprovalStatus;
}
