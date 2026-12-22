import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../../src/api';
import { PrimaryButton, StatusBadge } from '../../src/components/Ui';
import { useApp } from '../../src/context/AppContext';
import { formatINR, formatReservationStatus, t } from '../../src/i18n';
import { colors, radius } from '../../src/theme';
import { safeGoBack } from '../../src/utils/navigation';

/**
 * C69–C70: Reservation Detail, Arrival Code & Cancellation
 */
export default function ReservationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { locale } = useApp();
  const [resData, setResData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await apiRequest<any>(`/reservations/${id}`);
      setResData(data);
    } catch {
      // ignore
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  const handleCancel = () => {
    Alert.alert(t(locale, 'cancelReservationTitle'), resData?.cancellationPolicy ?? '', [
      { text: t(locale, 'keepBooking'), style: 'cancel' },
      {
        text: t(locale, 'cancelBooking'),
        style: 'destructive',
        onPress: async () => {
          try {
            const updated = await apiRequest<any>(`/reservations/${id}/cancel`, { method: 'POST' });
            setResData(updated);
          } catch (e: any) {
            Alert.alert(t(locale, 'couldNotCancel'), e.message);
          }
        },
      },
    ]);
  };

  if (loading && !resData) {
    return (
      <SafeAreaView style={[s.safe, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </SafeAreaView>
    );
  }

  if (!resData) {
    return (
      <SafeAreaView style={[s.safe, { padding: 20 }]}>
        <Text style={s.title}>{t(locale, 'reservationNotFound')}</Text>
      </SafeAreaView>
    );
  }

  const canCancel = ['REQUESTED', 'CONFIRMATION_PENDING', 'CONFIRMED', 'ARRIVED'].includes(resData.status);

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => safeGoBack(router, '/home')} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <Text style={s.title}>{t(locale, 'bookingHeading', { ref: resData.publicRef })}</Text>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body}>
        <View style={s.card}>
          <View style={s.row}>
            <Text style={s.venue}>{resData.outletName}</Text>
            <StatusBadge
              label={formatReservationStatus(resData.status, locale)}
              tone={resData.status === 'CONFIRMED' ? 'success' : resData.status === 'CANCELLED' ? 'error' : 'warning'}
            />
          </View>
          <Text style={s.meta}>
            {t(locale, 'bookingDateTime', { date: resData.date, slot: resData.slotLabel, tz: resData.timezone })}
          </Text>
          <Text style={s.meta}>{t(locale, 'partySizeLabel', { count: resData.partySize })}</Text>
          {resData.seatingPreference && (
            <Text style={s.meta}>{t(locale, 'seatingLabel', { seating: resData.seatingPreference })}</Text>
          )}
          {resData.notes && <Text style={s.meta}>{t(locale, 'notesLabel', { notes: resData.notes })}</Text>}
        </View>

        {resData.confirmationCode ? (
          <View style={s.codeBox}>
            <Text style={s.codeLabel}>{t(locale, 'venueCheckinCode')}</Text>
            <Text style={s.codeVal}>{resData.confirmationCode}</Text>
            <Text style={s.meta}>{t(locale, 'showHostDesk')}</Text>
          </View>
        ) : (
          <View style={s.codeBox}>
            <Text style={s.codeLabel}>{t(locale, 'awaitingRestaurantConfirm')}</Text>
            <Text style={s.meta}>{t(locale, 'awaitingRestaurantConfirmSub')}</Text>
          </View>
        )}

        <View style={s.card}>
          <Text style={s.cardTitle}>{t(locale, 'termsAndDeposit')}</Text>
          <Text style={s.meta}>
            {t(locale, 'depositLabel', {
              amount: resData.depositMinor > 0 ? formatINR(resData.depositMinor) : t(locale, 'none'),
              status: resData.depositStatus,
            })}
          </Text>
          <Text style={s.meta}>{resData.cancellationPolicy}</Text>
        </View>

        {canCancel && <PrimaryButton label={t(locale, 'cancelReservation')} variant="danger" onPress={handleCancel} />}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 21, fontWeight: '800', color: colors.ink },
  body: { padding: 16, gap: 14 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  venue: { fontSize: 19, fontWeight: '800', color: colors.ink, flex: 1 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.ink },
  meta: { fontSize: 13, color: colors.inkSecondary, marginTop: 6, lineHeight: 19 },
  codeBox: {
    backgroundColor: colors.primarySoft,
    borderRadius: radius.lg,
    padding: 18,
    alignItems: 'center',
  },
  codeLabel: { fontSize: 11, fontWeight: '800', color: colors.primary, letterSpacing: 1 },
  codeVal: { fontSize: 26, fontWeight: '800', color: colors.primaryDark, marginVertical: 6 },
});
