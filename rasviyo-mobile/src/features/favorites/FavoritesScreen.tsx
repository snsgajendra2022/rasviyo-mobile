import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { RestaurantCard } from '@/components/cards/RestaurantCard';
import { EmptyState } from '@/components/feedback/EmptyState';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SEED_RESTAURANTS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Favorites'>;

/**
 * R117 Add to Favorites & R118 Favorites Listing
 */
export function FavoritesScreen({ navigation }: Props) {
  const favorites = useAppStore((s) => s.favorites);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const showToast = useAppStore((s) => s.showToast);

  const favRestaurants = SEED_RESTAURANTS.filter((r) => favorites.includes(r.id));

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Saved Restaurants"
        subtitle={`${favRestaurants.length} favourites`}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.content}>
        {favRestaurants.length === 0 ? (
          <EmptyState
            title="No favourites yet"
            description="Tap the heart icon on any restaurant card to keep your go-to kitchens one tap away."
            actionLabel="Explore Restaurants"
            onAction={() => navigation.navigate('MainTabs')}
          />
        ) : (
          favRestaurants.map((rest) => (
            <RestaurantCard
              key={rest.id}
              restaurant={rest}
              isFavorite
              onPress={() => navigation.navigate('RestaurantDetail', { restaurantId: rest.id })}
              onToggleFavorite={() => {
                toggleFavorite(rest.id);
                showToast('info', `Removed ${rest.name} from favourites.`);
              }}
            />
          ))
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md },
});
