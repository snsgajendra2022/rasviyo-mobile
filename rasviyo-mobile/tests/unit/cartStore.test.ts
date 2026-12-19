import { SEED_MENU_ITEMS, SEED_RESTAURANTS } from '@/mocks/seedData';
import { useCartStore } from '@/store/useCartStore';

describe('Shopping Cart Store & Conflict Protection', () => {
  beforeEach(() => {
    useCartStore.getState().clearCart();
  });

  it('adds customized items and computes live totals dynamically', () => {
    const thali = SEED_MENU_ITEMS.find((m) => m.id === 'item_paneer_thali')!;
    const rest = SEED_RESTAURANTS.find((r) => r.id === thali.restaurantId)!;

    const result = useCartStore.getState().addItem({
      restaurantId: rest.id,
      restaurantName: rest.name,
      item: thali,
      variant: thali.variants![1], // +₹90
      addons: [thali.addonGroups![0].options[0]], // +₹55
      quantity: 2,
    });

    expect(result.status).toBe('ADDED');
    const bill = useCartStore.getState().getBillBreakdown();
    expect(bill.foodSubtotalPaise).toBe(24900 * 2);
    expect(bill.variantTotalPaise).toBe(9000 * 2);
    expect(bill.addonTotalPaise).toBe(5500 * 2);
    expect(bill.finalPayablePaise).toBeGreaterThan(bill.grossItemsPaise);
  });

  it('does not silently overwrite cart when adding from a different restaurant', () => {
    const thali = SEED_MENU_ITEMS.find((m) => m.id === 'item_paneer_thali')!;
    const dosa = SEED_MENU_ITEMS.find((m) => m.id === 'item_masala_dosa')!;

    useCartStore.getState().addItem({
      restaurantId: thali.restaurantId,
      restaurantName: 'Gwalior Zaika Royal Kitchen',
      item: thali,
    });

    const conflict = useCartStore.getState().addItem({
      restaurantId: dosa.restaurantId,
      restaurantName: 'Dakshin Aroma Tiffins',
      item: dosa,
    });

    expect(conflict.status).toBe('CONFLICT');
    // Existing cart preserved until explicit user confirmation
    expect(useCartStore.getState().restaurantId).toBe(thali.restaurantId);
    expect(useCartStore.getState().pendingConflict?.item.id).toBe(dosa.id);

    useCartStore.getState().confirmReplaceCart();
    expect(useCartStore.getState().restaurantId).toBe(dosa.restaurantId);
    expect(useCartStore.getState().items).toHaveLength(1);
  });

  it('validates coupon eligibility, applies discount, and removes fee for Pickup mode', () => {
    const thali = SEED_MENU_ITEMS.find((m) => m.id === 'item_paneer_thali')!;
    useCartStore.getState().addItem({
      restaurantId: 'rest_dakshin_aroma',
      restaurantName: 'Dakshin Aroma Tiffins',
      item: thali,
      quantity: 1,
    });

    expect(useCartStore.getState().applyCouponCode('INVALID99').ok).toBe(false);
    expect(useCartStore.getState().applyCouponCode('RASVIYO50').ok).toBe(true);

    const deliveryBill = useCartStore.getState().getBillBreakdown();
    expect(deliveryBill.discountPaise).toBe(5000);
    expect(deliveryBill.deliveryFeePaise).toBe(2000);

    useCartStore.getState().setFulfillmentMode('PICKUP');
    const pickupBill = useCartStore.getState().getBillBreakdown();
    expect(pickupBill.deliveryFeePaise).toBe(0);
    expect(pickupBill.finalPayablePaise).toBeLessThan(deliveryBill.finalPayablePaise);
  });
});
