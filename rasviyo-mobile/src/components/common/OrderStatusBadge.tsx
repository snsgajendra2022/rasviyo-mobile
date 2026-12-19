import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';
import type { OrderStatus } from '@/types/domain';

const STATUS_META: Record<OrderStatus, { label: string; bg: string; fg: string }> = {
  PAYMENT_PENDING: { label: 'Payment Pending', bg: colors.warningBackground, fg: colors.warning },
  SUBMITTED: { label: 'Awaiting Restaurant', bg: colors.warningBackground, fg: colors.warning },
  ACCEPTED: { label: 'Accepted', bg: colors.informationBackground, fg: colors.information },
  PREPARING: { label: 'Preparing', bg: colors.primaryLight, fg: colors.primary },
  READY_FOR_PICKUP: { label: 'Food Ready', bg: colors.primaryLight, fg: colors.primary },
  RIDER_ASSIGNED: { label: 'Rider Assigned', bg: colors.informationBackground, fg: colors.information },
  PICKED_UP: { label: 'Picked Up', bg: colors.informationBackground, fg: colors.information },
  OUT_FOR_DELIVERY: { label: 'Out for Delivery', bg: colors.primaryLight, fg: colors.primary },
  DELIVERED: { label: 'Delivered', bg: colors.successBackground, fg: colors.success },
  DELAYED: { label: 'Delayed', bg: colors.warningBackground, fg: colors.warning },
  DELIVERY_FAILED: { label: 'Delivery Failed', bg: colors.errorBackground, fg: colors.error },
  CANCELLED: { label: 'Cancelled', bg: colors.errorBackground, fg: colors.error },
  REJECTED: { label: 'Declined', bg: colors.errorBackground, fg: colors.error },
};

export function OrderStatusBadge({ status }: { status: OrderStatus }) {
  const meta = STATUS_META[status] ?? {
    label: status,
    bg: colors.surfaceSecondary,
    fg: colors.secondaryText,
  };
  return (
    <View style={[styles.badge, { backgroundColor: meta.bg }]}>
      <AppText variant="statusBadge" color={meta.fg}>
        {meta.label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
    alignSelf: 'flex-start',
  },
});
