import { create } from 'zustand';
import { SEED_COUPONS, SEED_RESTAURANTS } from '@/mocks/seedData';
import { storage } from '@/services/storage';
import type {
  CartItem,
  Coupon,
  FoodAddon,
  FoodVariant,
  FulfillmentMode,
  MenuItem,
  OrderingModel,
} from '@/types/domain';
import { calculateBillBreakdown, type BillBreakdownResult } from '@/utils/currency';

export interface PendingAddPayload {
  restaurantId: string;
  restaurantName: string;
  platformId?: string;
  platformCode?: string;
  orderingModel?: OrderingModel;
  item: MenuItem;
  variant?: FoodVariant;
  addons?: FoodAddon[];
  quantity?: number;
  specialInstructions?: string;
}

interface CartState {
  restaurantId: string | null;
  restaurantName: string | null;
  platformId: string;
  platformCode: string;
  orderingModel: OrderingModel;
  items: CartItem[];
  coupon: Coupon | null;
  tipPaise: number;
  fulfillmentMode: FulfillmentMode;
  contactlessDelivery: boolean;
  ecoPackaging: boolean;
  cutleryRequired: boolean;
  deliveryInstructions: string;
  scheduledDate: string | null;
  scheduledSlot: string | null;
  pendingConflict: PendingAddPayload | null;

  hydrate: () => Promise<void>;
  addItem: (payload: PendingAddPayload) => { status: 'ADDED' | 'CONFLICT' };
  confirmReplaceCart: () => void;
  cancelReplaceCart: () => void;
  updateQuantity: (lineId: string, delta: number) => void;
  removeLine: (lineId: string) => void;
  clearCart: () => void;
  applyCouponCode: (code: string) => { ok: boolean; message: string };
  removeCoupon: () => void;
  setTipPaise: (tipPaise: number) => void;
  setFulfillmentMode: (mode: FulfillmentMode) => void;
  setContactlessDelivery: (val: boolean) => void;
  setEcoPackaging: (val: boolean) => void;
  setCutleryRequired: (val: boolean) => void;
  setDeliveryInstructions: (text: string) => void;
  setSchedule: (date: string | null, slot: string | null) => void;
  getBillBreakdown: () => BillBreakdownResult;
  getTotalItemCount: () => number;
}

function persistCart(state: CartState) {
  const snapshot = {
    restaurantId: state.restaurantId,
    restaurantName: state.restaurantName,
    platformId: state.platformId,
    platformCode: state.platformCode,
    orderingModel: state.orderingModel,
    items: state.items,
    coupon: state.coupon,
    tipPaise: state.tipPaise,
    fulfillmentMode: state.fulfillmentMode,
    contactlessDelivery: state.contactlessDelivery,
    ecoPackaging: state.ecoPackaging,
    cutleryRequired: state.cutleryRequired,
    deliveryInstructions: state.deliveryInstructions,
    scheduledDate: state.scheduledDate,
    scheduledSlot: state.scheduledSlot,
  };
  storage.setItem('rasviyo_cart_v1', JSON.stringify(snapshot));
}

function buildCartItem(payload: PendingAddPayload): CartItem {
  const qty = Math.max(1, payload.quantity ?? 1);
  const variantDelta = payload.variant?.priceDeltaPaise ?? 0;
  const addons = payload.addons ?? [];
  const addonsSum = addons.reduce((acc, a) => acc + a.pricePaise, 0);
  const unitTotalPaise = payload.item.pricePaise + variantDelta + addonsSum;
  const addonSig = addons
    .map((a) => a.id)
    .sort()
    .join(',');
  const lineId = `${payload.item.id}__${payload.variant?.id ?? 'std'}__${addonSig}`;

  return {
    lineId,
    restaurantId: payload.restaurantId,
    restaurantName: payload.restaurantName,
    platformId: payload.platformId ?? 'plat_direct',
    platformCode: payload.platformCode ?? 'RASVIYO_DIRECT',
    orderingModel: payload.orderingModel ?? 'DIRECT',
    itemId: payload.item.id,
    name: payload.item.name,
    imageKey: payload.item.imageKey,
    dietType: payload.item.dietType,
    basePricePaise: payload.item.pricePaise,
    selectedVariant: payload.variant,
    selectedAddons: addons,
    unitTotalPaise,
    quantity: qty,
    lineTotalPaise: unitTotalPaise * qty,
    specialInstructions: payload.specialInstructions,
  };
}

export const useCartStore = create<CartState>((set, get) => ({
  restaurantId: null,
  restaurantName: null,
  platformId: 'plat_direct',
  platformCode: 'RASVIYO_DIRECT',
  orderingModel: 'DIRECT',
  items: [],
  coupon: null,
  tipPaise: 0,
  fulfillmentMode: 'DELIVERY',
  contactlessDelivery: false,
  ecoPackaging: true,
  cutleryRequired: false,
  deliveryInstructions: '',
  scheduledDate: null,
  scheduledSlot: null,
  pendingConflict: null,

  hydrate: async () => {
    const raw = await storage.getItem('rasviyo_cart_v1');
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (parsed && Array.isArray(parsed.items)) {
        set({ ...parsed, pendingConflict: null });
      }
    } catch {
      // Ignore corrupt storage
    }
  },

  addItem: (payload) => {
    const state = get();
    const targetPlatform = payload.platformId ?? 'plat_direct';
    const hasConflict =
      state.items.length > 0 &&
      (state.restaurantId !== payload.restaurantId || state.platformId !== targetPlatform);

    if (hasConflict) {
      set({ pendingConflict: payload });
      return { status: 'CONFLICT' };
    }

    const built = buildCartItem(payload);
    const existingIdx = state.items.findIndex((l) => l.lineId === built.lineId);
    const nextItems =
      existingIdx >= 0
        ? state.items.map((l, idx) =>
            idx === existingIdx
              ? {
                  ...l,
                  quantity: l.quantity + built.quantity,
                  lineTotalPaise: l.unitTotalPaise * (l.quantity + built.quantity),
                }
              : l
          )
        : [...state.items, built];

    set({
      restaurantId: payload.restaurantId,
      restaurantName: payload.restaurantName,
      platformId: targetPlatform,
      platformCode: payload.platformCode ?? 'RASVIYO_DIRECT',
      orderingModel: payload.orderingModel ?? 'DIRECT',
      items: nextItems,
      pendingConflict: null,
    });
    persistCart(get());
    return { status: 'ADDED' };
  },

  confirmReplaceCart: () => {
    const pending = get().pendingConflict;
    if (!pending) return;
    const built = buildCartItem(pending);
    set({
      restaurantId: pending.restaurantId,
      restaurantName: pending.restaurantName,
      platformId: pending.platformId ?? 'plat_direct',
      platformCode: pending.platformCode ?? 'RASVIYO_DIRECT',
      orderingModel: pending.orderingModel ?? 'DIRECT',
      items: [built],
      coupon: null,
      pendingConflict: null,
    });
    persistCart(get());
  },

  cancelReplaceCart: () => set({ pendingConflict: null }),

  updateQuantity: (lineId, delta) => {
    const nextItems = get()
      .items.map((l) => {
        if (l.lineId !== lineId) return l;
        const nextQty = l.quantity + delta;
        if (nextQty <= 0) return null;
        return { ...l, quantity: nextQty, lineTotalPaise: l.unitTotalPaise * nextQty };
      })
      .filter((x): x is CartItem => x !== null);

    set({
      items: nextItems,
      restaurantId: nextItems.length ? get().restaurantId : null,
      restaurantName: nextItems.length ? get().restaurantName : null,
      coupon: nextItems.length ? get().coupon : null,
    });
    persistCart(get());
  },

  removeLine: (lineId) => {
    const nextItems = get().items.filter((l) => l.lineId !== lineId);
    set({
      items: nextItems,
      restaurantId: nextItems.length ? get().restaurantId : null,
      restaurantName: nextItems.length ? get().restaurantName : null,
      coupon: nextItems.length ? get().coupon : null,
    });
    persistCart(get());
  },

  clearCart: () => {
    set({
      restaurantId: null,
      restaurantName: null,
      items: [],
      coupon: null,
      tipPaise: 0,
      pendingConflict: null,
      scheduledDate: null,
      scheduledSlot: null,
    });
    persistCart(get());
  },

  applyCouponCode: (rawCode) => {
    const code = rawCode.trim().toUpperCase();
    const found = SEED_COUPONS.find((c) => c.code === code);
    if (!found) {
      return { ok: false, message: `Coupon "${code}" is invalid or expired.` };
    }
    const subtotal = get().items.reduce((sum, i) => sum + i.lineTotalPaise, 0);
    if (subtotal < found.minOrderPaise) {
      return {
        ok: false,
        message: `Add items worth ₹${Math.ceil((found.minOrderPaise - subtotal) / 100)} more to apply ${code}.`,
      };
    }
    set({ coupon: found });
    persistCart(get());
    return { ok: true, message: `${found.code} applied! ${found.title}` };
  },

  removeCoupon: () => {
    set({ coupon: null });
    persistCart(get());
  },

  setTipPaise: (tipPaise) => {
    set({ tipPaise: Math.max(0, Math.round(tipPaise)) });
    persistCart(get());
  },

  setFulfillmentMode: (fulfillmentMode) => {
    set({ fulfillmentMode });
    persistCart(get());
  },

  setContactlessDelivery: (contactlessDelivery) => {
    set({ contactlessDelivery });
    persistCart(get());
  },

  setEcoPackaging: (ecoPackaging) => {
    set({ ecoPackaging });
    persistCart(get());
  },

  setCutleryRequired: (cutleryRequired) => {
    set({ cutleryRequired });
    persistCart(get());
  },

  setDeliveryInstructions: (deliveryInstructions) => {
    set({ deliveryInstructions });
    persistCart(get());
  },

  setSchedule: (scheduledDate, scheduledSlot) => {
    set({ scheduledDate, scheduledSlot });
    persistCart(get());
  },

  getBillBreakdown: () => {
    const state = get();
    const itemSubtotalPaise = state.items.reduce(
      (sum, line) => sum + line.basePricePaise * line.quantity,
      0
    );
    const variantTotalPaise = state.items.reduce(
      (sum, line) => sum + (line.selectedVariant?.priceDeltaPaise ?? 0) * line.quantity,
      0
    );
    const addonTotalPaise = state.items.reduce(
      (sum, line) =>
        sum + line.selectedAddons.reduce((a, b) => a + b.pricePaise, 0) * line.quantity,
      0
    );
    const gross = itemSubtotalPaise + variantTotalPaise + addonTotalPaise;

    let discountPaise = 0;
    if (state.coupon && gross >= state.coupon.minOrderPaise) {
      if (state.coupon.discountType === 'FLAT') {
        discountPaise = state.coupon.discountValue;
      } else {
        const pct = Math.round((gross * state.coupon.discountValue) / 100);
        discountPaise = state.coupon.maxDiscountPaise
          ? Math.min(pct, state.coupon.maxDiscountPaise)
          : pct;
      }
    }

    const restaurant = SEED_RESTAURANTS.find((r) => r.id === state.restaurantId);
    const packagingPaise = state.items.length ? (restaurant?.packagingFeePaise ?? 1500) : 0;
    const deliveryFeePaise =
      state.items.length && state.fulfillmentMode === 'DELIVERY'
        ? (restaurant?.deliveryFeePaise ?? 2000)
        : 0;
    const platformFeePaise = state.items.length ? 500 : 0;

    return calculateBillBreakdown({
      itemSubtotalPaise,
      variantTotalPaise,
      addonTotalPaise,
      discountPaise,
      packagingPaise,
      deliveryFeePaise,
      platformFeePaise,
      taxRateBps: 500,
      tipPaise: state.fulfillmentMode === 'DELIVERY' ? state.tipPaise : 0,
    });
  },

  getTotalItemCount: () => get().items.reduce((sum, i) => sum + i.quantity, 0),
}));
