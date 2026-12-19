# Rasviyo Mobile — Complete 200-Screen Inventory (R001–R200)

> Proposed Rasviyo customer mobile implementation inventory across Groups A–J (200 screens & documented UI states). All 200 IDs are registered in `src/constants/screenInventory.ts` and previewable live inside the separate **Client Approval Gallery** (`docs/screenshots/approval-gallery-200.png`).

| Screen ID | Screen Name | Group | Navigation Route | Mode | Source File |
|---|---|---|---|---|---|
| R001 | Native Splash Screen | Group A — Splash, Welcome & Authentication | `Splash` | route | `src/features/splash/SplashScreen.tsx` |
| R002 | Application Initialization | Group A — Splash, Welcome & Authentication | `Splash` | state | `src/features/splash/SplashScreen.tsx` |
| R003 | Welcome Screen | Group A — Splash, Welcome & Authentication | `Welcome` | route | `src/features/onboarding/WelcomeScreen.tsx` |
| R004 | Onboarding — Discover Restaurants | Group A — Splash, Welcome & Authentication | `Onboarding` | route | `src/features/onboarding/OnboardingScreen.tsx` |
| R005 | Onboarding — Explore Flavours | Group A — Splash, Welcome & Authentication | `Onboarding` | state | `src/features/onboarding/OnboardingScreen.tsx` |
| R006 | Onboarding — Fast Delivery | Group A — Splash, Welcome & Authentication | `Onboarding` | state | `src/features/onboarding/OnboardingScreen.tsx` |
| R007 | Language Selection | Group A — Splash, Welcome & Authentication | `LanguageSelection` | route | `src/features/onboarding/LanguageSelectionScreen.tsx` |
| R008 | Login Screen | Group A — Splash, Welcome & Authentication | `Login` | route | `src/features/auth/LoginScreen.tsx` |
| R009 | Register Account | Group A — Splash, Welcome & Authentication | `Register` | route | `src/features/auth/RegisterScreen.tsx` |
| R010 | Mobile Number Login | Group A — Splash, Welcome & Authentication | `Login` | state | `src/features/auth/LoginScreen.tsx` |
| R011 | Email Login | Group A — Splash, Welcome & Authentication | `Login` | state | `src/features/auth/LoginScreen.tsx` |
| R012 | OTP Verification | Group A — Splash, Welcome & Authentication | `OtpVerification` | route | `src/features/auth/OtpVerificationScreen.tsx` |
| R013 | Invalid OTP State | Group A — Splash, Welcome & Authentication | `OtpVerification` | state | `src/features/auth/OtpVerificationScreen.tsx` |
| R014 | Resend OTP State | Group A — Splash, Welcome & Authentication | `OtpVerification` | state | `src/features/auth/OtpVerificationScreen.tsx` |
| R015 | Forgot Password | Group A — Splash, Welcome & Authentication | `ForgotPassword` | route | `src/features/auth/ForgotPasswordScreen.tsx` |
| R016 | Reset Password | Group A — Splash, Welcome & Authentication | `ForgotPassword` | state | `src/features/auth/ForgotPasswordScreen.tsx` |
| R017 | Complete Profile | Group A — Splash, Welcome & Authentication | `CompleteProfile` | route | `src/features/auth/CompleteProfileScreen.tsx` |
| R018 | Guest Browsing | Group A — Splash, Welcome & Authentication | `MainTabs` | state | `src/features/home/HomeScreen.tsx` |
| R019 | Session Expired | Group A — Splash, Welcome & Authentication | `AuthState` | state | `src/features/auth/AuthStateScreen.tsx` |
| R020 | Authentication Success | Group A — Splash, Welcome & Authentication | `AuthState` | state | `src/features/auth/AuthStateScreen.tsx` |
| R021 | Location Permission Introduction | Group B — Location & Serviceability | `LocationSetup` | route | `src/features/location/LocationSetupScreen.tsx` |
| R022 | Detect Current Location | Group B — Location & Serviceability | `LocationSetup` | state | `src/features/location/LocationSetupScreen.tsx` |
| R023 | Location Loading | Group B — Location & Serviceability | `LocationSetup` | state | `src/features/location/LocationSetupScreen.tsx` |
| R024 | Location Permission Denied | Group B — Location & Serviceability | `LocationSetup` | state | `src/features/location/LocationSetupScreen.tsx` |
| R025 | Country Selection | Group B — Location & Serviceability | `GeoSelector` | route | `src/features/location/GeoSelectorScreen.tsx` |
| R026 | State Selection | Group B — Location & Serviceability | `GeoSelector` | state | `src/features/location/GeoSelectorScreen.tsx` |
| R027 | District Selection | Group B — Location & Serviceability | `GeoSelector` | state | `src/features/location/GeoSelectorScreen.tsx` |
| R028 | City Selection | Group B — Location & Serviceability | `GeoSelector` | state | `src/features/location/GeoSelectorScreen.tsx` |
| R029 | Locality Selection | Group B — Location & Serviceability | `GeoSelector` | state | `src/features/location/GeoSelectorScreen.tsx` |
| R030 | PIN Code Search | Group B — Location & Serviceability | `GeoSelector` | state | `src/features/location/GeoSelectorScreen.tsx` |
| R031 | Manual Address Search | Group B — Location & Serviceability | `AddressSearch` | route | `src/features/location/AddressSearchScreen.tsx` |
| R032 | Map Pin Selection | Group B — Location & Serviceability | `MapPinSelect` | route | `src/features/location/MapPinSelectScreen.tsx` |
| R033 | Confirm Delivery Location | Group B — Location & Serviceability | `MapPinSelect` | state | `src/features/location/MapPinSelectScreen.tsx` |
| R034 | Saved Addresses | Group B — Location & Serviceability | `SavedAddresses` | route | `src/features/location/SavedAddressesScreen.tsx` |
| R035 | Add New Address | Group B — Location & Serviceability | `AddressForm` | route | `src/features/location/AddressFormScreen.tsx` |
| R036 | Edit Address | Group B — Location & Serviceability | `AddressForm` | state | `src/features/location/AddressFormScreen.tsx` |
| R037 | Delete Address Confirmation | Group B — Location & Serviceability | `SavedAddresses` | modal | `src/features/location/SavedAddressesScreen.tsx` |
| R038 | Home Address | Group B — Location & Serviceability | `SavedAddresses` | state | `src/features/location/SavedAddressesScreen.tsx` |
| R039 | Work Address | Group B — Location & Serviceability | `SavedAddresses` | state | `src/features/location/SavedAddressesScreen.tsx` |
| R040 | Other Address | Group B — Location & Serviceability | `SavedAddresses` | state | `src/features/location/SavedAddressesScreen.tsx` |
| R041 | Location Not Serviceable | Group B — Location & Serviceability | `LocationSetup` | state | `src/features/location/LocationSetupScreen.tsx` |
| R042 | Change Delivery Address | Group B — Location & Serviceability | `SavedAddresses` | state | `src/features/location/SavedAddressesScreen.tsx` |
| R043 | Customer Home | Group C — Home & Restaurant Discovery | `MainTabs` | route | `src/features/home/HomeScreen.tsx` |
| R044 | Nearby Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | route | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R045 | All Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R046 | Popular Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R047 | Top-Rated Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R048 | Newly Added Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R049 | Restaurant Chains | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R050 | Cloud Kitchens | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R051 | Pure Vegetarian Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R052 | Fast Delivery Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R053 | Budget-Friendly Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R054 | Premium Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R055 | Featured Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R056 | Sponsored Restaurants | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R057 | All Food Categories | Group C — Home & Restaurant Discovery | `Categories` | route | `src/features/catalog/CategoriesScreen.tsx` |
| R058 | Cuisine Details | Group C — Home & Restaurant Discovery | `CuisineDetail` | route | `src/features/catalog/CuisineDetailScreen.tsx` |
| R059 | Breakfast Collection | Group C — Home & Restaurant Discovery | `CuisineDetail` | state | `src/features/catalog/CuisineDetailScreen.tsx` |
| R060 | Lunch Collection | Group C — Home & Restaurant Discovery | `CuisineDetail` | state | `src/features/catalog/CuisineDetailScreen.tsx` |
| R061 | Dinner Collection | Group C — Home & Restaurant Discovery | `CuisineDetail` | state | `src/features/catalog/CuisineDetailScreen.tsx` |
| R062 | Snacks Collection | Group C — Home & Restaurant Discovery | `CuisineDetail` | state | `src/features/catalog/CuisineDetailScreen.tsx` |
| R063 | Desserts Collection | Group C — Home & Restaurant Discovery | `CuisineDetail` | state | `src/features/catalog/CuisineDetailScreen.tsx` |
| R064 | Beverages Collection | Group C — Home & Restaurant Discovery | `CuisineDetail` | state | `src/features/catalog/CuisineDetailScreen.tsx` |
| R065 | Personalized Recommendations | Group C — Home & Restaurant Discovery | `RestaurantCollection` | state | `src/features/restaurants/RestaurantCollectionScreen.tsx` |
| R066 | Grocery / Additional Marketplace Category | Group C — Home & Restaurant Discovery | `CuisineDetail` | state | `src/features/catalog/CuisineDetailScreen.tsx` |
| R067 | Connected Platforms | Group D — Multi-Platform Discovery (Rasviyo Connect) | `ConnectedPlatforms` | route | `src/features/platforms/ConnectedPlatformsScreen.tsx` |
| R068 | Platform Details | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformDetail` | route | `src/features/platforms/PlatformDetailScreen.tsx` |
| R069 | Platform-Wise Restaurants | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformDetail` | state | `src/features/platforms/PlatformDetailScreen.tsx` |
| R070 | Platform-Wise Food Items | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformDetail` | state | `src/features/platforms/PlatformDetailScreen.tsx` |
| R071 | Platform Filter | Group D — Multi-Platform Discovery (Rasviyo Connect) | `ConnectedPlatforms` | state | `src/features/platforms/ConnectedPlatformsScreen.tsx` |
| R072 | Multi-Platform Search Results | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformComparison` | state | `src/features/platforms/PlatformComparisonScreen.tsx` |
| R073 | Restaurant Offer Comparison | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformComparison` | state | `src/features/platforms/PlatformComparisonScreen.tsx` |
| R074 | Food Price Comparison | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformComparison` | route | `src/features/platforms/PlatformComparisonScreen.tsx` |
| R075 | Delivery Charge Comparison | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformComparison` | state | `src/features/platforms/PlatformComparisonScreen.tsx` |
| R076 | Platform Offer Selection | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformComparison` | state | `src/features/platforms/PlatformComparisonScreen.tsx` |
| R077 | Direct Rasviyo Ordering | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformComparison` | state | `src/features/platforms/PlatformComparisonScreen.tsx` |
| R078 | Integrated Platform Ordering | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformComparison` | state | `src/features/platforms/PlatformComparisonScreen.tsx` |
| R079 | Approved External Checkout | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformComparison` | modal | `src/features/platforms/PlatformComparisonScreen.tsx` |
| R080 | Platform Currently Unavailable | Group D — Multi-Platform Discovery (Rasviyo Connect) | `PlatformDetail` | state | `src/features/platforms/PlatformDetailScreen.tsx` |
| R081 | Search Screen | Group E — Search, Filters & Sorting | `Search` | route | `src/features/search/SearchScreen.tsx` |
| R082 | Popular Searches | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R083 | Recent Searches | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R084 | Search Suggestions | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R085 | Restaurant Search Results | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R086 | Food Item Search Results | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R087 | Cuisine Search Results | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R088 | Filter Bottom Sheet | Group E — Search, Filters & Sorting | `Search` | modal | `src/features/search/SearchScreen.tsx` |
| R089 | Sort Bottom Sheet | Group E — Search, Filters & Sorting | `Search` | modal | `src/features/search/SearchScreen.tsx` |
| R090 | Price Range Filter | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R091 | Rating Filter | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R092 | Delivery Time Filter | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R093 | Vegetarian Filter | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R094 | Discount Filter | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R095 | Reset Filters | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R096 | No Search Results | Group E — Search, Filters & Sorting | `Search` | state | `src/features/search/SearchScreen.tsx` |
| R097 | Restaurant Details | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | route | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R098 | Restaurant Menu | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | state | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R099 | Restaurant Information | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | state | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R100 | Restaurant Reviews | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | state | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R101 | Restaurant Offers | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | state | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R102 | Restaurant Photos | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | state | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R103 | Menu Category Navigation | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | state | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R104 | Bestseller Items | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | state | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R105 | Food Item Details | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | route | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R106 | Food Item Image Gallery | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R107 | Food Variants | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R108 | Food Add-ons | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R109 | Food Customization | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R110 | Special Cooking Instructions | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R111 | Allergen Information | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R112 | Nutritional Information | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R113 | Recommended Food Items | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | state | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R114 | Frequently Ordered Together | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R115 | Item Out of Stock | Group F — Restaurant Menus & Food Customization | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R116 | Restaurant Closed | Group F — Restaurant Menus & Food Customization | `RestaurantDetail` | state | `src/features/restaurants/RestaurantDetailScreen.tsx` |
| R117 | Add to Favorites | Group F — Restaurant Menus & Food Customization | `Favorites` | state | `src/features/favorites/FavoritesScreen.tsx` |
| R118 | Favorites Listing | Group F — Restaurant Menus & Food Customization | `Favorites` | route | `src/features/favorites/FavoritesScreen.tsx` |
| R119 | Shopping Cart | Group G — Shopping Cart & Checkout | `Cart` | route | `src/features/cart/CartScreen.tsx` |
| R120 | Empty Cart | Group G — Shopping Cart & Checkout | `Cart` | state | `src/features/cart/CartScreen.tsx` |
| R121 | Edit Customized Item | Group G — Shopping Cart & Checkout | `FoodItemDetail` | state | `src/features/catalog/FoodItemDetailScreen.tsx` |
| R122 | Remove Item Confirmation | Group G — Shopping Cart & Checkout | `Cart` | modal | `src/features/cart/CartScreen.tsx` |
| R123 | Clear Cart Confirmation | Group G — Shopping Cart & Checkout | `Cart` | modal | `src/features/cart/CartScreen.tsx` |
| R124 | Different Restaurant Cart Conflict | Group G — Shopping Cart & Checkout | `Cart` | modal | `src/features/cart/CartScreen.tsx` |
| R125 | Cart Price Breakdown | Group G — Shopping Cart & Checkout | `Cart` | state | `src/features/cart/CartScreen.tsx` |
| R126 | Delivery Instructions | Group G — Shopping Cart & Checkout | `Cart` | state | `src/features/cart/CartScreen.tsx` |
| R127 | Contactless Delivery Selection | Group G — Shopping Cart & Checkout | `Cart` | state | `src/features/cart/CartScreen.tsx` |
| R128 | Packaging Preferences | Group G — Shopping Cart & Checkout | `Cart` | state | `src/features/cart/CartScreen.tsx` |
| R129 | Apply Coupon | Group G — Shopping Cart & Checkout | `Coupons` | route | `src/features/offers/CouponsScreen.tsx` |
| R130 | Available Coupons | Group G — Shopping Cart & Checkout | `Coupons` | state | `src/features/offers/CouponsScreen.tsx` |
| R131 | Coupon Applied | Group G — Shopping Cart & Checkout | `Coupons` | state | `src/features/offers/CouponsScreen.tsx` |
| R132 | Invalid Coupon | Group G — Shopping Cart & Checkout | `Coupons` | state | `src/features/offers/CouponsScreen.tsx` |
| R133 | Delivery Partner Tip | Group G — Shopping Cart & Checkout | `Cart` | state | `src/features/cart/CartScreen.tsx` |
| R134 | Checkout | Group G — Shopping Cart & Checkout | `Checkout` | route | `src/features/checkout/CheckoutScreen.tsx` |
| R135 | Delivery or Pickup Selection | Group G — Shopping Cart & Checkout | `Checkout` | state | `src/features/checkout/CheckoutScreen.tsx` |
| R136 | Schedule Order | Group G — Shopping Cart & Checkout | `Checkout` | state | `src/features/checkout/CheckoutScreen.tsx` |
| R137 | Select Date | Group G — Shopping Cart & Checkout | `Checkout` | state | `src/features/checkout/CheckoutScreen.tsx` |
| R138 | Select Time Slot | Group G — Shopping Cart & Checkout | `Checkout` | state | `src/features/checkout/CheckoutScreen.tsx` |
| R139 | Confirm Address | Group G — Shopping Cart & Checkout | `Checkout` | state | `src/features/checkout/CheckoutScreen.tsx` |
| R140 | Review Order | Group G — Shopping Cart & Checkout | `Checkout` | state | `src/features/checkout/CheckoutScreen.tsx` |
| R141 | Price Changed Confirmation | Group G — Shopping Cart & Checkout | `Checkout` | modal | `src/features/checkout/CheckoutScreen.tsx` |
| R142 | Item Availability Changed | Group G — Shopping Cart & Checkout | `Checkout` | modal | `src/features/checkout/CheckoutScreen.tsx` |
| R143 | Payment Method Selection | Group H — Payment | `Payment` | route | `src/features/payments/PaymentScreen.tsx` |
| R144 | UPI Payment | Group H — Payment | `Payment` | state | `src/features/payments/PaymentScreen.tsx` |
| R145 | Card Gateway Checkout | Group H — Payment | `Payment` | state | `src/features/payments/PaymentScreen.tsx` |
| R146 | Cash on Delivery | Group H — Payment | `Payment` | state | `src/features/payments/PaymentScreen.tsx` |
| R147 | Wallet Selection | Group H — Payment | `Payment` | state | `src/features/payments/PaymentScreen.tsx` |
| R148 | Payment Processing | Group H — Payment | `PaymentStatus` | route | `src/features/payments/PaymentStatusScreen.tsx` |
| R149 | Payment Success | Group H — Payment | `PaymentStatus` | state | `src/features/payments/PaymentStatusScreen.tsx` |
| R150 | Payment Failed | Group H — Payment | `PaymentStatus` | state | `src/features/payments/PaymentStatusScreen.tsx` |
| R151 | Retry Payment | Group H — Payment | `PaymentStatus` | state | `src/features/payments/PaymentStatusScreen.tsx` |
| R152 | Payment Verification Pending | Group H — Payment | `PaymentStatus` | state | `src/features/payments/PaymentStatusScreen.tsx` |
| R153 | Order Confirmation | Group H — Payment | `PaymentStatus` | state | `src/features/payments/PaymentStatusScreen.tsx` |
| R154 | Active Order | Group I — Order Tracking & Delivery | `OrderTracking` | route | `src/features/tracking/OrderTrackingScreen.tsx` |
| R155 | Waiting for Restaurant Confirmation | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R156 | Restaurant Accepted | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R157 | Food Preparing | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R158 | Food Ready | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R159 | Delivery Partner Assigned | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R160 | Food Picked Up | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R161 | Out for Delivery | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R162 | Live Tracking Map | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R163 | Delivery Partner Details | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R164 | Contact Delivery Partner | Group I — Order Tracking & Delivery | `OrderTracking` | modal | `src/features/tracking/OrderTrackingScreen.tsx` |
| R165 | Contact Restaurant | Group I — Order Tracking & Delivery | `OrderTracking` | modal | `src/features/tracking/OrderTrackingScreen.tsx` |
| R166 | Delivery Verification Code | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R167 | Delivery Completed | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R168 | Delivery Delayed | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R169 | Delivery Failed | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R170 | Order Cancelled | Group I — Order Tracking & Delivery | `OrderTracking` | state | `src/features/tracking/OrderTrackingScreen.tsx` |
| R171 | My Orders | Group J — Order History, Account & Support | `OrdersTab` | route | `src/features/orders/OrdersScreen.tsx` |
| R172 | Current Orders | Group J — Order History, Account & Support | `OrdersTab` | state | `src/features/orders/OrdersScreen.tsx` |
| R173 | Completed Orders | Group J — Order History, Account & Support | `OrdersTab` | state | `src/features/orders/OrdersScreen.tsx` |
| R174 | Cancelled Orders | Group J — Order History, Account & Support | `OrdersTab` | state | `src/features/orders/OrdersScreen.tsx` |
| R175 | Order Details | Group J — Order History, Account & Support | `OrderDetail` | route | `src/features/orders/OrderDetailScreen.tsx` |
| R176 | Order Invoice | Group J — Order History, Account & Support | `OrderInvoice` | route | `src/features/orders/OrderInvoiceScreen.tsx` |
| R177 | Reorder | Group J — Order History, Account & Support | `OrderDetail` | state | `src/features/orders/OrderDetailScreen.tsx` |
| R178 | Rate Food | Group J — Order History, Account & Support | `RateOrder` | route | `src/features/orders/RateOrderScreen.tsx` |
| R179 | Rate Restaurant | Group J — Order History, Account & Support | `RateOrder` | state | `src/features/orders/RateOrderScreen.tsx` |
| R180 | Rate Delivery Partner | Group J — Order History, Account & Support | `RateOrder` | state | `src/features/orders/RateOrderScreen.tsx` |
| R181 | Write Review | Group J — Order History, Account & Support | `RateOrder` | state | `src/features/orders/RateOrderScreen.tsx` |
| R182 | Review Submitted | Group J — Order History, Account & Support | `RateOrder` | state | `src/features/orders/RateOrderScreen.tsx` |
| R183 | Customer Profile | Group J — Order History, Account & Support | `ProfileTab` | route | `src/features/profile/ProfileScreen.tsx` |
| R184 | Edit Profile | Group J — Order History, Account & Support | `EditProfile` | route | `src/features/profile/EditProfileScreen.tsx` |
| R185 | Notification List | Group J — Order History, Account & Support | `Notifications` | route | `src/features/notifications/NotificationsScreen.tsx` |
| R186 | Notification Details | Group J — Order History, Account & Support | `Notifications` | state | `src/features/notifications/NotificationsScreen.tsx` |
| R187 | Offers and Rewards | Group J — Order History, Account & Support | `OffersTab` | route | `src/features/offers/OffersScreen.tsx` |
| R188 | Referral Program | Group J — Order History, Account & Support | `Rewards` | route | `src/features/rewards/RewardsScreen.tsx` |
| R189 | Loyalty Points | Group J — Order History, Account & Support | `Rewards` | state | `src/features/rewards/RewardsScreen.tsx` |
| R190 | Membership Plans | Group J — Order History, Account & Support | `Rewards` | state | `src/features/rewards/RewardsScreen.tsx` |
| R191 | Help Center | Group J — Order History, Account & Support | `HelpCenter` | route | `src/features/support/HelpCenterScreen.tsx` |
| R192 | Frequently Asked Questions | Group J — Order History, Account & Support | `HelpCenter` | state | `src/features/support/HelpCenterScreen.tsx` |
| R193 | Support Chat | Group J — Order History, Account & Support | `SupportTicketDetail` | route | `src/features/support/SupportTicketDetailScreen.tsx` |
| R194 | Create Support Ticket | Group J — Order History, Account & Support | `CreateSupportTicket` | route | `src/features/support/CreateSupportTicketScreen.tsx` |
| R195 | Support Ticket Details | Group J — Order History, Account & Support | `SupportTicketDetail` | state | `src/features/support/SupportTicketDetailScreen.tsx` |
| R196 | Refund Status | Group J — Order History, Account & Support | `RefundStatus` | route | `src/features/support/RefundStatusScreen.tsx` |
| R197 | App Settings | Group J — Order History, Account & Support | `Settings` | route | `src/features/settings/SettingsScreen.tsx` |
| R198 | Privacy and Notification Preferences | Group J — Order History, Account & Support | `PrivacySettings` | route | `src/features/settings/PrivacySettingsScreen.tsx` |
| R199 | Delete Account Confirmation | Group J — Order History, Account & Support | `Settings` | modal | `src/features/settings/SettingsScreen.tsx` |
| R200 | Logout Confirmation | Group J — Order History, Account & Support | `Settings` | modal | `src/features/settings/SettingsScreen.tsx` |
