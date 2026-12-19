import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { RestaurantCard } from '@/components/cards/RestaurantCard';
import { AppText } from '@/components/common/AppText';
import { EmptyState } from '@/components/feedback/EmptyState';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { useRestaurantsQuery } from '@/hooks/useRasviyoData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'RestaurantCollection'>;

/**
 * R044–R056 & R065 Restaurant Discovery Collections
 */
export function RestaurantCollectionScreen({ navigation, route }: Props) {
  const { collection, title } = route.params;
  const { data: restaurants = [] } = useRestaurantsQuery();
  const favorites = useAppStore((s) => s.favorites);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);

  const list = useMemo(() => {
    switch (collection) {
      case 'top_rated':
        return restaurants.filter((r) => r.rating >= 4.6).sort((a, b) => b.rating - a.rating);
      case 'new':
        return restaurants.filter((r) => r.isNewlyAdded);
      case 'chains':
        return restaurants.filter((r) => r.isChain);
      case 'cloud_kitchens':
        return restaurants.filter((r) => r.isCloudKitchen);
      case 'pure_veg':
        return restaurants.filter((r) => r.pureVeg);
      case 'fast_delivery':
        return restaurants.filter((r) => r.etaMaxMinutes <= 25);
      case 'budget':
        return restaurants.filter((r) => r.isBudgetFriendly || r.costForTwoPaise <= 40000);
      case 'premium':
        return restaurants.filter((r) => r.isPremium);
      case 'featured':
        return restaurants.filter((r) => r.isFeatured);
      case 'sponsored':
        return restaurants.filter((r) => r.isSponsored);
      default:
        return restaurants;
    }
  }, [collection, restaurants]);

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title={title}
        subtitle={`${list.length} restaurants curated for your zone`}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.content}>
        {list.length === 0 ? (
          <EmptyState
            title="No restaurants in this collection yet"
            description="Browse all nearby restaurants in your delivery zone."
            actionLabel="View All Restaurants"
            onAction={() =>
              navigation.replace('RestaurantCollection', {
                collection: 'all',
                title: 'All Restaurants',
              })
            }
          />
        ) : (
          <>
            <AppText variant="supporting" color={colors.secondaryText} style={styles.meta}>
              Showing verified kitchens matching "{title}"
            </AppText>
            {list.map((r) => (
              <RestaurantCard
                key={r.id}
                restaurant={r}
                isFavorite={favorites.includes(r.id)}
                onPress={() => navigation.navigate('RestaurantDetail', { restaurantId: r.id })}
                onToggleFavorite={() => toggleFavorite(r.id)}
              />
            ))}
          </>
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md },
  meta: { marginBottom: spacing.sm },
});
