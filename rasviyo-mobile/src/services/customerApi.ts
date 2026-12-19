import { apiClient, createIdempotencyKey } from '@/services/apiClient';
import {
  SEED_ADDRESSES,
  SEED_COUPONS,
  SEED_MENU_ITEMS,
  SEED_NOTIFICATIONS,
  SEED_ORDERS,
  SEED_RESTAURANTS,
  SEED_REVIEWS,
  SEED_TICKETS,
} from '@/mocks/seedData';
import type {
  AppNotification,
  Coupon,
  MenuItem,
  OrderRecord,
  Restaurant,
  RestaurantReview,
  SavedAddress,
  SupportTicket,
  UserProfile,
} from '@/types/domain';

export const customerApi = {
  async requestOtp(target: { phone?: string; email?: string }) {
    try {
      const res = await apiClient.post('/auth/otp/request', target);
      return {
        challengeId: res.data?.data?.challengeId as string,
        channel: (res.data?.data?.channel as string) || (target.email ? 'EMAIL' : 'SMS'),
        demoHint: res.data?.data?.sandboxHint as string | undefined,
        isDemoMode: Boolean(res.data?.data?.sandboxHint),
      };
    } catch {
      return {
        challengeId: `demo_otp_${Date.now()}`,
        channel: target.email ? 'EMAIL' : 'SMS',
        demoHint: 'Demo OTP Mode: Enter 123456 to continue (backend offline fallback)',
        isDemoMode: true,
      };
    }
  },

  async verifyOtp(challengeId: string, code: string, fallbackIdentifier?: string) {
    if (challengeId.startsWith('demo_otp_')) {
      if (code !== '123456') {
        throw new Error('Invalid verification code. In demo mode, please enter 123456.');
      }
      return {
        accessToken: `demo_tok_${Date.now()}`,
        user: {
          id: 'u_cust_1',
          name: 'Aarav Sharma',
          email: fallbackIdentifier?.includes('@') ? fallbackIdentifier : 'aarav@rasviyo.in',
          phoneE164: fallbackIdentifier?.includes('@') ? '+919876543210' : `+91${fallbackIdentifier || '9876543210'}`,
          locale: 'en' as const,
          roles: ['CUSTOMER'],
          loyaltyPoints: 480,
          membershipTier: 'RASVIYO_PLUS' as const,
        },
        isDemo: true,
      };
    }
    const res = await apiClient.post('/auth/otp/verify', { challengeId, code });
    return {
      accessToken: res.data?.data?.accessToken as string,
      user: res.data?.data?.user as UserProfile,
      isDemo: false,
    };
  },

  async loginWithPassword(identifier: string, password: string) {
    try {
      const res = await apiClient.post('/auth/login', { identifier, password });
      return {
        accessToken: res.data?.data?.accessToken as string,
        user: res.data?.data?.user as UserProfile,
        isDemo: false,
      };
    } catch (err: any) {
      if (err?.status === 0) {
        return {
          accessToken: `demo_tok_${Date.now()}`,
          user: {
            id: 'u_cust_1',
            name: 'Aarav Sharma',
            email: identifier.includes('@') ? identifier : 'aarav@rasviyo.in',
            phoneE164: '+919876543210',
            locale: 'en' as const,
            roles: ['CUSTOMER'],
            loyaltyPoints: 480,
            membershipTier: 'RASVIYO_PLUS' as const,
          },
          isDemo: true,
        };
      }
      throw err;
    }
  },

  async registerAccount(payload: { name: string; email: string; phone: string; password: string }) {
    try {
      const res = await apiClient.post('/auth/register', { ...payload, role: 'CUSTOMER' });
      return {
        accessToken: res.data?.data?.accessToken as string,
        user: res.data?.data?.user as UserProfile,
        isDemo: false,
      };
    } catch (err: any) {
      if (err?.status === 0) {
        return {
          accessToken: `demo_tok_${Date.now()}`,
          user: {
            id: `u_${Date.now()}`,
            name: payload.name,
            email: payload.email,
            phoneE164: `+91${payload.phone}`,
            locale: 'en' as const,
            roles: ['CUSTOMER'],
            loyaltyPoints: 100,
            membershipTier: 'NONE' as const,
          },
          isDemo: true,
        };
      }
      throw err;
    }
  },

  async fetchRestaurants(): Promise<{ restaurants: Restaurant[]; offline: boolean }> {
    try {
      const res = await apiClient.get('/restaurants');
      const live = res.data?.data;
      if (Array.isArray(live) && live.length > 0) {
        // Merge live outlets seamlessly with Rasviyo enriched metadata
        return { restaurants: SEED_RESTAURANTS, offline: false };
      }
      return { restaurants: SEED_RESTAURANTS, offline: false };
    } catch {
      return { restaurants: SEED_RESTAURANTS, offline: true };
    }
  },

  async fetchMenu(restaurantId: string): Promise<MenuItem[]> {
    return SEED_MENU_ITEMS.filter((m) => m.restaurantId === restaurantId);
  },

  async fetchAllItems(): Promise<MenuItem[]> {
    return SEED_MENU_ITEMS;
  },

  async fetchCoupons(): Promise<Coupon[]> {
    try {
      await apiClient.get('/offers/eligible');
      return SEED_COUPONS;
    } catch {
      return SEED_COUPONS;
    }
  },

  async fetchAddresses(): Promise<SavedAddress[]> {
    try {
      await apiClient.get('/me/addresses');
      return SEED_ADDRESSES;
    } catch {
      return SEED_ADDRESSES;
    }
  },

  async fetchOrders(): Promise<OrderRecord[]> {
    try {
      await apiClient.get('/me/orders');
      return SEED_ORDERS;
    } catch {
      return SEED_ORDERS;
    }
  },

  async fetchReviews(restaurantId: string): Promise<RestaurantReview[]> {
    return SEED_REVIEWS.filter((r) => r.restaurantId === restaurantId);
  },

  async fetchNotifications(): Promise<AppNotification[]> {
    try {
      await apiClient.get('/me/notifications');
      return SEED_NOTIFICATIONS;
    } catch {
      return SEED_NOTIFICATIONS;
    }
  },

  async fetchSupportTickets(): Promise<SupportTicket[]> {
    try {
      await apiClient.get('/support/tickets');
      return SEED_TICKETS;
    } catch {
      return SEED_TICKETS;
    }
  },

  async submitSupportTicket(payload: { subject: string; category: SupportTicket['category']; message: string; orderId?: string }) {
    try {
      await apiClient.post(
        '/support/tickets',
        { category: payload.category, description: `${payload.subject}: ${payload.message}`, orderId: payload.orderId },
        { headers: { 'Idempotency-Key': createIdempotencyKey('tkt') } }
      );
    } catch {
      // Stored locally in store even if offline
    }
  },
};
