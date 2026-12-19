import type { ExpoConfig, ConfigContext } from 'expo/config';

export default ({ config }: ConfigContext): ExpoConfig => ({
  ...config,
  name: 'Rasviyo',
  slug: 'rasviyo-mobile',
  version: '1.0.0',
  orientation: 'portrait',
  userInterfaceStyle: 'light',
  scheme: 'rasviyo',
  icon: './assets/branding/app-icon.png',
  splash: {
    image: './assets/branding/splash-logo.png',
    resizeMode: 'contain',
    backgroundColor: '#FFF8F1',
  },
  ios: {
    supportsTablet: false,
    // Keep existing bundle ID until formal production migration approval
    bundleIdentifier: process.env.EXPO_PUBLIC_IOS_BUNDLE_ID || 'com.khanakhajana.app',
    infoPlist: {
      NSLocationWhenInUseUsageDescription:
        'Rasviyo uses your location to discover serviceable restaurants, live menus, and accurate delivery times near you.',
    },
  },
  android: {
    // Keep existing Android package ID until formal production migration approval
    package: process.env.EXPO_PUBLIC_ANDROID_PACKAGE || 'com.khanakhajana.app',
    adaptiveIcon: {
      foregroundImage: './assets/branding/adaptive-icon.png',
      backgroundColor: '#E95120',
    },
    permissions: ['ACCESS_COARSE_LOCATION', 'ACCESS_FINE_LOCATION'],
  },
  web: {
    bundler: 'metro',
    favicon: './assets/branding/app-icon.png',
  },
  plugins: [
    'expo-font',
    'expo-secure-store',
    [
      'expo-location',
      {
        locationWhenInUsePermission:
          'Allow Rasviyo to detect your delivery zone and nearby serviceable restaurants.',
      },
    ],
  ],
  extra: {
    apiBaseUrl: process.env.EXPO_PUBLIC_API_URL || 'http://localhost:4000',
    enableApprovalGallery: process.env.EXPO_PUBLIC_ENABLE_APPROVAL_GALLERY !== 'false',
    enableDemoFallback: process.env.EXPO_PUBLIC_DEMO_MODE !== 'false',
  },
});
