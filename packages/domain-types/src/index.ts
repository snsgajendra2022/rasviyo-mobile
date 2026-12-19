/**
 * Khana Khajana — Shared Domain Types & Money Helpers (Blueprint 03, 04, 09)
 * All money values are integer minor units (paise, 100 paise = ₹1 INR).
 */

export type CurrencyCode = 'INR';
export type Locale = 'en' | 'hi';

export type UserRole =
  | 'CUSTOMER'
  | 'PARTNER_OWNER'
  | 'PARTNER_MANAGER'
  | 'PARTNER_KITCHEN'
  | 'RIDER'
  | 'OPS_ADMIN'
  | 'DISPATCH'
  | 'SUPPORT'
  | 'FINANCE';

export type DietLabel = 'VEG' | 'NON_VEG' | 'EGG';
export type FulfillmentMode = 'DELIVERY' | 'PICKUP' | 'DINE_IN';
export type PaymentMethod = 'UPI' | 'CARD' | 'COD';

export type OrderState =
  | 'DRAFT'
  | 'PAYMENT_PENDING'
  | 'SUBMITTED'
  | 'ACCEPTED'
  | 'PREPARING'
  | 'READY_FOR_PICKUP'
  | 'PICKED_UP'
  | 'DELIVERED'
  | 'CANCELLED'
  | 'REJECTED'
  | 'EXPIRED'
  | 'DELIVERY_FAILED';

export type PaymentState =
  | 'NOT_STARTED'
  | 'PENDING'
  | 'AUTHORIZED'
  | 'CAPTURED'
  | 'FAILED'
  | 'EXPIRED'
  | 'VOIDED'
  | 'PARTIALLY_REFUNDED'
  | 'FULLY_REFUNDED'
  | 'COD_DUE'
  | 'COD_COLLECTED'
  | 'COD_FAILED';

export type DeliveryState =
  | 'NOT_REQUIRED'
  | 'UNASSIGNED'
  | 'OFFERING'
  | 'ASSIGNED'
  | 'AT_PICKUP'
  | 'PICKED_UP'
  | 'AT_DROPOFF'
  | 'DELIVERED'
  | 'REASSIGNING'
  | 'DELIVERY_FAILED';

export type SettlementState =
  | 'ACCRUED'
  | 'ELIGIBLE'
  | 'BATCHED'
  | 'APPROVAL_PENDING'
  | 'INITIATED'
  | 'PROCESSING'
  | 'SETTLED'
  | 'FAILED'
  | 'DISPUTED';

export type ReservationStatus =
  | 'REQUESTED'
  | 'HOLD_ACTIVE'
  | 'CONFIRMATION_PENDING'
  | 'CONFIRMED'
  | 'ARRIVED'
  | 'SEATED'
  | 'COMPLETED'
  | 'DECLINED'
  | 'HOLD_EXPIRED'
  | 'CANCELLED'
  | 'NO_SHOW';

export type ConnectorClass =
  | 'FIRST_PARTY_POS'
  | 'INDEPENDENT_WEBSITE'
  | 'THIRD_PARTY_PLATFORM';

export type ConnectorSyncState =
  | 'NOT_REQUIRED'
  | 'QUEUED'
  | 'SENDING'
  | 'ACK_PENDING'
  | 'SYNCED'
  | 'RETRYABLE_FAILED'
  | 'RECONCILIATION_REQUIRED'
  | 'REJECTED'
  | 'REVOKED';

export interface ApiMeta {
  requestId: string;
  nextCursor?: string | null;
}

export interface ApiSuccess<T> {
  data: T;
  meta: ApiMeta;
}

export interface ApiErrorPayload {
  error: {
    code: string;
    message: string;
    details?: Record<string, unknown>;
    requestId: string;
    retryable: boolean;
  };
}

export interface MoneyComponent {
  kind: 'ITEMS' | 'PACKAGING' | 'DELIVERY' | 'PLATFORM_FEE' | 'TAX' | 'DISCOUNT' | 'TIP';
  label: string;
  amountMinor: number;
  fundingParty?: 'PLATFORM' | 'RESTAURANT' | 'CUSTOMER';
}

export interface EtaRange {
  minMinutes: number;
  maxMinutes: number;
}

export interface Address {
  id: string;
  customerId: string;
  label: 'Home' | 'Work' | 'Other';
  line1: string;
  landmark?: string;
  apartmentGate?: string;
  city: string;
  zoneId: string;
  lat: number;
  lng: number;
  instructions?: string;
  serviceable: boolean;
  version: number;
}

export interface ItemVariant {
  id: string;
  label: string;
  priceDeltaMinor: number;
  available: boolean;
}

export interface ModifierOption {
  id: string;
  label: string;
  priceDeltaMinor: number;
  available: boolean;
}

export interface ModifierGroup {
  id: string;
  label: string;
  required: boolean;
  minSelect: number;
  maxSelect: number;
  options: ModifierOption[];
}

export interface MenuItem {
  id: string;
  outletId: string;
  categoryId: string;
  categoryName: string;
  name: string;
  nameHi?: string;
  description: string;
  dietLabel: DietLabel;
  priceMinor: number;
  currency: CurrencyCode;
  available: boolean;
  image: string;
  allergenNotice?: string;
  variants: ItemVariant[];
  modifierGroups: ModifierGroup[];
  version: number;
}

export interface OutletSummary {
  id: string;
  restaurantId: string;
  name: string;
  nameHi?: string;
  cuisines: string[];
  rating: number | null;
  ratingCount: number;
  eta: EtaRange;
  deliveryFeeMinor: number;
  minOrderMinor: number;
  packagingFeeMinor: number;
  image: string;
  city: string;
  zoneId: string;
  address: string;
  fssaiLicense: string;
  isOpen: boolean;
  pausedReason?: string;
  pureVeg: boolean;
  fulfillmentModes: FulfillmentMode[];
  sourceClass: ConnectorClass;
  sourceLabel: string;
  lastSyncedAt: string;
  offerBadge?: string;
  dineInEnabled: boolean;
  avgCostForTwoMinor?: number;
}

export interface CartLine {
  id: string;
  itemId: string;
  name: string;
  dietLabel: DietLabel;
  variantId?: string;
  variantLabel?: string;
  modifierOptionIds: string[];
  modifierLabels: string[];
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
  notes?: string;
}

export interface Cart {
  id: string;
  customerId: string;
  outletId: string | null;
  outletName: string | null;
  addressId: string | null;
  couponCode: string | null;
  lines: CartLine[];
  subtotalMinor: number;
  version: number;
}

export interface CheckoutQuote {
  quoteId: string;
  cartId: string;
  cartVersion: number;
  outletId: string;
  addressId: string | null;
  fulfillmentMode: FulfillmentMode;
  paymentMethod: PaymentMethod;
  currency: CurrencyCode;
  components: MoneyComponent[];
  totalMinor: number;
  expiresAt: string;
  eta: EtaRange;
  rulesVersion: string;
  codEligible: boolean;
  codIneligibleReason?: string;
  couponApplied?: string | null;
  priceChanged?: boolean;
  previousTotalMinor?: number;
}

export interface OrderEvent {
  id: string;
  sequence: number;
  type: string;
  oldState: OrderState | null;
  newState: OrderState;
  actorRole: UserRole;
  reason?: string;
  createdAt: string;
}

export interface Order {
  id: string;
  publicRef: string;
  customerId: string;
  outletId: string;
  outletName: string;
  quoteId: string;
  orderState: OrderState;
  paymentState: PaymentState;
  deliveryState: DeliveryState;
  fulfillmentMode: FulfillmentMode;
  paymentMethod: PaymentMethod;
  currency: CurrencyCode;
  lines: CartLine[];
  components: MoneyComponent[];
  totalMinor: number;
  eta: EtaRange;
  addressSnapshot: {
    label: string;
    line1: string;
    landmark?: string;
    instructions?: string;
  } | null;
  deliveryNotes?: string;
  deliveryOtp?: string;
  pickupCode?: string;
  assignedRiderId?: string | null;
  assignedRiderName?: string | null;
  riderLastLocation?: { lat: number; lng: number; updatedAt: string; stale: boolean } | null;
  connectorSyncState: ConnectorSyncState;
  externalOrderId?: string | null;
  sourceClass: ConnectorClass;
  events: OrderEvent[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface ReservationSlot {
  slotId: string;
  outletId: string;
  startAt: string;
  endAt: string;
  label: string;
  availableSeats: number;
  depositRequiredMinor: number;
  seatingAreas: string[];
  cancellationPolicy: string;
}

export interface Reservation {
  id: string;
  publicRef: string;
  customerId: string;
  guestName: string;
  guestPhoneMasked: string;
  outletId: string;
  outletName: string;
  startAt: string;
  endAt: string;
  timezone: string;
  partySize: number;
  seatingPreference?: string;
  notes?: string;
  status: ReservationStatus;
  confirmationCode?: string;
  depositMinor: number;
  depositStatus: 'NOT_REQUIRED' | 'PENDING' | 'PAID' | 'REFUNDED';
  cancellationPolicy: string;
  sourceClass: ConnectorClass;
  externalReservationId?: string | null;
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface SupportTicket {
  id: string;
  orderId?: string;
  reservationId?: string;
  category: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'ESCALATED';
  messages: {
    id: string;
    authorRole: UserRole;
    body: string;
    createdAt: string;
  }[];
  createdAt: string;
}

export interface ConnectorConnection {
  id: string;
  providerKey: string;
  providerName: string;
  connectorClass: ConnectorClass;
  outletId: string;
  outletName: string;
  endpointHost: string;
  status: 'ACTIVE' | 'PAUSED' | 'REVOKED' | 'ERROR';
  capabilities: string[];
  lastSyncAt: string;
  syncLagSeconds: number;
  errorCount: number;
  pendingOrders: number;
}

/**
 * Format integer minor units (paise) into Indian Rupee display string.
 * e.g. 34000 -> "₹340", 34050 -> "₹340.50", -2000 -> "−₹20"
 */
export function formatINR(amountMinor: number): string {
  const negative = amountMinor < 0;
  const absMinor = Math.abs(Math.round(amountMinor));
  const rupees = Math.floor(absMinor / 100);
  const paise = absMinor % 100;
  const formattedRupees = rupees.toLocaleString('en-IN');
  const suffix = paise > 0 ? `.${String(paise).padStart(2, '0')}` : '';
  return `${negative ? '−' : ''}₹${formattedRupees}${suffix}`;
}
