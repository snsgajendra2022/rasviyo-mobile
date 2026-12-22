import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Linking,
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../../src/api';
import { PrimaryButton, StatusBadge } from '../../src/components/Ui';
import { useApp } from '../../src/context/AppContext';
import { formatINR, formatOrderStatus, t } from '../../src/i18n';
import { colors, radius } from '../../src/theme';
import { safeGoBack } from '../../src/utils/navigation';

const STEPS = ['SUBMITTED', 'ACCEPTED', 'PREPARING', 'READY_FOR_PICKUP', 'PICKED_UP', 'DELIVERED'];

/**
 * C33–C36, C38–C44, C54: Live Tracking, Delivery OTP, Immutable Receipt, Cancel & Review
 */
export default function OrderDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { locale } = useApp();

  const [order, setOrder] = useState<any>(null);
  const [tracking, setTracking] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewSubmitted, setReviewSubmitted] = useState(false);

  const load = useCallback(
    async (silent = false) => {
      if (!silent) setLoading(true);
      try {
        const [data, trackSnap] = await Promise.all([
          apiRequest<any>(`/orders/${id}`),
          apiRequest<any>(`/orders/${id}/tracking`).catch(() => null),
        ]);
        setOrder(data);
        if (trackSnap) setTracking(trackSnap);
      } catch {
        // ignore
      } finally {
        if (!silent) setLoading(false);
      }
    },
    [id]
  );

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      load(true);
    }, 5000);
    return () => clearInterval(timer);
  }, [load]);

  const handleCancel = () => {
    Alert.alert(
      t(locale, 'cancelOrderConfirmTitle'),
      t(locale, 'cancelOrderConfirmBody'),
      [
        { text: t(locale, 'keepOrder'), style: 'cancel' },
        {
          text: t(locale, 'cancelOrder'),
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await apiRequest<{ order: any }>(`/orders/${id}/cancel`, {
                method: 'POST',
                body: { reason: 'Customer changed mind' },
              });
              setOrder(res.order);
            } catch (e: any) {
              Alert.alert(t(locale, 'cannotCancel'), e.message);
            }
          },
        },
      ]
    );
  };

  const handleReview = async () => {
    try {
      await apiRequest(`/orders/${id}/reviews`, {
        method: 'POST',
        body: { foodRating: rating, deliveryRating: rating, comment: comment.trim() || undefined },
      });
      setReviewSubmitted(true);
      Alert.alert(t(locale, 'thankYou'), t(locale, 'reviewSubmittedMsg'));
    } catch (e: any) {
      Alert.alert(t(locale, 'reviewError'), e.message);
    }
  };

  if (loading && !order) {
    return (
      <SafeAreaView style={[s.safe, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </SafeAreaView>
    );
  }

  if (!order) {
    return (
      <SafeAreaView style={[s.safe, { padding: 20 }]}>
        <Text style={s.title}>{t(locale, 'orderNotFound')}</Text>
      </SafeAreaView>
    );
  }

  const currentStepIndex = STEPS.indexOf(order.orderState);
  const canCancel = ['PAYMENT_PENDING', 'SUBMITTED', 'ACCEPTED'].includes(order.orderState);

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => safeGoBack(router, '/orders')} style={s.back} accessibilityLabel="Go back">
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{t(locale, 'orderHeading', { ref: order.publicRef })}</Text>
          <Text style={s.sub}>{order.outletName}</Text>
        </View>
        <Pressable onPress={() => router.push('/support')}>
          <Text style={s.helpLink}>{t(locale, 'getHelp')}</Text>
        </Pressable>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.body}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        {/* Status-first Tracking Card (C33) */}
        <View style={s.card}>
          <View style={s.row}>
            <Text style={s.cardTitle}>{formatOrderStatus(order.orderState, locale)}</Text>
            <StatusBadge
              label={order.paymentState}
              tone={order.paymentState === 'CAPTURED' || order.paymentState === 'COD_COLLECTED' ? 'success' : 'warning'}
            />
          </View>
          <Text style={s.sub}>
            {t(locale, 'etaUpdated', {
              min: order.eta.minMinutes,
              max: order.eta.maxMinutes,
              time: new Date(order.updatedAt).toLocaleTimeString(),
            })}
          </Text>

          <View style={s.timeline}>
            {STEPS.map((step, i) => {
              const done = currentStepIndex >= i;
              return (
                <View key={step} style={s.stepRow}>
                  <View style={[s.dot, done && s.dotDone]} />
                  <Text style={[s.stepLabel, done && s.stepLabelDone]}>
                    {formatOrderStatus(step, locale)}
                  </Text>
                </View>
              );
            })}
          </View>

          {order.assignedRiderName && (
            <View style={s.riderBox}>
              <Ionicons name="bicycle" size={20} color={colors.primary} />
              <View style={{ flex: 1 }}>
                <Text style={s.riderName}>{t(locale, 'riderLabel', { name: order.assignedRiderName })}</Text>
                <Text style={s.sub}>
                  {tracking?.deliveryStatus || order.deliveryState}
                  {tracking?.trackingActive && tracking?.eta
                    ? ` · ETA ${tracking.eta.minMinutes}-${tracking.eta.maxMinutes} min`
                    : ''}
                  {tracking?.route?.remainingDistanceMeters
                    ? ` · ${(tracking.route.remainingDistanceMeters / 1000).toFixed(2)} km left`
                    : ''}
                </Text>
                {tracking?.trackingActive === false ? (
                  <Text style={[s.sub, { marginTop: 4 }]}>
                    Live rider GPS sharing ended upon order completion.
                  </Text>
                ) : (tracking?.riderLocation || order.riderLastLocation) ? (
                  <Text style={[s.sub, { marginTop: 4 }]}>
                    📍 Actual GPS: {Number((tracking?.riderLocation || order.riderLastLocation).lat).toFixed(5)},{' '}
                    {Number((tracking?.riderLocation || order.riderLastLocation).lng).toFixed(5)} ·{' '}
                    {tracking?.riderLocation?.isStale ? 'Stale' : 'Live'} · Updated{' '}
                    {new Date((tracking?.riderLocation?.recordedAt || order.riderLastLocation?.updatedAt)).toLocaleTimeString()}
                  </Text>
                ) : null}
              </View>
              {tracking?.trackingActive !== false && (tracking?.riderLocation || order.riderLastLocation) && (
                <Pressable
                  onPress={() => {
                    const pt = tracking?.riderLocation || order.riderLastLocation;
                    const url = `https://www.google.com/maps?q=${pt.lat},${pt.lng}`;
                    if (Platform.OS === 'web' && typeof window !== 'undefined') {
                      window.open(url, '_blank', 'noopener,noreferrer');
                    } else {
                      void Linking.openURL(url);
                    }
                  }}
                  style={{
                    paddingHorizontal: 10,
                    paddingVertical: 7,
                    borderRadius: 8,
                    backgroundColor: colors.primary,
                  }}
                >
                  <Text style={{ color: '#fff', fontWeight: '700', fontSize: 12 }}>Live Map</Text>
                </Pressable>
              )}
            </View>
          )}
        </View>

        {/* Delivery OTP & Pickup Code (C35) */}
        {!['DELIVERED', 'CANCELLED', 'REJECTED'].includes(order.orderState) && (
          <View style={s.otpCard}>
            <Text style={s.otpLabel}>{t(locale, 'deliveryOtpTitle')}</Text>
            <Text style={s.otpCode}>{order.deliveryOtp}</Text>
            <Text style={s.sub}>{t(locale, 'deliveryOtpLabel')}</Text>
          </View>
        )}

        {/* Immutable Receipt Snapshot (C54) */}
        <View style={s.card}>
          <Text style={s.cardTitle}>{t(locale, 'orderReceipt')}</Text>
          {order.lines.map((l: any) => (
            <View key={l.id} style={s.billRow}>
              <Text style={s.billLabel}>
                {l.quantity} × {l.name}
              </Text>
              <Text style={s.billVal}>{formatINR(l.lineTotalMinor)}</Text>
            </View>
          ))}
          <View style={s.divider} />
          {order.components.map((c: any, idx: number) => (
            <View key={idx} style={s.billRow}>
              <Text style={s.billLabel}>{c.label}</Text>
              <Text style={s.billVal}>{formatINR(c.amountMinor)}</Text>
            </View>
          ))}
          <View style={s.totalRow}>
            <Text style={s.cardTitle}>{t(locale, 'totalWithMethod', { method: order.paymentMethod })}</Text>
            <Text style={[s.cardTitle, { color: colors.primary }]}>{formatINR(order.totalMinor)}</Text>
          </View>
          {order.externalOrderId && (
            <Text style={[s.sub, { marginTop: 8 }]}>
              {t(locale, 'kitchenPosRef', { ref: order.externalOrderId, state: order.connectorSyncState })}
            </Text>
          )}
        </View>

        {/* Verified Post-Delivery Review (C44) */}
        {order.orderState === 'DELIVERED' && !reviewSubmitted && (
          <View style={s.card}>
            <Text style={s.cardTitle}>{t(locale, 'rateYourMeal')}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginVertical: 12 }}>
              {[1, 2, 3, 4, 5].map((n) => (
                <Pressable key={n} onPress={() => setRating(n)}>
                  <Ionicons
                    name={n <= rating ? 'star' : 'star-outline'}
                    size={28}
                    color={colors.accent}
                  />
                </Pressable>
              ))}
            </View>
            <TextInput
              value={comment}
              onChangeText={setComment}
              placeholder={t(locale, 'feedbackPlaceholder')}
              placeholderTextColor={colors.inkMuted}
              style={s.input}
            />
            <View style={{ marginTop: 12 }}>
              <PrimaryButton label={t(locale, 'submitRating')} onPress={handleReview} />
            </View>
          </View>
        )}

        {canCancel && (
          <PrimaryButton label={t(locale, 'cancelOrder')} variant="danger" onPress={handleCancel} />
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 20, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13, color: colors.inkSecondary, marginTop: 3 },
  helpLink: { color: colors.primary, fontWeight: '800', fontSize: 14 },
  body: { padding: 16, paddingBottom: 40, gap: 14 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 17, fontWeight: '800', color: colors.ink },
  timeline: { marginTop: 16, gap: 10 },
  stepRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  dot: { width: 12, height: 12, borderRadius: 6, backgroundColor: colors.line },
  dotDone: { backgroundColor: colors.success },
  stepLabel: { fontSize: 14, color: colors.inkMuted, fontWeight: '600' },
  stepLabelDone: { color: colors.ink, fontWeight: '800' },
  riderBox: {
    marginTop: 14,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: colors.primarySoft,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  riderName: { fontSize: 14, fontWeight: '800', color: colors.primary },
  otpCard: {
    backgroundColor: colors.accentSoft,
    borderRadius: radius.lg,
    padding: 16,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: '#F3DFB6',
  },
  otpLabel: { fontSize: 11, fontWeight: '800', color: colors.warning, letterSpacing: 1 },
  otpCode: { fontSize: 30, fontWeight: '800', color: colors.primary, letterSpacing: 6, marginVertical: 6 },
  billRow: { flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 5 },
  billLabel: { fontSize: 14, color: colors.inkSecondary },
  billVal: { fontSize: 14, fontWeight: '700', color: colors.ink },
  divider: { height: 1, backgroundColor: colors.line, marginVertical: 8 },
  totalRow: { flexDirection: 'row', justifyContent: 'space-between', marginTop: 8, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  input: {
    minHeight: 44,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    color: colors.ink,
  },
});
