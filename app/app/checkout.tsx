import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, createIdempotencyKey } from '../src/api';
import { PrimaryButton } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { formatAddressLabel, formatINR, t } from '../src/i18n';
import { colors, radius } from '../src/theme';
import { safeGoBack } from '../src/utils/navigation';

/**
 * C26–C32: Server-Authoritative Quote, Payment Method Chooser & Idempotent Order Placement
 */
export default function CheckoutScreen() {
  const router = useRouter();
  const { locale, selectedAddress, refreshCart } = useApp();
  const [fulfillmentMode, setFulfillmentMode] = useState<'DELIVERY' | 'PICKUP'>('DELIVERY');
  const [paymentMethod, setPaymentMethod] = useState<'UPI' | 'CARD' | 'COD'>('UPI');
  const [notes, setNotes] = useState('');
  const [quote, setQuote] = useState<any>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [loadingQuote, setLoadingQuote] = useState(true);
  const [placing, setPlacing] = useState(false);

  const fetchQuote = useCallback(async () => {
    setLoadingQuote(true);
    setQuoteError(null);
    try {
      const q = await apiRequest<any>('/checkout/quotes', {
        method: 'POST',
        body: {
          addressId: selectedAddress?.id ?? null,
          fulfillmentMode,
          paymentMethod,
        },
      });
      setQuote(q);
    } catch (e: any) {
      setQuote(null);
      setQuoteError(e.message);
    } finally {
      setLoadingQuote(false);
    }
  }, [selectedAddress?.id, fulfillmentMode, paymentMethod]);

  useEffect(() => {
    fetchQuote();
  }, [fetchQuote]);

  const placeOrder = async () => {
    if (!quote) return;
    setPlacing(true);
    try {
      const order = await apiRequest<{ id: string }>('/orders', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey('ord'),
        body: {
          quoteId: quote.quoteId,
          paymentMethod,
          deliveryNotes: notes.trim() || undefined,
          orderSource: 'RASVIYO_MOBILE',
        },
      });
      await refreshCart();
      router.replace(`/order/${order.id}`);
    } catch (e: any) {
      Alert.alert(t(locale, 'orderPlaceFailed'), e.message, [
        { text: t(locale, 'refreshPriceQuote'), onPress: fetchQuote },
      ]);
    } finally {
      setPlacing(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => safeGoBack(router, '/cart')} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <Text style={s.title}>{t(locale, 'checkout')}</Text>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {/* Fulfillment Switch */}
        <View style={s.seg}>
          {(['DELIVERY', 'PICKUP'] as const).map((m) => (
            <Pressable
              key={m}
              style={[s.segBtn, fulfillmentMode === m && s.segActive]}
              onPress={() => setFulfillmentMode(m)}
            >
              <Text style={[s.segTxt, fulfillmentMode === m && { color: '#FFFFFF' }]}>
                {m === 'DELIVERY' ? t(locale, 'doorstepDelivery') : t(locale, 'selfPickup')}
              </Text>
            </Pressable>
          ))}
        </View>

        {fulfillmentMode === 'DELIVERY' && (
          <Pressable style={s.card} onPress={() => router.push('/addresses')}>
            <Text style={s.cardTitle}>
              {t(locale, 'deliverToDot', {
                label: selectedAddress ? formatAddressLabel(selectedAddress.label, locale) : t(locale, 'selectAddress'),
              })}
            </Text>
            <Text style={s.sub}>
              {selectedAddress
                ? `${selectedAddress.line1}, ${selectedAddress.city}`
                : t(locale, 'tapToAddAddress')}
            </Text>
            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder={t(locale, 'deliveryInstructionsPlaceholder')}
              placeholderTextColor={colors.inkMuted}
              style={s.input}
            />
          </Pressable>
        )}

        {/* Payment Method Chooser (C28) */}
        <View style={s.card}>
          <Text style={s.cardTitle}>{t(locale, 'paymentMethod')}</Text>
          {(
            [
              ['UPI', t(locale, 'payUpiTitle'), t(locale, 'payUpiDesc')],
              ['CARD', t(locale, 'payCardTitle'), t(locale, 'payCardDesc')],
              [
                'COD',
                t(locale, 'payCodTitle'),
                quote?.codIneligibleReason ?? t(locale, 'payCodDesc'),
              ],
            ] as const
          ).map(([key, title, desc]) => {
            const disabled = key === 'COD' && quote && !quote.codEligible;
            return (
              <Pressable
                key={key}
                disabled={disabled}
                style={[s.payRow, disabled && { opacity: 0.45 }]}
                onPress={() => setPaymentMethod(key)}
              >
                <Ionicons
                  name={paymentMethod === key ? 'radio-button-on' : 'radio-button-off'}
                  size={20}
                  color={colors.primary}
                />
                <View style={{ flex: 1 }}>
                  <Text style={s.payTitle}>{title}</Text>
                  <Text style={s.sub}>{desc}</Text>
                </View>
              </Pressable>
            );
          })}
        </View>

        {/* Server Quote Breakdown (C26) */}
        <View style={s.card}>
          <View style={s.row}>
            <Text style={s.cardTitle}>{t(locale, 'billBreakdown')}</Text>
            <Pressable onPress={fetchQuote}>
              <Text style={{ color: colors.primary, fontWeight: '800', fontSize: 12 }}>{t(locale, 'refresh')}</Text>
            </Pressable>
          </View>

          {loadingQuote ? (
            <ActivityIndicator color={colors.primary} style={{ marginVertical: 16 }} />
          ) : quoteError ? (
            <View style={s.errBox}>
              <Text style={s.errTxt}>{quoteError}</Text>
            </View>
          ) : quote ? (
            <>
              {quote.components.map((c: any, idx: number) => (
                <View key={idx} style={s.billRow}>
                  <Text style={s.billLabel}>{c.label}</Text>
                  <Text
                    style={[
                      s.billVal,
                      c.amountMinor < 0 && { color: colors.success },
                    ]}
                  >
                    {formatINR(c.amountMinor)}
                  </Text>
                </View>
              ))}
              <View style={s.totalRow}>
                <Text style={s.totalLabel}>{t(locale, 'totalPayable')}</Text>
                <Text style={s.totalVal}>{formatINR(quote.totalMinor)}</Text>
              </View>
              <Text style={s.etaNote}>
                {t(locale, 'etaQuoteNote', { min: quote.eta.minMinutes, max: quote.eta.maxMinutes })}
              </Text>
            </>
          ) : null}
        </View>
      </ScrollView>

      <View style={s.footer}>
        <PrimaryButton
          label={quote ? t(locale, 'placeOrderWithTotal', { amount: formatINR(quote.totalMinor) }) : t(locale, 'reviewQuote')}
          disabled={!quote || loadingQuote}
          loading={placing}
          onPress={placeOrder}
        />
      </View>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  body: { padding: 16, paddingBottom: 110, gap: 14 },
  seg: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.line,
  },
  segBtn: { flex: 1, minHeight: 42, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  segActive: { backgroundColor: colors.primary },
  segTxt: { fontSize: 13, fontWeight: '800', color: colors.inkSecondary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13, color: colors.inkSecondary, marginTop: 4 },
  input: {
    marginTop: 12,
    minHeight: 44,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    color: colors.ink,
  },
  payRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    paddingVertical: 12,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    marginTop: 8,
  },
  payTitle: { fontSize: 14, fontWeight: '800', color: colors.ink },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 7 },
  billLabel: { fontSize: 14, color: colors.inkSecondary },
  billVal: { fontSize: 14, fontWeight: '700', color: colors.ink },
  totalRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: 1,
    borderTopColor: colors.line,
    marginTop: 8,
    paddingTop: 12,
  },
  totalLabel: { fontSize: 16, fontWeight: '800', color: colors.ink },
  totalVal: { fontSize: 18, fontWeight: '800', color: colors.primary },
  etaNote: { fontSize: 12, color: colors.inkMuted, marginTop: 10 },
  errBox: { backgroundColor: colors.errorSoft, padding: 12, borderRadius: radius.sm, marginTop: 10 },
  errTxt: { color: colors.error, fontWeight: '700', fontSize: 13 },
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
});
