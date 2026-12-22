export type CurrencyCode = 'INR';
export type UserRole =
  | 'CUSTOMER'
  | 'PARTNER_OWNER'
  | 'PARTNER_MANAGER'
  | 'PARTNER_KITCHEN'
  | 'RIDER'
  | 'SUPER_ADMIN'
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

export interface User {
  id: string;
  phoneE164: string;
  name: string;
  email?: string;
  passwordHash?: string;
  roles: UserRole[];
  outletIds: string[];
  locale: 'en' | 'hi';
  marketingOptIn: boolean;
  status: 'ACTIVE' | 'DELETION_REQUESTED';
  /** TOTP (RFC 6238) second factor. Required for SUPER_ADMIN. Never returned to clients. */
  mfaEnabled?: boolean;
  mfaSecret?: string;
  createdAt: string;
}

export interface Session {
  token: string;
  refreshToken: string;
  userId: string;
  expiresAt: string;
  revokedAt?: string;
}

export interface Zone {
  id: string;
  city: string;
  name: string;
  active: boolean;
  baseDeliveryFeeMinor: number;
  codEnabled: boolean;
  maxCodMinor: number;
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

export interface Outlet {
  id: string;
  restaurantId: string;
  name: string;
  nameHi?: string;
  cuisines: string[];
  rating: number | null;
  ratingCount: number;
  eta: { minMinutes: number; maxMinutes: number };
  deliveryFeeMinor: number;
  minOrderMinor: number;
  packagingFeeMinor: number;
  image: string;
  city: string;
  zoneId: string;
  address: string;
  lat?: number;
  lng?: number;
  fssaiLicense: string;
  hoursLabel: string;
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
  totalTableSeats: number;
  seatingAreas: string[];
  depositRequiredMinor: number;
  cancellationPolicy: string;
  commissionBps: number;
}

export interface Coupon {
  code: string;
  title: string;
  description: string;
  fundingParty: 'PLATFORM' | 'RESTAURANT';
  minSpendMinor: number;
  discountType: 'FLAT' | 'PERCENT';
  discountValue: number;
  maxDiscountMinor: number;
  maxUses: number;
  usedCount: number;
  outletIds?: string[];
  expiresAt: string;
  active: boolean;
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

export interface MoneyComponent {
  kind: 'ITEMS' | 'PACKAGING' | 'DELIVERY' | 'PLATFORM_FEE' | 'TAX' | 'DISCOUNT' | 'TIP';
  label: string;
  amountMinor: number;
  fundingParty?: 'PLATFORM' | 'RESTAURANT' | 'CUSTOMER';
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
  eta: { minMinutes: number; maxMinutes: number };
  rulesVersion: string;
  codEligible: boolean;
  codIneligibleReason?: string;
  couponApplied?: string | null;
  consumedByOrderId?: string;
  fingerprint: string;
}

export interface OrderEvent {
  id: string;
  sequence: number;
  type: string;
  oldState: OrderState | null;
  newState: OrderState;
  actorRole: UserRole;
  actorId: string;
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
  capturedMinor: number;
  refundedMinor: number;
  eta: { minMinutes: number; maxMinutes: number };
  addressSnapshot: {
    label: string;
    line1: string;
    landmark?: string;
    instructions?: string;
    lat?: number;
    lng?: number;
    version?: number;
  } | null;
  deliveryNotes?: string;
  deliveryOtp: string;
  pickupCode: string;
  assignedRiderId: string | null;
  assignedRiderName: string | null;
  riderLastLocation: { lat: number; lng: number; updatedAt: string; stale: boolean } | null;
  connectorSyncState: ConnectorSyncState;
  externalOrderId: string | null;
  sourceClass: ConnectorClass;
  events: OrderEvent[];
  version: number;
  createdAt: string;
  updatedAt: string;
}

export interface DeliveryOffer {
  id: string;
  orderId: string;
  publicRef: string;
  outletName: string;
  pickupArea: string;
  dropArea: string;
  distanceKm: number;
  payoutMinor: number;
  riderId: string | null;
  state: 'OPEN' | 'ACCEPTED' | 'DECLINED' | 'EXPIRED';
  expiresAt: string;
  createdAt: string;
}

export interface RiderProfile {
  id: string;
  userId: string;
  name: string;
  city: string;
  zoneId: string;
  vehicle: string;
  online: boolean;
  approved: boolean;
  activeOrderId: string | null;
  earningsMinor: number;
  cashCollectedMinor: number;
  completedDeliveries: number;
  lastLocation: { lat: number; lng: number; updatedAt: string } | null;
}

export interface RefundRecord {
  id: string;
  orderId: string;
  amountMinor: number;
  reason: string;
  requestedBy: string;
  approvedBy: string | null;
  state: 'PENDING' | 'PROCESSING' | 'SUCCEEDED' | 'FAILED';
  providerRef: string;
  createdAt: string;
}

export interface LedgerEntry {
  account: string;
  debitMinor: number;
  creditMinor: number;
  currency: CurrencyCode;
}

export interface LedgerJournal {
  id: string;
  sourceType: 'ORDER_CAPTURE' | 'COD_COLLECT' | 'REFUND' | 'SETTLEMENT' | 'RESERVATION_DEPOSIT';
  sourceId: string;
  eventId: string;
  entries: LedgerEntry[];
  postedAt: string;
}

export interface SettlementBatch {
  id: string;
  entityKind: 'RESTAURANT' | 'RIDER';
  entityId: string;
  entityName: string;
  period: string;
  amountMinor: number;
  createdBy: string;
  approvedBy: string | null;
  state: 'APPROVAL_PENDING' | 'INITIATED' | 'SETTLED';
  createdAt: string;
}

export interface SupportTicket {
  id: string;
  customerId: string;
  orderId?: string;
  reservationId?: string;
  category: string;
  status: 'OPEN' | 'IN_PROGRESS' | 'RESOLVED' | 'ESCALATED';
  messages: {
    id: string;
    authorId: string;
    authorRole: UserRole;
    body: string;
    createdAt: string;
  }[];
  createdAt: string;
}

export interface Review {
  id: string;
  orderId: string;
  outletId: string;
  customerId: string;
  foodRating: number;
  deliveryRating: number;
  comment?: string;
  createdAt: string;
}

export interface ReservationHold {
  id: string;
  outletId: string;
  customerId: string;
  date: string;
  slotLabel: string;
  startAt: string;
  endAt: string;
  partySize: number;
  seatingPreference?: string;
  expiresAt: string;
  status: 'ACTIVE' | 'CONSUMED' | 'EXPIRED';
}

export interface Reservation {
  id: string;
  publicRef: string;
  customerId: string;
  guestName: string;
  guestPhoneMasked: string;
  outletId: string;
  outletName: string;
  date: string;
  slotLabel: string;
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

export interface WalkInEntry {
  id: string;
  outletId: string;
  date: string;
  slotLabel: string;
  partySize: number;
  guestLabel: string;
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
  webhookSecretHash: string;
}

export interface IntegrationConflict {
  id: string;
  connectionId: string;
  outletId: string;
  type: 'PRICE_MISMATCH' | 'DUPLICATE_ITEM' | 'ORDER_STATUS_DIVERGENCE' | 'SLOT_CONFLICT';
  summary: string;
  status: 'OPEN' | 'RESOLVED';
  resolutionNote?: string;
  createdAt: string;
}

export interface AuditLog {
  id: string;
  actorId: string;
  actorRole: UserRole;
  action: string;
  objectId: string;
  reason?: string;
  requestId: string;
  createdAt: string;
}

export interface OutboxEvent {
  id: string;
  aggregateId: string;
  type: string;
  payload: Record<string, unknown>;
  createdAt: string;
}

export interface IdempotencyRecord {
  actorId: string;
  endpoint: string;
  key: string;
  requestHash: string;
  statusCode: number;
  responseBody: unknown;
  createdAt: string;
}
