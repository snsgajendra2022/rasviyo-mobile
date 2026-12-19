/**
 * Integer-paise Indian currency math and formatting (Specification Section 15)
 * Never use floating point arithmetic for monetary sums.
 */

export function formatINR(paise: number, options?: { showZeroDecimals?: boolean }): string {
  const safePaise = Math.round(Number.isFinite(paise) ? paise : 0);
  const negative = safePaise < 0;
  const absPaise = Math.abs(safePaise);
  const rupees = Math.floor(absPaise / 100);
  const remPaise = absPaise % 100;
  const formattedRupees = rupees.toLocaleString('en-IN');
  const decimalPart =
    remPaise > 0 || options?.showZeroDecimals ? `.${String(remPaise).padStart(2, '0')}` : '';
  return `${negative ? '-' : ''}₹${formattedRupees}${decimalPart}`;
}

export interface BillCalculationInput {
  itemSubtotalPaise: number;
  variantTotalPaise?: number;
  addonTotalPaise?: number;
  discountPaise?: number;
  packagingPaise?: number;
  deliveryFeePaise?: number;
  platformFeePaise?: number;
  taxRateBps?: number; // e.g., 500 = 5.00% GST
  tipPaise?: number;
}

export interface BillBreakdownResult {
  foodSubtotalPaise: number;
  variantTotalPaise: number;
  addonTotalPaise: number;
  grossItemsPaise: number;
  discountPaise: number;
  taxableSubtotalPaise: number;
  packagingPaise: number;
  deliveryFeePaise: number;
  platformFeePaise: number;
  taxPaise: number;
  tipPaise: number;
  finalPayablePaise: number;
}

export function calculateBillBreakdown(input: BillCalculationInput): BillBreakdownResult {
  const foodSubtotalPaise = Math.max(0, Math.round(input.itemSubtotalPaise));
  const variantTotalPaise = Math.max(0, Math.round(input.variantTotalPaise ?? 0));
  const addonTotalPaise = Math.max(0, Math.round(input.addonTotalPaise ?? 0));
  const grossItemsPaise = foodSubtotalPaise + variantTotalPaise + addonTotalPaise;

  const discountPaise = Math.min(grossItemsPaise, Math.max(0, Math.round(input.discountPaise ?? 0)));
  const taxableSubtotalPaise = Math.max(0, grossItemsPaise - discountPaise);

  const packagingPaise = Math.max(0, Math.round(input.packagingPaise ?? 0));
  const deliveryFeePaise = Math.max(0, Math.round(input.deliveryFeePaise ?? 0));
  const platformFeePaise = Math.max(0, Math.round(input.platformFeePaise ?? 0));
  const taxRateBps = Math.max(0, Math.round(input.taxRateBps ?? 500));
  const taxPaise = Math.round(((taxableSubtotalPaise + packagingPaise) * taxRateBps) / 10000);
  const tipPaise = Math.max(0, Math.round(input.tipPaise ?? 0));

  const finalPayablePaise =
    taxableSubtotalPaise + packagingPaise + deliveryFeePaise + platformFeePaise + taxPaise + tipPaise;

  return {
    foodSubtotalPaise,
    variantTotalPaise,
    addonTotalPaise,
    grossItemsPaise,
    discountPaise,
    taxableSubtotalPaise,
    packagingPaise,
    deliveryFeePaise,
    platformFeePaise,
    taxPaise,
    tipPaise,
    finalPayablePaise,
  };
}
