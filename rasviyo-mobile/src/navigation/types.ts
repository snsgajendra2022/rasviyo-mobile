import type { NavigatorScreenParams } from '@react-navigation/native';
import type { OrderStatus, PaymentMethod } from '@/types/domain';

export type MainTabParamList = {
  HomeTab: { guest?: boolean } | undefined;
  SearchTab: {
    initialQuery?: string;
    resultTab?: 'restaurants' | 'dishes' | 'cuisines';
    openSheet?: 'filter' | 'sort';
    vegOnly?: boolean;
    offersOnly?: boolean;
  } | undefined;
  OffersTab: undefined;
  OrdersTab: { tab?: 'current' | 'completed' | 'cancelled' } | undefined;
  ProfileTab: undefined;
};

export type RootStackParamList = {
  Splash: { phase?: 'splash' | 'init' } | undefined;
  Welcome: undefined;
  Onboarding: { slide?: number } | undefined;
  LanguageSelection: undefined;
  Login: { mode?: 'mobile' | 'email' } | undefined;
  Register: undefined;
  OtpVerification: { target?: string; status?: 'default' | 'invalid' | 'resent' } | undefined;
  ForgotPassword: { step?: 'request' | 'reset' } | undefined;
  CompleteProfile: undefined;
  AuthState: { state: 'expired' | 'success' };

  LocationSetup: { step?: 'intro' | 'detect' | 'loading' | 'denied' | 'unserviceable' } | undefined;
  GeoSelector: { level?: 'country' | 'state' | 'district' | 'city' | 'locality' | 'pin' } | undefined;
  AddressSearch: undefined;
  MapPinSelect: { step?: 'pin' | 'confirm' } | undefined;
  SavedAddresses: { filter?: 'ALL' | 'Home' | 'Work' | 'Other'; pickerMode?: boolean; confirmDeleteId?: string } | undefined;
  AddressForm: { mode?: 'add' | 'edit'; addressId?: string } | undefined;

  MainTabs: NavigatorScreenParams<MainTabParamList> | { guest?: boolean } | undefined;
  Search: MainTabParamList['SearchTab'];

  RestaurantCollection: { collection: string; title: string };
  Categories: undefined;
  CuisineDetail: { cuisine: string };

  ConnectedPlatforms: { openFilter?: boolean } | undefined;
  PlatformDetail: { platformId: string; tab?: 'overview' | 'restaurants' | 'items'; unavailable?: boolean };
  PlatformComparison: {
    itemId?: string;
    view?: 'price' | 'delivery' | 'select' | 'search' | 'restaurant_offers';
    highlightModel?: string;
    showExternalSheet?: boolean;
  } | undefined;

  RestaurantDetail: {
    restaurantId: string;
    tab?: 'menu' | 'info' | 'reviews' | 'offers' | 'photos';
    category?: string;
    bestsellerOnly?: boolean;
  };
  FoodItemDetail: {
    itemId: string;
    section?: string;
    editMode?: boolean;
  };
  Favorites: { highlightAction?: boolean } | undefined;

  Cart: {
    previewEmpty?: boolean;
    dialog?: 'removeItem' | 'clearCart' | 'restaurantConflict';
    focusSection?: string;
  } | undefined;
  Coupons: { state?: 'list' | 'applied' | 'invalid' } | undefined;
  Checkout: {
    section?: string;
    openSchedule?: boolean;
    dialog?: 'priceChanged' | 'availabilityChanged';
  } | undefined;

  Payment: { method?: PaymentMethod } | undefined;
  PaymentStatus: {
    state: 'processing' | 'success' | 'failed' | 'retry' | 'pending' | 'confirmed';
    orderId?: string;
  };

  OrderTracking: {
    orderId: string;
    previewStatus?: OrderStatus;
    expandMap?: boolean;
    focusSection?: 'rider' | 'otp';
    contactSheet?: 'rider' | 'restaurant';
  };
  OrderDetail: { orderId: string; highlightReorder?: boolean };
  OrderInvoice: { orderId: string };
  RateOrder: { orderId: string; focus?: 'food' | 'restaurant' | 'rider' | 'comment'; submitted?: boolean };

  EditProfile: undefined;
  Notifications: { selectedId?: string } | undefined;
  Rewards: { tab?: 'referral' | 'points' | 'membership' } | undefined;
  HelpCenter: { tab?: 'home' | 'faq' } | undefined;
  CreateSupportTicket: { orderId?: string } | undefined;
  SupportTicketDetail: { ticketId: string; mode?: 'chat' | 'detail' };
  RefundStatus: undefined;
  Settings: { dialog?: 'deleteAccount' | 'logout' } | undefined;
  PrivacySettings: undefined;

  ApprovalGallery: undefined;
};
