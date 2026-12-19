import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { OrderStatusBadge } from '@/components/common/OrderStatusBadge';
import { Divider } from '@/components/layout/Divider';
import { colors, radius, shadows, spacing } from '@/theme';
import type { OrderRecord } from '@/types/domain';
import { formatINR } from '@/utils/currency';

export interface OrderCardProps {
  order: OrderRecord;
  onPress: () => void;
  onPrimaryAction?: () => void;
  primaryActionLabel?: string;
}

export function OrderCard({
  order,
  onPress,
  onPrimaryAction,
  primaryActionLabel,
}: OrderCardProps) {
  const itemsText = order.items.map((i) => `${i.quantity}× ${i.name}`).join(', ');

  return (
    <Pressable onPress={onPress} style={styles.card}>
      <View style={styles.top}>
        <View style={{ flex: 1 }}>
          <AppText variant="restaurantName" numberOfLines={1}>
            {order.restaurantName}
          </AppText>
          <AppText variant="supporting" color={colors.secondaryText}>
            {order.publicRef} · {order.platformName}
          </AppText>
        </View>
        <OrderStatusBadge status={order.status} />
      </View>

      <Divider verticalMargin={spacing.sm} />

      <AppText variant="body" color={colors.secondaryText} numberOfLines={2}>
        {itemsText}
      </AppText>

      <View style={styles.footer}>
        <View>
          <AppText variant="supporting" color={colors.mutedText}>
            Total paid ({order.paymentMethod})
          </AppText>
          <AppText variant="price">{formatINR(order.finalPayablePaise)}</AppText>
        </View>
        {onPrimaryAction && primaryActionLabel ? (
          <AppButton
            size="sm"
            fullWidth={false}
            label={primaryActionLabel}
            onPress={onPrimaryAction}
          />
        ) : (
          <View style={styles.viewMore}>
            <AppText variant="secondaryButton" color={colors.primary}>
              Details
            </AppText>
            <ChevronRight size={16} color={colors.primary} />
          </View>
        )}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm + 2,
    ...shadows.xs,
  },
  top: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'space-between', gap: spacing.xs },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginTop: spacing.sm,
  },
  viewMore: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
