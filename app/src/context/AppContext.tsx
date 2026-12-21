import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { apiRequest, getApiAuthState, setApiAuth } from '../api';
import type { Locale } from '../i18n';

export interface Outlet {
  id: string;
  name: string;
  nameHi?: string;
  cuisines: string[];
  rating: number | null;
  ratingCount: number;
  eta: { minMinutes: number; maxMinutes: number };
  deliveryFeeMinor: number;
  minOrderMinor: number;
  packagingFeeMinor: number;
  image: string;
  city: string;
  zoneId: string;
  address: string;
  fssaiLicense: string;
  hoursLabel: string;
  isOpen: boolean;
  pausedReason?: string;
  pureVeg: boolean;
  fulfillmentModes: ('DELIVERY' | 'PICKUP' | 'DINE_IN')[];
  sourceClass: string;
  sourceLabel: string;
  lastSyncedAt: string;
  offerBadge?: string;
  dineInEnabled: boolean;
  avgCostForTwoMinor?: number;
  totalTableSeats: number;
  seatingAreas: string[];
  depositRequiredMinor: number;
  cancellationPolicy: string;
}

export interface Address {
  id: string;
  label: 'Home' | 'Work' | 'Other';
  line1: string;
  landmark?: string;
  apartmentGate?: string;
  city: string;
  zoneId: string;
  instructions?: string;
  serviceable: boolean;
}

export interface CartLine {
  id: string;
  itemId: string;
  name: string;
  dietLabel: 'VEG' | 'NON_VEG' | 'EGG';
  variantId?: string;
  variantLabel?: string;
  modifierOptionIds: string[];
  modifierLabels: string[];
  unitPriceMinor: number;
  quantity: number;
  lineTotalMinor: number;
  notes?: string;
}

export interface Cart {
  id: string;
  outletId: string | null;
  outletName: string | null;
  addressId: string | null;
  couponCode: string | null;
  lines: CartLine[];
  subtotalMinor: number;
  version: number;
}

export interface UserProfile {
  id: string;
  phoneE164: string;
  name: string;
  email?: string;
  locale: Locale;
  roles: string[];
  status: string;
}

interface AppContextValue {
  locale: Locale;
  setLocale: (loc: Locale) => void;
  user: UserProfile | null;
  setSession: (token: string | null, user: UserProfile | null) => void;
  outlets: Outlet[];
  addresses: Address[];
  selectedAddress: Address | null;
  selectAddress: (addr: Address) => Promise<void>;
  cart: Cart | null;
  favorites: string[];
  toggleFavorite: (outletId: string) => Promise<void>;
  apiOffline: boolean;
  loading: boolean;
  refreshAll: () => Promise<void>;
  refreshCart: () => Promise<void>;
  refreshAddresses: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | undefined>(undefined);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [locale, setLocaleState] = useState<Locale>(() => {
    try {
      if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
        const saved = (globalThis as any).localStorage?.getItem('kk_locale');
        if (saved === 'en' || saved === 'hi') return saved;
      }
    } catch {
      // ignore storage errors
    }
    return 'en';
  });
  const [user, setUser] = useState<UserProfile | null>(null);
  const [outlets, setOutlets] = useState<Outlet[]>([]);
  const [addresses, setAddresses] = useState<Address[]>([]);
  const [selectedAddress, setSelectedAddress] = useState<Address | null>(null);
  const [cart, setCart] = useState<Cart | null>(null);
  const [favorites, setFavorites] = useState<string[]>([]);
  const [apiOffline, setApiOffline] = useState(false);
  const [loading, setLoading] = useState(true);

  const setLocale = useCallback((loc: Locale) => {
    setLocaleState(loc);
    try {
      if (typeof globalThis !== 'undefined' && 'localStorage' in globalThis) {
        (globalThis as any).localStorage?.setItem('kk_locale', loc);
      }
    } catch {
      // ignore
    }
    apiRequest('/me', { method: 'PATCH', body: { locale: loc } }).catch(() => {});
  }, []);

  const setSession = useCallback((token: string | null, nextUser: UserProfile | null) => {
    setApiAuth(token, nextUser?.id ?? 'u_cust_1');
    setUser(nextUser);
  }, []);

  const refreshCart = useCallback(async () => {
    try {
      const c = await apiRequest<Cart>('/cart');
      setCart(c);
      setApiOffline(false);
    } catch {
      setApiOffline(true);
    }
  }, []);

  const refreshAddresses = useCallback(async () => {
    try {
      const list = await apiRequest<Address[]>('/me/addresses');
      setAddresses(list);
      setSelectedAddress((prev) => {
        if (prev && list.some((a) => a.id === prev.id)) return list.find((a) => a.id === prev.id)!;
        return list.find((a) => a.serviceable) ?? list[0] ?? null;
      });
    } catch {
      // handled by offline flag
    }
  }, []);

  const refreshAll = useCallback(async () => {
    setLoading(true);
    const authTokenAtStart = getApiAuthState().token;
    try {
      const [meRes, outletsRes, addrRes, cartRes, favRes] = await Promise.all([
        apiRequest<UserProfile>('/me'),
        apiRequest<Outlet[]>('/restaurants'),
        apiRequest<Address[]>('/me/addresses'),
        apiRequest<Cart>('/cart'),
        apiRequest<Outlet[]>('/me/favorites'),
      ]);
      // Avoid a startup request made before login overwriting the newly logged-in user.
      if (getApiAuthState().token === authTokenAtStart) {
        // The API uses a demo customer for anonymous sandbox browsing. Do not show
        // that fallback identity as if the customer had actually logged in.
        setUser(authTokenAtStart ? meRes : null);
      }
      setOutlets(outletsRes);
      setAddresses(addrRes);
      setSelectedAddress((prev) => prev ?? addrRes.find((a) => a.serviceable) ?? addrRes[0] ?? null);
      setCart(cartRes);
      setFavorites(favRes.map((f) => f.id));
      setApiOffline(false);
    } catch {
      setApiOffline(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  const selectAddress = useCallback(async (addr: Address) => {
    setSelectedAddress(addr);
    try {
      const updated = await apiRequest<Cart>('/cart/address', {
        method: 'PUT',
        body: { addressId: addr.id },
      });
      setCart(updated);
    } catch {
      // ignore if offline
    }
  }, []);

  const toggleFavorite = useCallback(async (outletId: string) => {
    try {
      const res = await apiRequest<{ outletIds: string[] }>('/me/favorites', {
        method: 'POST',
        body: { outletId },
      });
      setFavorites(res.outletIds);
    } catch {
      // ignore
    }
  }, []);

  return (
    <AppContext.Provider
      value={{
        locale,
        setLocale,
        user,
        setSession,
        outlets,
        addresses,
        selectedAddress,
        selectAddress,
        cart,
        favorites,
        toggleFavorite,
        apiOffline,
        loading,
        refreshAll,
        refreshCart,
        refreshAddresses,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used within AppProvider');
  return ctx;
}
