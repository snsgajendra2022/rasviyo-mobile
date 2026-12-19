import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { DefaultTheme, NavigationContainer } from '@react-navigation/native';
import { createNativeStackNavigator } from '@react-navigation/native-stack';
import React from 'react';
import { BottomNavigation } from '@/components/layout/BottomNavigation';
import { AuthStateScreen } from '@/features/auth/AuthStateScreen';
import { CompleteProfileScreen } from '@/features/auth/CompleteProfileScreen';
import { ForgotPasswordScreen } from '@/features/auth/ForgotPasswordScreen';
import { LoginScreen } from '@/features/auth/LoginScreen';
import { OtpVerificationScreen } from '@/features/auth/OtpVerificationScreen';
import { RegisterScreen } from '@/features/auth/RegisterScreen';
import { CartScreen } from '@/features/cart/CartScreen';
import { CategoriesScreen } from '@/features/catalog/CategoriesScreen';
import { CuisineDetailScreen } from '@/features/catalog/CuisineDetailScreen';
import { FoodItemDetailScreen } from '@/features/catalog/FoodItemDetailScreen';
import { CheckoutScreen } from '@/features/checkout/CheckoutScreen';
import { FavoritesScreen } from '@/features/favorites/FavoritesScreen';
import { ClientApprovalGalleryScreen } from '@/features/gallery/ClientApprovalGalleryScreen';
import { HomeScreen } from '@/features/home/HomeScreen';
import { AddressFormScreen } from '@/features/location/AddressFormScreen';
import { AddressSearchScreen } from '@/features/location/AddressSearchScreen';
import { GeoSelectorScreen } from '@/features/location/GeoSelectorScreen';
import { LocationSetupScreen } from '@/features/location/LocationSetupScreen';
import { MapPinSelectScreen } from '@/features/location/MapPinSelectScreen';
import { SavedAddressesScreen } from '@/features/location/SavedAddressesScreen';
import { NotificationsScreen } from '@/features/notifications/NotificationsScreen';
import { CouponsScreen } from '@/features/offers/CouponsScreen';
import { OffersScreen } from '@/features/offers/OffersScreen';
import { LanguageSelectionScreen } from '@/features/onboarding/LanguageSelectionScreen';
import { OnboardingScreen } from '@/features/onboarding/OnboardingScreen';
import { WelcomeScreen } from '@/features/onboarding/WelcomeScreen';
import { OrderDetailScreen } from '@/features/orders/OrderDetailScreen';
import { OrderInvoiceScreen } from '@/features/orders/OrderInvoiceScreen';
import { OrdersScreen } from '@/features/orders/OrdersScreen';
import { RateOrderScreen } from '@/features/orders/RateOrderScreen';
import { PaymentScreen } from '@/features/payments/PaymentScreen';
import { PaymentStatusScreen } from '@/features/payments/PaymentStatusScreen';
import { ConnectedPlatformsScreen } from '@/features/platforms/ConnectedPlatformsScreen';
import { PlatformComparisonScreen } from '@/features/platforms/PlatformComparisonScreen';
import { PlatformDetailScreen } from '@/features/platforms/PlatformDetailScreen';
import { EditProfileScreen } from '@/features/profile/EditProfileScreen';
import { ProfileScreen } from '@/features/profile/ProfileScreen';
import { RestaurantCollectionScreen } from '@/features/restaurants/RestaurantCollectionScreen';
import { RestaurantDetailScreen } from '@/features/restaurants/RestaurantDetailScreen';
import { RewardsScreen } from '@/features/rewards/RewardsScreen';
import { SearchScreen } from '@/features/search/SearchScreen';
import { PrivacySettingsScreen } from '@/features/settings/PrivacySettingsScreen';
import { SettingsScreen } from '@/features/settings/SettingsScreen';
import { SplashScreen } from '@/features/splash/SplashScreen';
import { CreateSupportTicketScreen } from '@/features/support/CreateSupportTicketScreen';
import { HelpCenterScreen } from '@/features/support/HelpCenterScreen';
import { RefundStatusScreen } from '@/features/support/RefundStatusScreen';
import { SupportTicketDetailScreen } from '@/features/support/SupportTicketDetailScreen';
import { OrderTrackingScreen } from '@/features/tracking/OrderTrackingScreen';
import { t } from '@/localization';
import type { MainTabParamList, RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/useAuthStore';
import { colors } from '@/theme';

const Stack = createNativeStackNavigator<RootStackParamList>();
const Tab = createBottomTabNavigator<MainTabParamList>();

const navTheme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    background: colors.appBackground,
    card: colors.surface,
    text: colors.primaryText,
    border: colors.border,
    primary: colors.primary,
  },
};

function MainTabsNavigator() {
  const locale = useAuthStore((s) => s.locale);

  return (
    <Tab.Navigator
      tabBar={(props) => <BottomNavigation {...props} />}
      screenOptions={{ headerShown: false }}
    >
      <Tab.Screen name="HomeTab" component={HomeScreen} options={{ title: t(locale, 'tabHome') }} />
      <Tab.Screen name="SearchTab" component={SearchScreen} options={{ title: t(locale, 'tabSearch') }} />
      <Tab.Screen name="OffersTab" component={OffersScreen} options={{ title: t(locale, 'tabOffers') }} />
      <Tab.Screen name="OrdersTab" component={OrdersScreen} options={{ title: t(locale, 'tabOrders') }} />
      <Tab.Screen name="ProfileTab" component={ProfileScreen} options={{ title: t(locale, 'tabProfile') }} />
    </Tab.Navigator>
  );
}

export function RootNavigator() {
  return (
    <NavigationContainer theme={navTheme}>
      <Stack.Navigator
        initialRouteName="Splash"
        screenOptions={{
          headerShown: false,
          animation: 'slide_from_right',
        }}
      >
        {/* Group A */}
        <Stack.Screen name="Splash" component={SplashScreen} />
        <Stack.Screen name="Welcome" component={WelcomeScreen} />
        <Stack.Screen name="Onboarding" component={OnboardingScreen} />
        <Stack.Screen name="LanguageSelection" component={LanguageSelectionScreen} />
        <Stack.Screen name="Login" component={LoginScreen} />
        <Stack.Screen name="Register" component={RegisterScreen} />
        <Stack.Screen name="OtpVerification" component={OtpVerificationScreen} />
        <Stack.Screen name="ForgotPassword" component={ForgotPasswordScreen} />
        <Stack.Screen name="CompleteProfile" component={CompleteProfileScreen} />
        <Stack.Screen name="AuthState" component={AuthStateScreen} />

        {/* Group B */}
        <Stack.Screen name="LocationSetup" component={LocationSetupScreen} />
        <Stack.Screen name="GeoSelector" component={GeoSelectorScreen} />
        <Stack.Screen name="AddressSearch" component={AddressSearchScreen} />
        <Stack.Screen name="MapPinSelect" component={MapPinSelectScreen} />
        <Stack.Screen name="SavedAddresses" component={SavedAddressesScreen} />
        <Stack.Screen name="AddressForm" component={AddressFormScreen} />

        {/* Main 5-Tab Customer Experience */}
        <Stack.Screen name="MainTabs" component={MainTabsNavigator} />
        <Stack.Screen name="Search" component={SearchScreen} />

        {/* Groups C, D, E, F */}
        <Stack.Screen name="RestaurantCollection" component={RestaurantCollectionScreen} />
        <Stack.Screen name="Categories" component={CategoriesScreen} />
        <Stack.Screen name="CuisineDetail" component={CuisineDetailScreen} />
        <Stack.Screen name="ConnectedPlatforms" component={ConnectedPlatformsScreen} />
        <Stack.Screen name="PlatformDetail" component={PlatformDetailScreen} />
        <Stack.Screen name="PlatformComparison" component={PlatformComparisonScreen} />
        <Stack.Screen name="RestaurantDetail" component={RestaurantDetailScreen} />
        <Stack.Screen name="FoodItemDetail" component={FoodItemDetailScreen} />
        <Stack.Screen name="Favorites" component={FavoritesScreen} />

        {/* Groups G & H */}
        <Stack.Screen name="Cart" component={CartScreen} />
        <Stack.Screen name="Coupons" component={CouponsScreen} />
        <Stack.Screen name="Checkout" component={CheckoutScreen} />
        <Stack.Screen name="Payment" component={PaymentScreen} />
        <Stack.Screen name="PaymentStatus" component={PaymentStatusScreen} />

        {/* Groups I & J */}
        <Stack.Screen name="OrderTracking" component={OrderTrackingScreen} />
        <Stack.Screen name="OrderDetail" component={OrderDetailScreen} />
        <Stack.Screen name="OrderInvoice" component={OrderInvoiceScreen} />
        <Stack.Screen name="RateOrder" component={RateOrderScreen} />
        <Stack.Screen name="EditProfile" component={EditProfileScreen} />
        <Stack.Screen name="Notifications" component={NotificationsScreen} />
        <Stack.Screen name="Rewards" component={RewardsScreen} />
        <Stack.Screen name="HelpCenter" component={HelpCenterScreen} />
        <Stack.Screen name="CreateSupportTicket" component={CreateSupportTicketScreen} />
        <Stack.Screen name="SupportTicketDetail" component={SupportTicketDetailScreen} />
        <Stack.Screen name="RefundStatus" component={RefundStatusScreen} />
        <Stack.Screen name="Settings" component={SettingsScreen} />
        <Stack.Screen name="PrivacySettings" component={PrivacySettingsScreen} />

        {/* Separate Client Approval Gallery (Section 25) */}
        <Stack.Screen name="ApprovalGallery" component={ClientApprovalGalleryScreen} />
      </Stack.Navigator>
    </NavigationContainer>
  );
}
