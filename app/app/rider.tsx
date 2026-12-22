import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  Alert,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { PrimaryButton, StatusBadge } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { formatINR, formatOrderStatus, t } from '../src/i18n';
import { colors, radius } from '../src/theme';

/**
 * D06–D16: Rasviyo Rider App (Availability, Job Offers, Pickup & Delivery OTP Proof, Earnings)
 */
export default function RiderAppScreen() {
  const router = useRouter();
  const { locale } = useApp();
  const [rider, setRider] = useState<any>(null);
  const [offers, setOffers] = useState<any[]>([]);
  const [activeJob, setActiveJob] = useState<any>(null);
  const [pickupCode, setPickupCode] = useState('');
  const [deliveryOtp, setDeliveryOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'error' | 'success'; text: string } | null>(null);

  const load = useCallback(async (silent = false) => {
    if (!silent) setLoading(true);
    try {
      const [me, off, job] = await Promise.all([
        apiRequest<any>('/rider/me', { asDemoUser: 'u_rider_1' }),
        apiRequest<any[]>('/rider/offers', { asDemoUser: 'u_rider_1' }),
        apiRequest<any>('/rider/jobs/active', { asDemoUser: 'u_rider_1' }),
      ]);
      setRider(me);
      setOffers(off);
      setActiveJob(job);
      if (job?.pickupCode) setPickupCode((prev) => prev || job.pickupCode);
      if (job?.deliveryOtp) setDeliveryOtp((prev) => prev || job.deliveryOtp);
    } catch (e: any) {
      if (!silent) Alert.alert(t(locale, 'riderError'), e.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [locale]);

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      load(true);
    }, 6000);
    return () => clearInterval(timer);
  }, [load]);

  const toggleOnline = async () => {
    if (!rider) return;
    setBanner(null);
    try {
      await apiRequest('/rider/availability', {
        method: 'POST',
        asDemoUser: 'u_rider_1',
        body: { online: !rider.online },
      });
      load();
    } catch (e: any) {
      const msg = e?.message || 'Cannot change availability status.';
      setBanner({ type: 'error', text: msg });
      Alert.alert(t(locale, 'cannotChangeStatus'), msg);
    }
  };

  const acceptOffer = async (offerId: string) => {
    setBanner(null);
    try {
      await apiRequest(`/rider/offers/${offerId}/accept`, { method: 'POST', asDemoUser: 'u_rider_1' });
      setBanner({ type: 'success', text: 'Delivery offer accepted! Head to the restaurant for pickup.' });
      load();
    } catch (e: any) {
      const msg = e?.message || 'Could not accept delivery offer.';
      setBanner({ type: 'error', text: msg });
      Alert.alert(t(locale, 'offerError'), msg);
      load(true);
    }
  };

  const verifyPickup = async () => {
    if (!activeJob) return;
    setBanner(null);
    try {
      await apiRequest(`/rider/jobs/${activeJob.id}/verify-pickup`, {
        method: 'POST',
        asDemoUser: 'u_rider_1',
        body: { pickupCode: pickupCode.trim() },
      });
      setBanner({ type: 'success', text: 'Pickup verified! Proceed to customer delivery.' });
      load();
    } catch (e: any) {
      const msg = e?.message || 'Pickup verification code does not match.';
      setBanner({ type: 'error', text: msg });
      Alert.alert(t(locale, 'pickupVerificationFailed'), msg);
    }
  };

  const completeDrop = async () => {
    if (!activeJob) return;
    setBanner(null);
    try {
      await apiRequest(`/rider/jobs/${activeJob.id}/complete`, {
        method: 'POST',
        asDemoUser: 'u_rider_1',
        body: {
          otp: deliveryOtp.trim(),
          cashCollectedMinor: activeJob.paymentMethod === 'COD' ? activeJob.totalMinor : 0,
        },
      });
      setPickupCode('');
      setDeliveryOtp('');
      setBanner({ type: 'success', text: t(locale, 'deliveryCompletedBody') });
      Alert.alert(t(locale, 'deliveryCompletedTitle'), t(locale, 'deliveryCompletedBody'));
      load();
    } catch (e: any) {
      const msg = e?.message || 'Delivery OTP verification failed.';
      setBanner({ type: 'error', text: msg });
      Alert.alert(t(locale, 'completionFailed'), msg);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => router.back()} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{t(locale, 'riderTitle')}</Text>
          <Text style={s.sub}>
            {rider?.name ?? t(locale, 'deliveryPartnerDefault')} · {rider?.vehicle}
          </Text>
        </View>
        {rider && (
          <Pressable onPress={toggleOnline}>
            <StatusBadge
              label={rider.online ? t(locale, 'statusOnline') : t(locale, 'statusOffline')}
              tone={rider.online ? 'success' : 'neutral'}
            />
          </Pressable>
        )}
      </View>

      {banner && (
        <View
          style={{
            marginHorizontal: 16,
            marginTop: 8,
            padding: 12,
            borderRadius: 10,
            backgroundColor: banner.type === 'error' ? '#FEE2E2' : '#DCFCE7',
            borderWidth: 1,
            borderColor: banner.type === 'error' ? '#EF4444' : '#22C55E',
            flexDirection: 'row',
            alignItems: 'center',
            justifyContent: 'space-between',
          }}
        >
          <Text style={{ color: banner.type === 'error' ? '#991B1B' : '#166534', fontWeight: '600', flex: 1 }}>
            {banner.type === 'error' ? '⚠️ ' : '✅ '}
            {banner.text}
          </Text>
          <Pressable onPress={() => setBanner(null)} style={{ paddingLeft: 10 }}>
            <Ionicons name="close" size={18} color={banner.type === 'error' ? '#991B1B' : '#166534'} />
          </Pressable>
        </View>
      )}

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.body}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        {/* Earnings & Cash Liability Summary */}
        {rider && (
          <View style={s.kpiRow}>
            <View style={s.kpiCard}>
              <Text style={s.kpiLabel}>{t(locale, 'earnings')}</Text>
              <Text style={s.kpiVal}>{formatINR(rider.earningsMinor)}</Text>
            </View>
            <View style={s.kpiCard}>
              <Text style={s.kpiLabel}>{t(locale, 'codCashDue')}</Text>
              <Text style={s.kpiVal}>{formatINR(rider.cashCollectedMinor)}</Text>
            </View>
            <View style={s.kpiCard}>
              <Text style={s.kpiLabel}>{t(locale, 'trips')}</Text>
              <Text style={s.kpiVal}>{rider.completedDeliveries}</Text>
            </View>
          </View>
        )}

        {/* Active Delivery Job */}
        {activeJob && (
          <View style={s.card}>
            <View style={s.row}>
              <Text style={s.cardTitle}>{t(locale, 'activeJobHeading', { ref: activeJob.publicRef })}</Text>
              <StatusBadge label={activeJob.deliveryState} tone="primary" />
            </View>
            <Text style={s.sub}>{t(locale, 'pickupLabel', { name: activeJob.outletName })}</Text>
            <Text style={s.sub}>
              {t(locale, 'dropLabel', {
                address: activeJob.addressSnapshot?.line1 ?? t(locale, 'customerAddressFallback'),
              })}
            </Text>
            <Text style={s.sub}>
              {t(locale, 'orderPaymentLine', {
                state: formatOrderStatus(activeJob.orderState, locale),
                method: activeJob.paymentMethod,
              })}
              {activeJob.paymentMethod === 'COD'
                ? t(locale, 'collectCash', { amount: formatINR(activeJob.totalMinor) })
                : t(locale, 'prepaidTag')}
            </Text>

            {activeJob.deliveryState !== 'PICKED_UP' && activeJob.deliveryState !== 'AT_DROPOFF' ? (
              <View style={{ marginTop: 14 }}>
                <Text style={s.label}>{t(locale, 'restaurantPickupCode')}</Text>
                <TextInput value={pickupCode} onChangeText={setPickupCode} style={s.input} />
                <View style={{ marginTop: 10 }}>
                  <PrimaryButton label={t(locale, 'verifyPickupStartTransit')} onPress={verifyPickup} />
                </View>
              </View>
            ) : (
              <View style={{ marginTop: 14 }}>
                <Text style={s.label}>{t(locale, 'customerDeliveryOtp')}</Text>
                <TextInput value={deliveryOtp} onChangeText={setDeliveryOtp} style={s.input} maxLength={6} />
                <View style={{ marginTop: 10 }}>
                  <PrimaryButton label={t(locale, 'verifyOtpCompleteDelivery')} onPress={completeDrop} />
                </View>
              </View>
            )}
          </View>
        )}

        {/* Available Offers */}
        <Text style={s.section}>{t(locale, 'availableDeliveryOffers', { count: offers.length })}</Text>
        {offers.length === 0 ? (
          <Text style={s.empty}>{t(locale, 'noDeliveryOffers')}</Text>
        ) : (
          offers.map((off) => (
            <View key={off.id} style={s.card}>
              <View style={s.row}>
                <Text style={s.cardTitle}>{off.outletName}</Text>
                <StatusBadge label={t(locale, 'estPayout', { amount: formatINR(off.payoutMinor) })} tone="success" />
              </View>
              <Text style={s.sub}>
                {t(locale, 'offerMetaLine', { ref: off.publicRef, km: off.distanceKm, area: off.dropArea })}
              </Text>
              <View style={{ marginTop: 12 }}>
                <PrimaryButton label={t(locale, 'acceptDeliveryOffer')} onPress={() => acceptOffer(off.id)} />
              </View>
            </View>
          ))
        )}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 12, color: colors.inkSecondary, marginTop: 3 },
  body: { padding: 16, gap: 14, paddingBottom: 40 },
  kpiRow: { flexDirection: 'row', gap: 10 },
  kpiCard: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 12,
    borderWidth: 1,
    borderColor: colors.line,
  },
  kpiLabel: { fontSize: 11, fontWeight: '700', color: colors.inkSecondary },
  kpiVal: { fontSize: 17, fontWeight: '800', color: colors.primary, marginTop: 4 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, flex: 1 },
  label: { fontSize: 12, fontWeight: '800', color: colors.ink },
  input: {
    marginTop: 6,
    minHeight: 44,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    color: colors.ink,
    fontWeight: '700',
  },
  section: { fontSize: 17, fontWeight: '800', color: colors.ink },
  empty: { color: colors.inkSecondary, fontSize: 13 },
});
