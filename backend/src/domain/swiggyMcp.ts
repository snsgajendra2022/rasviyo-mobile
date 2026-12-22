import crypto from 'node:crypto';
import { decryptSecret, encryptSecret, maskSecret } from './secrets.js';
import { buildSwiggyOAuthPkceFlow } from './rasviyoConnectAdapters.js';

/**
 * Swiggy Builders Club — Official Model Context Protocol (MCP) Integration Engine
 * Specification: https://mcp.swiggy.com/builders/docs/build/
 *
 * Four Official MCP Servers (62 tools total) over Streamable HTTP (JSON-RPC 2.0) + OAuth 2.1 PKCE:
 * - Swiggy Food:      POST https://mcp.swiggy.com/food    (20 tools)
 * - Swiggy Instamart: POST https://mcp.swiggy.com/im      (16 tools)
 * - Swiggy Dineout:   POST https://mcp.swiggy.com/dineout (11 tools)
 * - Swiggy Scenes:    POST https://mcp.swiggy.com/scenes  (15 tools)
 */

export type SwiggyMcpServerId = 'food' | 'instamart' | 'dineout' | 'scenes';

export interface SwiggyMcpToolSpec {
  name: string;
  stage: string;
  description: string;
  sampleArgs: Record<string, unknown>;
}

export interface SwiggyMcpServerSpec {
  id: SwiggyMcpServerId;
  name: string;
  tagline: string;
  endpoint: string;
  docsUrl: string;
  toolCount: number;
  stages: string[];
  tools: SwiggyMcpToolSpec[];
}

export interface SwiggyMcpRecipe {
  id: string;
  title: string;
  category: 'FOOD' | 'GROCERIES' | 'PAYMENT' | 'DINEOUT' | 'COMBINED';
  summary: string;
  servers: SwiggyMcpServerId[];
  steps: {
    step: number;
    serverId: SwiggyMcpServerId;
    tool: string;
    purpose: string;
    sampleArgs: Record<string, unknown>;
  }[];
}

export const SWIGGY_MCP_SERVERS: SwiggyMcpServerSpec[] = [
  {
    id: 'food',
    name: 'Swiggy Food',
    tagline: 'Restaurant discovery, menus with variants & add-ons, coupons, UPI/COD ordering, and live delivery tracking across 5L+ restaurants.',
    endpoint: 'https://mcp.swiggy.com/food',
    docsUrl: 'https://mcp.swiggy.com/builders/docs/reference/food/',
    toolCount: 20,
    stages: ['Discover', 'Cart', 'Payment', 'Order', 'Track', 'Support'],
    tools: [
      { name: 'get_addresses', stage: 'Discover', description: 'List saved delivery addresses (paginated, 10 per page). Always call first to get addressId.', sampleArgs: { page: 1 } },
      { name: 'create_address', stage: 'Discover', description: 'Create a new delivery address for the authenticated user.', sampleArgs: { label: 'Office', addressLine: 'City Centre, Gwalior', pinCode: '474002' } },
      { name: 'delete_address', stage: 'Discover', description: 'Delete a saved delivery address.', sampleArgs: { addressId: 'addr_001' } },
      { name: 'search_restaurants', stage: 'Discover', description: 'Search restaurants for food delivery at a selected addressId.', sampleArgs: { addressId: 'addr_001', query: 'Biryani' } },
      { name: 'get_restaurant_menu', stage: 'Discover', description: 'Browse a restaurant menu as a compact, paginated list of categories and dishes.', sampleArgs: { restaurantId: 'rest_123', addressId: 'addr_001' } },
      { name: 'search_menu', stage: 'Discover', description: 'Search specific dishes and menu items across restaurants for food delivery.', sampleArgs: { addressId: 'addr_001', query: 'Paneer Tikka' } },
      { name: 'get_food_cart', stage: 'Cart', description: 'Get current food delivery cart with items and bill breakdown.', sampleArgs: { addressId: 'addr_001' } },
      { name: 'update_food_cart', stage: 'Cart', description: 'Add or update dishes, variants, and add-ons in the food delivery cart.', sampleArgs: { addressId: 'addr_001', restaurantId: 'rest_123', items: [{ menuItemId: 'dish_1', quantity: 1 }] } },
      { name: 'fetch_food_coupons', stage: 'Cart', description: 'Fetch available coupons and offers for the active food cart.', sampleArgs: { addressId: 'addr_001' } },
      { name: 'apply_food_coupon', stage: 'Cart', description: 'Apply a coupon code or discount to the active food delivery cart.', sampleArgs: { addressId: 'addr_001', couponCode: 'WELCOME50' } },
      { name: 'flush_food_cart', stage: 'Cart', description: 'Clear/empty the active food delivery cart.', sampleArgs: {} },
      { name: 'get_payment_options', stage: 'Payment', description: 'Fetch live payment methods (UPI, COD, Cards) available for the cart.', sampleArgs: {} },
      { name: 'check_payment_status', stage: 'Payment', description: 'Poll one payment-status iteration for an in-flight UPI payment.', sampleArgs: { orderId: 'ord_123' } },
      { name: 'confirm_order', stage: 'Payment', description: 'Confirm order after UPI payment succeeds (following PENDING_PAYMENT).', sampleArgs: { orderId: 'ord_123' } },
      { name: 'place_food_order', stage: 'Order', description: 'Place food delivery order (returns confirmed for COD or PENDING_PAYMENT for UPI).', sampleArgs: { addressId: 'addr_001', paymentMethod: 'COD' } },
      { name: 'get_food_orders', stage: 'Track', description: 'Fetch Food order history (active & past orders).', sampleArgs: { page: 1 } },
      { name: 'get_food_order_details', stage: 'Track', description: 'Get detailed breakdown of a specific food order.', sampleArgs: { orderId: 'ord_123' } },
      { name: 'track_food_order', stage: 'Track', description: 'Track live food delivery order status and rider progress.', sampleArgs: { orderId: 'ord_123' } },
      { name: 'get_food_delivery_status', stage: 'Track', description: 'Get structured delivery ETA and terminal delivery state for status polling.', sampleArgs: { orderId: 'ord_123' } },
      { name: 'report_error', stage: 'Support', description: 'Generate a structured error report for the Swiggy MCP team.', sampleArgs: { summary: 'Menu sync timeout' } },
    ],
  },
  {
    id: 'instamart',
    name: 'Swiggy Instamart',
    tagline: 'Quick-commerce groceries & essentials — 50k+ SKUs across 1,000+ Indian cities with cart, UPI/COD checkout, and live ETA tracking.',
    endpoint: 'https://mcp.swiggy.com/im',
    docsUrl: 'https://mcp.swiggy.com/builders/docs/reference/instamart/',
    toolCount: 16,
    stages: ['Discover', 'Cart', 'Payment', 'Order', 'Track', 'Support'],
    tools: [
      { name: 'get_addresses', stage: 'Discover', description: 'List saved delivery addresses (paginated).', sampleArgs: { page: 1 } },
      { name: 'create_address', stage: 'Discover', description: 'Create a new delivery address.', sampleArgs: { label: 'Home', addressLine: 'Gwalior', pinCode: '474002' } },
      { name: 'delete_address', stage: 'Discover', description: 'Delete a saved delivery address.', sampleArgs: { addressId: 'addr_001' } },
      { name: 'search_products', stage: 'Discover', description: 'Search groceries & essentials with pack-size variants at an address.', sampleArgs: { addressId: 'addr_001', query: 'Basmati Rice' } },
      { name: 'your_go_to_items', stage: 'Discover', description: 'Fetch frequently/recently ordered grocery items for the selected addressId.', sampleArgs: { addressId: 'addr_001' } },
      { name: 'get_cart', stage: 'Cart', description: 'Get current Instamart grocery cart and bill breakdown.', sampleArgs: { selectedAddressId: 'addr_001' } },
      { name: 'update_cart', stage: 'Cart', description: 'Supply the complete desired Instamart grocery item list.', sampleArgs: { selectedAddressId: 'addr_001', items: [{ spinId: 'sku_1', quantity: 1 }] } },
      { name: 'clear_cart', stage: 'Cart', description: 'Clear all items from the Instamart cart.', sampleArgs: {} },
      { name: 'get_payment_options', stage: 'Payment', description: 'Fetch live payment options for the Instamart cart.', sampleArgs: {} },
      { name: 'check_payment_status', stage: 'Payment', description: 'Poll status of an in-flight UPI payment.', sampleArgs: { orderId: 'im_ord_1' } },
      { name: 'confirm_order', stage: 'Payment', description: 'Confirm Instamart order once UPI payment succeeds.', sampleArgs: { orderId: 'im_ord_1' } },
      { name: 'checkout', stage: 'Order', description: 'Place and confirm an Instamart order from the current cart.', sampleArgs: { selectedAddressId: 'addr_001', paymentMethod: 'COD' } },
      { name: 'get_orders', stage: 'Track', description: 'Fetch Instamart order history.', sampleArgs: { page: 1 } },
      { name: 'track_order', stage: 'Track', description: 'Track Instamart order status in real-time.', sampleArgs: { orderId: 'im_ord_1' } },
      { name: 'get_delivery_status', stage: 'Track', description: 'Get structured delivery ETA and terminal state using orderId + addressId.', sampleArgs: { orderId: 'im_ord_1', addressId: 'addr_001' } },
      { name: 'report_error', stage: 'Support', description: 'Generate an error report for Swiggy MCP support.', sampleArgs: { summary: 'Instamart tool error' } },
    ],
  },
  {
    id: 'dineout',
    name: 'Swiggy Dineout',
    tagline: 'Table reservations, live slot availability, and prebook dining deals across 50+ Indian cities.',
    endpoint: 'https://mcp.swiggy.com/dineout',
    docsUrl: 'https://mcp.swiggy.com/builders/docs/reference/dineout/',
    toolCount: 11,
    stages: ['Find', 'Reserve', 'Payment', 'Manage', 'Support'],
    tools: [
      { name: 'search_restaurants_dineout', stage: 'Find', description: 'Find dine-in restaurants for table booking.', sampleArgs: { city: 'Gwalior', query: 'Rooftop North Indian' } },
      { name: 'get_restaurant_details', stage: 'Find', description: 'Get dine-in restaurant details, timings, and deals.', sampleArgs: { restaurantId: 'do_101' } },
      { name: 'render_restaurants_dineout', stage: 'Find', description: 'Return MCP-UI rich restaurant cards for chat/POS display.', sampleArgs: { restaurantIds: ['do_101'] } },
      { name: 'get_available_slots', stage: 'Reserve', description: 'Check real-time table booking time slots for a date & party size.', sampleArgs: { restaurantId: 'do_101', partySize: 4, date: '2026-12-22' } },
      { name: 'create_cart', stage: 'Reserve', description: 'Create a booking cart for paid prebook deals (isFree=false).', sampleArgs: { restaurantId: 'do_101', slotId: 'slot_2000', partySize: 4 } },
      { name: 'book_table', stage: 'Reserve', description: 'Book a free table reservation for a specific time slot.', sampleArgs: { restaurantId: 'do_101', slotId: 'slot_2000', partySize: 4 } },
      { name: 'get_payment_options', stage: 'Payment', description: 'Fetch payment methods for paid prebook dining deals.', sampleArgs: {} },
      { name: 'check_payment_status', stage: 'Payment', description: 'Poll UPI payment status for paid booking.', sampleArgs: { orderId: 'do_ord_1' } },
      { name: 'confirm_order', stage: 'Payment', description: 'Confirm paid reservation after UPI succeeds.', sampleArgs: { orderId: 'do_ord_1' } },
      { name: 'get_booking_status', stage: 'Manage', description: 'Get reservation status and booking confirmation details.', sampleArgs: { bookingId: 'bk_101' } },
      { name: 'report_error', stage: 'Support', description: 'Generate an error report for Swiggy MCP support.', sampleArgs: { summary: 'Dineout slot error' } },
    ],
  },
  {
    id: 'scenes',
    name: 'Swiggy Scenes',
    tagline: 'Discover gigs, comedy shows, live screenings, pick seats/shows, and book event tickets end-to-end.',
    endpoint: 'https://mcp.swiggy.com/scenes',
    docsUrl: 'https://mcp.swiggy.com/builders/docs/reference/',
    toolCount: 15,
    stages: ['Discover', 'Showtimes', 'Cart', 'Payment', 'Bookings', 'Support'],
    tools: [
      { name: 'search_events', stage: 'Discover', description: 'Discover concerts, comedy shows, and live screenings in a city.', sampleArgs: { city: 'Bengaluru', query: 'Standup Comedy' } },
      { name: 'get_event_details', stage: 'Discover', description: 'Get event venue, line-up, pricing, and policies.', sampleArgs: { eventId: 'ev_101' } },
      { name: 'get_event_shows', stage: 'Showtimes', description: 'List available showtimes and ticket tiers.', sampleArgs: { eventId: 'ev_101' } },
      { name: 'get_payment_options', stage: 'Payment', description: 'Fetch live payment methods for ticket checkout.', sampleArgs: {} },
      { name: 'check_payment_status', stage: 'Payment', description: 'Poll UPI payment status for event booking.', sampleArgs: { orderId: 'sc_ord_1' } },
      { name: 'confirm_order', stage: 'Payment', description: 'Confirm event tickets after payment succeeds.', sampleArgs: { orderId: 'sc_ord_1' } },
      { name: 'report_error', stage: 'Support', description: 'Report an issue to Swiggy MCP team.', sampleArgs: { summary: 'Scenes error' } },
    ],
  },
];

export const SWIGGY_MCP_RECIPES: SwiggyMcpRecipe[] = [
  {
    id: 'order_food_e2e',
    title: 'Order Food End-to-End (7-Tool Journey)',
    category: 'FOOD',
    summary: 'Complete Swiggy Food delivery flow: address → restaurant search → menu → cart → coupons → COD/UPI order → live tracking.',
    servers: ['food'],
    steps: [
      { step: 1, serverId: 'food', tool: 'get_addresses', purpose: 'Resolve authenticated user addressId', sampleArgs: { page: 1 } },
      { step: 2, serverId: 'food', tool: 'search_restaurants', purpose: 'Discover serviceable restaurants near addressId', sampleArgs: { addressId: '<addressId>', query: 'Biryani' } },
      { step: 3, serverId: 'food', tool: 'get_restaurant_menu', purpose: 'Fetch compact paginated menu with variants & add-ons', sampleArgs: { restaurantId: '<restaurantId>', addressId: '<addressId>' } },
      { step: 4, serverId: 'food', tool: 'update_food_cart', purpose: 'Add chosen dishes & customizations to cart', sampleArgs: { addressId: '<addressId>', restaurantId: '<restaurantId>', items: [{ menuItemId: '<dishId>', quantity: 1 }] } },
      { step: 5, serverId: 'food', tool: 'fetch_food_coupons', purpose: 'Fetch & optionally apply best coupon via apply_food_coupon', sampleArgs: { addressId: '<addressId>' } },
      { step: 6, serverId: 'food', tool: 'place_food_order', purpose: 'Submit order (COD or UPI payment flow)', sampleArgs: { addressId: '<addressId>', paymentMethod: 'COD' } },
      { step: 7, serverId: 'food', tool: 'get_food_delivery_status', purpose: 'Poll structured ETA and terminal delivery state', sampleArgs: { orderId: '<orderId>' } },
    ],
  },
  {
    id: 'order_groceries_e2e',
    title: 'Order Groceries End-to-End (Instamart)',
    category: 'GROCERIES',
    summary: 'Instamart quick-commerce journey: address → search_products → update_cart → checkout → track_order.',
    servers: ['instamart'],
    steps: [
      { step: 1, serverId: 'instamart', tool: 'get_addresses', purpose: 'Select delivery addressId', sampleArgs: { page: 1 } },
      { step: 2, serverId: 'instamart', tool: 'search_products', purpose: 'Search SKUs with pack-size variants', sampleArgs: { addressId: '<addressId>', query: 'Milk' } },
      { step: 3, serverId: 'instamart', tool: 'update_cart', purpose: 'Set complete Instamart grocery cart list', sampleArgs: { selectedAddressId: '<addressId>', items: [{ spinId: '<spinId>', quantity: 2 }] } },
      { step: 4, serverId: 'instamart', tool: 'checkout', purpose: 'Place and confirm Instamart order', sampleArgs: { selectedAddressId: '<addressId>', paymentMethod: 'COD' } },
      { step: 5, serverId: 'instamart', tool: 'get_delivery_status', purpose: 'Poll live Instamart delivery ETA', sampleArgs: { orderId: '<orderId>', addressId: '<addressId>' } },
    ],
  },
  {
    id: 'pay_upi_e2e',
    title: 'Pay with UPI End-to-End (Shared Payment Stage)',
    category: 'PAYMENT',
    summary: 'Universal UPI checkout across Food, Instamart, Dineout, and Scenes: picker → PENDING_PAYMENT → status poll → confirm_order.',
    servers: ['food', 'instamart', 'dineout', 'scenes'],
    steps: [
      { step: 1, serverId: 'food', tool: 'get_payment_options', purpose: 'Fetch live UPI / payment methods available for cart', sampleArgs: {} },
      { step: 2, serverId: 'food', tool: 'place_food_order', purpose: 'Initiate UPI payment (returns PENDING_PAYMENT + intent)', sampleArgs: { addressId: '<addressId>', paymentMethod: 'UPI' } },
      { step: 3, serverId: 'food', tool: 'check_payment_status', purpose: 'Poll one iteration until terminal payment flag is true', sampleArgs: { orderId: '<orderId>' } },
      { step: 4, serverId: 'food', tool: 'confirm_order', purpose: 'Finalize order after UPI succeeds', sampleArgs: { orderId: '<orderId>' } },
    ],
  },
  {
    id: 'book_table_dineout',
    title: 'Book a Table (Swiggy Dineout)',
    category: 'DINEOUT',
    summary: 'Search dine-in restaurants, render rich MCP-UI cards, check live slots, and reserve a table.',
    servers: ['dineout'],
    steps: [
      { step: 1, serverId: 'dineout', tool: 'search_restaurants_dineout', purpose: 'Discover dine-in venues with deals', sampleArgs: { city: 'Gwalior', query: 'Family Dining' } },
      { step: 2, serverId: 'dineout', tool: 'get_available_slots', purpose: 'Check live available time slots for party size', sampleArgs: { restaurantId: '<restaurantId>', partySize: 4 } },
      { step: 3, serverId: 'dineout', tool: 'book_table', purpose: 'Confirm free reservation (or create_cart for paid deals)', sampleArgs: { restaurantId: '<restaurantId>', slotId: '<slotId>', partySize: 4 } },
      { step: 4, serverId: 'dineout', tool: 'get_booking_status', purpose: 'Retrieve reservation confirmation code', sampleArgs: { bookingId: '<bookingId>' } },
    ],
  },
  {
    id: 'plan_evening_combined',
    title: 'Plan My Evening (Combined Food + Dineout)',
    category: 'COMBINED',
    summary: 'Multi-server workflow combining Dineout table discovery with Food delivery fallback in one agent/POS session.',
    servers: ['dineout', 'food'],
    steps: [
      { step: 1, serverId: 'dineout', tool: 'search_restaurants_dineout', purpose: 'Find available evening dining tables', sampleArgs: { city: 'Gwalior', query: 'Fine Dining' } },
      { step: 2, serverId: 'dineout', tool: 'render_restaurants_dineout', purpose: 'Render MCP-UI venue cards for quick selection', sampleArgs: { restaurantIds: ['<restaurantId>'] } },
      { step: 3, serverId: 'food', tool: 'search_restaurants', purpose: 'Prepare backup food delivery options for the same address', sampleArgs: { addressId: '<addressId>', query: 'Desserts' } },
    ],
  },
];

export const SWIGGY_PRODUCTION_CHECKLIST = [
  { id: 'chk_local', title: '1. Build & test end-to-end on http://localhost', detail: 'No approval needed on localhost — wire Streamable HTTP MCP + OAuth 2.1 PKCE and test get_addresses → cart → order.' },
  { id: 'chk_structured', title: '2. Read structuredContent (not just text content)', detail: 'Programmatic POS & agent clients must parse result.structuredContent for reliable IDs, prices, and terminal flags.' },
  { id: 'chk_cart_state', title: '3. Persist multi-turn cart identity across turns', detail: 'Carry addressId, restaurantId, cartId, and orderId in session state across stateless MCP calls.' },
  { id: 'chk_upi_poll', title: '4. Respect UPI PENDING_PAYMENT → check_payment_status → confirm_order', detail: 'Stop polling when terminal flag is returned; never call confirm_order before payment succeeds.' },
  { id: 'chk_retries', title: '5. Retries, timeouts & observability', detail: 'Use bounded timeouts, avoid duplicate order submission on retries, and log correlation IDs + report_error for failures.' },
  { id: 'chk_prod_oauth', title: '6. Production OAuth redirect allowlisting', detail: 'Record a short end-to-end demo video and submit production redirect URIs to Swiggy Builders Club (builders@swiggy.in).' },
];

export interface SwiggyMcpSession {
  clientId: string;
  redirectUri: string;
  accessTokenEnc: string | null;
  accessTokenMasked: string | null;
  customEndpoints: Partial<Record<SwiggyMcpServerId, string>>;
  environment: 'LOCALHOST_DEV' | 'PRODUCTION_ALLOWLISTED';
  connectedAt: string | null;
  updatedAt: string;
}

export interface SwiggyMcpCartContext {
  selectedAddressId: string | null;
  selectedRestaurantId: string | null;
  activeCartId: string | null;
  activeOrderId: string | null;
  activeBookingId: string | null;
  paymentState: 'IDLE' | 'PENDING_PAYMENT' | 'CONFIRMED' | 'FAILED';
  lastServerId: SwiggyMcpServerId | null;
  lastToolName: string | null;
  updatedAt: string;
}

export interface SwiggyMcpCallRecord {
  id: string;
  serverId: SwiggyMcpServerId;
  endpoint: string;
  toolName: string;
  ok: boolean;
  httpStatus: number;
  latencyMs: number;
  hasStructuredContent: boolean;
  summary: string;
  createdAt: string;
}

class SwiggyMcpRuntimeStore {
  session: SwiggyMcpSession = {
    clientId: '',
    redirectUri: 'http://localhost:3000/integrations/#swiggy-mcp',
    accessTokenEnc: null,
    accessTokenMasked: null,
    customEndpoints: {},
    environment: 'LOCALHOST_DEV',
    connectedAt: null,
    updatedAt: new Date().toISOString(),
  };

  cartContext: SwiggyMcpCartContext = {
    selectedAddressId: null,
    selectedRestaurantId: null,
    activeCartId: null,
    activeOrderId: null,
    activeBookingId: null,
    paymentState: 'IDLE',
    lastServerId: null,
    lastToolName: null,
    updatedAt: new Date().toISOString(),
  };

  callHistory: SwiggyMcpCallRecord[] = [];

  reset() {
    this.session = {
      clientId: '',
      redirectUri: 'http://localhost:3000/integrations/#swiggy-mcp',
      accessTokenEnc: null,
      accessTokenMasked: null,
      customEndpoints: {},
      environment: 'LOCALHOST_DEV',
      connectedAt: null,
      updatedAt: new Date().toISOString(),
    };
    this.cartContext = {
      selectedAddressId: null,
      selectedRestaurantId: null,
      activeCartId: null,
      activeOrderId: null,
      activeBookingId: null,
      paymentState: 'IDLE',
      lastServerId: null,
      lastToolName: null,
      updatedAt: new Date().toISOString(),
    };
    this.callHistory = [];
  }
}

export const swiggyMcpStore = new SwiggyMcpRuntimeStore();

export function getSwiggyMcpOverview() {
  const s = swiggyMcpStore.session;
  return {
    docsUrl: 'https://mcp.swiggy.com/builders/docs/build/',
    totalServers: SWIGGY_MCP_SERVERS.length,
    totalTools: SWIGGY_MCP_SERVERS.reduce((sum, srv) => sum + srv.toolCount, 0),
    protocol: 'Model Context Protocol (Streamable HTTP · JSON-RPC 2.0)',
    authProtocol: 'OAuth 2.1 with PKCE (S256)',
    session: {
      authorized: Boolean(s.accessTokenEnc),
      clientId: s.clientId || null,
      redirectUri: s.redirectUri,
      accessTokenMasked: s.accessTokenMasked,
      environment: s.environment,
      customEndpoints: s.customEndpoints,
      connectedAt: s.connectedAt,
      updatedAt: s.updatedAt,
    },
    cartContext: swiggyMcpStore.cartContext,
    servers: SWIGGY_MCP_SERVERS,
    recipes: SWIGGY_MCP_RECIPES,
    productionChecklist: SWIGGY_PRODUCTION_CHECKLIST,
    recentCalls: swiggyMcpStore.callHistory.slice(0, 25),
  };
}

export function saveSwiggyMcpSession(params: {
  clientId?: string;
  redirectUri?: string;
  accessToken?: string;
  environment?: 'LOCALHOST_DEV' | 'PRODUCTION_ALLOWLISTED';
  customEndpoints?: Partial<Record<SwiggyMcpServerId, string>>;
}) {
  const now = new Date().toISOString();
  const s = swiggyMcpStore.session;
  if (params.clientId !== undefined) s.clientId = params.clientId.trim();
  if (params.redirectUri !== undefined) s.redirectUri = params.redirectUri.trim();
  if (params.environment) s.environment = params.environment;
  if (params.customEndpoints) {
    s.customEndpoints = { ...s.customEndpoints, ...params.customEndpoints };
  }
  if (params.accessToken && params.accessToken.trim().length > 0) {
    const clean = params.accessToken.trim();
    s.accessTokenEnc = encryptSecret(clean);
    s.accessTokenMasked = maskSecret(clean);
    s.connectedAt = now;
  }
  s.updatedAt = now;
  return getSwiggyMcpOverview().session;
}

export function clearSwiggyMcpSession() {
  swiggyMcpStore.session.accessTokenEnc = null;
  swiggyMcpStore.session.accessTokenMasked = null;
  swiggyMcpStore.session.connectedAt = null;
  swiggyMcpStore.session.updatedAt = new Date().toISOString();
  return getSwiggyMcpOverview().session;
}

export function updateSwiggyCartContext(patch: Partial<SwiggyMcpCartContext>) {
  Object.assign(swiggyMcpStore.cartContext, patch, { updatedAt: new Date().toISOString() });
  return swiggyMcpStore.cartContext;
}

export function createSwiggyPkceChallenge(params: { clientId?: string; redirectUri: string }) {
  return buildSwiggyOAuthPkceFlow(params);
}

/**
 * Executes a real Streamable HTTP JSON-RPC 2.0 MCP call against one of the 4 Swiggy MCP servers
 * (or a configured local/staging MCP server), extracting both `structuredContent` (programmatic)
 * and `content` (human-readable / MCP-UI widgets) per Swiggy Builders docs.
 */
export async function invokeSwiggyMcpTool(params: {
  serverId: SwiggyMcpServerId;
  toolName: string;
  args?: Record<string, unknown>;
  overrideEndpoint?: string;
  overrideAccessToken?: string;
}): Promise<{
  ok: boolean;
  serverId: SwiggyMcpServerId;
  endpoint: string;
  toolName: string;
  httpStatus: number;
  latencyMs: number;
  structuredContent: unknown;
  content: unknown;
  error: { code: string; message: string } | null;
  cartContext: SwiggyMcpCartContext;
}> {
  const serverSpec = SWIGGY_MCP_SERVERS.find((s) => s.id === params.serverId);
  if (!serverSpec) {
    throw new Error(`Unknown Swiggy MCP server "${params.serverId}".`);
  }

  const endpoint =
    params.overrideEndpoint?.trim() ||
    swiggyMcpStore.session.customEndpoints[params.serverId]?.trim() ||
    serverSpec.endpoint;

  const token =
    params.overrideAccessToken?.trim() ||
    (swiggyMcpStore.session.accessTokenEnc ? decryptSecret(swiggyMcpStore.session.accessTokenEnc) : '');

  if (!token) {
    return {
      ok: false,
      serverId: params.serverId,
      endpoint,
      toolName: params.toolName,
      httpStatus: 401,
      latencyMs: 1,
      structuredContent: null,
      content: null,
      error: {
        code: 'AUTHORIZATION_REQUIRED',
        message: 'Connect your Swiggy OAuth 2.1 PKCE access token first (encrypted with AES-256-GCM on backend). Rasviyo never fabricates Swiggy MCP tool results.',
      },
      cartContext: swiggyMcpStore.cartContext,
    };
  }

  const isMetaMethod = params.toolName === 'initialize' || params.toolName === 'tools/list';
  const rpcBody = isMetaMethod
    ? {
        jsonrpc: '2.0',
        id: `rasviyo_${Date.now()}`,
        method: params.toolName,
        params:
          params.toolName === 'initialize'
            ? {
                protocolVersion: '2025-03-26',
                capabilities: {},
                clientInfo: { name: 'Rasviyo-POS-Connect', version: '4.0.0' },
              }
            : {},
      }
    : {
        jsonrpc: '2.0',
        id: `rasviyo_${Date.now()}`,
        method: 'tools/call',
        params: {
          name: params.toolName,
          arguments: params.args ?? {},
        },
      };

  const t0 = Date.now();
  let httpStatus = 0;
  let parsed: any = null;
  let error: { code: string; message: string } | null = null;

  try {
    const resp = await fetch(endpoint, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        accept: 'application/json, text/event-stream',
        authorization: `Bearer ${token}`,
        'user-agent': 'RasviyoConnect-SwiggyMCP/4.0',
      },
      body: JSON.stringify(rpcBody),
      signal: AbortSignal.timeout(10000),
    });
    httpStatus = resp.status;
    const rawText = await resp.text();
    try {
      parsed = rawText ? JSON.parse(rawText) : null;
    } catch {
      // Handle Streamable HTTP SSE frame (`data: {...}`)
      const dataLine = rawText
        .split('\n')
        .map((l) => l.trim())
        .find((l) => l.startsWith('data:'));
      if (dataLine) {
        parsed = JSON.parse(dataLine.slice(5).trim());
      } else {
        parsed = { raw: rawText.slice(0, 400) };
      }
    }

    if (!resp.ok || parsed?.error) {
      error = {
        code:
          resp.status === 401 || resp.status === 403
            ? 'PROVIDER_ACCESS_DENIED'
            : resp.status === 429
              ? 'RATE_LIMITED'
              : String(parsed?.error?.code ?? `HTTP_${resp.status}`),
        message: parsed?.error?.message || `Swiggy MCP server returned HTTP ${resp.status}`,
      };
    }
  } catch (err) {
    httpStatus = 502;
    error = {
      code: 'TEMPORARILY_UNAVAILABLE',
      message: `Could not reach Swiggy MCP endpoint (${endpoint}): ${(err as Error).message}`,
    };
  }

  const latencyMs = Math.max(1, Date.now() - t0);
  const resultObj = parsed?.result ?? null;
  const structuredContent = resultObj?.structuredContent ?? (isMetaMethod ? resultObj : resultObj ?? null);
  const content = resultObj?.content ?? null;
  const ok = !error && httpStatus >= 200 && httpStatus < 300;

  // Automatically maintain multi-turn cart & order identity from structuredContent
  if (ok && structuredContent && typeof structuredContent === 'object') {
    const sc = structuredContent as Record<string, any>;
    const patch: Partial<SwiggyMcpCartContext> = {
      lastServerId: params.serverId,
      lastToolName: params.toolName,
    };
    if (sc.addressId) patch.selectedAddressId = String(sc.addressId);
    else if (Array.isArray(sc.addresses) && sc.addresses[0]?.id) patch.selectedAddressId = String(sc.addresses[0].id);
    if (sc.restaurantId) patch.selectedRestaurantId = String(sc.restaurantId);
    if (sc.cartId) patch.activeCartId = String(sc.cartId);
    if (sc.orderId) patch.activeOrderId = String(sc.orderId);
    if (sc.bookingId) patch.activeBookingId = String(sc.bookingId);
    if (sc.status === 'PENDING_PAYMENT') patch.paymentState = 'PENDING_PAYMENT';
    else if (params.toolName === 'confirm_order' || sc.status === 'CONFIRMED' || sc.status === 'ORDER_PLACED') {
      patch.paymentState = 'CONFIRMED';
    }
    updateSwiggyCartContext(patch);
  }

  const rec: SwiggyMcpCallRecord = {
    id: `smcp_${crypto.randomBytes(4).toString('hex')}`,
    serverId: params.serverId,
    endpoint,
    toolName: params.toolName,
    ok,
    httpStatus,
    latencyMs,
    hasStructuredContent: Boolean(resultObj?.structuredContent),
    summary: ok
      ? `Executed ${params.serverId}.${params.toolName} (${latencyMs}ms)`
      : `Failed ${params.serverId}.${params.toolName}: ${error?.message || 'Error'}`,
    createdAt: new Date().toISOString(),
  };
  swiggyMcpStore.callHistory.unshift(rec);
  if (swiggyMcpStore.callHistory.length > 100) swiggyMcpStore.callHistory.length = 100;

  return {
    ok,
    serverId: params.serverId,
    endpoint,
    toolName: params.toolName,
    httpStatus,
    latencyMs,
    structuredContent,
    content,
    error,
    cartContext: swiggyMcpStore.cartContext,
  };
}
