import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Alert, Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { DietaryBadge, PrimaryButton } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { formatAddressLabel, formatINR, t } from '../src/i18n';
import { colors, radius } from '../src/theme';
import { safeGoBack } from '../src/utils/navigation';

/**
 * C24–C25: Cart & Eligible Coupon Chooser
 */
export default function CartScreen() {
  const router = useRouter();
  const { locale, cart, selectedAddress, refreshCart } = useApp();
  const [offers, setOffers] = useState<any[]>([]);
  const [couponModal, setCouponModal] = useState(false);

  useEffect(() => {
    refreshCart();
    apiRequest<any[]>('/offers/eligible')
      .then(setOffers)
      .catch(() => {});
  }, [refreshCart]);

  const updateQty = async (lineId: string, quantity: number) => {
    try {
      await apiRequest(`/cart/items/${lineId}`, { method: 'PATCH', body: { quantity } });
      await refreshCart();
    } catch (e: any) {
      Alert.alert(t(locale, 'updateFailed'), e.message);
    }
  };

  const applyCoupon = async (code: string) => {
    try {
      await apiRequest('/cart/coupon', { method: 'POST', body: { code } });
      await refreshCart();
      setCouponModal(false);
    } catch (e: any) {
      Alert.alert(t(locale, 'couponIneligible'), e.message);
    }
  };

  const removeCoupon = async () => {
    await apiRequest('/cart/coupon', { method: 'DELETE' }).catch(() => {});
    await refreshCart();
  };

  if (!cart || cart.lines.length === 0) {
    return (
      <SafeAreaView style={s.safe}>
        <View style={s.head}>
          <Pressable onPress={() => safeGoBack(router, '/home')} style={s.back}>
            <Ionicons name="arrow-back" size={24} color={colors.ink} />
          </Pressable>
          <Text style={s.title}>{t(locale, 'yourCart')}</Text>
        </View>
        <View style={s.empty}>
          <Ionicons name="bag-outline" size={48} color={colors.inkMuted} />
          <Text style={s.emptyTitle}>{t(locale, 'cartEmptyTitle')}</Text>
          <Text style={s.emptySub}>{t(locale, 'cartEmptySub')}</Text>
          <View style={{ marginTop: 18, width: 200 }}>
            <PrimaryButton label={t(locale, 'browseRestaurants')} onPress={() => router.replace('/home')} />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => safeGoBack(router, '/home')} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <View>
          <Text style={s.title}>{t(locale, 'yourCart')}</Text>
          <Text style={s.sub}>{cart.outletName}</Text>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body}>
        <View style={s.card}>
          {cart.lines.map((line) => (
            <View key={line.id} style={s.lineRow}>
              <View style={{ flex: 1 }}>
                <DietaryBadge diet={line.dietLabel} />
                <Text style={s.itemName}>{line.name}</Text>
                {(line.variantLabel || line.modifierLabels.length > 0) && (
                  <Text style={s.opts}>
                    {[line.variantLabel, ...line.modifierLabels].filter(Boolean).join(' · ')}
                  </Text>
                )}
                <Text style={s.price}>{formatINR(line.lineTotalMinor)}</Text>
              </View>

              <View style={s.stepper}>
                <Pressable style={s.stepBtn} onPress={() => updateQty(line.id, line.quantity - 1)}>
                  <Text style={s.stepTxt}>−</Text>
                </Pressable>
                <Text style={s.qty}>{line.quantity}</Text>
                <Pressable style={s.stepBtn} onPress={() => updateQty(line.id, line.quantity + 1)}>
                  <Text style={s.stepTxt}>+</Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>

        {/* Coupon Section */}
        <Pressable style={s.couponCard} onPress={() => setCouponModal(true)}>
          <Ionicons name="pricetag-outline" size={20} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={s.couponTitle}>
              {cart.couponCode ? t(locale, 'couponApplied', { code: cart.couponCode }) : t(locale, 'applyCoupon')}
            </Text>
            <Text style={s.sub}>
              {cart.couponCode ? t(locale, 'tapToChangeOffer') : t(locale, 'viewEligibleOffers')}
            </Text>
          </View>
          {cart.couponCode ? (
            <Pressable onPress={removeCoupon}>
              <Text style={{ color: colors.error, fontWeight: '800' }}>{t(locale, 'remove')}</Text>
            </Pressable>
          ) : (
            <Ionicons name="chevron-forward" size={18} color={colors.inkSecondary} />
          )}
        </Pressable>

        {/* Delivery Address */}
        <Pressable style={s.couponCard} onPress={() => router.push('/addresses')}>
          <Ionicons name="location-outline" size={20} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={s.couponTitle}>
              {t(locale, 'deliverToLabel', {
                label: selectedAddress ? formatAddressLabel(selectedAddress.label, locale) : t(locale, 'selectAddress'),
              })}
            </Text>
            <Text style={s.sub}>
              {selectedAddress ? `${selectedAddress.line1}, ${selectedAddress.city}` : t(locale, 'tapToChooseAddress')}
            </Text>
          </View>
          <Text style={{ color: colors.primary, fontWeight: '800' }}>{t(locale, 'change')}</Text>
        </Pressable>

        <View style={s.noteBox}>
          <Text style={s.sub}>{t(locale, 'cartSubtotalNote', { amount: formatINR(cart.subtotalMinor) })}</Text>
        </View>
      </ScrollView>

      <View style={s.footer}>
        <PrimaryButton
          label={t(locale, 'continueToCheckout', { amount: formatINR(cart.subtotalMinor) })}
          onPress={() => router.push('/checkout')}
        />
      </View>

      {/* Coupon Chooser Modal (C25) */}
      <Modal visible={couponModal} transparent animationType="slide">
        <View style={s.modalBg}>
          <View style={s.sheet}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' }}>
              <Text style={s.title}>{t(locale, 'availableOffers')}</Text>
              <Pressable onPress={() => setCouponModal(false)}>
                <Ionicons name="close" size={24} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView style={{ marginTop: 14, maxHeight: 360 }}>
              {offers.map((o) => (
                <View key={o.code} style={[s.offerCard, !o.eligible && { opacity: 0.6 }]}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.offerCode}>{o.code}</Text>
                    <Text style={s.itemName}>{o.title}</Text>
                    <Text style={s.sub}>{o.description}</Text>
                    {!o.eligible && <Text style={s.ineligible}>{o.ineligibleReason}</Text>}
                  </View>
                  <Pressable
                    disabled={!o.eligible}
                    onPress={() => applyCoupon(o.code)}
                    style={[s.applyBtn, !o.eligible && { backgroundColor: colors.line }]}
                  >
                    <Text style={[s.applyTxt, !o.eligible && { color: colors.inkMuted }]}>{t(locale, 'apply')}</Text>
                  </Pressable>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13, color: colors.inkSecondary, marginTop: 2 },
  body: { padding: 16, paddingBottom: 110, gap: 14 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  lineRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
    gap: 10,
  },
  itemName: { fontSize: 15, fontWeight: '800', color: colors.ink, marginTop: 4 },
  opts: { fontSize: 12, color: colors.inkSecondary, marginTop: 2 },
  price: { fontSize: 14, fontWeight: '800', color: colors.primary, marginTop: 6 },
  stepper: {
    flexDirection: 'row',
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.sm,
    backgroundColor: colors.primarySoft,
  },
  stepBtn: { width: 34, height: 34, alignItems: 'center', justifyContent: 'center' },
  stepTxt: { fontSize: 18, fontWeight: '800', color: colors.primary },
  qty: { minWidth: 24, textAlign: 'center', fontWeight: '800', color: colors.ink },
  couponCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  couponTitle: { fontSize: 15, fontWeight: '800', color: colors.ink },
  noteBox: { backgroundColor: colors.accentSoft, borderRadius: radius.md, padding: 12 },
  footer: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    padding: 16,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  empty: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: 24 },
  emptyTitle: { fontSize: 20, fontWeight: '800', color: colors.ink, marginTop: 12 },
  emptySub: { fontSize: 14, color: colors.inkSecondary, marginTop: 6, textAlign: 'center' },
  modalBg: { flex: 1, backgroundColor: 'rgba(35,29,37,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 20,
  },
  offerCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    padding: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    marginBottom: 10,
  },
  offerCode: { fontSize: 13, fontWeight: '800', color: colors.primary },
  ineligible: { fontSize: 12, color: colors.error, marginTop: 4, fontWeight: '600' },
  applyBtn: { backgroundColor: colors.primary, paddingHorizontal: 14, paddingVertical: 8, borderRadius: radius.sm },
  applyTxt: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
});
