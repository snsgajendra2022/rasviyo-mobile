import { useNavigation, useRoute } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ArrowUpDown, Clock, SlidersHorizontal, TrendingUp } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { FoodItemCard } from '@/components/cards/FoodItemCard';
import { RestaurantCard } from '@/components/cards/RestaurantCard';
import { AppText } from '@/components/common/AppText';
import { FilterChip } from '@/components/common/FilterChip';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { EmptyState } from '@/components/feedback/EmptyState';
import { SearchBar } from '@/components/inputs/SearchBar';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import { SEED_CUISINES, SEED_MENU_ITEMS, SEED_RESTAURANTS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { colors, radius, spacing } from '@/theme';

const POPULAR_SEARCHES = ['Paneer Thali', 'Dum Biryani', 'Masala Dosa', 'Pizza', 'Hakka Noodles', 'Chaat'];

/**
 * R081–R096 Search, Popular/Recent Searches, Suggestions, Results, Filter & Sort Sheets, No Results
 */
export function SearchScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const route = useRoute<any>();
  const params = route.params ?? {};

  const recentSearches = useAppStore((s) => s.recentSearches);
  const addRecentSearch = useAppStore((s) => s.addRecentSearch);
  const clearRecentSearches = useAppStore((s) => s.clearRecentSearches);
  const favorites = useAppStore((s) => s.favorites);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const showToast = useAppStore((s) => s.showToast);

  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);

  const [query, setQuery] = useState<string>(params.initialQuery ?? '');
  const [resultTab, setResultTab] = useState<'restaurants' | 'dishes' | 'cuisines'>(
    params.resultTab ?? 'restaurants'
  );
  const [vegOnly, setVegOnly] = useState<boolean>(Boolean(params.vegOnly));
  const [offersOnly, setOffersOnly] = useState<boolean>(Boolean(params.offersOnly));
  const [minRating, setMinRating] = useState<number>(0);
  const [maxEta, setMaxEta] = useState<number>(60);
  const [maxPrice, setMaxPrice] = useState<number>(100000);
  const [sortBy, setSortBy] = useState<'relevance' | 'rating' | 'eta' | 'price_low'>('relevance');

  const [filterOpen, setFilterOpen] = useState(params.openSheet === 'filter');
  const [sortOpen, setSortOpen] = useState(params.openSheet === 'sort');

  const cleanQ = query.trim().toLowerCase();

  const matchingRestaurants = useMemo(() => {
    let list = SEED_RESTAURANTS.filter((r) => {
      if (vegOnly && !r.pureVeg) return false;
      if (offersOnly && !r.offerBadge) return false;
      if (r.rating < minRating) return false;
      if (r.etaMaxMinutes > maxEta) return false;
      if (r.costForTwoPaise > maxPrice) return false;
      if (!cleanQ) return true;
      return (
        r.name.toLowerCase().includes(cleanQ) ||
        r.cuisines.some((c) => c.toLowerCase().includes(cleanQ)) ||
        r.locality.toLowerCase().includes(cleanQ)
      );
    });
    if (sortBy === 'rating') list = [...list].sort((a, b) => b.rating - a.rating);
    if (sortBy === 'eta') list = [...list].sort((a, b) => a.etaMinMinutes - b.etaMinMinutes);
    if (sortBy === 'price_low') list = [...list].sort((a, b) => a.costForTwoPaise - b.costForTwoPaise);
    return list;
  }, [cleanQ, vegOnly, offersOnly, minRating, maxEta, maxPrice, sortBy]);

  const matchingDishes = useMemo(() => {
    return SEED_MENU_ITEMS.filter((m) => {
      if (vegOnly && m.dietType !== 'VEG') return false;
      if (!cleanQ) return true;
      return (
        m.name.toLowerCase().includes(cleanQ) ||
        m.description.toLowerCase().includes(cleanQ) ||
        m.categoryName.toLowerCase().includes(cleanQ)
      );
    });
  }, [cleanQ, vegOnly]);

  const matchingCuisines = useMemo(
    () =>
      SEED_CUISINES.filter(
        (c) => !cleanQ || c.name.toLowerCase().includes(cleanQ) || c.nameHi.includes(cleanQ)
      ),
    [cleanQ]
  );

  const resetFilters = () => {
    setVegOnly(false);
    setOffersOnly(false);
    setMinRating(0);
    setMaxEta(60);
    setMaxPrice(100000);
    setSortBy('relevance');
  };

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Search"
        onBack={navigation.canGoBack() ? () => navigation.goBack() : undefined}
      />

      <View style={styles.content}>
        <SearchBar
          value={query}
          onChangeText={setQuery}
          onSubmitEditing={() => addRecentSearch(query)}
          onFilterPress={() => setFilterOpen(true)}
          placeholder="Search biryani, dosa, restaurants..."
        />

        <View style={styles.toolRow}>
          <FilterChip
            label="Filters"
            leftIcon={<SlidersHorizontal size={13} color={colors.primary} />}
            active={vegOnly || offersOnly || minRating > 0 || maxEta < 60}
            onPress={() => setFilterOpen(true)}
          />
          <FilterChip
            label={`Sort: ${sortBy.replace('_', ' ')}`}
            leftIcon={<ArrowUpDown size={13} color={colors.primaryText} />}
            onPress={() => setSortOpen(true)}
          />
          <FilterChip label="Pure Veg" active={vegOnly} onPress={() => setVegOnly((v) => !v)} />
          <FilterChip label="Offers" active={offersOnly} onPress={() => setOffersOnly((v) => !v)} />
        </View>

        {!cleanQ ? (
          <View style={styles.discovery}>
            {recentSearches.length > 0 ? (
              <View style={styles.block}>
                <View style={styles.blockHead}>
                  <AppText variant="sectionHeading">Recent Searches</AppText>
                  <Pressable onPress={clearRecentSearches}>
                    <AppText variant="supporting" color={colors.primary}>
                      Clear all
                    </AppText>
                  </Pressable>
                </View>
                <View style={styles.wrapChips}>
                  {recentSearches.map((term) => (
                    <FilterChip
                      key={term}
                      label={term}
                      leftIcon={<Clock size={12} color={colors.secondaryText} />}
                      onPress={() => setQuery(term)}
                    />
                  ))}
                </View>
              </View>
            ) : null}

            <View style={styles.block}>
              <AppText variant="sectionHeading">Popular on Rasviyo</AppText>
              <View style={styles.wrapChips}>
                {POPULAR_SEARCHES.map((term) => (
                  <FilterChip
                    key={term}
                    label={term}
                    leftIcon={<TrendingUp size={12} color={colors.primary} />}
                    onPress={() => {
                      setQuery(term);
                      addRecentSearch(term);
                    }}
                  />
                ))}
              </View>
            </View>
          </View>
        ) : (
          <View style={styles.results}>
            <SegmentedTabs
              value={resultTab}
              onChange={setResultTab}
              items={[
                { key: 'restaurants', label: 'Restaurants', badge: matchingRestaurants.length },
                { key: 'dishes', label: 'Dishes', badge: matchingDishes.length },
                { key: 'cuisines', label: 'Cuisines', badge: matchingCuisines.length },
              ]}
            />

            {resultTab === 'restaurants' ? (
              matchingRestaurants.length === 0 ? (
                <EmptyState
                  title={`No restaurants for "${query}"`}
                  description="Try a different dish name, cuisine, or reset your active filters."
                  actionLabel="Reset Search & Filters"
                  onAction={() => {
                    setQuery('');
                    resetFilters();
                  }}
                />
              ) : (
                matchingRestaurants.map((r) => (
                  <RestaurantCard
                    key={r.id}
                    restaurant={r}
                    isFavorite={favorites.includes(r.id)}
                    onPress={() => navigation.navigate('RestaurantDetail', { restaurantId: r.id })}
                    onToggleFavorite={() => toggleFavorite(r.id)}
                  />
                ))
              )
            ) : null}

            {resultTab === 'dishes' ? (
              matchingDishes.length === 0 ? (
                <EmptyState
                  title={`No dishes match "${query}"`}
                  description="Explore popular categories or adjust your dietary filters."
                  actionLabel="Reset Filters"
                  onAction={resetFilters}
                />
              ) : (
                matchingDishes.map((item) => {
                  const rest =
                    SEED_RESTAURANTS.find((r) => r.id === item.restaurantId) ?? SEED_RESTAURANTS[0];
                  const line = cartItems.find((l) => l.itemId === item.id);
                  return (
                    <FoodItemCard
                      key={item.id}
                      item={item}
                      quantity={line?.quantity ?? 0}
                      onPress={() => navigation.navigate('FoodItemDetail', { itemId: item.id })}
                      onAdd={() => {
                        const res = addItem({ restaurantId: rest.id, restaurantName: rest.name, item });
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
                })
              )
            ) : null}

            {resultTab === 'cuisines' ? (
              matchingCuisines.length === 0 ? (
                <EmptyState
                  title="No cuisines found"
                  description="Try searching North Indian, South Indian, Biryani, or Pizza."
                />
              ) : (
                matchingCuisines.map((c) => (
                  <Pressable
                    key={c.id}
                    style={styles.cuisineRow}
                    onPress={() => navigation.navigate('CuisineDetail', { cuisine: c.name })}
                  >
                    <AppText variant="foodItemName">{c.name}</AppText>
                    <AppText variant="supporting" color={colors.secondaryText}>
                      {c.nameHi} · {c.itemCount} items
                    </AppText>
                  </Pressable>
                ))
              )
            ) : null}
          </View>
        )}
      </View>

      {/* Filter Bottom Sheet (R088, R090–R095) */}
      <BottomSheet visible={filterOpen} title="Filter Restaurants & Dishes" onClose={() => setFilterOpen(false)}>
        <View style={{ gap: spacing.md }}>
          <View style={styles.sheetGroup}>
            <AppText variant="foodItemName">Dietary & Offers</AppText>
            <View style={styles.wrapChips}>
              <FilterChip label="Pure Veg Only" active={vegOnly} onPress={() => setVegOnly((v) => !v)} />
              <FilterChip label="Active Discounts" active={offersOnly} onPress={() => setOffersOnly((v) => !v)} />
            </View>
          </View>

          <View style={styles.sheetGroup}>
            <AppText variant="foodItemName">Minimum Rating</AppText>
            <View style={styles.wrapChips}>
              {[0, 4.0, 4.5, 4.7].map((r) => (
                <FilterChip
                  key={r}
                  label={r === 0 ? 'Any' : `${r}+ ★`}
                  active={minRating === r}
                  onPress={() => setMinRating(r)}
                />
              ))}
            </View>
          </View>

          <View style={styles.sheetGroup}>
            <AppText variant="foodItemName">Max Delivery Time</AppText>
            <View style={styles.wrapChips}>
              {[25, 35, 60].map((m) => (
                <FilterChip
                  key={m}
                  label={m === 60 ? 'Any time' : `Under ${m} min`}
                  active={maxEta === m}
                  onPress={() => setMaxEta(m)}
                />
              ))}
            </View>
          </View>

          <View style={styles.sheetGroup}>
            <AppText variant="foodItemName">Price for Two</AppText>
            <View style={styles.wrapChips}>
              {[
                { label: 'Under ₹350', val: 35000 },
                { label: 'Under ₹600', val: 60000 },
                { label: 'Any Price', val: 100000 },
              ].map((p) => (
                <FilterChip
                  key={p.val}
                  label={p.label}
                  active={maxPrice === p.val}
                  onPress={() => setMaxPrice(p.val)}
                />
              ))}
            </View>
          </View>

          <View style={styles.sheetActions}>
            <View style={{ flex: 1 }}>
              <AppButton variant="outline" label="Reset All" onPress={resetFilters} />
            </View>
            <View style={{ flex: 1 }}>
              <AppButton label="Apply Filters" onPress={() => setFilterOpen(false)} />
            </View>
          </View>
        </View>
      </BottomSheet>

      {/* Sort Bottom Sheet (R089) */}
      <BottomSheet visible={sortOpen} title="Sort By" onClose={() => setSortOpen(false)}>
        <View style={{ gap: spacing.xs }}>
          {(
            [
              ['relevance', 'Recommended (Default)'],
              ['rating', 'Highest Rated'],
              ['eta', 'Fastest Delivery Time'],
              ['price_low', 'Cost for Two: Low to High'],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              style={[styles.sortOption, sortBy === key && styles.sortOptionActive]}
              onPress={() => {
                setSortBy(key);
                setSortOpen(false);
              }}
            >
              <AppText
                variant="foodItemName"
                color={sortBy === key ? colors.primary : colors.primaryText}
              >
                {label}
              </AppText>
            </Pressable>
          ))}
        </View>
      </BottomSheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  toolRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  discovery: { gap: spacing.lg },
  block: { gap: spacing.sm },
  blockHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  wrapChips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs },
  results: { gap: spacing.md },
  cuisineRow: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  sheetGroup: { gap: spacing.xs },
  sheetActions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
  sortOption: {
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  sortOptionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.warmBackground,
  },
});
