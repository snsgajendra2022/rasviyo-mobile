import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, MapPin, Search } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { FilterChip } from '@/components/common/FilterChip';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { rasviyoConnectService } from '@/integrations/rasviyo-connect/rasviyoConnectService';
import { SEED_GEO } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, radius, spacing } from '@/theme';
import { pinCodeSchema } from '@/validation/schemas';

type Props = NativeStackScreenProps<RootStackParamList, 'GeoSelector'>;
type Level = 'country' | 'state' | 'district' | 'city' | 'locality' | 'pin';

const LEVELS: { key: Level; label: string }[] = [
  { key: 'country', label: 'Country' },
  { key: 'state', label: 'State' },
  { key: 'district', label: 'District' },
  { key: 'city', label: 'City' },
  { key: 'locality', label: 'Locality' },
  { key: 'pin', label: 'PIN Code' },
];

/**
 * R025 Country, R026 State, R027 District, R028 City, R029 Locality, R030 PIN Code Search
 */
export function GeoSelectorScreen({ navigation, route }: Props) {
  const [level, setLevel] = useState<Level>(route.params?.level ?? 'city');
  const [selectedCountry, setSelectedCountry] = useState(SEED_GEO.countries[0].id);
  const [selectedState, setSelectedState] = useState(SEED_GEO.states[0].id);
  const [selectedDistrict, setSelectedDistrict] = useState(SEED_GEO.districts[0].id);
  const [selectedCity, setSelectedCity] = useState(SEED_GEO.cities[0].id);
  const [pinCode, setPinCode] = useState('474011');
  const [pinError, setPinError] = useState('');
  const [checking, setChecking] = useState(false);

  const setGeoHierarchy = useLocationStore((s) => s.setGeoHierarchy);
  const showToast = useAppStore((s) => s.showToast);

  const applySelection = async (opts: { cityId?: string; pin?: string; localityName?: string }) => {
    setChecking(true);
    try {
      const resolved = await rasviyoConnectService.resolveLocation({
        cityId: opts.cityId,
        pinCode: opts.pin,
      });
      setGeoHierarchy(resolved);
      if (!resolved.serviceable) {
        showToast('warning', resolved.reason || 'Area is not serviceable yet.');
        navigation.navigate('LocationSetup', { step: 'unserviceable' });
        return;
      }
      showToast(
        'success',
        `Marketplace switched to ${opts.localityName || resolved.locality?.name || resolved.city.name} (${resolved.pinCode || resolved.city.name})`
      );
      navigation.navigate('MainTabs');
    } finally {
      setChecking(false);
    }
  };

  const handleCheckPin = () => {
    const parsed = pinCodeSchema.safeParse({ pinCode });
    if (!parsed.success) {
      setPinError(parsed.error.issues[0]?.message ?? 'Enter valid 6-digit PIN');
      return;
    }
    setPinError('');
    applySelection({ pin: parsed.data.pinCode });
  };

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Select Marketplace Location"
        subtitle="Country → State → District → City → Locality → PIN"
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <View style={styles.chipsWrap}>
          {LEVELS.map((l) => (
            <FilterChip
              key={l.key}
              label={l.label}
              active={level === l.key}
              onPress={() => setLevel(l.key)}
            />
          ))}
        </View>

        {level === 'pin' ? (
          <View style={styles.card}>
            <AppText variant="sectionHeading">Search by 6-digit PIN Code</AppText>
            <AppText variant="supporting" color={colors.secondaryText}>
              Try 474011 (Gwalior), 452010 (Indore), 110001 (Delhi), or 477117 (unserviceable demo).
            </AppText>
            <AppInput
              label="PIN Code"
              value={pinCode}
              onChangeText={setPinCode}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="e.g. 474011"
              error={pinError}
              leftSlot={<Search size={18} color={colors.secondaryText} />}
            />
            <AppButton label="Check Serviceability" loading={checking} onPress={handleCheckPin} />
          </View>
        ) : null}

        {level === 'country'
          ? SEED_GEO.countries.map((c) => (
              <GeoRow
                key={c.id}
                title={c.name}
                subtitle={`Code: ${c.code}`}
                selected={selectedCountry === c.id}
                onPress={() => {
                  setSelectedCountry(c.id);
                  setLevel('state');
                }}
              />
            ))
          : null}

        {level === 'state'
          ? SEED_GEO.states.map((st) => (
              <GeoRow
                key={st.id}
                title={st.name}
                subtitle="India · Active Marketplace State"
                selected={selectedState === st.id}
                onPress={() => {
                  setSelectedState(st.id);
                  setLevel('district');
                }}
              />
            ))
          : null}

        {level === 'district'
          ? SEED_GEO.districts.map((d) => (
              <GeoRow
                key={d.id}
                title={d.name}
                subtitle="District"
                selected={selectedDistrict === d.id}
                onPress={() => {
                  setSelectedDistrict(d.id);
                  setLevel('city');
                }}
              />
            ))
          : null}

        {level === 'city'
          ? SEED_GEO.cities.map((city) => (
              <GeoRow
                key={city.id}
                title={city.name}
                subtitle={`Serviceable PINs: ${city.pinCodes.join(', ')}`}
                selected={selectedCity === city.id}
                onPress={() => {
                  setSelectedCity(city.id);
                  setLevel('locality');
                }}
              />
            ))
          : null}

        {level === 'locality'
          ? SEED_GEO.localities.map((loc) => (
              <GeoRow
                key={loc.id}
                title={loc.name}
                subtitle={`PIN ${loc.pinCode} · Zone ${loc.zoneId}`}
                selected={false}
                onPress={() =>
                  applySelection({
                    cityId: loc.cityId,
                    pin: loc.pinCode,
                    localityName: loc.name,
                  })
                }
              />
            ))
          : null}

        <AppButton
          variant="outline"
          label="Pick Exact Spot on Map"
          onPress={() => navigation.navigate('MapPinSelect', { step: 'pin' })}
        />
      </View>
    </AppScreen>
  );
}

function GeoRow({
  title,
  subtitle,
  selected,
  onPress,
}: {
  title: string;
  subtitle: string;
  selected: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={[styles.row, selected && styles.rowSelected]}>
      <MapPin size={18} color={selected ? colors.primary : colors.secondaryText} />
      <View style={{ flex: 1 }}>
        <AppText variant="foodItemName">{title}</AppText>
        <AppText variant="supporting" color={colors.secondaryText}>
          {subtitle}
        </AppText>
      </View>
      {selected ? <CheckCircle2 size={18} color={colors.primary} /> : null}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm },
  chipsWrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.xs },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
  rowSelected: {
    borderColor: colors.primary,
    backgroundColor: colors.warmBackground,
  },
});
