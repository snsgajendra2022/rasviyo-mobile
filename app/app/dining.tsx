import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import {
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, createIdempotencyKey } from '../src/api';
import { BottomNav, PrimaryButton, StatusBadge } from '../src/components/Ui';
import { type Outlet, useApp } from '../src/context/AppContext';
import { formatINR, t } from '../src/i18n';
import { colors, radius } from '../src/theme';

interface SlotInfo {
  slotId: string;
  label: string;
  availableSeats: number;
  bookable: boolean;
  depositRequiredMinor: number;
  seatingAreas: string[];
  cancellationPolicy: string;
}

/**
 * C60, C64–C67: Dining Discovery & Live Capacity Table Reservations
 */
export default function Dining() {
  const router = useRouter();
  const { locale } = useApp();
  const [venues, setVenues] = useState<Outlet[]>([]);
  const [partySize, setPartySize] = useState(2);
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [selectedVenue, setSelectedVenue] = useState<Outlet | null>(null);
  const [slots, setSlots] = useState<SlotInfo[]>([]);
  const [selectedSlot, setSelectedSlot] = useState<SlotInfo | null>(null);
  const [seatingPref, setSeatingPref] = useState('');
  const [notes, setNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    apiRequest<Outlet[]>('/dining/restaurants')
      .then(setVenues)
      .catch(() => {});
  }, []);

  const openVenueSlots = async (venue: Outlet) => {
    setSelectedVenue(venue);
    setSelectedSlot(null);
    setSeatingPref(venue.seatingAreas[0] ?? '');
    try {
      const data = await apiRequest<{ slots: SlotInfo[] }>(
        `/dining/outlets/${venue.id}/slots?date=${date}&partySize=${partySize}`
      );
      setSlots(data.slots);
    } catch (e: any) {
      Alert.alert(t(locale, 'slotsUnavailable'), e.message);
    }
  };

  const confirmBooking = async () => {
    if (!selectedVenue || !selectedSlot) return;
    setSubmitting(true);
    try {
      // 1. Create atomic hold first
      const hold = await apiRequest<{ id: string }>('/reservations/holds', {
        method: 'POST',
        body: {
          outletId: selectedVenue.id,
          date,
          slotLabel: selectedSlot.label,
          partySize,
          seatingPreference: seatingPref || undefined,
        },
      });
      // 2. Confirm booking with idempotency key
      const reservation = await apiRequest<{ id: string; status: string; publicRef: string }>(
        '/reservations',
        {
          method: 'POST',
          idempotencyKey: createIdempotencyKey('res'),
          body: {
            outletId: selectedVenue.id,
            date,
            slotLabel: selectedSlot.label,
            partySize,
            seatingPreference: seatingPref || undefined,
            notes: notes.trim() || undefined,
            holdId: hold.id,
          },
        }
      );
      setSelectedVenue(null);
      setNotes('');
      router.push(`/reservation/${reservation.id}`);
    } catch (e: any) {
      Alert.alert(t(locale, 'couldNotBookTable'), e.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        <Text style={s.title}>{t(locale, 'diningTitle')}</Text>
        <Text style={s.subtitle}>{t(locale, 'diningSubtitle')}</Text>

        {/* Party Size & Date Selector */}
        <View style={s.controlsCard}>
          <Text style={s.label}>{t(locale, 'guestsLabel')}</Text>
          <View style={s.pills}>
            {[2, 4, 6, 8].map((n) => (
              <Pressable
                key={n}
                style={[s.pill, partySize === n && s.pillActive]}
                onPress={() => setPartySize(n)}
              >
                <Text style={[s.pillText, partySize === n && s.pillTextActive]}>
                  {t(locale, 'guestsCount', { count: n })}
                </Text>
              </Pressable>
            ))}
          </View>

          <Text style={[s.label, { marginTop: 12 }]}>{t(locale, 'dateLabel')}</Text>
          <TextInput
            value={date}
            onChangeText={setDate}
            style={s.dateInput}
            placeholder="2026-12-20"
          />
        </View>

        {venues.map((v) => (
          <View key={v.id} style={s.card}>
            <Image source={{ uri: v.image }} style={s.img} />
            <View style={s.body}>
              <View style={s.row}>
                <Text style={s.name}>{locale === 'hi' && v.nameHi ? v.nameHi : v.name}</Text>
                <StatusBadge
                  label={v.sourceClass === 'FIRST_PARTY_POS' ? t(locale, 'instantPosConfirm') : t(locale, 'merchantConfirm')}
                  tone={v.sourceClass === 'FIRST_PARTY_POS' ? 'success' : 'warning'}
                />
              </View>
              <Text style={s.meta}>
                {v.cuisines.join(' · ')} · {v.address}
              </Text>
              <Text style={s.meta}>
                {v.avgCostForTwoMinor ? t(locale, 'avgForTwo', { amount: formatINR(v.avgCostForTwoMinor) }) : ''}
                {v.depositRequiredMinor > 0
                  ? t(locale, 'refundableDeposit', { amount: formatINR(v.depositRequiredMinor) })
                  : t(locale, 'noBookingDeposit')}
              </Text>
              <View style={{ marginTop: 12 }}>
                <PrimaryButton
                  label={t(locale, 'checkLiveSlots', { count: partySize })}
                  onPress={() => openVenueSlots(v)}
                />
              </View>
            </View>
          </View>
        ))}
      </ScrollView>

      {/* Slot Selection & Booking Review Modal (C65–C66) */}
      <Modal visible={Boolean(selectedVenue)} animationType="slide" transparent>
        <View style={s.modalBackdrop}>
          <View style={s.sheet}>
            <View style={s.row}>
              <Text style={s.sheetTitle}>
                {selectedVenue && locale === 'hi' && selectedVenue.nameHi ? selectedVenue.nameHi : selectedVenue?.name}
              </Text>
              <Pressable onPress={() => setSelectedVenue(null)}>
                <Ionicons name="close" size={24} color={colors.ink} />
              </Pressable>
            </View>
            <Text style={s.meta}>
              {date} · {t(locale, 'guestsCount', { count: partySize })} · Asia/Kolkata
            </Text>

            <Text style={[s.label, { marginTop: 14 }]}>{t(locale, 'availableTimeSlots')}</Text>
            <View style={s.slotGrid}>
              {slots.map((slot) => (
                <Pressable
                  key={slot.slotId}
                  disabled={!slot.bookable}
                  onPress={() => setSelectedSlot(slot)}
                  style={[
                    s.slotBtn,
                    selectedSlot?.slotId === slot.slotId && s.slotActive,
                    !slot.bookable && s.slotDisabled,
                  ]}
                >
                  <Text
                    style={[
                      s.slotLabel,
                      selectedSlot?.slotId === slot.slotId && { color: '#FFFFFF' },
                    ]}
                  >
                    {slot.label}
                  </Text>
                  <Text
                    style={[
                      s.slotSeats,
                      selectedSlot?.slotId === slot.slotId && { color: '#EFE5F2' },
                    ]}
                  >
                    {slot.bookable ? t(locale, 'seatsLeft', { count: slot.availableSeats }) : t(locale, 'full')}
                  </Text>
                </Pressable>
              ))}
            </View>

            {selectedVenue && selectedVenue.seatingAreas.length > 0 && (
              <>
                <Text style={[s.label, { marginTop: 14 }]}>{t(locale, 'seatingPreference')}</Text>
                <View style={s.pills}>
                  {selectedVenue.seatingAreas.map((area) => (
                    <Pressable
                      key={area}
                      onPress={() => setSeatingPref(area)}
                      style={[s.pill, seatingPref === area && s.pillActive]}
                    >
                      <Text style={[s.pillText, seatingPref === area && s.pillTextActive]}>{area}</Text>
                    </Pressable>
                  ))}
                </View>
              </>
            )}

            <TextInput
              value={notes}
              onChangeText={setNotes}
              placeholder={t(locale, 'optionalNotePlaceholder')}
              placeholderTextColor={colors.inkMuted}
              style={[s.dateInput, { marginTop: 12 }]}
            />

            <Text style={s.policy}>{selectedVenue?.cancellationPolicy}</Text>

            <View style={{ marginTop: 14 }}>
              <PrimaryButton
                label={
                  selectedSlot
                    ? t(locale, 'confirmBookingSlot', { slot: selectedSlot.label })
                    : t(locale, 'selectTimeSlot')
                }
                disabled={!selectedSlot}
                loading={submitting}
                onPress={confirmBooking}
              />
            </View>
          </View>
        </View>
      </Modal>

      <BottomNav active="dining" />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 110 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink },
  subtitle: { fontSize: 13, color: colors.inkSecondary, marginTop: 4 },
  controlsCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 14,
    marginTop: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  label: { fontSize: 12, fontWeight: '800', color: colors.inkSecondary, textTransform: 'uppercase' },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 },
  pill: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.canvas,
  },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillText: { fontSize: 13, fontWeight: '700', color: colors.inkSecondary },
  pillTextActive: { color: '#FFFFFF' },
  dateInput: {
    marginTop: 8,
    minHeight: 44,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    color: colors.ink,
    fontWeight: '600',
  },
  card: {
    marginTop: 16,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: colors.line,
  },
  img: { width: '100%', height: 150, backgroundColor: '#EAE4DD' },
  body: { padding: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  name: { fontSize: 18, fontWeight: '800', color: colors.ink, flex: 1 },
  meta: { fontSize: 13, color: colors.inkSecondary, marginTop: 5 },
  modalBackdrop: { flex: 1, backgroundColor: 'rgba(35,29,37,0.45)', justifyContent: 'flex-end' },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 20,
    maxHeight: '88%',
  },
  sheetTitle: { fontSize: 20, fontWeight: '800', color: colors.ink },
  slotGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: 10, marginTop: 10 },
  slotBtn: {
    width: '30%',
    paddingVertical: 10,
    paddingHorizontal: 8,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    backgroundColor: colors.canvas,
  },
  slotActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  slotDisabled: { opacity: 0.4 },
  slotLabel: { fontSize: 13, fontWeight: '800', color: colors.ink },
  slotSeats: { fontSize: 11, color: colors.success, marginTop: 2 },
  policy: { fontSize: 12, color: colors.inkSecondary, marginTop: 12, lineHeight: 17 },
});
