import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Banknote, CreditCard, ShieldCheck, Smartphone, Wallet } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { PaymentMethodCard } from '@/components/cards/PaymentMethodCard';
import { AppText } from '@/components/common/AppText';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, radius, spacing } from '@/theme';
import type { OrderRecord, PaymentMethod } from '@/types/domain';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'Payment'>;

/**
 * R143–R147 Payment Method Selection, UPI, Card Gateway, Cash on Delivery, Wallet
 */
export function PaymentScreen({ navigation, route }: Props) {
  const [method, setMethod] = useState<PaymentMethod>(route.params?.method ?? 'UPI');
  const [upiId, setUpiId] = useState('aarav@okhdfcbank');
  const [cardLast4, setCardLast4] = useState('4242');

  const items = useCartStore((s) => s.items);
  const restaurantId = useCartStore((s) => s.restaurantId);
  const restaurantName = useCartStore((s) => s.restaurantName);
  const platformId = useCartStore((s) => s.platformId);
  const platformCode = useCartStore((s) => s.platformCode);
  const orderingModel = useCartStore((s) => s.orderingModel);
  const fulfillmentMode = useCartStore((s) => s.fulfillmentMode);
  const contactlessDelivery = useCartStore((s) => s.contactlessDelivery);
  const deliveryInstructions = useCartStore((s) => s.deliveryInstructions);
  const coupon = useCartStore((s) => s.coupon);
  const getBillBreakdown = useCartStore((s) => s.getBillBreakdown);
  const clearCart = useCartStore((s) => s.clearCart);

  const selectedAddress = useLocationStore((s) => s.getSelectedAddress)();
  const addOrder = useAppStore((s) => s.addOrder);
  const showToast = useAppStore((s) => s.showToast);

  const bill = getBillBreakdown();
  const payable = bill.finalPayablePaise > 0 ? bill.finalPayablePaise : 28220;

  const handlePayNow = () => {
    const newOrderId = `ord_${Date.now()}`;
    const newOrder: OrderRecord = {
      id: newOrderId,
      publicRef: `RSV-2026-${String(Math.floor(1000 + Math.random() * 9000))}`,
      restaurantId: restaurantId ?? 'rest_gwalior_zaika',
      restaurantName: restaurantName ?? 'Gwalior Zaika Royal Kitchen',
      restaurantAddress: '14 Alkapuri Plaza, City Centre, Gwalior',
      restaurantPhone: '+91-751-4012200',
      platformId,
      platformName: platformCode === 'RASVIYO_DIRECT' ? 'Rasviyo Direct' : platformCode,
      orderingModel,
      fulfillmentMode,
      status: 'SUBMITTED',
      createdAt: new Date().toISOString(),
      etaMinutes: 24,
      deliveryAddress: `${selectedAddress.line1}, ${selectedAddress.city} ${selectedAddress.pinCode}`,
      deliveryInstructions,
      contactlessDelivery,
      verificationCode: String(Math.floor(100000 + Math.random() * 900000)),
      items,
      subtotalPaise: bill.grossItemsPaise,
      discountPaise: bill.discountPaise,
      packagingPaise: bill.packagingPaise,
      deliveryFeePaise: bill.deliveryFeePaise,
      platformFeePaise: bill.platformFeePaise,
      taxPaise: bill.taxPaise,
      tipPaise: bill.tipPaise,
      finalPayablePaise: payable,
      paymentMethod: method,
      paymentStatus: method === 'COD' ? 'COD_DUE' : 'PAID',
      couponCode: coupon?.code,
      timeline: [
        { status: 'SUBMITTED', label: 'Order Placed', timestamp: 'Just now', completed: true, current: true },
        { status: 'ACCEPTED', label: 'Waiting for Restaurant Confirmation', completed: false },
        { status: 'PREPARING', label: 'Food Preparing', completed: false },
        { status: 'OUT_FOR_DELIVERY', label: 'Out for Delivery', completed: false },
        { status: 'DELIVERED', label: 'Delivered', completed: false },
      ],
    };

    if (items.length > 0) {
      addOrder(newOrder);
      clearCart();
    }
    showToast('success', 'Order placed successfully.');
    navigation.replace('PaymentStatus', { state: 'confirmed', orderId: newOrderId });
  };

  return (
    <AppScreen
      scroll
      keyboardAware
      backgroundColor={colors.appBackground}
      stickyFooter={
        <View style={styles.footer}>
          <AppButton
            label={
              method === 'COD'
                ? `Place COD Order · ${formatINR(payable)}`
                : `Pay ${formatINR(payable)} via ${method}`
            }
            onPress={handlePayNow}
          />
        </View>
      }
    >
      <AppHeader
        title="Payment"
        subtitle={`Amount payable: ${formatINR(payable)}`}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <View style={styles.amountCard}>
          <AppText variant="supporting" color={colors.secondaryText}>
            Final Payable Amount
          </AppText>
          <AppText variant="finalPayable" color={colors.primary}>
            {formatINR(payable)}
          </AppText>
          <View style={styles.secRow}>
            <ShieldCheck size={14} color={colors.success} />
            <AppText variant="supporting" color={colors.success}>
              256-bit encrypted checkout · Automatic refund protection
            </AppText>
          </View>
        </View>

        <PaymentMethodCard
          icon={<Smartphone size={20} color={colors.primary} />}
          title="UPI Instant Pay"
          subtitle="GPay, PhonePe, Paytm, BHIM or any UPI ID"
          badge="Fastest"
          selected={method === 'UPI'}
          onSelect={() => setMethod('UPI')}
        />
        {method === 'UPI' ? (
          <View style={styles.subCard}>
            <AppInput
              label="Enter UPI ID (VPA)"
              value={upiId}
              onChangeText={setUpiId}
              autoCapitalize="none"
              placeholder="yourname@okaxis"
            />
          </View>
        ) : null}

        <PaymentMethodCard
          icon={<CreditCard size={20} color={colors.primary} />}
          title="Credit / Debit Card"
          subtitle="Visa, Mastercard, RuPay with RBI tokenization"
          selected={method === 'CARD'}
          onSelect={() => setMethod('CARD')}
        />
        {method === 'CARD' ? (
          <View style={styles.subCard}>
            <AppInput
              label="Saved Card Token (Demo Gateway)"
              value={`•••• •••• •••• ${cardLast4}`}
              onChangeText={(v) => setCardLast4(v.slice(-4))}
              helperText="Card credentials are tokenized via gateway — never stored raw."
            />
          </View>
        ) : null}

        <PaymentMethodCard
          icon={<Wallet size={20} color={colors.primary} />}
          title="Rasviyo Wallet & Partner Wallets"
          subtitle="Rasviyo Balance: ₹450 · Amazon Pay · Paytm Wallet"
          selected={method === 'WALLET'}
          onSelect={() => setMethod('WALLET')}
        />

        <PaymentMethodCard
          icon={<Banknote size={20} color={colors.primary} />}
          title="Cash / UPI on Delivery"
          subtitle="Pay smoothly when your rider arrives"
          selected={method === 'COD'}
          onSelect={() => setMethod('COD')}
        />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.xs },
  amountCard: {
    backgroundColor: colors.warmBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    padding: spacing.md,
    alignItems: 'center',
    gap: 4,
    marginBottom: spacing.sm,
  },
  secRow: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  subCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  footer: {
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
