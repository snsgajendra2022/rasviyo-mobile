import { create } from 'zustand';
import { configureApiAuth } from '@/services/apiClient';
import { deleteSecureItem, getSecureItem, setSecureItem, storage } from '@/services/storage';
import type { Locale, UserProfile } from '@/types/domain';

interface AuthState {
  initialized: boolean;
  hasSeenOnboarding: boolean;
  locale: Locale;
  token: string | null;
  user: UserProfile | null;
  isGuest: boolean;
  sessionExpired: boolean;
  pendingOtp: { challengeId: string; target: string; channel: string; demoHint?: string } | null;

  hydrate: () => Promise<void>;
  setLocale: (locale: Locale) => void;
  completeOnboarding: () => void;
  setSession: (token: string, user: UserProfile) => Promise<void>;
  continueAsGuest: () => void;
  updateProfile: (patch: Partial<UserProfile>) => void;
  setPendingOtp: (otp: AuthState['pendingOtp']) => void;
  markSessionExpired: () => void;
  logout: () => Promise<void>;
}

const DEFAULT_GUEST_USER: UserProfile = {
  id: 'u_guest',
  name: 'Guest Explorer',
  phoneE164: '+919876543210',
  email: 'guest@rasviyo.in',
  locale: 'en',
  roles: ['GUEST'],
  loyaltyPoints: 0,
  membershipTier: 'NONE',
};

export const useAuthStore = create<AuthState>((set, get) => ({
  initialized: false,
  hasSeenOnboarding: false,
  locale: 'en',
  token: null,
  user: null,
  isGuest: false,
  sessionExpired: false,
  pendingOtp: null,

  hydrate: async () => {
    const [savedToken, savedUser, savedLocale, seenOnb] = await Promise.all([
      getSecureItem('rasviyo_auth_token'),
      storage.getItem('rasviyo_user_profile'),
      storage.getItem('rasviyo_locale'),
      storage.getItem('rasviyo_onboarding_done'),
    ]);

    const parsedUser = savedUser ? (JSON.parse(savedUser) as UserProfile) : null;
    if (savedToken && parsedUser) {
      configureApiAuth(savedToken, parsedUser.id);
    }

    set({
      initialized: true,
      token: savedToken,
      user: parsedUser,
      locale: savedLocale === 'hi' ? 'hi' : 'en',
      hasSeenOnboarding: seenOnb === 'true',
    });
  },

  setLocale: (locale) => {
    set({ locale });
    storage.setItem('rasviyo_locale', locale);
  },

  completeOnboarding: () => {
    set({ hasSeenOnboarding: true });
    storage.setItem('rasviyo_onboarding_done', 'true');
  },

  setSession: async (token, user) => {
    configureApiAuth(token, user.id);
    await Promise.all([
      setSecureItem('rasviyo_auth_token', token),
      storage.setItem('rasviyo_user_profile', JSON.stringify(user)),
      storage.setItem('rasviyo_onboarding_done', 'true'),
    ]);
    set({
      token,
      user,
      isGuest: false,
      sessionExpired: false,
      hasSeenOnboarding: true,
      pendingOtp: null,
    });
  },

  continueAsGuest: () => {
    storage.setItem('rasviyo_onboarding_done', 'true');
    set({
      isGuest: true,
      user: DEFAULT_GUEST_USER,
      hasSeenOnboarding: true,
      sessionExpired: false,
    });
  },

  updateProfile: (patch) => {
    const current = get().user ?? DEFAULT_GUEST_USER;
    const next = { ...current, ...patch };
    set({ user: next });
    storage.setItem('rasviyo_user_profile', JSON.stringify(next));
  },

  setPendingOtp: (pendingOtp) => set({ pendingOtp }),

  markSessionExpired: () => set({ sessionExpired: true, token: null }),

  logout: async () => {
    configureApiAuth(null, null);
    await Promise.all([
      deleteSecureItem('rasviyo_auth_token'),
      storage.removeItem('rasviyo_user_profile'),
    ]);
    set({
      token: null,
      user: null,
      isGuest: false,
      sessionExpired: false,
      pendingOtp: null,
    });
  },
}));
