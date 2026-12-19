import { ArrowRight, ShoppingBag } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { useCartStore } from '@/store/useCartStore';
import { colors, radius, shadows, spacing } from '@/theme';
import { formatINR } from '@/utils/currency';

export interface CartSummaryProps {
  onPress: () => void;
  bottomOffset?: number;
}

export function CartSummary({ onPress, bottomOffset = 12 }: CartSummaryProps) {
  const items = useCartStore((s) => s.items);
  const restaurantName = useCartStore((s) => s.restaurantName);
  const getBillBreakdown = useCartStore((s) => s.getBillBreakdown);

  const count = items.reduce((sum, i) => sum + i.quantity, 0);
  if (count === 0) return null;

  const bill = getBillBreakdown();

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={[styles.bar, { marginBottom: bottomOffset }]}
    >
      <View style={styles.left}>
        <View style={styles.iconWrap}>
          <ShoppingBag size={18} color={colors.white} />
        </View>
        <View style={{ flex: 1 }}>
          <AppText variant="secondaryButton" color={colors.white}>
            {count} {count === 1 ? 'item' : 'items'} · {formatINR(bill.finalPayablePaise)}
          </AppText>
          {restaurantName ? (
            <AppText variant="supporting" color="rgba(255,255,255,0.88)" numberOfLines={1}>
              {restaurantName}
            </AppText>
          ) : null}
        </View>
      </View>
      <View style={styles.cta}>
        <AppText variant="secondaryButton" color={colors.white}>
          View Cart
        </AppText>
        <ArrowRight size={16} color={colors.white} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    marginHorizontal: spacing.md,
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: spacing.sm,
    ...shadows.md,
  },
  left: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flex: 1 },
  iconWrap: {
    width: 34,
    height: 34,
    borderRadius: radius.sm + 2,
    backgroundColor: 'rgba(255,255,255,0.2)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
});
