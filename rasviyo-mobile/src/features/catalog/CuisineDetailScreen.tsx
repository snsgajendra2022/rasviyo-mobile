import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';
import { FoodItemCard } from '@/components/cards/FoodItemCard';
import { RestaurantCard } from '@/components/cards/RestaurantCard';
import { AppText } from '@/components/common/AppText';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SEED_MENU_ITEMS, SEED_RESTAURANTS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { colors, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'CuisineDetail'>;

/**
 * R058–R064 & R066 Cuisine & Meal-Time Collections
 */
export function CuisineDetailScreen({ navigation, route }: Props) {
  const { cuisine } = route.params;
  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const showToast = useAppStore((s) => s.showToast);

  const matchingRestaurants = useMemo(() => {
    const q = cuisine.toLowerCase();
    const list = SEED_RESTAURANTS.filter((r) =>
      r.cuisines.some((c) => c.toLowerCase().includes(q) || q.includes(c.toLowerCase()))
    );
    return list.length > 0 ? list : SEED_RESTAURANTS.slice(0, 3);
  }, [cuisine]);

  const matchingItems = useMemo(() => {
    const q = cuisine.toLowerCase();
    const list = SEED_MENU_ITEMS.filter(
      (m) =>
        m.categoryName.toLowerCase().includes(q) ||
        m.name.toLowerCase().includes(q) ||
        m.description.toLowerCase().includes(q)
    );
    return list.length > 0 ? list : SEED_MENU_ITEMS.slice(0, 4);
  }, [cuisine]);

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title={cuisine}
        subtitle={`${matchingRestaurants.length} restaurants · ${matchingItems.length} popular dishes`}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.content}>
        <AppText variant="sectionHeading">Top {cuisine} Dishes</AppText>
        {matchingItems.map((item) => {
          const rest = SEED_RESTAURANTS.find((r) => r.id === item.restaurantId) ?? SEED_RESTAURANTS[0];
          const line = cartItems.find((l) => l.itemId === item.id);
          return (
            <FoodItemCard
              key={item.id}
              item={item}
              quantity={line?.quantity ?? 0}
              onPress={() => navigation.navigate('FoodItemDetail', { itemId: item.id })}
              onAdd={() => {
                const res = addItem({
                  restaurantId: rest.id,
                  restaurantName: rest.name,
                  item,
                });
                if (res.status === 'ADDED') showToast('success', 'Item added to your cart.');
                else navigation.navigate('Cart', { dialog: 'restaurantConflict' });
              }}
              onIncrement={() => line && updateQuantity(line.lineId, 1)}
              onDecrement={() => line && updateQuantity(line.lineId, -1)}
              onComparePlatforms={() =>
                navigation.navigate('PlatformComparison', { itemId: item.id })
              }
            />
          );
        })}

        <AppText variant="sectionHeading" style={{ marginTop: spacing.sm }}>
          Kitchens serving {cuisine}
        </AppText>
        {matchingRestaurants.map((rest) => (
          <RestaurantCard
            key={rest.id}
            restaurant={rest}
            onPress={() => navigation.navigate('RestaurantDetail', { restaurantId: rest.id })}
          />
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm },
});
