import { create } from 'zustand';
import {
  SEED_NOTIFICATIONS,
  SEED_ORDERS,
  SEED_RESTAURANTS,
  SEED_REVIEWS,
  SEED_TICKETS,
} from '@/mocks/seedData';
import type {
  AppNotification,
  OrderRecord,
  OrderStatus,
  RestaurantReview,
  ScreenApprovalStatus,
  SupportTicket,
} from '@/types/domain';

export type ToastTone = 'success' | 'error' | 'warning' | 'info';

export interface ToastMessage {
  id: string;
  tone: ToastTone;
  message: string;
}

export interface ConfirmDialogConfig {
  title: string;
  message: string;
  confirmLabel?: string;
  cancelLabel?: string;
  destructive?: boolean;
  onConfirm: () => void;
}

export interface ScreenReviewRecord {
  status: ScreenApprovalStatus;
  comment: string;
  changeRequest: string;
  updatedAt: string;
}

interface AppState {
  isOffline: boolean;
  favorites: string[];
  recentSearches: string[];
  orders: OrderRecord[];
  reviews: RestaurantReview[];
  notifications: AppNotification[];
  tickets: SupportTicket[];
  toast: ToastMessage | null;
  confirmDialog: ConfirmDialogConfig | null;
  loadingOverlayText: string | null;
  privacyPrefs: {
    orderUpdates: boolean;
    offerAlerts: boolean;
    whatsappAlerts: boolean;
    personalizedRecs: boolean;
  };
  galleryReviews: Record<string, ScreenReviewRecord>;

  setOffline: (offline: boolean) => void;
  toggleFavorite: (restaurantId: string) => boolean;
  addRecentSearch: (q: string) => void;
  clearRecentSearches: () => void;
  addOrder: (order: OrderRecord) => void;
  updateOrderStatus: (orderId: string, status: OrderStatus) => void;
  cancelOrder: (orderId: string, reason?: string) => void;
  submitReview: (review: Omit<RestaurantReview, 'id' | 'createdAt' | 'verifiedOrder'>, orderId?: string) => void;
  markNotificationRead: (id: string) => void;
  createTicket: (payload: {
    subject: string;
    category: SupportTicket['category'];
    message: string;
    orderId?: string;
  }) => SupportTicket;
  replyToTicket: (ticketId: string, text: string) => void;
  setPrivacyPref: (key: keyof AppState['privacyPrefs'], val: boolean) => void;

  // Global feedback system (Section 21)
  showToast: (tone: ToastTone, message: string) => void;
  dismissToast: () => void;
  openConfirm: (config: ConfirmDialogConfig) => void;
  closeConfirm: () => void;
  setLoadingOverlay: (text: string | null) => void;

  // Client approval gallery (Section 25)
  updateScreenReview: (screenId: string, patch: Partial<ScreenReviewRecord>) => void;
}

let toastTimer: ReturnType<typeof setTimeout> | null = null;

export const useAppStore = create<AppState>((set, get) => ({
  isOffline: false,
  favorites: [SEED_RESTAURANTS[0].id, SEED_RESTAURANTS[2].id],
  recentSearches: ['Shahi Paneer Thali', 'Masala Dosa', 'Dum Biryani', 'Wood-Fired Pizza'],
  orders: SEED_ORDERS,
  reviews: SEED_REVIEWS,
  notifications: SEED_NOTIFICATIONS,
  tickets: SEED_TICKETS,
  toast: null,
  confirmDialog: null,
  loadingOverlayText: null,
  privacyPrefs: {
    orderUpdates: true,
    offerAlerts: true,
    whatsappAlerts: false,
    personalizedRecs: true,
  },
  galleryReviews: {},

  setOffline: (isOffline) => set({ isOffline }),

  toggleFavorite: (restaurantId) => {
    const exists = get().favorites.includes(restaurantId);
    const next = exists
      ? get().favorites.filter((id) => id !== restaurantId)
      : [restaurantId, ...get().favorites];
    set({ favorites: next });
    return !exists;
  },

  addRecentSearch: (q) => {
    const clean = q.trim();
    if (!clean) return;
    const next = [clean, ...get().recentSearches.filter((x) => x.toLowerCase() !== clean.toLowerCase())].slice(0, 8);
    set({ recentSearches: next });
  },

  clearRecentSearches: () => set({ recentSearches: [] }),

  addOrder: (order) => set({ orders: [order, ...get().orders] }),

  updateOrderStatus: (orderId, status) =>
    set({
      orders: get().orders.map((o) => (o.id === orderId ? { ...o, status } : o)),
    }),

  cancelOrder: (orderId, reason = 'Cancelled by customer') =>
    set({
      orders: get().orders.map((o) =>
        o.id === orderId
          ? {
              ...o,
              status: 'CANCELLED',
              paymentStatus: o.paymentStatus === 'PAID' ? 'REFUNDED' : o.paymentStatus,
              refundStatus:
                o.paymentStatus === 'PAID'
                  ? {
                      id: `ref_${Date.now().toString().slice(-4)}`,
                      amountPaise: o.finalPayablePaise,
                      state: 'INITIATED',
                      updatedAt: 'Just now',
                      reason,
                    }
                  : undefined,
            }
          : o
      ),
    }),

  submitReview: (review, orderId) => {
    const created: RestaurantReview = {
      ...review,
      id: `rev_${Date.now()}`,
      createdAt: 'Just now',
      verifiedOrder: true,
    };
    set({
      reviews: [created, ...get().reviews],
      orders: orderId
        ? get().orders.map((o) => (o.id === orderId ? { ...o, ratingSubmitted: true } : o))
        : get().orders,
    });
  },

  markNotificationRead: (id) =>
    set({
      notifications: get().notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
    }),

  createTicket: (payload) => {
    const created: SupportTicket = {
      id: `tkt_${Date.now().toString().slice(-4)}`,
      orderId: payload.orderId,
      subject: payload.subject,
      category: payload.category,
      status: 'OPEN',
      createdAt: 'Just now',
      messages: [
        {
          id: `m_${Date.now()}`,
          sender: 'CUSTOMER',
          text: payload.message,
          createdAt: 'Just now',
        },
        {
          id: `m_${Date.now() + 1}`,
          sender: 'SUPPORT',
          text: 'Thanks for contacting Rasviyo Care. A specialist has received your ticket and will respond shortly.',
          createdAt: 'Just now',
        },
      ],
    };
    set({ tickets: [created, ...get().tickets] });
    return created;
  },

  replyToTicket: (ticketId, text) =>
    set({
      tickets: get().tickets.map((t) =>
        t.id === ticketId
          ? {
              ...t,
              messages: [
                ...t.messages,
                { id: `m_${Date.now()}`, sender: 'CUSTOMER', text, createdAt: 'Just now' },
              ],
            }
          : t
      ),
    }),

  setPrivacyPref: (key, val) =>
    set({ privacyPrefs: { ...get().privacyPrefs, [key]: val } }),

  showToast: (tone, message) => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: { id: String(Date.now()), tone, message } });
    toastTimer = setTimeout(() => {
      set({ toast: null });
    }, 3200);
  },

  dismissToast: () => {
    if (toastTimer) clearTimeout(toastTimer);
    set({ toast: null });
  },

  openConfirm: (confirmDialog) => set({ confirmDialog }),

  closeConfirm: () => set({ confirmDialog: null }),

  setLoadingOverlay: (loadingOverlayText) => set({ loadingOverlayText }),

  updateScreenReview: (screenId, patch) => {
    const prev = get().galleryReviews[screenId] ?? {
      status: 'Awaiting Client Approval' as ScreenApprovalStatus,
      comment: '',
      changeRequest: '',
      updatedAt: '',
    };
    set({
      galleryReviews: {
        ...get().galleryReviews,
        [screenId]: {
          ...prev,
          ...patch,
          updatedAt: new Date().toLocaleString(),
        },
      },
    });
  },
}));
