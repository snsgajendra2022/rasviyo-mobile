import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { FileText, RotateCcw, Star } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { BillBreakdown } from '@/components/common/BillBreakdown';
import { OrderStatusBadge } from '@/components/common/OrderStatusBadge';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SEED_MENU_ITEMS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { colors, radius, spacing } from '@/theme';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'OrderDetail'>;

/**
 * R175 Order Details & R177 Reorder
 */
export function OrderDetailScreen({ navigation, route }: Props) {
  const orders = useAppStore((s) => s.orders);
  const showToast = useAppStore((s) => s.showToast);
  const addItem = useCartStore((s) => s.addItem);
  const clearCart = useCartStore((s) => s.clearCart);

  const order = orders.find((o) => o.id === route.params.orderId) ?? orders[0];

  const handleReorder = () => {
    clearCart();
    order.items.forEach((line) => {
      const menuItem = SEED_MENU_ITEMS.find((m) => m.id === line.itemId) ?? SEED_MENU_ITEMS[0];
      addItem({
        restaurantId: order.restaurantId,
        restaurantName: order.restaurantName,
        platformId: order.platformId,
        platformCode: line.platformCode,
        orderingModel: order.orderingModel,
        item: menuItem,
        quantity: line.quantity,
      });
    });
    showToast('success', 'Items added back to your cart!');
    navigation.navigate('Cart');
  };

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Order Details"
        subtitle={order.publicRef}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <AppText variant="restaurantName" style={{ flex: 1 }}>
              {order.restaurantName}
            </AppText>
            <OrderStatusBadge status={order.status} />
          </View>
          <AppText variant="supporting" color={colors.secondaryText}>
            {order.restaurantAddress}
          </AppText>
          <AppText variant="supporting" color={colors.mutedText}>
            Platform: {order.platformName} · Payment: {order.paymentMethod} ({order.paymentStatus})
          </AppText>
        </View>

        <View style={styles.card}>
          <AppText variant="sectionHeading">Items Ordered</AppText>
          {order.items.map((item) => (
            <View key={item.lineId} style={styles.rowBetween}>
              <AppText variant="body" style={{ flex: 1 }}>
                {item.quantity}× {item.name}
              </AppText>
              <AppText variant="bodyMedium">{formatINR(item.lineTotalPaise)}</AppText>
            </View>
          ))}
        </View>

        <BillBreakdown
          couponCode={order.couponCode}
          bill={{
            foodSubtotalPaise: order.subtotalPaise,
            variantTotalPaise: 0,
            addonTotalPaise: 0,
            grossItemsPaise: order.subtotalPaise,
            discountPaise: order.discountPaise,
            taxableSubtotalPaise: Math.max(0, order.subtotalPaise - order.discountPaise),
            packagingPaise: order.packagingPaise,
            deliveryFeePaise: order.deliveryFeePaise,
            platformFeePaise: order.platformFeePaise,
            taxPaise: order.taxPaise,
            tipPaise: order.tipPaise,
            finalPayablePaise: order.finalPayablePaise,
          }}
        />

        <View style={styles.actions}>
          <AppButton
            label="Reorder Same Meal"
            leftIcon={<RotateCcw size={17} color={colors.white} />}
            onPress={handleReorder}
          />
          <View style={styles.twoCol}>
            <View style={{ flex: 1 }}>
              <AppButton
                size="md"
                variant="outline"
                label="View Invoice"
                leftIcon={<FileText size={16} color={colors.primaryText} />}
                onPress={() => navigation.navigate('OrderInvoice', { orderId: order.id })}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppButton
                size="md"
                variant="secondary"
                label="Rate Order"
                leftIcon={<Star size={16} color={colors.primary} />}
                onPress={() => navigation.navigate('RateOrder', { orderId: order.id })}
              />
            </View>
          </View>
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs + 2,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs },
  actions: { gap: spacing.sm },
  twoCol: { flexDirection: 'row', gap: spacing.sm },
});
