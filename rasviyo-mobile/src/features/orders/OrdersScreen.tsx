import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ReceiptText } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { OrderCard } from '@/components/cards/OrderCard';
import { EmptyState } from '@/components/feedback/EmptyState';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, spacing } from '@/theme';

/**
 * R171 My Orders, R172 Current Orders, R173 Completed Orders, R174 Cancelled Orders
 */
export function OrdersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<any>();
  const orders = useAppStore((s) => s.orders);
  const [tab, setTab] = useState<'current' | 'completed' | 'cancelled'>(
    route.params?.tab ?? 'current'
  );

  const grouped = useMemo(
    () => ({
      current: orders.filter(
        (o) => !['DELIVERED', 'CANCELLED', 'REJECTED'].includes(o.status)
      ),
      completed: orders.filter((o) => o.status === 'DELIVERED'),
      cancelled: orders.filter((o) => o.status === 'CANCELLED' || o.status === 'REJECTED'),
    }),
    [orders]
  );

  const visible = grouped[tab];

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader title="My Orders" subtitle="Track live deliveries & past receipts" />
      <View style={styles.content}>
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          items={[
            { key: 'current', label: 'Current', badge: grouped.current.length },
            { key: 'completed', label: 'Completed', badge: grouped.completed.length },
            { key: 'cancelled', label: 'Cancelled', badge: grouped.cancelled.length },
          ]}
        />

        {visible.length === 0 ? (
          <EmptyState
            icon={<ReceiptText size={30} color={colors.primary} />}
            title={`No ${tab} orders`}
            description="Your Rasviyo orders will appear here with real-time kitchen status and downloadable GST invoices."
            actionLabel="Explore Restaurants"
            onAction={() => navigation.navigate('MainTabs', { screen: 'HomeTab' })}
          />
        ) : (
          visible.map((order) => (
            <OrderCard
              key={order.id}
              order={order}
              onPress={() =>
                tab === 'current'
                  ? navigation.navigate('OrderTracking', { orderId: order.id })
                  : navigation.navigate('OrderDetail', { orderId: order.id })
              }
              primaryActionLabel={
                tab === 'current' ? 'Track Live' : tab === 'completed' ? 'Reorder' : 'Refund Status'
              }
              onPrimaryAction={() => {
                if (tab === 'current') {
                  navigation.navigate('OrderTracking', { orderId: order.id });
                } else if (tab === 'completed') {
                  navigation.navigate('OrderDetail', { orderId: order.id, highlightReorder: true });
                } else {
                  navigation.navigate('RefundStatus');
                }
              }}
            />
          ))
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
});
