import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Alert,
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
import { apiRequest } from '../src/api';
import { PrimaryButton, StatusBadge } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { formatINR, formatOrderStatus, t } from '../src/i18n';
import { colors, radius } from '../src/theme';
import { safeGoBack } from '../src/utils/navigation';

/**
 * D06–D16: Rasviyo Rider App (Availability, Job Offers, Live GPS Tracking, Pickup & Delivery OTP Proof, Earnings)
 */
export default function RiderAppScreen() {
  const router = useRouter();
  const { locale, logout } = useApp();
  const [rider, setRider] = useState<any>(null);
  const [offers, setOffers] = useState<any[]>([]);
  const [activeJob, setActiveJob] = useState<any>(null);
  const [pickupCode, setPickupCode] = useState('');
  const [deliveryOtp, setDeliveryOtp] = useState('');
  const [loading, setLoading] = useState(false);
  const [banner, setBanner] = useState<{ type: 'error' | 'success'; text: string } | null>(null);
  const [trackingEnabled, setTrackingEnabled] = useState(true);
  const [gpsStatus, setGpsStatus] = useState<{ lat: number; lng: number; updatedAt: string; source: string; nextIntervalSec?: number } | null>(null);
  const [navigationRoute, setNavigationRoute] = useState<any>(null);
  const lastCoordsRef = useRef<{ lat: number; lng: number }>({ lat: 26.214, lng: 78.181 });
  const offlineGpsBufferRef = useRef<Array<{ lat: number; lng: number; accuracyMeters: number; recordedAt: string }>>([]);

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
      const terminalStates = new Set(['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED', 'DELIVERY_FAILED']);
      const liveJob = job && !terminalStates.has(job.orderState) ? job : null;
      setActiveJob(liveJob);
      if (me?.lastLocation?.lat && me?.lastLocation?.lng) {
        lastCoordsRef.current = { lat: me.lastLocation.lat, lng: me.lastLocation.lng };
        setGpsStatus((prev) => prev ?? { ...me.lastLocation, source: 'Last Known' });
      }
      if (!liveJob) {
        setPickupCode('');
        setDeliveryOtp('');
        setNavigationRoute(null);
      } else {
        apiRequest<any>(`/rider/deliveries/${liveJob.id}/navigation`, { asDemoUser: 'u_rider_1' })
          .then((nav) => setNavigationRoute(nav))
          .catch(() => undefined);
      }
    } catch (e: any) {
      if (!silent) Alert.alert(t(locale, 'riderError'), e.message);
    } finally {
      if (!silent) setLoading(false);
    }
  }, [locale]);

  const sendLocationPing = useCallback(async (lat: number, lng: number, source: string, accuracyMeters = 12) => {
    const point = {
      lat: Number(lat.toFixed(6)),
      lng: Number(lng.toFixed(6)),
      accuracyMeters,
      recordedAt: new Date().toISOString(),
    };
    // Bounded offline buffer (max 25 points) so temporary network loss never drops route points
    offlineGpsBufferRef.current = [...offlineGpsBufferRef.current.slice(-24), point];
    try {
      const res = await apiRequest<{ nextIntervalSec?: number; latestLocation?: { recordedAt: string } }>(
        '/rider/location/live',
        {
          method: 'POST',
          asDemoUser: 'u_rider_1',
          body: { points: offlineGpsBufferRef.current },
        }
      );
      offlineGpsBufferRef.current = [];
      lastCoordsRef.current = { lat, lng };
      setGpsStatus({
        lat,
        lng,
        updatedAt: res.latestLocation?.recordedAt || point.recordedAt,
        source,
        nextIntervalSec: res.nextIntervalSec,
      });
    } catch {
      // Keep buffered points for automatic replay on reconnect
    }
  }, []);

  const broadcastCurrentLocation = useCallback(
    (allowSimulatedStep = false) => {
      const geo = typeof navigator !== 'undefined' ? (navigator as any).geolocation : null;
      if (geo && typeof geo.getCurrentPosition === 'function') {
        geo.getCurrentPosition(
          (pos: any) => {
            void sendLocationPing(pos.coords.latitude, pos.coords.longitude, 'Device GPS');
          },
          () => {
            if (allowSimulatedStep) {
              const nextLat = lastCoordsRef.current.lat + 0.0004;
              const nextLng = lastCoordsRef.current.lng + 0.0003;
              void sendLocationPing(nextLat, nextLng, 'Simulated Route');
            }
          },
          { enableHighAccuracy: true, timeout: 5000, maximumAge: 3000 }
        );
      } else if (allowSimulatedStep) {
        const nextLat = lastCoordsRef.current.lat + 0.0004;
        const nextLng = lastCoordsRef.current.lng + 0.0003;
        void sendLocationPing(nextLat, nextLng, 'Simulated Route');
      }
    },
    [sendLocationPing]
  );

  useEffect(() => {
    load();
    const timer = setInterval(() => {
      load(true);
    }, 6000);
    return () => clearInterval(timer);
  }, [load]);

  // Live GPS location broadcasting every 5s while rider is online and tracking is enabled
  useEffect(() => {
    if (!rider?.online || !trackingEnabled) return;
    broadcastCurrentLocation(false);
    const gpsTimer = setInterval(() => {
      broadcastCurrentLocation(Boolean(activeJob));
    }, 5000);
    return () => clearInterval(gpsTimer);
  }, [rider?.online, trackingEnabled, activeJob, broadcastCurrentLocation]);

  const handleLogout = async () => {
    const confirmMsg = locale === 'hi' ? 'क्या आप वाकई लॉग आउट करना चाहते हैं?' : 'Log out of Rider Portal?';
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && !window.confirm(confirmMsg)) return;
    }
    await logout();
    router.replace('/login');
  };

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
    if (!pickupCode.trim()) {
      setBanner({ type: 'error', text: 'Please enter the pickup code given by the restaurant.' });
      return;
    }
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
    if (deliveryOtp.trim().length !== 6) {
      setBanner({ type: 'error', text: 'Please enter the 6-digit delivery OTP from the customer.' });
      return;
    }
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
        <Pressable onPress={() => safeGoBack(router, '/home')} style={s.back} accessibilityLabel="Go back">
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
        <Pressable
          onPress={handleLogout}
          style={{ paddingHorizontal: 10, paddingVertical: 6, borderRadius: 8, backgroundColor: '#FEE2E2' }}
          accessibilityLabel="Log out"
        >
          <Ionicons name="log-out-outline" size={18} color="#B91C1C" />
        </Pressable>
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

        {/* Live GPS Location Tracking Card */}
        {rider && (
          <View style={s.card}>
            <View style={s.row}>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <Ionicons name="locate" size={18} color={trackingEnabled && rider.online ? '#16A34A' : colors.inkMuted} />
                <Text style={s.cardTitle}>Live Location Tracking</Text>
              </View>
              <Pressable onPress={() => setTrackingEnabled((v) => !v)}>
                <StatusBadge
                  label={trackingEnabled && rider.online ? 'GPS LIVE' : 'PAUSED'}
                  tone={trackingEnabled && rider.online ? 'success' : 'neutral'}
                />
              </Pressable>
            </View>
            <Text style={s.sub}>
              {gpsStatus
                ? `Coords: ${gpsStatus.lat.toFixed(5)}, ${gpsStatus.lng.toFixed(5)} · ${gpsStatus.source} · Updated ${new Date(gpsStatus.updatedAt).toLocaleTimeString()}`
                : 'Waiting for GPS signal...'}
            </Text>
            <View style={{ marginTop: 10 }}>
              <PrimaryButton
                label="Broadcast Live Location Now"
                onPress={() => {
                  broadcastCurrentLocation(true);
                  setBanner({ type: 'success', text: 'Live rider GPS coordinates updated and shared with customer.' });
                }}
              />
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

            {navigationRoute && (
              <View style={{ marginTop: 12, padding: 12, borderRadius: 10, backgroundColor: '#FFF7ED', borderWidth: 1, borderColor: '#FDBA74' }}>
                <Text style={{ fontWeight: '800', color: '#9A3412', fontSize: 13 }}>
                  {navigationRoute.activePhase === 'TO_DROPOFF' ? '🧭 Navigating to Customer Drop-off' : '🧭 Navigating to Restaurant Pickup'}
                </Text>
                <Text style={[s.sub, { marginTop: 4 }]}>
                  Target: {navigationRoute.destinationLabel} · {((navigationRoute.route?.distanceMeters || 0) / 1000).toFixed(2)} km · ETA {navigationRoute.etaMinMinutes}-{navigationRoute.etaMaxMinutes} min
                </Text>
                {navigationRoute.route?.instructions?.[0] && (
                  <Text style={[s.sub, { marginTop: 4, fontWeight: '700', color: colors.ink }]}>
                    Next: {navigationRoute.route.instructions[0].instruction}
                  </Text>
                )}
                {(navigationRoute.pickupGeofence?.suggestedArrival && navigationRoute.activePhase === 'TO_PICKUP') && (
                  <Text style={[s.sub, { marginTop: 4, color: '#15803D', fontWeight: '700' }]}>
                    Geofence: You appear near the restaurant pickup pin (±{Math.round(navigationRoute.pickupGeofence.accuracyMeters)}m).
                  </Text>
                )}
                {(navigationRoute.dropoffGeofence?.suggestedArrival && navigationRoute.activePhase === 'TO_DROPOFF') && (
                  <Text style={[s.sub, { marginTop: 4, color: '#15803D', fontWeight: '700' }]}>
                    Geofence: You appear near the customer drop-off pin. Verify OTP to complete delivery.
                  </Text>
                )}
              </View>
            )}

            {activeJob.deliveryState !== 'PICKED_UP' && activeJob.deliveryState !== 'AT_DROPOFF' ? (
              <View style={{ marginTop: 14 }}>
                <Text style={s.label}>{t(locale, 'restaurantPickupCode')}</Text>
                <TextInput
                  value={pickupCode}
                  onChangeText={setPickupCode}
                  placeholder="Enter 4-digit code from restaurant"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={s.input}
                />
                <View style={{ marginTop: 10 }}>
                  <PrimaryButton label={t(locale, 'verifyPickupStartTransit')} onPress={verifyPickup} />
                </View>
              </View>
            ) : (
              <View style={{ marginTop: 14 }}>
                <Text style={s.label}>{t(locale, 'customerDeliveryOtp')}</Text>
                <TextInput
                  value={deliveryOtp}
                  onChangeText={setDeliveryOtp}
                  placeholder="Enter 6-digit OTP from customer"
                  placeholderTextColor={colors.inkMuted}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={s.input}
                />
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
