import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { FoodItemCard } from '@/components/cards/FoodItemCard';
import { RestaurantCard } from '@/components/cards/RestaurantCard';
import { AppText } from '@/components/common/AppText';
import { ErrorState } from '@/components/feedback/ErrorState';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import { SEED_MENU_ITEMS, SEED_PLATFORMS, SEED_RESTAURANTS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radius, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'PlatformDetail'>;

/**
 * R068 Platform Details, R069 Platform-Wise Restaurants, R070 Platform-Wise Items, R080 Platform Unavailable
 */
export function PlatformDetailScreen({ navigation, route }: Props) {
  const platform =
    SEED_PLATFORMS.find((p) => p.id === route.params.platformId) ?? SEED_PLATFORMS[0];
  const [tab, setTab] = useState<'overview' | 'restaurants' | 'items'>(
    route.params.tab ?? 'restaurants'
  );
  const unavailable = route.params.unavailable || platform.status !== 'ACTIVE';

  const platformRestaurants = SEED_RESTAURANTS.filter((r) => r.platformIds.includes(platform.id));
  const platformItems = SEED_MENU_ITEMS.filter((m) =>
    platformRestaurants.some((r) => r.id === m.restaurantId)
  );

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title={platform.name}
        subtitle={`Model: ${platform.orderingModel}`}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        {unavailable ? (
          <ErrorState
            title={`${platform.name} is currently unavailable`}
            description="This integration is awaiting live activation or temporarily paused in your selected delivery zone. Try Rasviyo Direct or another active platform."
            retryLabel="View Active Platforms"
            onRetry={() => navigation.goBack()}
          />
        ) : (
          <>
            <SegmentedTabs
              value={tab}
              onChange={setTab}
              items={[
                { key: 'overview', label: 'Details' },
                { key: 'restaurants', label: 'Restaurants', badge: platformRestaurants.length },
                { key: 'items', label: 'Food Items', badge: platformItems.length },
              ]}
            />

            {tab === 'overview' ? (
              <View style={styles.card}>
                <AppText variant="sectionHeading">Integration Capabilities</AppText>
                <AppText variant="body" color={colors.secondaryText}>
                  {platform.description}
                </AppText>
                <AppText variant="supporting" color={colors.primaryText}>
                  • Direct Ordering: {platform.capabilities.supportsDirectOrder ? 'Supported' : 'External Handoff'}
                </AppText>
                <AppText variant="supporting" color={colors.primaryText}>
                  • Live Tracking Telemetry: {platform.capabilities.supportsLiveTracking ? 'Enabled' : 'Status Updates Only'}
                </AppText>
                <AppText variant="supporting" color={colors.primaryText}>
                  • Supported Cities: {platform.supportedCities.join(', ')}
                </AppText>
              </View>
            ) : null}

            {tab === 'restaurants'
              ? platformRestaurants.map((r) => (
                  <RestaurantCard
                    key={r.id}
                    restaurant={r}
                    showPlatformHint
                    onPress={() => navigation.navigate('RestaurantDetail', { restaurantId: r.id })}
                  />
                ))
              : null}

            {tab === 'items'
              ? platformItems.map((item) => (
                  <FoodItemCard
                    key={item.id}
                    item={item}
                    quantity={0}
                    onPress={() => navigation.navigate('FoodItemDetail', { itemId: item.id })}
                    onAdd={() => navigation.navigate('FoodItemDetail', { itemId: item.id })}
                    onIncrement={() => {}}
                    onDecrement={() => {}}
                    onComparePlatforms={() =>
                      navigation.navigate('PlatformComparison', { itemId: item.id })
                    }
                  />
                ))
              : null}
          </>
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs + 2,
  },
});
