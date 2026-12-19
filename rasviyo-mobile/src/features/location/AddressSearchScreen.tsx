import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { MapPin, Navigation } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { SearchBar } from '@/components/inputs/SearchBar';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SEED_GEO } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, radius, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'AddressSearch'>;

/**
 * R031 Manual Address Search
 */
export function AddressSearchScreen({ navigation }: Props) {
  const [query, setQuery] = useState('');
  const setGeoHierarchy = useLocationStore((s) => s.setGeoHierarchy);
  const showToast = useAppStore((s) => s.showToast);

  const matches = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return SEED_GEO.localities;
    return SEED_GEO.localities.filter(
      (l) => l.name.toLowerCase().includes(q) || l.pinCode.includes(q)
    );
  }, [query]);

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader title="Search Delivery Address" onBack={() => navigation.goBack()} />
      <View style={styles.content}>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          placeholder="Search area, street, landmark or PIN..."
          autoFocus
        />

        <Pressable
          onPress={() => navigation.navigate('MapPinSelect', { step: 'pin' })}
          style={styles.currentBtn}
        >
          <Navigation size={18} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <AppText variant="foodItemName" color={colors.primary}>
              Pin location on map
            </AppText>
            <AppText variant="supporting" color={colors.secondaryText}>
              Set your exact building gate for faster doorstep delivery
            </AppText>
          </View>
        </Pressable>

        <AppText variant="inputLabel" color={colors.secondaryText}>
          SUGGESTED SERVICEABLE AREAS
        </AppText>

        {matches.map((loc) => (
          <Pressable
            key={loc.id}
            style={styles.item}
            onPress={() => {
              const city = SEED_GEO.cities.find((c) => c.id === loc.cityId) ?? SEED_GEO.cities[0];
              setGeoHierarchy({
                country: SEED_GEO.countries[0],
                state: { id: city.stateId, name: 'Madhya Pradesh' },
                district: { id: city.districtId, name: city.name },
                city: { id: city.id, name: city.name },
                locality: { id: loc.id, name: loc.name },
                pinCode: loc.pinCode,
                zoneId: loc.zoneId,
                serviceable: true,
              });
              showToast('success', `Delivery location updated to ${loc.name}`);
              navigation.navigate('MainTabs');
            }}
          >
            <MapPin size={18} color={colors.secondaryText} />
            <View style={{ flex: 1 }}>
              <AppText variant="foodItemName">{loc.name}</AppText>
              <AppText variant="supporting" color={colors.secondaryText}>
                PIN {loc.pinCode} · Serviceable delivery zone
              </AppText>
            </View>
          </Pressable>
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm },
  currentBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warmBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    padding: spacing.md,
  },
  item: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
});
