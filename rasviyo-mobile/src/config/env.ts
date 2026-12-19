import Constants from 'expo-constants';

const extra = (Constants.expoConfig?.extra ?? {}) as Record<string, unknown>;

export const ENV = {
  apiBaseUrl:
    process.env.EXPO_PUBLIC_API_URL ||
    (typeof extra.apiBaseUrl === 'string' ? extra.apiBaseUrl : 'http://localhost:4000'),
  enableApprovalGallery:
    process.env.EXPO_PUBLIC_ENABLE_APPROVAL_GALLERY !== 'false' &&
    extra.enableApprovalGallery !== false,
  enableDemoFallback:
    process.env.EXPO_PUBLIC_DEMO_MODE !== 'false' &&
    extra.enableDemoFallback !== false,
  defaultLocale: (process.env.EXPO_PUBLIC_DEFAULT_LOCALE === 'hi' ? 'hi' : 'en') as 'en' | 'hi',
} as const;

export const API_V1_URL = `${ENV.apiBaseUrl.replace(/\/+$/, '')}/api/v1`;
