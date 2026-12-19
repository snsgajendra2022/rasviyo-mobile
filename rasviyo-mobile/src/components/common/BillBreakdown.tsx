import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { Divider } from '@/components/layout/Divider';
import { colors, radius, spacing } from '@/theme';
import { formatINR, type BillBreakdownResult } from '@/utils/currency';

export interface BillBreakdownProps {
  bill: BillBreakdownResult;
  couponCode?: string | null;
}

export function BillBreakdown({ bill, couponCode }: BillBreakdownProps) {
  return (
    <View style={styles.card}>
      <AppText variant="sectionHeading" style={styles.heading}>
        Bill Summary
      </AppText>
      <Row label="Item subtotal" value={formatINR(bill.foodSubtotalPaise)} />
      {bill.variantTotalPaise > 0 ? (
        <Row label="Variant customization" value={formatINR(bill.variantTotalPaise)} />
      ) : null}
      {bill.addonTotalPaise > 0 ? (
        <Row label="Add-ons" value={formatINR(bill.addonTotalPaise)} />
      ) : null}
      {bill.discountPaise > 0 ? (
        <Row
          label={`Coupon discount${couponCode ? ` (${couponCode})` : ''}`}
          value={`-${formatINR(bill.discountPaise)}`}
          valueColor={colors.success}
        />
      ) : null}
      <Row label="Restaurant packaging" value={formatINR(bill.packagingPaise)} />
      <Row
        label="Delivery fee"
        value={bill.deliveryFeePaise === 0 ? 'FREE' : formatINR(bill.deliveryFeePaise)}
        valueColor={bill.deliveryFeePaise === 0 ? colors.success : colors.primaryText}
      />
      <Row label="Platform fee" value={formatINR(bill.platformFeePaise)} />
      <Row label="GST & applicable taxes (5%)" value={formatINR(bill.taxPaise)} />
      {bill.tipPaise > 0 ? (
        <Row label="Delivery partner tip" value={formatINR(bill.tipPaise)} />
      ) : null}
      <Divider verticalMargin={spacing.sm} />
      <View style={styles.totalRow}>
        <AppText variant="sectionHeading">To Pay</AppText>
        <AppText variant="price" color={colors.primary}>
          {formatINR(bill.finalPayablePaise)}
        </AppText>
      </View>
    </View>
  );
}

function Row({
  label,
  value,
  valueColor = colors.primaryText,
}: {
  label: string;
  value: string;
  valueColor?: string;
}) {
  return (
    <View style={styles.row}>
      <AppText variant="body" color={colors.secondaryText}>
        {label}
      </AppText>
      <AppText variant="bodyMedium" color={valueColor}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  heading: { marginBottom: spacing.sm },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: 4,
  },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
});
