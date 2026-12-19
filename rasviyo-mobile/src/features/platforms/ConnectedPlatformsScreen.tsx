import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ChevronRight, Globe, ShieldCheck } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { FilterChip } from '@/components/common/FilterChip';
import { PlatformBadge } from '@/components/common/PlatformBadge';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SEED_PLATFORMS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, radius, shadows, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'ConnectedPlatforms'>;

/**
 * R067 Connected Platforms & R071 Platform Filter
 */
export function ConnectedPlatformsScreen({ navigation }: Props) {
  const activeGeo = useLocationStore((s) => s.activeGeo);
  const [filter, setFilter] = useState<'ALL' | 'DIRECT' | 'INTEGRATED' | 'REFERRAL'>('ALL');

  const platforms = SEED_PLATFORMS.filter((p) => {
    if (filter === 'DIRECT') return p.orderingModel === 'DIRECT';
    if (filter === 'INTEGRATED')
      return p.orderingModel === 'INTEGRATED_EXTERNAL' || p.orderingModel === 'RESTAURANT_WEBSITE';
    if (filter === 'REFERRAL') return p.orderingModel === 'REFERRAL_EXTERNAL';
    return true;
  });

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Rasviyo Connect"
        subtitle={`Eligible platforms in ${activeGeo.city.name} (${activeGeo.pinCode ?? 'Zone'})`}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.content}>
        <View style={styles.infoBanner}>
          <ShieldCheck size={20} color={colors.primary} />
          <AppText variant="supporting" color={colors.primaryText} style={{ flex: 1 }}>
            Every connected platform is verified through Rasviyo Connect. Complete prices, fees, and ETA are shown honestly before ordering.
          </AppText>
        </View>

        <View style={styles.chips}>
          {(['ALL', 'DIRECT', 'INTEGRATED', 'REFERRAL'] as const).map((f) => (
            <FilterChip
              key={f}
              label={
                f === 'ALL'
                  ? 'All Platforms'
                  : f === 'DIRECT'
                    ? 'Direct'
                    : f === 'INTEGRATED'
                      ? 'Integrated API'
                      : 'External Checkout'
              }
              active={filter === f}
              onPress={() => setFilter(f)}
            />
          ))}
        </View>

        {platforms.map((plat) => (
          <Pressable
            key={plat.id}
            style={styles.card}
            onPress={() =>
              navigation.navigate('PlatformDetail', {
                platformId: plat.id,
                unavailable: plat.status !== 'ACTIVE',
              })
            }
          >
            <View style={styles.cardTop}>
              <View style={styles.iconBox}>
                <Globe size={20} color={plat.status === 'ACTIVE' ? colors.primary : colors.mutedText} />
              </View>
              <View style={{ flex: 1, gap: 4 }}>
                <AppText variant="restaurantName">{plat.name}</AppText>
                <PlatformBadge
                  label={plat.orderingModel.replace('_', ' ')}
                  isDirect={plat.orderingModel === 'DIRECT'}
                  isSandbox={plat.isSandbox}
                />
              </View>
              <View
                style={[
                  styles.statusPill,
                  plat.status === 'ACTIVE' ? styles.statusActive : styles.statusOff,
                ]}
              >
                <AppText
                  variant="statusBadge"
                  color={plat.status === 'ACTIVE' ? colors.success : colors.error}
                >
                  {plat.status === 'ACTIVE' ? 'Live' : 'Unavailable'}
                </AppText>
              </View>
            </View>
            <AppText variant="body" color={colors.secondaryText}>
              {plat.description}
            </AppText>
            <View style={styles.cardFoot}>
              <AppText variant="supporting" color={colors.mutedText}>
                Avg ETA ~{plat.avgEtaMinutes} min · {plat.supportedCities.length} cities
              </AppText>
              <View style={styles.link}>
                <AppText variant="secondaryButton" color={colors.primary}>
                  Browse
                </AppText>
                <ChevronRight size={16} color={colors.primary} />
              </View>
            </View>
          </Pressable>
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm + 2 },
  infoBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warmBackground,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    ...shadows.xs,
  },
  cardTop: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  iconBox: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statusPill: { paddingHorizontal: spacing.xs + 2, paddingVertical: 4, borderRadius: radius.pill },
  statusActive: { backgroundColor: colors.successBackground },
  statusOff: { backgroundColor: colors.errorBackground },
  cardFoot: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingTop: spacing.xs,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
  link: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
