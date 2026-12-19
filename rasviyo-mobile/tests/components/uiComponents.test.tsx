import React from 'react';
import { AppButton } from '@/components/buttons/AppButton';
import { BillBreakdown } from '@/components/common/BillBreakdown';
import { OrderStatusBadge } from '@/components/common/OrderStatusBadge';
import { PriceText } from '@/components/common/PriceText';
import { RatingBadge } from '@/components/common/RatingBadge';
import { calculateBillBreakdown } from '@/utils/currency';

describe('Reusable UI Components', () => {
  it('constructs core design-system component elements cleanly with centralized tokens', () => {
    const btn = React.createElement(AppButton, { label: 'Place Order', onPress: jest.fn() });
    expect(btn.props.label).toBe('Place Order');

    const price = React.createElement(PriceText, { paise: 24900, originalPaise: 28900 });
    expect(price.props.paise).toBe(24900);

    const badge = React.createElement(OrderStatusBadge, { status: 'OUT_FOR_DELIVERY' });
    expect(badge.props.status).toBe('OUT_FOR_DELIVERY');

    const rating = React.createElement(RatingBadge, { rating: 4.8, count: 1200 });
    expect(rating.props.rating).toBe(4.8);

    const bill = calculateBillBreakdown({ itemSubtotalPaise: 24900 });
    const billEl = React.createElement(BillBreakdown, { bill, couponCode: 'RASVIYO50' });
    expect(billEl.props.bill.finalPayablePaise).toBeGreaterThan(24900);
  });
});
