import crypto from 'node:crypto';
import { hashPassword, verifyPassword } from '../db/mysql.js';
import { generateTotpSecret } from '../domain/mfa.js';
import type {
  Address,
  AuditLog,
  Cart,
  CheckoutQuote,
  ConnectorConnection,
  Coupon,
  DeliveryOffer,
  IdempotencyRecord,
  IntegrationConflict,
  LedgerJournal,
  MenuItem,
  Order,
  OutboxEvent,
  Outlet,
  RefundRecord,
  Reservation,
  ReservationHold,
  Review,
  RiderProfile,
  Session,
  SettlementBatch,
  SupportTicket,
  User,
  WalkInEntry,
  Zone,
} from '../types.js';

export const SUPER_ADMIN_ID = 'u_super_1';
export const SUPER_ADMIN_EMAIL = 'gajendra.rawat@snssystem.com';

/**
 * Builds the single platform super admin account.
 * Credentials come from env (SUPER_ADMIN_PASSWORD, SUPER_ADMIN_TOTP_SECRET) with local-sandbox fallbacks.
 * In production, set both env vars and rotate them; never ship the fallbacks.
 */
export function buildSuperAdminUser(createdAt: string): User {
  const password = process.env.SUPER_ADMIN_PASSWORD || 'SuperAdmin@2026';
  const secretFromEnv = process.env.SUPER_ADMIN_TOTP_SECRET;
  const mfaSecret = secretFromEnv || generateTotpSecret();
  if (!secretFromEnv && process.env.NODE_ENV !== 'test') {
    console.warn(`[super-admin] SUPER_ADMIN_TOTP_SECRET not set. Generated secret for ${SUPER_ADMIN_ID}: ${mfaSecret}`);
  }
  return {
    id: SUPER_ADMIN_ID,
    phoneE164: '+919800000001',
    name: 'Khana Khajana Super Admin',
    email: SUPER_ADMIN_EMAIL,
    passwordHash: hashPassword(password),
    roles: ['SUPER_ADMIN'],
    outletIds: [],
    locale: 'en',
    marketingOptIn: false,
    status: 'ACTIVE',
    mfaEnabled: true,
    mfaSecret,
    createdAt,
  };
}

/**
 * Makes sure the super admin exists and matches env credentials.
 * - Creates the account when missing (databases seeded before SUPER_ADMIN existed).
 * - When SUPER_ADMIN_PASSWORD / SUPER_ADMIN_TOTP_SECRET are set, env is the source of truth and
 *   the stored password hash / TOTP secret are re-synced to it.
 * Returns true when the stored record changed (caller should persist).
 */
export function ensureSuperAdminAccount(): boolean {
  const existing = Array.from(db.users.values()).find((u) => u.roles.includes('SUPER_ADMIN'));
  if (!existing) {
    db.users.set(SUPER_ADMIN_ID, buildSuperAdminUser(new Date().toISOString()));
    return true;
  }
  let changed = false;
  if (existing.email !== SUPER_ADMIN_EMAIL) {
    existing.email = SUPER_ADMIN_EMAIL;
    changed = true;
  }
  const envPassword = process.env.SUPER_ADMIN_PASSWORD;
  const envSecret = process.env.SUPER_ADMIN_TOTP_SECRET;
  if (envPassword && !verifyPassword(envPassword, existing.passwordHash)) {
    existing.passwordHash = hashPassword(envPassword);
    changed = true;
  }
  if (envSecret && existing.mfaSecret !== envSecret) {
    existing.mfaSecret = envSecret;
    changed = true;
  }
  if (!existing.mfaEnabled) {
    existing.mfaEnabled = true;
    changed = true;
  }
  return changed;
}

export class InMemoryDatabase {
  users = new Map<string, User>();
  sessions = new Map<string, Session>();
  otpChallenges = new Map<
    string,
    { phoneE164?: string; email?: string; code: string; expiresAt: number; attempts: number }
  >();
  /** Pending password+MFA logins waiting for a TOTP code (5 minute TTL). */
  mfaChallenges = new Map<string, { userId: string; expiresAt: number; attempts: number }>();
  /** Last accepted TOTP time-step per user, to block code replay within the drift window. */
  mfaLastStep = new Map<string, number>();
  zones = new Map<string, Zone>();
  addresses = new Map<string, Address>();
  outlets = new Map<string, Outlet>();
  menuItems = new Map<string, MenuItem>();
  favorites = new Map<string, Set<string>>();
  coupons = new Map<string, Coupon>();
  carts = new Map<string, Cart>();
  quotes = new Map<string, CheckoutQuote>();
  orders = new Map<string, Order>();
  deliveryOffers = new Map<string, DeliveryOffer>();
  riders = new Map<string, RiderProfile>();
  refunds = new Map<string, RefundRecord>();
  ledgerJournals: LedgerJournal[] = [];
  settlementBatches = new Map<string, SettlementBatch>();
  tickets = new Map<string, SupportTicket>();
  reviews: Review[] = [];
  reservationHolds = new Map<string, ReservationHold>();
  reservations = new Map<string, Reservation>();
  walkIns: WalkInEntry[] = [];
  connections = new Map<string, ConnectorConnection>();
  integrationConflicts = new Map<string, IntegrationConflict>();
  processedWebhookEvents = new Set<string>();
  auditLogs: AuditLog[] = [];
  outboxEvents: OutboxEvent[] = [];
  idempotencyKeys = new Map<string, IdempotencyRecord>();
  notifications = new Map<string, { id: string; title: string; body: string; read: boolean; createdAt: string }[]>();
  privacyRequests = new Map<string, { id: string; userId: string; type: 'EXPORT' | 'DELETE'; status: string; createdAt: string }>();

  constructor() {
    this.seed();
  }

  reset() {
    this.users.clear();
    this.sessions.clear();
    this.otpChallenges.clear();
    this.mfaChallenges.clear();
    this.mfaLastStep.clear();
    this.zones.clear();
    this.addresses.clear();
    this.outlets.clear();
    this.menuItems.clear();
    this.favorites.clear();
    this.coupons.clear();
    this.carts.clear();
    this.quotes.clear();
    this.orders.clear();
    this.deliveryOffers.clear();
    this.riders.clear();
    this.refunds.clear();
    this.ledgerJournals = [];
    this.settlementBatches.clear();
    this.tickets.clear();
    this.reviews = [];
    this.reservationHolds.clear();
    this.reservations.clear();
    this.walkIns = [];
    this.connections.clear();
    this.integrationConflicts.clear();
    this.processedWebhookEvents.clear();
    this.auditLogs = [];
    this.outboxEvents = [];
    this.idempotencyKeys.clear();
    this.notifications.clear();
    this.privacyRequests.clear();
    this.seed();
  }

  seed() {
    const now = new Date().toISOString();

    // Zones (Gwalior & Datia pilot candidates from blueprint)
    const zones: Zone[] = [
      { id: 'zone_gwl_central', city: 'Gwalior', name: 'City Centre & Lashkar', active: true, baseDeliveryFeeMinor: 2900, codEnabled: true, maxCodMinor: 150000 },
      { id: 'zone_gwl_morar', city: 'Gwalior', name: 'Morar & DD Nagar', active: true, baseDeliveryFeeMinor: 3500, codEnabled: true, maxCodMinor: 100000 },
      { id: 'zone_datia_core', city: 'Datia', name: 'Datia Town', active: true, baseDeliveryFeeMinor: 2500, codEnabled: true, maxCodMinor: 100000 },
      { id: 'zone_out_of_service', city: 'Other', name: 'Outside Pilot Zone', active: false, baseDeliveryFeeMinor: 0, codEnabled: false, maxCodMinor: 0 },
    ];
    zones.forEach((z) => this.zones.set(z.id, z));

    // Users across roles (seeded with scrypt-hashed demo passwords for client walkthroughs)
    const users: User[] = [
      {
        id: 'u_cust_1',
        phoneE164: '+919876543210',
        name: 'Aarav Sharma',
        email: 'aarav@khanakhajana.in',
        passwordHash: hashPassword('Customer@123'),
        roles: ['CUSTOMER'],
        outletIds: [],
        locale: 'en',
        marketingOptIn: false,
        status: 'ACTIVE',
        createdAt: now,
      },
      {
        id: 'u_partner_1',
        phoneE164: '+919811112222',
        name: 'Meera Joshi (Owner)',
        email: 'partner@khanakhajana.in',
        passwordHash: hashPassword('Partner@123'),
        roles: ['PARTNER_OWNER', 'PARTNER_KITCHEN'],
        outletIds: ['r1', 'r2', 'r3', 'r4', 'r5'],
        locale: 'en',
        marketingOptIn: false,
        status: 'ACTIVE',
        createdAt: now,
      },
      {
        id: 'u_rider_1',
        phoneE164: '+919833334444',
        name: 'Vikram Singh (Rider)',
        email: 'rider@khanakhajana.in',
        passwordHash: hashPassword('Rider@123'),
        roles: ['RIDER'],
        outletIds: [],
        locale: 'hi',
        marketingOptIn: false,
        status: 'ACTIVE',
        createdAt: now,
      },
      {
        id: 'u_ops_1',
        phoneE164: '+919855556666',
        name: 'Priya Verma (Ops & Finance)',
        email: 'admin@khanakhajana.in',
        passwordHash: hashPassword('Admin@123'),
        roles: ['OPS_ADMIN', 'DISPATCH', 'SUPPORT', 'FINANCE'],
        outletIds: [],
        locale: 'en',
        marketingOptIn: false,
        status: 'ACTIVE',
        createdAt: now,
      },
      {
        id: 'u_fin_2',
        phoneE164: '+919877778888',
        name: 'Rohan Kulkarni (Finance Approver)',
        email: 'finance@khanakhajana.in',
        passwordHash: hashPassword('Finance@123'),
        roles: ['FINANCE', 'OPS_ADMIN'],
        outletIds: [],
        locale: 'en',
        marketingOptIn: false,
        status: 'ACTIVE',
        createdAt: now,
      },
    ];
    users.push(buildSuperAdminUser(now));
    users.forEach((u) => this.users.set(u.id, u));

    // Customer Addresses
    const addresses: Address[] = [
      {
        id: 'addr_1',
        customerId: 'u_cust_1',
        label: 'Home',
        line1: '42 Patel Nagar, City Centre',
        landmark: 'Near DB Mall Gate 2',
        apartmentGate: 'Tower B, Flat 304',
        city: 'Gwalior',
        zoneId: 'zone_gwl_central',
        lat: 26.2124,
        lng: 78.1772,
        instructions: 'Ring bell once; leave with security if unavailable',
        serviceable: true,
        version: 1,
      },
      {
        id: 'addr_2',
        customerId: 'u_cust_1',
        label: 'Work',
        line1: 'Tech Park, University Road',
        landmark: 'Opposite Jiwaji University',
        city: 'Gwalior',
        zoneId: 'zone_gwl_central',
        lat: 26.2041,
        lng: 78.1965,
        instructions: 'Call at reception desk',
        serviceable: true,
        version: 1,
      },
      {
        id: 'addr_out',
        customerId: 'u_cust_1',
        label: 'Other',
        line1: 'Highway Bypass Km 18',
        landmark: 'Outside city limits',
        city: 'Outer Gwalior',
        zoneId: 'zone_out_of_service',
        lat: 26.35,
        lng: 78.35,
        serviceable: false,
        version: 1,
      },
    ];
    addresses.forEach((a) => this.addresses.set(a.id, a));

    // Outlets
    const outlets: Outlet[] = [
      {
        id: 'r1',
        restaurantId: 'rest_1',
        name: 'Gwalior Zaika',
        nameHi: 'ग्वालियर ज़ायका',
        cuisines: ['North Indian', 'Thali', 'Mughlai'],
        rating: 4.7,
        ratingCount: 342,
        eta: { minMinutes: 25, maxMinutes: 35 },
        deliveryFeeMinor: 2900,
        minOrderMinor: 14900,
        packagingFeeMinor: 1500,
        image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=900',
        city: 'Gwalior',
        zoneId: 'zone_gwl_central',
        address: 'Shop 12, City Centre, Gwalior',
        fssaiLicense: '11426010001234',
        hoursLabel: '11:00 AM – 11:00 PM',
        isOpen: true,
        pureVeg: false,
        fulfillmentModes: ['DELIVERY', 'PICKUP', 'DINE_IN'],
        sourceClass: 'FIRST_PARTY_POS',
        sourceLabel: 'Khana Khajana POS Connected',
        lastSyncedAt: now,
        offerBadge: '₹40 OFF on ₹249+ (KKWELCOME)',
        dineInEnabled: true,
        avgCostForTwoMinor: 65000,
        totalTableSeats: 28,
        seatingAreas: ['Indoor AC', 'Family Booth'],
        depositRequiredMinor: 0,
        cancellationPolicy: 'Free cancellation up to 60 minutes before booking time.',
        commissionBps: 1500,
      },
      {
        id: 'r2',
        restaurantId: 'rest_2',
        name: 'Dakshin Dosa House',
        nameHi: 'दक्षिण डोसा हाउस',
        cuisines: ['South Indian', 'Snacks'],
        rating: 4.6,
        ratingCount: 218,
        eta: { minMinutes: 20, maxMinutes: 30 },
        deliveryFeeMinor: 1900,
        minOrderMinor: 9900,
        packagingFeeMinor: 1000,
        image: 'https://images.unsplash.com/photo-1630383249896-424e482df921?w=900',
        city: 'Gwalior',
        zoneId: 'zone_gwl_central',
        address: 'Near Phoolbagh Chauraha, Lashkar, Gwalior',
        fssaiLicense: '11426010005678',
        hoursLabel: '8:00 AM – 10:30 PM',
        isOpen: true,
        pureVeg: true,
        fulfillmentModes: ['DELIVERY', 'PICKUP', 'DINE_IN'],
        sourceClass: 'FIRST_PARTY_POS',
        sourceLabel: 'Khana Khajana POS Connected',
        lastSyncedAt: now,
        offerBadge: 'Pure Veg · Fast Dispatch',
        dineInEnabled: true,
        avgCostForTwoMinor: 40000,
        totalTableSeats: 20,
        seatingAreas: ['Indoor AC', 'Courtyard'],
        depositRequiredMinor: 0,
        cancellationPolicy: 'Free cancellation up to 30 minutes before slot.',
        commissionBps: 1400,
      },
      {
        id: 'r3',
        restaurantId: 'rest_3',
        name: 'The Royal Biryani Pot',
        nameHi: 'रॉयल बिरयानी पॉट',
        cuisines: ['Biryani', 'Kebabs', 'North Indian'],
        rating: 4.8,
        ratingCount: 510,
        eta: { minMinutes: 30, maxMinutes: 42 },
        deliveryFeeMinor: 0,
        minOrderMinor: 19900,
        packagingFeeMinor: 2000,
        image: 'https://images.unsplash.com/photo-1563379091339-03246963d51a?w=900',
        city: 'Gwalior',
        zoneId: 'zone_gwl_central',
        address: 'Govindpuri Main Road, Gwalior',
        fssaiLicense: '11426010009012',
        hoursLabel: '12:00 PM – 11:30 PM',
        isOpen: true,
        pureVeg: false,
        fulfillmentModes: ['DELIVERY', 'PICKUP', 'DINE_IN'],
        sourceClass: 'INDEPENDENT_WEBSITE',
        sourceLabel: 'Direct Merchant API Connected',
        lastSyncedAt: now,
        offerBadge: 'Free Delivery · ₹50 OFF (BIRYANI50)',
        dineInEnabled: true,
        avgCostForTwoMinor: 80000,
        totalTableSeats: 16,
        seatingAreas: ['Indoor Dining', 'Rooftop'],
        depositRequiredMinor: 10000,
        cancellationPolicy: '₹100 refundable deposit if cancelled 2 hours prior.',
        commissionBps: 1600,
      },
      {
        id: 'r4',
        restaurantId: 'rest_4',
        name: 'Annapurna Rasoi',
        nameHi: 'अन्नपूर्णा रसोई',
        cuisines: ['Thali', 'Homestyle', 'North Indian'],
        rating: 4.5,
        ratingCount: 164,
        eta: { minMinutes: 22, maxMinutes: 32 },
        deliveryFeeMinor: 1500,
        minOrderMinor: 9900,
        packagingFeeMinor: 1000,
        image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=900',
        city: 'Gwalior',
        zoneId: 'zone_gwl_central',
        address: 'Patel Nagar Market, Gwalior',
        fssaiLicense: '11426010003456',
        hoursLabel: '11:00 AM – 10:00 PM',
        isOpen: true,
        pureVeg: true,
        fulfillmentModes: ['DELIVERY', 'PICKUP'],
        sourceClass: 'FIRST_PARTY_POS',
        sourceLabel: 'Khana Khajana POS Connected',
        lastSyncedAt: now,
        offerBadge: 'Budget Lunch Specials',
        dineInEnabled: false,
        avgCostForTwoMinor: 32000,
        totalTableSeats: 0,
        seatingAreas: [],
        depositRequiredMinor: 0,
        cancellationPolicy: 'Delivery & pickup only.',
        commissionBps: 1200,
      },
      {
        id: 'r5',
        restaurantId: 'rest_5',
        name: 'Chambal Chaat & Sweets',
        nameHi: 'चंबल चाट और मिठाई',
        cuisines: ['Snacks', 'Sweets', 'Street Food'],
        rating: 4.4,
        ratingCount: 95,
        eta: { minMinutes: 18, maxMinutes: 28 },
        deliveryFeeMinor: 2000,
        minOrderMinor: 9900,
        packagingFeeMinor: 1000,
        image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=900',
        city: 'Gwalior',
        zoneId: 'zone_gwl_central',
        address: 'Sarafa Bazaar, Lashkar, Gwalior',
        fssaiLicense: '11426010007890',
        hoursLabel: '10:00 AM – 9:30 PM',
        isOpen: true,
        pureVeg: true,
        fulfillmentModes: ['DELIVERY', 'PICKUP'],
        sourceClass: 'THIRD_PARTY_PLATFORM',
        sourceLabel: 'Authorized Partner Network',
        lastSyncedAt: now,
        dineInEnabled: false,
        avgCostForTwoMinor: 25000,
        totalTableSeats: 0,
        seatingAreas: [],
        depositRequiredMinor: 0,
        cancellationPolicy: 'Delivery & pickup only.',
        commissionBps: 1500,
      },
    ];
    outlets.forEach((o) => this.outlets.set(o.id, o));

    // Menu Items with Variants & Modifier Groups (min/max)
    const items: MenuItem[] = [
      {
        id: 'm1',
        outletId: 'r1',
        categoryId: 'cat_thali',
        categoryName: 'Thali & Combos',
        name: 'Paneer Tikka Deluxe Thali',
        nameHi: 'पनीर टिक्का डीलक्स थाली',
        description: 'Smoky paneer tikka, dal makhani, jeera rice, 2 butter rotis, raita & gulab jamun.',
        dietLabel: 'VEG',
        priceMinor: 24900,
        currency: 'INR',
        available: true,
        image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=700',
        allergenNotice: 'Contains dairy and wheat gluten (supplied by restaurant).',
        variants: [
          { id: 'v1_reg', label: 'Regular Thali', priceDeltaMinor: 0, available: true },
          { id: 'v1_jumbo', label: 'Maharaja Thali (+1 Naan & Sweet)', priceDeltaMinor: 6000, available: true },
        ],
        modifierGroups: [
          {
            id: 'mg_bread',
            label: 'Choose your bread',
            required: true,
            minSelect: 1,
            maxSelect: 1,
            options: [
              { id: 'mo_roti', label: '2 Butter Tandoori Roti', priceDeltaMinor: 0, available: true },
              { id: 'mo_naan', label: '2 Garlic Butter Naan', priceDeltaMinor: 3000, available: true },
            ],
          },
          {
            id: 'mg_addons',
            label: 'Optional Add-ons',
            required: false,
            minSelect: 0,
            maxSelect: 2,
            options: [
              { id: 'mo_chaas', label: 'Masala Chaas (250ml)', priceDeltaMinor: 4000, available: true },
              { id: 'mo_papad', label: 'Roasted Papad (2 pcs)', priceDeltaMinor: 2000, available: true },
            ],
          },
        ],
        version: 1,
      },
      {
        id: 'm2',
        outletId: 'r1',
        categoryId: 'cat_mains',
        categoryName: 'Main Course',
        name: 'Butter Chicken Rice Bowl',
        nameHi: 'बटर चिकन राइस बाउल',
        description: 'Tandoori chicken simmered in velvety tomato-fenugreek gravy over fragrant basmati rice.',
        dietLabel: 'NON_VEG',
        priceMinor: 28900,
        currency: 'INR',
        available: true,
        image: 'https://images.unsplash.com/photo-1603894584373-5ac82b2ae398?w=700',
        allergenNotice: 'Contains dairy and cashews.',
        variants: [
          { id: 'v2_std', label: 'Single Bowl', priceDeltaMinor: 0, available: true },
          { id: 'v2_lg', label: 'Large Bowl', priceDeltaMinor: 8000, available: true },
        ],
        modifierGroups: [],
        version: 1,
      },
      {
        id: 'm3',
        outletId: 'r1',
        categoryId: 'cat_mains',
        categoryName: 'Main Course',
        name: 'Dal Tadka & Jeera Rice',
        nameHi: 'दाल तड़का और जीरा राइस',
        description: 'Yellow lentils tempered with desi ghee, cumin and roasted garlic, paired with jeera rice.',
        dietLabel: 'VEG',
        priceMinor: 16900,
        currency: 'INR',
        available: true,
        image: 'https://images.unsplash.com/photo-1585937421612-70a008356fbe?w=700',
        variants: [],
        modifierGroups: [],
        version: 1,
      },
      {
        id: 'm4',
        outletId: 'r2',
        categoryId: 'cat_dosa',
        categoryName: 'Crisp Dosas',
        name: 'Ghee Roast Masala Dosa',
        nameHi: 'घी रोस्ट मसाला डोसा',
        description: 'Golden fermented rice crepe roasted in pure ghee with spiced potato filling, sambar & 3 chutneys.',
        dietLabel: 'VEG',
        priceMinor: 14900,
        currency: 'INR',
        available: true,
        image: 'https://images.unsplash.com/photo-1630383249896-424e482df921?w=700',
        variants: [],
        modifierGroups: [
          {
            id: 'mg_dosa_extra',
            label: 'Add-ons',
            required: false,
            minSelect: 0,
            maxSelect: 2,
            options: [
              { id: 'mo_podi', label: 'Extra Gunpowder Podi', priceDeltaMinor: 2500, available: true },
              { id: 'mo_coffee', label: 'Madras Filter Coffee', priceDeltaMinor: 4900, available: true },
            ],
          },
        ],
        version: 1,
      },
      {
        id: 'm5',
        outletId: 'r2',
        categoryId: 'cat_idli',
        categoryName: 'Idli & Vada',
        name: 'Idli Vada Sambar Combo',
        nameHi: 'इडली वड़ा सांबर कॉम्बो',
        description: '2 fluffy steamed idlis and 1 crispy medu vada served with hot drumstick sambar.',
        dietLabel: 'VEG',
        priceMinor: 11900,
        currency: 'INR',
        available: true,
        image: 'https://images.unsplash.com/photo-1589301760014-d929f3979dbc?w=700',
        variants: [],
        modifierGroups: [],
        version: 1,
      },
      {
        id: 'm6',
        outletId: 'r3',
        categoryId: 'cat_biryani',
        categoryName: 'Handi Dum Biryani',
        name: 'Hyderabadi Chicken Dum Biryani',
        nameHi: 'हैदराबादी चिकन दम बिरयानी',
        description: 'Slow-cooked saffron basmati rice layered with marinated chicken, mint and caramelized onions.',
        dietLabel: 'NON_VEG',
        priceMinor: 27900,
        currency: 'INR',
        available: true,
        image: 'https://images.unsplash.com/photo-1563379091339-03246963d51a?w=700',
        variants: [
          { id: 'v6_solo', label: 'Solo Handi (500g)', priceDeltaMinor: 0, available: true },
          { id: 'v6_fam', label: 'Family Handi (1kg)', priceDeltaMinor: 22000, available: true },
        ],
        modifierGroups: [
          {
            id: 'mg_spice',
            label: 'Spice level',
            required: true,
            minSelect: 1,
            maxSelect: 1,
            options: [
              { id: 'mo_mild', label: 'Mild & Aromatic', priceDeltaMinor: 0, available: true },
              { id: 'mo_med', label: 'Classic Hyderabadi', priceDeltaMinor: 0, available: true },
              { id: 'mo_hot', label: 'Extra Spicy', priceDeltaMinor: 0, available: true },
            ],
          },
        ],
        version: 1,
      },
      {
        id: 'm7',
        outletId: 'r3',
        categoryId: 'cat_biryani',
        categoryName: 'Handi Dum Biryani',
        name: 'Subz Paneer Dum Biryani',
        nameHi: 'सब्ज़ पनीर दम बिरयानी',
        description: 'Fragrant basmati rice dum-cooked with roasted paneer cubes, vegetables and burani raita.',
        dietLabel: 'VEG',
        priceMinor: 23900,
        currency: 'INR',
        available: true,
        image: 'https://images.unsplash.com/photo-1563379091339-03246963d51a?w=700',
        variants: [],
        modifierGroups: [],
        version: 1,
      },
      {
        id: 'm8',
        outletId: 'r4',
        categoryId: 'cat_homestyle',
        categoryName: 'Homestyle Meals',
        name: 'Ghar Jaisa Veg Thali',
        nameHi: 'घर जैसा वेज थाली',
        description: 'Dal fry, seasonal sabzi, 4 tawa phulkas, steamed rice and fresh green salad.',
        dietLabel: 'VEG',
        priceMinor: 14900,
        currency: 'INR',
        available: true,
        image: 'https://images.unsplash.com/photo-1546833999-b9f581a1996d?w=700',
        variants: [],
        modifierGroups: [],
        version: 1,
      },
      {
        id: 'm9',
        outletId: 'r5',
        categoryId: 'cat_snacks',
        categoryName: 'Chaat & Snacks',
        name: 'Bedai Sabzi & Jalebi Plate',
        nameHi: 'बेड़ई सब्ज़ी और जलेबी प्लेट',
        description: 'Gwalior favourite crisp stuffed bedai with spicy aloo sabzi and hot desi ghee jalebi.',
        dietLabel: 'VEG',
        priceMinor: 10900,
        currency: 'INR',
        available: true,
        image: 'https://images.unsplash.com/photo-1601050690597-df0568f70950?w=700',
        variants: [],
        modifierGroups: [],
        version: 1,
      },
    ];
    items.forEach((item) => this.menuItems.set(item.id, item));

    // Coupons
    const coupons: Coupon[] = [
      {
        code: 'KKWELCOME',
        title: '₹40 off your meal',
        description: 'Platform-funded welcome offer on orders ₹249 and above.',
        fundingParty: 'PLATFORM',
        minSpendMinor: 24900,
        discountType: 'FLAT',
        discountValue: 4000,
        maxDiscountMinor: 4000,
        maxUses: 500,
        usedCount: 12,
        expiresAt: '2027-12-31T23:59:59Z',
        active: true,
      },
      {
        code: 'BIRYANI50',
        title: '₹50 off at The Royal Biryani Pot',
        description: 'Restaurant-funded offer on orders ₹250 and above.',
        fundingParty: 'RESTAURANT',
        minSpendMinor: 25000,
        discountType: 'FLAT',
        discountValue: 5000,
        maxDiscountMinor: 5000,
        maxUses: 200,
        usedCount: 5,
        outletIds: ['r3'],
        expiresAt: '2027-12-31T23:59:59Z',
        active: true,
      },
      {
        code: 'SAVE10',
        title: '10% off up to ₹60',
        description: 'Valid on orders ₹199 and above across all Gwalior outlets.',
        fundingParty: 'PLATFORM',
        minSpendMinor: 19900,
        discountType: 'PERCENT',
        discountValue: 10,
        maxDiscountMinor: 6000,
        maxUses: 1000,
        usedCount: 44,
        expiresAt: '2027-12-31T23:59:59Z',
        active: true,
      },
    ];
    coupons.forEach((c) => this.coupons.set(c.code, c));

    // Rider
    this.riders.set('rider_1', {
      id: 'rider_1',
      userId: 'u_rider_1',
      name: 'Vikram Singh',
      city: 'Gwalior',
      zoneId: 'zone_gwl_central',
      vehicle: 'Two-Wheeler · MP07-AB-4321',
      online: true,
      approved: true,
      activeOrderId: null,
      earningsMinor: 48500,
      cashCollectedMinor: 0,
      completedDeliveries: 14,
      lastLocation: { lat: 26.214, lng: 78.181, updatedAt: now },
    });

    // Connected Marketplace Connectors (3 classes from 09-CONNECTED-MARKETPLACE-AND-RESERVATIONS.md)
    const connections: ConnectorConnection[] = [
      {
        id: 'conn_pos_r1',
        providerKey: 'khana-khajana-pos',
        providerName: 'Khana Khajana First-Party POS/KOT',
        connectorClass: 'FIRST_PARTY_POS',
        outletId: 'r1',
        outletName: 'Gwalior Zaika',
        endpointHost: 'pos-internal.khanakhajana.in',
        status: 'ACTIVE',
        capabilities: [
          'catalog_read',
          'availability_read',
          'quote',
          'order_create',
          'order_status',
          'table_availability',
          'reservation_hold',
          'reservation_create',
          'reservation_cancel',
        ],
        lastSyncAt: now,
        syncLagSeconds: 4,
        errorCount: 0,
        pendingOrders: 0,
        webhookSecretHash: crypto.createHash('sha256').update('kk_pos_sandbox_secret').digest('hex'),
      },
      {
        id: 'conn_web_r3',
        providerKey: 'woocommerce-rest-v3',
        providerName: 'Independent Website Connector (Merchant API)',
        connectorClass: 'INDEPENDENT_WEBSITE',
        outletId: 'r3',
        outletName: 'The Royal Biryani Pot',
        endpointHost: 'orders.royalbiryanipot.in',
        status: 'ACTIVE',
        capabilities: ['catalog_read', 'availability_read', 'quote', 'order_create', 'order_status', 'reservation_create'],
        lastSyncAt: now,
        syncLagSeconds: 18,
        errorCount: 0,
        pendingOrders: 0,
        webhookSecretHash: crypto.createHash('sha256').update('merchant_web_sandbox_secret').digest('hex'),
      },
      {
        id: 'conn_ext_r5',
        providerKey: 'ondc-retail-fb',
        providerName: 'Authorized External Platform Adapter (ONDC Sandbox)',
        connectorClass: 'THIRD_PARTY_PLATFORM',
        outletId: 'r5',
        outletName: 'Chambal Chaat & Sweets',
        endpointHost: 'sandbox.ondc-adapter.khanakhajana.in',
        status: 'PAUSED',
        capabilities: ['catalog_read', 'deep_link'],
        lastSyncAt: now,
        syncLagSeconds: 120,
        errorCount: 1,
        pendingOrders: 0,
        webhookSecretHash: crypto.createHash('sha256').update('ext_platform_sandbox_secret').digest('hex'),
      },
    ];
    connections.forEach((c) => this.connections.set(c.id, c));

    // Seed one open integration conflict for Ops visibility
    this.integrationConflicts.set('conf_1', {
      id: 'conf_1',
      connectionId: 'conn_web_r3',
      outletId: 'r3',
      type: 'PRICE_MISMATCH',
      summary: 'Merchant website reported Subz Paneer Dum Biryani at ₹249 vs canonical ₹239. Awaiting review.',
      status: 'OPEN',
      createdAt: now,
    });

    // Seed notifications for demo customer
    this.notifications.set('u_cust_1', [
      {
        id: 'notif_1',
        title: 'Welcome to Khana Khajana',
        body: 'Use code KKWELCOME for ₹40 off orders ₹249+ from verified local restaurants.',
        read: false,
        createdAt: now,
      },
    ]);
  }
}

export const db = new InMemoryDatabase();
