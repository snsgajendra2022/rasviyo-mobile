import type { Router } from 'expo-router';

export type RoleHomeRoute = '/rider' | '/partner' | '/ops' | '/home';

export function routeForUserRoles(roles: string[] = []): RoleHomeRoute {
  if (roles.includes('RIDER') && !roles.includes('SUPER_ADMIN')) return '/rider';
  if (
    (roles.includes('PARTNER_OWNER') ||
      roles.includes('PARTNER_MANAGER') ||
      roles.includes('PARTNER_KITCHEN') ||
      roles.includes('KITCHEN_STAFF')) &&
    !roles.includes('SUPER_ADMIN')
  ) {
    return '/partner';
  }
  if (roles.includes('OPS_ADMIN') || roles.includes('SUPER_ADMIN')) return '/ops';
  return '/home';
}

/**
 * Reliable back navigation on both Web (Expo Router / browser refresh / after router.replace)
 * and Native iOS/Android. Never leaves the user stuck on a dead back button.
 */
export function safeGoBack(router: Router, fallback: string = '/home') {
  try {
    if (typeof (router as any).canGoBack === 'function' && (router as any).canGoBack()) {
      router.back();
      return;
    }
  } catch {
    // fall through to fallback
  }
  router.replace(fallback as any);
}
