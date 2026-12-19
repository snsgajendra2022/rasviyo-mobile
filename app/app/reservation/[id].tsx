import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../../src/api';
import { PrimaryButton, StatusBadge } from '../../src/components/Ui';
import { formatINR } from '../../src/i18n';
import { colors, radius } from '../../src/theme';

/**
 * C69–C70: Reservation Detail, Arrival Code & Cancellation
 */
export default function ReservationDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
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
    Alert.alert('Cancel table reservation?', resData?.cancellationPolicy ?? '', [
      { text: 'Keep booking', style: 'cancel' },
      {
        text: 'Cancel booking',
        style: 'destructive',
        onPress: async () => {
          try {
            const updated = await apiRequest<any>(`/reservations/${id}/cancel`, { method: 'POST' });
            setResData(updated);
          } catch (e: any) {
            Alert.alert('Could not cancel', e.message);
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
        <Text style={s.title}>Reservation not found</Text>
      </SafeAreaView>
    );
  }

  const canCancel = ['REQUESTED', 'CONFIRMATION_PENDING', 'CONFIRMED', 'ARRIVED'].includes(resData.status);

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => router.back()} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <Text style={s.title}>Booking {resData.publicRef}</Text>
      </View>

      <ScrollView contentContainerStyle={s.body}>
        <View style={s.card}>
          <View style={s.row}>
            <Text style={s.venue}>{resData.outletName}</Text>
            <StatusBadge
              label={resData.status}
              tone={resData.status === 'CONFIRMED' ? 'success' : resData.status === 'CANCELLED' ? 'error' : 'warning'}
            />
          </View>
          <Text style={s.meta}>
            Date: {resData.date} · Time: {resData.slotLabel} ({resData.timezone})
          </Text>
          <Text style={s.meta}>Party size: {resData.partySize} guests</Text>
          {resData.seatingPreference && <Text style={s.meta}>Seating: {resData.seatingPreference}</Text>}
          {resData.notes && <Text style={s.meta}>Notes: {resData.notes}</Text>}
        </View>

        {resData.confirmationCode ? (
          <View style={s.codeBox}>
            <Text style={s.codeLabel}>VENUE CHECK-IN CODE</Text>
            <Text style={s.codeVal}>{resData.confirmationCode}</Text>
            <Text style={s.meta}>Show this code to the host desk upon arrival.</Text>
          </View>
        ) : (
          <View style={s.codeBox}>
            <Text style={s.codeLabel}>AWAITING RESTAURANT CONFIRMATION</Text>
            <Text style={s.meta}>
              This booking was sent to the restaurant portal and will update once confirmed.
            </Text>
          </View>
        )}

        <View style={s.card}>
          <Text style={s.cardTitle}>Terms & deposit</Text>
          <Text style={s.meta}>
            Deposit: {resData.depositMinor > 0 ? formatINR(resData.depositMinor) : 'None'} ({resData.depositStatus})
          </Text>
          <Text style={s.meta}>{resData.cancellationPolicy}</Text>
        </View>

        {canCancel && <PrimaryButton label="Cancel reservation" variant="danger" onPress={handleCancel} />}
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
