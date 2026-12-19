import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Download } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { Divider } from '@/components/layout/Divider';
import { BRAND } from '@/config/brand';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'OrderInvoice'>;

/**
 * R176 Order Invoice (GST Tax Receipt)
 */
export function OrderInvoiceScreen({ navigation, route }: Props) {
  const orders = useAppStore((s) => s.orders);
  const showToast = useAppStore((s) => s.showToast);
  const order = orders.find((o) => o.id === route.params.orderId) ?? orders[0];

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader title="Tax Invoice" subtitle={order.publicRef} onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        <View style={styles.sheet}>
          <AppText variant="screenTitle" color={colors.primary}>
            {BRAND.appName}
          </AppText>
          <AppText variant="supporting" color={colors.secondaryText}>
            Tax Invoice · GSTIN 23AABCR1234F1Z5
          </AppText>

          <Divider />

          <Row label="Invoice No." value={`INV-${order.publicRef}`} />
          <Row label="Restaurant" value={order.restaurantName} />
          <Row label="Marketplace Source" value={order.platformName} />
          <Row label="Delivered To" value={order.deliveryAddress} />
          <Row label="Payment Method" value={`${order.paymentMethod} · ${order.paymentStatus}`} />

          <Divider />

          {order.items.map((item) => (
            <Row
              key={item.lineId}
              label={`${item.quantity}× ${item.name}`}
              value={formatINR(item.lineTotalPaise)}
            />
          ))}

          <Divider />

          <Row label="Subtotal" value={formatINR(order.subtotalPaise)} />
          {order.discountPaise > 0 ? (
            <Row label="Discount" value={`-${formatINR(order.discountPaise)}`} />
          ) : null}
          <Row label="Packaging & Delivery" value={formatINR(order.packagingPaise + order.deliveryFeePaise)} />
          <Row label="Platform Fee" value={formatINR(order.platformFeePaise)} />
          <Row label="CGST + SGST (5%)" value={formatINR(order.taxPaise)} />

          <Divider />

          <View style={styles.totalRow}>
            <AppText variant="sectionHeading">Grand Total</AppText>
            <AppText variant="price" color={colors.primary}>
              {formatINR(order.finalPayablePaise)}
            </AppText>
          </View>
        </View>

        <AppButton
          label="Email / Download Invoice PDF"
          leftIcon={<Download size={17} color={colors.white} />}
          onPress={() => showToast('success', `Invoice INV-${order.publicRef} emailed to your registered address.`)}
        />
      </View>
    </AppScreen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.row}>
      <AppText variant="supporting" color={colors.secondaryText} style={{ flex: 1 }}>
        {label}
      </AppText>
      <AppText variant="bodyMedium" style={{ flex: 1, textAlign: 'right' }}>
        {value}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  sheet: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: 6,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', gap: spacing.sm, paddingVertical: 3 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
});
