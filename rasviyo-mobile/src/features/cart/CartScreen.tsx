import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronRight, ShieldCheck, ShoppingBag, Tag, Trash2 } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { Pressable, StyleSheet, Switch, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { QuantityStepper } from '@/components/buttons/QuantityStepper';
import { AppText } from '@/components/common/AppText';
import { BillBreakdown } from '@/components/common/BillBreakdown';
import { FilterChip } from '@/components/common/FilterChip';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { EmptyState } from '@/components/feedback/EmptyState';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { colors, radius, spacing } from '@/theme';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'Cart'>;

const TIP_OPTIONS = [0, 2000, 3000, 5000]; // ₹0, ₹20, ₹30, ₹50

/**
 * R119–R128 & R133 Shopping Cart, Empty Cart, Conflict Dialog, Bill Breakdown, Instructions, Contactless, Packaging, Tip
 */
export function CartScreen({ navigation, route }: Props) {
  const items = useCartStore((s) => s.items);
  const restaurantName = useCartStore((s) => s.restaurantName);
  const platformCode = useCartStore((s) => s.platformCode);
  const coupon = useCartStore((s) => s.coupon);
  const tipPaise = useCartStore((s) => s.tipPaise);
  const contactlessDelivery = useCartStore((s) => s.contactlessDelivery);
  const ecoPackaging = useCartStore((s) => s.ecoPackaging);
  const cutleryRequired = useCartStore((s) => s.cutleryRequired);
  const deliveryInstructions = useCartStore((s) => s.deliveryInstructions);
  const pendingConflict = useCartStore((s) => s.pendingConflict);

  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const removeLine = useCartStore((s) => s.removeLine);
  const clearCart = useCartStore((s) => s.clearCart);
  const confirmReplaceCart = useCartStore((s) => s.confirmReplaceCart);
  const cancelReplaceCart = useCartStore((s) => s.cancelReplaceCart);
  const removeCoupon = useCartStore((s) => s.removeCoupon);
  const setTipPaise = useCartStore((s) => s.setTipPaise);
  const setContactlessDelivery = useCartStore((s) => s.setContactlessDelivery);
  const setEcoPackaging = useCartStore((s) => s.setEcoPackaging);
  const setCutleryRequired = useCartStore((s) => s.setCutleryRequired);
  const setDeliveryInstructions = useCartStore((s) => s.setDeliveryInstructions);
  const getBillBreakdown = useCartStore((s) => s.getBillBreakdown);

  const openConfirm = useAppStore((s) => s.openConfirm);
  const showToast = useAppStore((s) => s.showToast);

  const isEmpty = route.params?.previewEmpty || items.length === 0;
  const bill = getBillBreakdown();

  useEffect(() => {
    const dialog = route.params?.dialog;
    if (dialog === 'restaurantConflict' || pendingConflict) {
      openConfirm({
        title: 'Replace cart items?',
        message: `Your cart contains dishes from ${restaurantName ?? 'another restaurant'}. Replace your cart with ${pendingConflict?.restaurantName ?? 'the newly selected restaurant'}?`,
        confirmLabel: 'Replace Cart',
        destructive: true,
        onConfirm: () => {
          confirmReplaceCart();
          showToast('success', 'Cart updated with new restaurant.');
        },
      });
      return () => cancelReplaceCart();
    }
    if (dialog === 'clearCart') {
      openConfirm({
        title: 'Clear entire cart?',
        message: 'All selected dishes and applied coupons will be removed.',
        confirmLabel: 'Clear Cart',
        destructive: true,
        onConfirm: () => {
          clearCart();
          showToast('info', 'Cart cleared.');
        },
      });
    }
    if (dialog === 'removeItem' && items[0]) {
      openConfirm({
        title: `Remove ${items[0].name}?`,
        message: 'Remove this customized dish from your shopping cart?',
        confirmLabel: 'Remove',
        destructive: true,
        onConfirm: () => {
          removeLine(items[0].lineId);
          showToast('info', 'Item removed from cart.');
        },
      });
    }
  }, [
    cancelReplaceCart,
    clearCart,
    confirmReplaceCart,
    items,
    openConfirm,
    pendingConflict,
    removeLine,
    restaurantName,
    route.params?.dialog,
    showToast,
  ]);

  return (
    <AppScreen
      scroll
      keyboardAware
      backgroundColor={colors.appBackground}
      stickyFooter={
        !isEmpty ? (
          <View style={styles.footer}>
            <View>
              <AppText variant="supporting" color={colors.secondaryText}>
                Final Payable
              </AppText>
              <AppText variant="price" color={colors.primary}>
                {formatINR(bill.finalPayablePaise)}
              </AppText>
            </View>
            <View style={{ flex: 1 }}>
              <AppButton
                label="Proceed to Checkout"
                onPress={() => navigation.navigate('Checkout')}
              />
            </View>
          </View>
        ) : undefined
      }
    >
      <AppHeader
        title="Shopping Cart"
        subtitle={restaurantName ? `${restaurantName} · ${platformCode}` : undefined}
        onBack={() => navigation.goBack()}
        rightSlot={
          !isEmpty ? (
            <Pressable
              onPress={() =>
                openConfirm({
                  title: 'Clear cart?',
                  message: 'Remove all items currently in your cart?',
                  confirmLabel: 'Clear',
                  destructive: true,
                  onConfirm: () => {
                    clearCart();
                    showToast('info', 'Cart cleared.');
                  },
                })
              }
            >
              <Trash2 size={20} color={colors.error} />
            </Pressable>
          ) : undefined
        }
      />

      <View style={styles.content}>
        {isEmpty ? (
          <EmptyState
            icon={<ShoppingBag size={32} color={colors.primary} />}
            title="Your Rasviyo cart is empty"
            description="Add delicious dishes from nearby verified kitchens and compare offers before checkout."
            actionLabel="Browse Restaurants"
            onAction={() => navigation.navigate('MainTabs')}
          />
        ) : (
          <>
            {/* Cart Items */}
            <View style={styles.card}>
              {items.map((line) => (
                <View key={line.lineId} style={styles.lineRow}>
                  <ImageWithFallback sourceKey={line.imageKey} style={styles.thumb} />
                  <View style={{ flex: 1, gap: 3 }}>
                    <AppText variant="foodItemName">{line.name}</AppText>
                    {line.selectedVariant ? (
                      <AppText variant="supporting" color={colors.secondaryText}>
                        {line.selectedVariant.label}
                      </AppText>
                    ) : null}
                    {line.selectedAddons.length > 0 ? (
                      <AppText variant="supporting" color={colors.secondaryText}>
                        Add-ons: {line.selectedAddons.map((a) => a.label).join(', ')}
                      </AppText>
                    ) : null}
                    <View style={styles.lineFooter}>
                      <AppText variant="foodItemName" color={colors.primary}>
                        {formatINR(line.lineTotalPaise)}
                      </AppText>
                      <QuantityStepper
                        compact
                        quantity={line.quantity}
                        onDecrement={() => updateQuantity(line.lineId, -1)}
                        onIncrement={() => updateQuantity(line.lineId, 1)}
                      />
                    </View>
                  </View>
                </View>
              ))}
            </View>

            {/* Apply Coupon Card (R129–R132) */}
            <Pressable style={styles.couponRow} onPress={() => navigation.navigate('Coupons')}>
              <View style={styles.couponIcon}>
                <Tag size={18} color={colors.primary} />
              </View>
              <View style={{ flex: 1 }}>
                <AppText variant="foodItemName">
                  {coupon ? `${coupon.code} Applied` : 'Apply Coupon'}
                </AppText>
                <AppText variant="supporting" color={coupon ? colors.success : colors.secondaryText}>
                  {coupon
                    ? `You save ${formatINR(bill.discountPaise)} on this order!`
                    : 'View available Rasviyo Direct & partner offers'}
                </AppText>
              </View>
              {coupon ? (
                <Pressable onPress={removeCoupon}>
                  <AppText variant="secondaryButton" color={colors.error}>
                    Remove
                  </AppText>
                </Pressable>
              ) : (
                <ChevronRight size={18} color={colors.secondaryText} />
              )}
            </Pressable>

            {/* Delivery Partner Tip (R133) */}
            <View style={styles.card}>
              <AppText variant="sectionHeading">Tip your delivery partner</AppText>
              <AppText variant="supporting" color={colors.secondaryText}>
                100% of your tip goes directly to your rider.
              </AppText>
              <View style={styles.tipRow}>
                {TIP_OPTIONS.map((amount) => (
                  <FilterChip
                    key={amount}
                    label={amount === 0 ? 'No tip' : formatINR(amount)}
                    active={tipPaise === amount}
                    onPress={() => setTipPaise(amount)}
                  />
                ))}
              </View>
            </View>

            {/* Delivery Instructions, Contactless & Packaging (R126–R128) */}
            <View style={styles.card}>
              <AppText variant="sectionHeading">Delivery & Packaging Preferences</AppText>
              <ToggleRow
                title="Contactless delivery"
                subtitle="Leave order safely at your doorstep or security desk"
                value={contactlessDelivery}
                onValueChange={setContactlessDelivery}
              />
              <ToggleRow
                title="Eco-friendly tamper-proof packaging"
                subtitle="Recommended for curries & thalis"
                value={ecoPackaging}
                onValueChange={setEcoPackaging}
              />
              <ToggleRow
                title="Include disposable cutlery & napkins"
                subtitle="Keep off to reduce single-use waste"
                value={cutleryRequired}
                onValueChange={setCutleryRequired}
              />
              <AppInput
                label="Delivery Instructions"
                value={deliveryInstructions}
                onChangeText={setDeliveryInstructions}
                placeholder="e.g., Avoid ringing doorbell, call on arrival"
              />
            </View>

            {/* Dynamic Integer-Paise Bill Breakdown (R125) */}
            <BillBreakdown bill={bill} couponCode={coupon?.code} />

            <View style={styles.trustBar}>
              <ShieldCheck size={16} color={colors.success} />
              <AppText variant="supporting" color={colors.secondaryText} style={{ flex: 1 }}>
                Prices and item availability are revalidated with the kitchen right before checkout.
              </AppText>
            </View>
          </>
        )}
      </View>
    </AppScreen>
  );
}

function ToggleRow({
  title,
  subtitle,
  value,
  onValueChange,
}: {
  title: string;
  subtitle: string;
  value: boolean;
  onValueChange: (val: boolean) => void;
}) {
  return (
    <View style={styles.toggleRow}>
      <View style={{ flex: 1 }}>
        <AppText variant="bodyMedium">{title}</AppText>
        <AppText variant="supporting" color={colors.secondaryText}>
          {subtitle}
        </AppText>
      </View>
      <Switch
        value={value}
        onValueChange={onValueChange}
        trackColor={{ false: colors.border, true: colors.primaryLight }}
        thumbColor={value ? colors.primary : colors.white}
      />
    </View>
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
    gap: spacing.sm,
  },
  lineRow: {
    flexDirection: 'row',
    gap: spacing.sm,
    paddingBottom: spacing.sm,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
  },
  thumb: { width: 64, height: 64, borderRadius: radius.md },
  lineFooter: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 4,
  },
  couponRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warmBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    padding: spacing.md,
  },
  couponIcon: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tipRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  toggleRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: 4,
  },
  trustBar: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs, paddingHorizontal: 4 },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
