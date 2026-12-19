import { Tag } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';
import type { Coupon } from '@/types/domain';
import { formatINR } from '@/utils/currency';

export interface CouponCardProps {
  coupon: Coupon;
  applied?: boolean;
  onApply: () => void;
}

export function CouponCard({ coupon, applied = false, onApply }: CouponCardProps) {
  return (
    <View style={[styles.card, applied && styles.applied]}>
      <View style={styles.top}>
        <View style={styles.codePill}>
          <Tag size={13} color={colors.primary} />
          <AppText variant="secondaryButton" color={colors.primary}>
            {coupon.code}
          </AppText>
        </View>
        <AppButton
          size="sm"
          fullWidth={false}
          variant={applied ? 'secondary' : 'primary'}
          label={applied ? 'Applied' : 'Apply'}
          onPress={onApply}
        />
      </View>
      <AppText variant="foodItemName">{coupon.title}</AppText>
      <AppText variant="supporting" color={colors.secondaryText}>
        {coupon.description}
      </AppText>
      <AppText variant="supporting" color={colors.mutedText}>
        Min order {formatINR(coupon.minOrderPaise)} · Valid until {coupon.validUntil}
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
    gap: 6,
    marginBottom: spacing.sm,
  },
  applied: {
    borderColor: colors.success,
    backgroundColor: colors.successBackground,
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  codePill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: colors.primaryLight,
    borderWidth: 1,
    borderStyle: 'dashed',
    borderColor: colors.primary,
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.sm,
  },
});
