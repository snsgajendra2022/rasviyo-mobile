import { calculateBillBreakdown, formatINR } from '@/utils/currency';

describe('Currency & Integer Paise Billing Math', () => {
  it('formats INR accurately in Indian number grouping without floating point drift', () => {
    expect(formatINR(0)).toBe('₹0');
    expect(formatINR(24900)).toBe('₹249');
    expect(formatINR(28220)).toBe('₹282.20');
    expect(formatINR(12500000)).toBe('₹1,25,000');
    expect(formatINR(-5000)).toBe('-₹50');
  });

  it('computes dynamic bill breakdown using exact integer paise', () => {
    const bill = calculateBillBreakdown({
      itemSubtotalPaise: 24900 * 2,
      variantTotalPaise: 9000,
      addonTotalPaise: 5500,
      discountPaise: 5000,
      packagingPaise: 1500,
      deliveryFeePaise: 2000,
      platformFeePaise: 500,
      taxRateBps: 500, // 5% GST
      tipPaise: 2000,
    });

    expect(bill.grossItemsPaise).toBe(64300);
    expect(bill.taxableSubtotalPaise).toBe(59300);
    expect(bill.taxPaise).toBe(Math.round(((59300 + 1500) * 500) / 10000));
    expect(bill.finalPayablePaise).toBe(
      59300 + 1500 + 2000 + 500 + bill.taxPaise + 2000
    );
  });

  it('never lets discounts exceed gross item subtotal', () => {
    const bill = calculateBillBreakdown({
      itemSubtotalPaise: 10000,
      discountPaise: 99999,
      packagingPaise: 0,
      deliveryFeePaise: 0,
      platformFeePaise: 0,
      taxRateBps: 500,
    });
    expect(bill.discountPaise).toBe(10000);
    expect(bill.taxableSubtotalPaise).toBe(0);
    expect(bill.finalPayablePaise).toBe(0);
  });
});
