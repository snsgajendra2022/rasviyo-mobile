import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, RefreshCcw } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { EmptyState } from '@/components/feedback/EmptyState';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'RefundStatus'>;

/**
 * R196 Refund Status
 */
export function RefundStatusScreen({ navigation }: Props) {
  const orders = useAppStore((s) => s.orders);
  const refundedOrders = orders.filter((o) => Boolean(o.refundStatus));

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader title="Refund Status" onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        {refundedOrders.length === 0 ? (
          <EmptyState
            icon={<RefreshCcw size={30} color={colors.primary} />}
            title="No active refunds"
            description="Any automatic refund for cancelled orders or unverified payment holds will be tracked here transparently."
          />
        ) : (
          refundedOrders.map((order) => (
            <View key={order.id} style={styles.card}>
              <View style={styles.rowBetween}>
                <AppText variant="foodItemName">{order.restaurantName}</AppText>
                <View style={styles.badge}>
                  <CheckCircle2 size={13} color={colors.success} />
                  <AppText variant="statusBadge" color={colors.success}>
                    {order.refundStatus?.state}
                  </AppText>
                </View>
              </View>
              <AppText variant="price" color={colors.primary}>
                {formatINR(order.refundStatus?.amountPaise ?? order.finalPayablePaise)}
              </AppText>
              <AppText variant="body" color={colors.secondaryText}>
                {order.refundStatus?.reason}
              </AppText>
              <AppText variant="supporting" color={colors.mutedText}>
                Order {order.publicRef} · Refund Ref {order.refundStatus?.id} · Updated {order.refundStatus?.updatedAt}
              </AppText>
            </View>
          ))
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: colors.successBackground,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 4,
    borderRadius: radius.pill,
  },
});
