import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { PrimaryButton, StatusBadge } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { formatAddressLabel, t } from '../src/i18n';
import { colors, radius } from '../src/theme';
import { safeGoBack } from '../src/utils/navigation';

/**
 * C07–C12: Saved Addresses, Manual Entry & Zone Serviceability Check
 */
export default function AddressesScreen() {
  const router = useRouter();
  const { locale, addresses, selectedAddress, selectAddress, refreshAddresses } = useApp();
  const [adding, setAdding] = useState(false);
  const [label, setLabel] = useState<'Home' | 'Work' | 'Other'>('Home');
  const [line1, setLine1] = useState('');
  const [landmark, setLandmark] = useState('');
  const [apartmentGate, setApartmentGate] = useState('');
  const [instructions, setInstructions] = useState('');
  const [zoneId, setZoneId] = useState('zone_gwl_central');
  const [lat, setLat] = useState(26.2124);
  const [lng, setLng] = useState(78.1772);
  const [gpsBanner, setGpsBanner] = useState<string | null>(null);
  const [suggestions, setSuggestions] = useState<any[]>([]);

  const detectGps = () => {
    const geo = typeof navigator !== 'undefined' ? (navigator as any).geolocation : null;
    if (!geo) {
      setGpsBanner('GPS is unavailable on this device. Search your address or enter coordinates manually.');
      return;
    }
    setGpsBanner('Requesting precise location to verify delivery zone & drop-off pin...');
    geo.getCurrentPosition(
      async (pos: any) => {
        try {
          const detected = await apiRequest<any>('/location/detect', {
            method: 'POST',
            body: {
              lat: pos.coords.latitude,
              lng: pos.coords.longitude,
              accuracyMeters: pos.coords.accuracy ?? 15,
              recordedAt: new Date(pos.timestamp || Date.now()).toISOString(),
            },
          });
          setLat(detected.lat);
          setLng(detected.lng);
          if (detected.geocoded?.formattedAddress) setLine1(detected.geocoded.formattedAddress);
          if (detected.zone?.id) setZoneId(detected.zone.id);
          setGpsBanner(
            detected.serviceable
              ? `GPS verified (±${Math.round(detected.accuracyMeters)}m) · ${detected.zone?.name || 'Serviceable'}`
              : detected.warning || 'Outside active delivery zone — choose a serviceable address.'
          );
        } catch (err: any) {
          setGpsBanner(err.message || 'Unable to reverse geocode GPS pin.');
        }
      },
      () => {
        setGpsBanner('Location permission denied. Search your locality below or enter your address manually.');
      },
      { enableHighAccuracy: true, timeout: 8000 }
    );
  };

  const handleAddressSearch = async (text: string) => {
    setLine1(text);
    if (text.trim().length < 2) {
      setSuggestions([]);
      return;
    }
    try {
      const res = await apiRequest<{ suggestions: any[] }>(`/location/autocomplete?q=${encodeURIComponent(text.trim())}`);
      setSuggestions(res.suggestions ?? []);
    } catch {
      setSuggestions([]);
    }
  };

  const saveNew = async () => {
    if (line1.trim().length < 4) {
      Alert.alert(t(locale, 'incompleteAddressTitle'), t(locale, 'incompleteAddressBody'));
      return;
    }
    try {
      const created = await apiRequest<any>('/me/addresses', {
        method: 'POST',
        body: {
          label,
          line1: line1.trim(),
          apartmentGate: apartmentGate.trim() || undefined,
          landmark: landmark.trim() || undefined,
          instructions: instructions.trim() || undefined,
          city: zoneId === 'zone_datia_core' ? 'Datia' : 'Gwalior',
          zoneId,
          lat,
          lng,
        },
      });
      await refreshAddresses();
      await selectAddress(created);
      setAdding(false);
      setLine1('');
      setLandmark('');
      setApartmentGate('');
      setInstructions('');
      setSuggestions([]);
      setGpsBanner(null);
    } catch (e: any) {
      Alert.alert(t(locale, 'couldNotSaveAddress'), e.message);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => safeGoBack(router, '/home')} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <Text style={s.title}>{t(locale, 'deliveryAddresses')}</Text>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.body} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {addresses.map((addr) => {
          const isSelected = selectedAddress?.id === addr.id;
          return (
            <Pressable
              key={addr.id}
              style={[s.card, isSelected && s.cardSelected]}
              onPress={async () => {
                await selectAddress(addr);
                safeGoBack(router, '/home');
              }}
            >
              <View style={s.row}>
                <Text style={s.addrLabel}>{formatAddressLabel(addr.label, locale)}</Text>
                <StatusBadge
                  label={addr.serviceable ? t(locale, 'serviceable') : t(locale, 'outsideZone')}
                  tone={addr.serviceable ? 'success' : 'error'}
                />
              </View>
              <Text style={s.line1}>{addr.line1}</Text>
              {addr.landmark && <Text style={s.sub}>{t(locale, 'landmarkLabel', { landmark: addr.landmark })}</Text>}
              <Text style={s.sub}>{addr.city}</Text>
            </Pressable>
          );
        })}

        {!adding ? (
          <PrimaryButton label={t(locale, 'addNewAddressBtn')} variant="secondary" onPress={() => setAdding(true)} />
        ) : (
          <View style={s.card}>
            <Text style={s.addrLabel}>{t(locale, 'newAddress')}</Text>
            <View style={s.pills}>
              {(['Home', 'Work', 'Other'] as const).map((l) => (
                <Pressable key={l} style={[s.pill, label === l && s.pillActive]} onPress={() => setLabel(l)}>
                  <Text style={[s.pillTxt, label === l && { color: '#fff' }]}>{formatAddressLabel(l, locale)}</Text>
                </Pressable>
              ))}
            </View>

            <View style={{ marginTop: 10 }}>
              <PrimaryButton label="📍 Detect My GPS Location" variant="secondary" onPress={detectGps} />
            </View>
            {gpsBanner && (
              <Text style={[s.sub, { marginTop: 8, color: colors.primary, fontWeight: '700' }]}>{gpsBanner}</Text>
            )}

            <TextInput
              value={line1}
              onChangeText={handleAddressSearch}
              placeholder={t(locale, 'addressLinePlaceholder')}
              placeholderTextColor={colors.inkMuted}
              style={s.input}
            />
            {suggestions.length > 0 && (
              <View style={{ marginTop: 6, gap: 6 }}>
                {suggestions.slice(0, 4).map((sg) => (
                  <Pressable
                    key={sg.placeId}
                    onPress={() => {
                      setLine1(sg.label);
                      setLat(sg.lat);
                      setLng(sg.lng);
                      setSuggestions([]);
                      setGpsBanner(`Selected pin: ${sg.lat.toFixed(5)}, ${sg.lng.toFixed(5)}`);
                    }}
                    style={[s.pill, { borderRadius: radius.sm }]}
                  >
                    <Text style={s.pillTxt}>{sg.label}</Text>
                  </Pressable>
                ))}
              </View>
            )}
            <TextInput
              value={apartmentGate}
              onChangeText={setApartmentGate}
              placeholder="House / Flat / Floor / Gate (optional)"
              placeholderTextColor={colors.inkMuted}
              style={s.input}
            />
            <TextInput
              value={landmark}
              onChangeText={setLandmark}
              placeholder={t(locale, 'landmarkPlaceholder')}
              placeholderTextColor={colors.inkMuted}
              style={s.input}
            />
            <TextInput
              value={instructions}
              onChangeText={setInstructions}
              placeholder="Delivery instructions (e.g. Ring bell / Leave at gate)"
              placeholderTextColor={colors.inkMuted}
              style={s.input}
            />

            <Text style={[s.sub, { marginTop: 10, fontWeight: '700' }]}>{t(locale, 'serviceZone')}</Text>
            <View style={s.pills}>
              {[
                ['zone_gwl_central', 'Gwalior Central'],
                ['zone_gwl_morar', 'Morar'],
                ['zone_datia_core', 'Datia'],
              ].map(([id, name]) => (
                <Pressable key={id} style={[s.pill, zoneId === id && s.pillActive]} onPress={() => setZoneId(id)}>
                  <Text style={[s.pillTxt, zoneId === id && { color: '#fff' }]}>{name}</Text>
                </Pressable>
              ))}
            </View>

            <View style={{ flexDirection: 'row', gap: 10, marginTop: 14 }}>
              <View style={{ flex: 1 }}>
                <PrimaryButton label={t(locale, 'cancel')} variant="secondary" onPress={() => setAdding(false)} />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton label={t(locale, 'saveAddress')} onPress={saveNew} />
              </View>
            </View>
          </View>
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
  body: { padding: 16, gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  cardSelected: { borderColor: colors.primary, borderWidth: 2 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  addrLabel: { fontSize: 16, fontWeight: '800', color: colors.ink },
  line1: { fontSize: 14, color: colors.ink, marginTop: 6, fontWeight: '600' },
  sub: { fontSize: 12, color: colors.inkSecondary, marginTop: 3 },
  pills: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  pill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.canvas,
  },
  pillActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  pillTxt: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  input: {
    marginTop: 10,
    minHeight: 44,
    backgroundColor: colors.canvas,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 12,
    color: colors.ink,
  },
});
