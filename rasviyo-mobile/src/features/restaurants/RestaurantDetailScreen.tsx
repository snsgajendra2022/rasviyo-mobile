import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Clock, Heart, Info, MapPin, ShieldCheck, Star } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppIconButton } from '@/components/buttons/AppIconButton';
import { CouponCard } from '@/components/cards/CouponCard';
import { FoodItemCard } from '@/components/cards/FoodItemCard';
import { AppText } from '@/components/common/AppText';
import { CartSummary } from '@/components/common/CartSummary';
import { FilterChip } from '@/components/common/FilterChip';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { RatingBadge } from '@/components/common/RatingBadge';
import { SearchBar } from '@/components/inputs/SearchBar';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import { SEED_COUPONS, SEED_MENU_ITEMS, SEED_RESTAURANTS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { colors, radius, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'RestaurantDetail'>;

/**
 * R097–R104, R113, R116 Restaurant Details, Menu, Info, Reviews, Offers, Photos, Closed State
 */
export function RestaurantDetailScreen({ navigation, route }: Props) {
  const restaurant =
    SEED_RESTAURANTS.find((r) => r.id === route.params.restaurantId) ?? SEED_RESTAURANTS[0];
  const [tab, setTab] = useState<'menu' | 'info' | 'reviews' | 'offers' | 'photos'>(
    route.params.tab ?? 'menu'
  );
  const [menuQuery, setMenuQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [bestsellerOnly, setBestsellerOnly] = useState(Boolean(route.params.bestsellerOnly));
  const [activeCategory, setActiveCategory] = useState<string>(route.params.category ?? 'All');

  const favorites = useAppStore((s) => s.favorites);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const reviews = useAppStore((s) => s.reviews).filter((rv) => rv.restaurantId === restaurant.id);
  const showToast = useAppStore((s) => s.showToast);

  const cartItems = useCartStore((s) => s.items);
  const addItem = useCartStore((s) => s.addItem);
  const updateQuantity = useCartStore((s) => s.updateQuantity);
  const applyCouponCode = useCartStore((s) => s.applyCouponCode);

  const allItems = useMemo(
    () => SEED_MENU_ITEMS.filter((m) => m.restaurantId === restaurant.id),
    [restaurant.id]
  );

  const categories = useMemo(
    () => ['All', ...Array.from(new Set(allItems.map((i) => i.categoryName)))],
    [allItems]
  );

  const filteredItems = useMemo(() => {
    const q = menuQuery.trim().toLowerCase();
    return allItems.filter((item) => {
      if (vegOnly && item.dietType !== 'VEG') return false;
      if (bestsellerOnly && !item.bestseller) return false;
      if (activeCategory !== 'All' && item.categoryName !== activeCategory) return false;
      if (q && !item.name.toLowerCase().includes(q) && !item.description.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [allItems, vegOnly, bestsellerOnly, activeCategory, menuQuery]);

  const isFav = favorites.includes(restaurant.id);

  return (
    <AppScreen
      scroll
      backgroundColor={colors.appBackground}
      stickyFooter={<CartSummary onPress={() => navigation.navigate('Cart')} bottomOffset={10} />}
    >
      <AppHeader
        title={restaurant.name}
        subtitle={`${restaurant.locality}, ${restaurant.city}`}
        onBack={() => navigation.goBack()}
        rightSlot={
          <AppIconButton
            icon={
              <Heart
                size={20}
                color={isFav ? colors.error : colors.primaryText}
                fill={isFav ? colors.error : 'transparent'}
              />
            }
            accessibilityLabel="Toggle favorite"
            onPress={() => {
              const added = toggleFavorite(restaurant.id);
              showToast('info', added ? 'Added to favorites.' : 'Removed from favorites.');
            }}
          />
        }
      />

      {/* Cover Photo & Identity */}
      <ImageWithFallback sourceKey={restaurant.imageKey} style={styles.cover} />

      <View style={styles.content}>
        <View style={styles.identityCard}>
          <View style={styles.rowBetween}>
            <AppText variant="screenTitle" style={{ flex: 1 }}>
              {restaurant.name}
            </AppText>
            <RatingBadge rating={restaurant.rating} count={restaurant.ratingCount} />
          </View>
          <AppText variant="body" color={colors.secondaryText}>
            {restaurant.cuisines.join(' · ')}
          </AppText>
          <View style={styles.metaRow}>
            <View style={styles.metaChip}>
              <Clock size={14} color={colors.primary} />
              <AppText variant="supporting" color={colors.primaryText}>
                {restaurant.etaMinMinutes}–{restaurant.etaMaxMinutes} mins
              </AppText>
            </View>
            <View style={styles.metaChip}>
              <MapPin size={14} color={colors.secondaryText} />
              <AppText variant="supporting" color={colors.secondaryText}>
                {restaurant.distanceKm} km away
              </AppText>
            </View>
            <View style={styles.metaChip}>
              <ShieldCheck size={14} color={colors.success} />
              <AppText variant="supporting" color={colors.success}>
                FSSAI Verified
              </AppText>
            </View>
          </View>

          {!restaurant.isOpen ? (
            <View style={styles.closedNotice}>
              <Info size={16} color={colors.error} />
              <AppText variant="supporting" color={colors.error} style={{ flex: 1, fontWeight: '600' }}>
                This restaurant is currently closed. {restaurant.pausedReason ?? 'Check back during opening hours.'}
              </AppText>
            </View>
          ) : null}
        </View>

        <SegmentedTabs
          value={tab}
          onChange={setTab}
          items={[
            { key: 'menu', label: 'Menu' },
            { key: 'offers', label: 'Offers' },
            { key: 'reviews', label: 'Reviews' },
            { key: 'info', label: 'Info' },
            { key: 'photos', label: 'Photos' },
          ]}
        />

        {tab === 'menu' ? (
          <View style={{ gap: spacing.sm }}>
            <SearchBar
              value={menuQuery}
              onChangeText={setMenuQuery}
              placeholder="Search inside this menu..."
            />

            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>
              {categories.map((cat) => (
                <FilterChip
                  key={cat}
                  label={cat}
                  active={activeCategory === cat}
                  onPress={() => setActiveCategory(cat)}
                />
              ))}
              <FilterChip label="Veg Only" active={vegOnly} onPress={() => setVegOnly((v) => !v)} />
              <FilterChip
                label="Bestsellers"
                active={bestsellerOnly}
                onPress={() => setBestsellerOnly((v) => !v)}
              />
            </ScrollView>

            {filteredItems.map((item) => {
              const line = cartItems.find((l) => l.itemId === item.id);
              const hasCustomization = Boolean(item.variants?.length || item.addonGroups?.length);
              return (
                <FoodItemCard
                  key={item.id}
                  item={item}
                  quantity={line?.quantity ?? 0}
                  onPress={() => navigation.navigate('FoodItemDetail', { itemId: item.id })}
                  onAdd={() => {
                    if (!restaurant.isOpen) {
                      showToast('warning', 'This restaurant is currently closed.');
                      return;
                    }
                    if (hasCustomization) {
                      navigation.navigate('FoodItemDetail', { itemId: item.id });
                      return;
                    }
                    const res = addItem({
                      restaurantId: restaurant.id,
                      restaurantName: restaurant.name,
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
          </View>
        ) : null}

        {tab === 'offers'
          ? SEED_COUPONS.map((c) => (
              <CouponCard
                key={c.code}
                coupon={c}
                onApply={() => {
                  const res = applyCouponCode(c.code);
                  showToast(res.ok ? 'success' : 'warning', res.message);
                }}
              />
            ))
          : null}

        {tab === 'reviews' ? (
          <View style={{ gap: spacing.sm }}>
            {reviews.length === 0 ? (
              <View style={styles.infoCard}>
                <AppText variant="body" color={colors.secondaryText}>
                  Verified customer reviews appear here once orders are delivered.
                </AppText>
              </View>
            ) : (
              reviews.map((rv) => (
                <View key={rv.id} style={styles.infoCard}>
                  <View style={styles.rowBetween}>
                    <AppText variant="foodItemName">{rv.authorName}</AppText>
                    <View style={styles.starInline}>
                      <Star size={13} color={colors.starRating} fill={colors.starRating} />
                      <AppText variant="statusBadge">{rv.rating.toFixed(1)}</AppText>
                    </View>
                  </View>
                  <AppText variant="body" color={colors.secondaryText}>
                    {rv.comment}
                  </AppText>
                  <AppText variant="supporting" color={colors.mutedText}>
                    Verified Rasviyo Order · {rv.createdAt}
                  </AppText>
                </View>
              ))
            )}
          </View>
        ) : null}

        {tab === 'info' ? (
          <View style={styles.infoCard}>
            <AppText variant="sectionHeading">Restaurant Information</AppText>
            <AppText variant="body" color={colors.secondaryText}>
              Address: {restaurant.address}
            </AppText>
            <AppText variant="body" color={colors.secondaryText}>
              Opening Hours: {restaurant.hoursLabel}
            </AppText>
            <AppText variant="body" color={colors.secondaryText}>
              FSSAI License: {restaurant.fssaiLicense}
            </AppText>
            <AppText variant="body" color={colors.secondaryText}>
              Contact: {restaurant.phone ?? 'Available via in-app support'}
            </AppText>
            <AppText variant="body" color={colors.secondaryText}>
              Connected Sources: {restaurant.sourceLabel}
            </AppText>
          </View>
        ) : null}

        {tab === 'photos' ? (
          <View style={styles.photoGrid}>
            {restaurant.photos.map((key, idx) => (
              <ImageWithFallback key={`${key}_${idx}`} sourceKey={key} style={styles.photoItem} />
            ))}
          </View>
        ) : null}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  cover: { width: '100%', height: 210 },
  content: { padding: spacing.md, gap: spacing.md },
  identityCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 6,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs },
  metaRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm, marginTop: 4 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  closedNotice: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.errorBackground,
    borderRadius: radius.md,
    padding: spacing.sm,
    marginTop: spacing.xs,
  },
  chips: { gap: spacing.xs, paddingVertical: 4 },
  infoCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: 6,
  },
  starInline: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  photoGrid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  photoItem: { width: '48%', height: 136, borderRadius: radius.md },
});
