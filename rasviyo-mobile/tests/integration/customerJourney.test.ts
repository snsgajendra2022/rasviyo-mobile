import { rasviyoConnectService } from '@/integrations/rasviyo-connect/rasviyoConnectService';
import { SEED_MENU_ITEMS } from '@/mocks/seedData';
import { useAppStore } from '@/store/useAppStore';
import { useLocationStore } from '@/store/useLocationStore';

describe('Rasviyo Connect & Customer End-to-End Integration Flows', () => {
  it('resolves serviceable vs unserviceable PIN codes accurately', async () => {
    const serviceable = await rasviyoConnectService.resolveLocation({ pinCode: '474011' });
    expect(serviceable.serviceable).toBe(true);
    expect(serviceable.city.name).toBeTruthy();

    const unserviceable = await rasviyoConnectService.resolveLocation({ pinCode: '477117' });
    expect(unserviceable.serviceable).toBe(false);
  });

  it('compares multi-platform offers with full fee breakdowns', async () => {
    const offers = await rasviyoConnectService.compareItemOffers('item_paneer_thali', '474011');
    expect(offers.length).toBeGreaterThanOrEqual(2);
    const lowest = offers.find((o) => o.isLowestCompletePayable);
    expect(lowest).toBeDefined();
    expect(lowest!.finalPayablePaise).toBeGreaterThan(0);
  });

  it('handles address CRUD, order cancellation refund status, reviews, and support tickets', () => {
    const createdAddr = useLocationStore.getState().addAddress({
      label: 'Work',
      line1: '101 Tech Tower, City Centre',
      locality: 'City Centre',
      city: 'Gwalior',
      district: 'Gwalior',
      state: 'Madhya Pradesh',
      country: 'India',
      pinCode: '474011',
      zoneId: 'zone_gwl_cc',
      serviceable: true,
    });
    expect(useLocationStore.getState().selectedAddressId).toBe(createdAddr.id);

    // Cancel active order and verify refund initiation
    useAppStore.getState().cancelOrder('ord_live_1', 'Customer changed plans');
    const cancelled = useAppStore.getState().orders.find((o) => o.id === 'ord_live_1')!;
    expect(cancelled.status).toBe('CANCELLED');
    expect(cancelled.refundStatus?.state).toBe('INITIATED');

    // Submit review
    useAppStore.getState().submitReview(
      {
        restaurantId: 'rest_dakshin_aroma',
        authorName: 'Aarav Sharma',
        rating: 5,
        foodRating: 5,
        deliveryRating: 5,
        comment: 'Crisp masala dosa and hot sambar!',
      },
      'ord_past_1'
    );
    expect(useAppStore.getState().reviews[0].comment).toContain('Crisp masala dosa');

    // Create support ticket & reply
    const tkt = useAppStore.getState().createTicket({
      category: 'PAYMENT',
      subject: 'Verify UPI receipt',
      message: 'Please send GST receipt copy for my recent order.',
      orderId: 'ord_past_1',
    });
    useAppStore.getState().replyToTicket(tkt.id, 'Thank you for checking!');
    const updated = useAppStore.getState().tickets.find((t) => t.id === tkt.id)!;
    expect(updated.messages.length).toBe(3);

    // Ensure menu catalog has in-stock and out-of-stock states
    expect(SEED_MENU_ITEMS.some((m) => m.inStock)).toBe(true);
    expect(SEED_MENU_ITEMS.some((m) => !m.inStock)).toBe(true);
  });
});
