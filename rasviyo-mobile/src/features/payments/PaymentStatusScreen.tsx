import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, Clock, RefreshCw, XCircle } from 'lucide-react-native';
import React from 'react';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'PaymentStatus'>;

/**
 * R148 Processing, R149 Success, R150 Failed, R151 Retry, R152 Verification Pending, R153 Order Confirmation
 */
export function PaymentStatusScreen({ navigation, route }: Props) {
  const { state, orderId } = route.params;
  const orders = useAppStore((s) => s.orders);
  const order = orders.find((o) => o.id === orderId) ?? orders[0];

  const isSuccess = state === 'success' || state === 'confirmed';
  const isFailed = state === 'failed' || state === 'retry';
  const isProcessing = state === 'processing';
  const isPending = state === 'pending';

  return (
    <AppScreen backgroundColor={colors.surface} padded>
      <View style={styles.center}>
        <View
          style={[
            styles.circle,
            isSuccess
              ? { backgroundColor: colors.successBackground }
              : isFailed
                ? { backgroundColor: colors.errorBackground }
                : { backgroundColor: colors.warningBackground },
          ]}
        >
          {isProcessing ? (
            <ActivityIndicator size="large" color={colors.primary} />
          ) : isSuccess ? (
            <CheckCircle2 size={46} color={colors.success} />
          ) : isFailed ? (
            <XCircle size={46} color={colors.error} />
          ) : (
            <Clock size={46} color={colors.warning} />
          )}
        </View>

        <AppText variant="largeHeading" align="center">
          {state === 'confirmed'
            ? 'Order Confirmed!'
            : state === 'success'
              ? 'Payment Successful'
              : state === 'processing'
                ? 'Processing Payment...'
                : state === 'pending'
                  ? 'Verification Pending'
                  : state === 'retry'
                    ? 'Retry Payment'
                    : 'Payment Failed'}
        </AppText>

        <AppText variant="body" color={colors.secondaryText} align="center" style={styles.desc}>
          {isSuccess
            ? `Your order ${order.publicRef} at ${order.restaurantName} is confirmed. Share OTP ${order.verificationCode} at delivery.`
            : isFailed
              ? 'Payment could not be verified by your bank or UPI app. No amount has been deducted, or any hold will auto-reverse.'
              : isPending
                ? 'Waiting for bank confirmation. We will automatically confirm your order or trigger an instant refund.'
                : 'Communicating securely with payment gateway. Please do not press back.'}
        </AppText>

        {isSuccess ? (
          <View style={styles.receiptBox}>
            <Row label="Order Reference" value={order.publicRef} />
            <Row label="Kitchen" value={order.restaurantName} />
            <Row label="Amount" value={formatINR(order.finalPayablePaise)} />
            <Row label="Delivery OTP" value={order.verificationCode} />
          </View>
        ) : null}

        <View style={styles.actions}>
          {isSuccess ? (
            <>
              <AppButton
                label="Track Live Order"
                onPress={() => navigation.replace('OrderTracking', { orderId: order.id })}
              />
              <AppButton
                variant="outline"
                label="Back to Home"
                onPress={() => navigation.replace('MainTabs')}
              />
            </>
          ) : isFailed ? (
            <>
              <AppButton
                label="Retry Payment"
                leftIcon={<RefreshCw size={17} color={colors.white} />}
                onPress={() => navigation.replace('Payment', { method: 'UPI' })}
              />
              <AppButton
                variant="outline"
                label="Switch to Cash on Delivery"
                onPress={() => navigation.replace('Payment', { method: 'COD' })}
              />
            </>
          ) : (
            <AppButton
              variant="secondary"
              label="Check Order Status"
              onPress={() => navigation.replace('OrderTracking', { orderId: order.id })}
            />
          )}
        </View>
      </View>
    </AppScreen>
  );
}

function Row({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.receiptRow}>
      <AppText variant="supporting" color={colors.secondaryText}>
        {label}
      </AppText>
      <AppText variant="bodyMedium">{value}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.md },
  circle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
  },
  desc: { maxWidth: 320 },
  receiptBox: {
    width: '100%',
    backgroundColor: colors.warmBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    padding: spacing.md,
    gap: 8,
  },
  receiptRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  actions: { width: '100%', gap: spacing.sm, marginTop: spacing.sm },
});
