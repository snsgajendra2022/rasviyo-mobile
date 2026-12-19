export type Locale = 'en' | 'hi';

export const strings = {
  en: {
    brandName: 'Rasviyo',
    tagline: 'One App. Endless Flavours.',
    deliverTo: 'DELIVER TO',
    searchPlaceholder: 'Search dishes, restaurants or cuisines',
    modeDelivery: 'Delivery',
    modePickup: 'Pickup',
    modeDineIn: 'Dine-in',
    whatsYourMood: "What's your mood?",
    nearbyRestaurants: 'Nearby restaurants',
    vegOnly: 'Veg only',
    openNow: 'Open now',
    viewCart: 'View cart',
    navHome: 'Home',
    navExplore: 'Explore',
    navDining: 'Dining',
    navOrders: 'Orders',
    navAccount: 'Account',
    addToCart: 'ADD',
    outOfStock: 'Unavailable',
    customize: 'Customize',
    bookTable: 'Book a table',
    checkout: 'Review order',
    placeOrder: 'Place order',
    applyCoupon: 'Apply coupon',
    yourOrders: 'Orders & Bookings',
    activeOrders: 'Active Orders',
    pastOrders: 'Past Orders',
    reservations: 'Table Bookings',
    trackOrder: 'Track order',
    getHelp: 'Get help',
    reorder: 'Reorder',
    cancelOrder: 'Cancel order',
    deliveryOtpLabel: 'Share this 6-digit OTP with your rider at delivery',
    offlineBanner: 'API unreachable — start `npm run dev:api` or set EXPO_PUBLIC_API_URL.',
  },
  hi: {
    brandName: 'रस्वियो',
    tagline: 'एक ऐप। अनगिनत स्वाद।',
    deliverTo: 'डिलीवरी पता',
    searchPlaceholder: 'व्यंजन, रेस्तरां या कुज़ीन्स खोजें',
    modeDelivery: 'डिलीवरी',
    modePickup: 'पिकअप',
    modeDineIn: 'डाइन-इन',
    whatsYourMood: 'आज क्या खाने का मन है?',
    nearbyRestaurants: 'पास के रेस्तरां',
    vegOnly: 'केवल शाकाहारी',
    openNow: 'अभी खुला है',
    viewCart: 'कार्ट देखें',
    navHome: 'होम',
    navExplore: 'खोजें',
    navDining: 'डाइनिंग',
    navOrders: 'ऑर्डर',
    navAccount: 'खाता',
    addToCart: 'जोड़ें',
    outOfStock: 'अनुपलब्ध',
    customize: 'कस्टमाइज़ करें',
    bookTable: 'टेबल बुक करें',
    checkout: 'ऑर्डर की समीक्षा करें',
    placeOrder: 'ऑर्डर करें',
    applyCoupon: 'कूपन लगाएं',
    yourOrders: 'ऑर्डर और बुकिंग',
    activeOrders: 'सक्रिय ऑर्डर',
    pastOrders: 'पिछले ऑर्डर',
    reservations: 'टेबल बुकिंग',
    trackOrder: 'ऑर्डर ट्रैक करें',
    getHelp: 'सहायता लें',
    reorder: 'फिर से ऑर्डर करें',
    cancelOrder: 'ऑर्डर रद्द करें',
    deliveryOtpLabel: 'डिलीवरी के समय यह 6-अंकीय OTP राइडर को बताएं',
    offlineBanner: 'API सर्वर से संपर्क नहीं हो सका — `npm run dev:api` चलाएं।',
  },
} as const;

export type StringKey = keyof typeof strings.en;

export function t(locale: Locale, key: StringKey): string {
  return strings[locale][key] ?? strings.en[key];
}

export function formatINR(amountMinor: number): string {
  const negative = amountMinor < 0;
  const absMinor = Math.abs(Math.round(amountMinor));
  const rupees = Math.floor(absMinor / 100);
  const paise = absMinor % 100;
  const formattedRupees = rupees.toLocaleString('en-IN');
  const suffix = paise > 0 ? `.${String(paise).padStart(2, '0')}` : '';
  return `${negative ? '−' : ''}₹${formattedRupees}${suffix}`;
}

export function formatOrderStatus(state: string, locale: Locale): string {
  const map: Record<string, { en: string; hi: string }> = {
    PAYMENT_PENDING: { en: 'Payment pending', hi: 'भुगतान लंबित' },
    SUBMITTED: { en: 'Awaiting restaurant', hi: 'रेस्तरां की प्रतीक्षा' },
    ACCEPTED: { en: 'Accepted', hi: 'स्वीकृत' },
    PREPARING: { en: 'Preparing', hi: 'तैयार हो रहा है' },
    READY_FOR_PICKUP: { en: 'Ready for pickup', hi: 'पिकअप के लिए तैयार' },
    PICKED_UP: { en: 'Out for delivery', hi: 'डिलीवरी के लिए निकला' },
    DELIVERED: { en: 'Delivered', hi: 'डिलीवर हो गया' },
    CANCELLED: { en: 'Cancelled', hi: 'रद्द किया गया' },
    REJECTED: { en: 'Declined by restaurant', hi: 'रेस्तरां ने अस्वीकार किया' },
  };
  return map[state]?.[locale] ?? state;
}
