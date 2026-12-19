import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Bell, GitCompareArrows, MapPinOff } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, StyleSheet, View } from 'react-native';
import { AppIconButton } from '@/components/buttons/AppIconButton';
import { CuisineCard } from '@/components/cards/CuisineCard';
import { FeaturedRestaurantCard } from '@/components/cards/FeaturedRestaurantCard';
import { OfferBanner } from '@/components/cards/OfferBanner';
import { RestaurantCard } from '@/components/cards/RestaurantCard';
import { AppText } from '@/components/common/AppText';
import { Avatar } from '@/components/common/Avatar';
import { CartSummary } from '@/components/common/CartSummary';
import { FilterChip } from '@/components/common/FilterChip';
import { EmptyState } from '@/components/feedback/EmptyState';
import { SkeletonCard } from '@/components/feedback/SkeletonCard';
import { LocationSelector } from '@/components/inputs/LocationSelector';
import { SearchBar } from '@/components/inputs/SearchBar';
import { AppScreen } from '@/components/layout/AppScreen';
import { useRestaurantsQuery } from '@/hooks/useRasviyoData';
import { t } from '@/localization';
import { SEED_CUISINES } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, radius, spacing } from '@/theme';

const QUICK_FILTERS = [
  'Nearby',
  'Offers',
  'Pure Veg',
  'Top Rated',
  'Fast Delivery',
  'Budget',
  'Platform',
] as const;

/**
 * R043 Customer Home Screen (Specification Section 13)
 */
export function HomeScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const locale = useAuthStore((s) => s.locale);
  const user = useAuthStore((s) => s.user);
  const activeGeo = useLocationStore((s) => s.activeGeo);
  const getSelectedAddress = useLocationStore((s) => s.getSelectedAddress);
  const selectedAddr = getSelectedAddress();

  const favorites = useAppStore((s) => s.favorites);
  const toggleFavorite = useAppStore((s) => s.toggleFavorite);
  const notifications = useAppStore((s) => s.notifications);
  const showToast = useAppStore((s) => s.showToast);

  const { data: restaurants = [], isLoading, refetch, isRefetching } = useRestaurantsQuery();

  const [activeFilter, setActiveFilter] = useState<string>('Nearby');
  const [selectedCuisine, setSelectedCuisine] = useState<string | null>(null);
  const [bannerIndex, setBannerIndex] = useState(0);

  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredRestaurants = useMemo(() => {
    let list = [...restaurants];
    if (selectedCuisine) {
      list = list.filter((r) =>
        r.cuisines.some((c) => c.toLowerCase() === selectedCuisine.toLowerCase())
      );
    }
    switch (activeFilter) {
      case 'Offers':
        list = list.filter((r) => Boolean(r.offerBadge));
        break;
      case 'Pure Veg':
        list = list.filter((r) => r.pureVeg);
        break;
      case 'Top Rated':
        list = list.filter((r) => r.rating >= 4.6).sort((a, b) => b.rating - a.rating);
        break;
      case 'Fast Delivery':
        list = list.filter((r) => r.etaMaxMinutes <= 25).sort((a, b) => a.etaMinMinutes - b.etaMinMinutes);
        break;
      case 'Budget':
        list = list.filter((r) => r.costForTwoPaise <= 40000);
        break;
      case 'Platform':
        list = list.filter((r) => r.platformIds.length > 1);
        break;
      default:
        list.sort((a, b) => a.distanceKm - b.distanceKm);
    }
    return list;
  }, [restaurants, activeFilter, selectedCuisine]);

  const featured = useMemo(() => restaurants.filter((r) => r.isFeatured || r.rating >= 4.7), [restaurants]);

  return (
    <AppScreen
      scroll
      backgroundColor={colors.appBackground}
      refreshControl={
        <RefreshControl refreshing={isRefetching} onRefresh={refetch} tintColor={colors.primary} />
      }
      stickyFooter={<CartSummary onPress={() => navigation.navigate('Cart')} bottomOffset={8} />}
    >
      {/* 1. Location Header */}
      <View style={styles.header}>
        <LocationSelector
          label={selectedAddr ? `${selectedAddr.label} · ${activeGeo.locality?.name || selectedAddr.locality}` : activeGeo.city.name}
          addressLine={`${activeGeo.city.name}, ${activeGeo.state.name}${activeGeo.pinCode ? ` ${activeGeo.pinCode}` : ''}`}
          serviceable={activeGeo.serviceable}
          onPress={() => navigation.navigate('SavedAddresses', { pickerMode: true })}
        />
        <View style={styles.headerActions}>
          <View style={{ position: 'relative' }}>
            <AppIconButton
              icon={<Bell size={20} color={colors.primaryText} />}
              accessibilityLabel="Notifications"
              onPress={() => navigation.navigate('Notifications')}
            />
            {unreadCount > 0 ? <View style={styles.notifDot} /> : null}
          </View>
          <Pressable onPress={() => navigation.navigate('MainTabs', { screen: 'ProfileTab' })}>
            <Avatar name={user?.name ?? 'Rasviyo'} size={42} />
          </Pressable>
        </View>
      </View>

      <View style={styles.body}>
        {/* 2. Search Bar */}
        <SearchBar
          readOnly
          placeholder={t(locale, 'searchPlaceholder')}
          onPress={() => navigation.navigate('Search')}
          onFilterPress={() => navigation.navigate('Search', { openSheet: 'filter' })}
        />

        {/* Serviceability Alert */}
        {!activeGeo.serviceable ? (
          <Pressable
            onPress={() => navigation.navigate('GeoSelector', { level: 'pin' })}
            style={styles.oosBanner}
          >
            <MapPinOff size={20} color={colors.error} />
            <View style={{ flex: 1 }}>
              <AppText variant="foodItemName" color={colors.error}>
                Outside active delivery zone
              </AppText>
              <AppText variant="supporting" color={colors.secondaryText}>
                Tap to switch PIN code or city and view serviceable kitchens.
              </AppText>
            </View>
          </Pressable>
        ) : null}

        {/* 3. Promotional Carousel */}
        <View style={styles.section}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.hScroll}
            onMomentumScrollEnd={(e) => {
              const idx = Math.round(e.nativeEvent.contentOffset.x / 320);
              setBannerIndex(Math.max(0, Math.min(2, idx)));
            }}
          >
            <OfferBanner
              eyebrow="RASVIYO DIRECT"
              title="Flat ₹50 OFF + Free Delivery"
              subtitle="Use code RASVIYO50 on orders above ₹199 from local kitchens."
              ctaLabel="View Offers"
              imageKey="thali"
              tone="warm"
              onPress={() => navigation.navigate('Coupons')}
            />
            <OfferBanner
              eyebrow="RASVIYO CONNECT"
              title="Compare Multi-Platform Prices"
              subtitle="See real item, packaging, delivery & tax totals side by side."
              ctaLabel="Compare Now"
              imageKey="paneer"
              tone="dark"
              onPress={() => navigation.navigate('PlatformComparison', { itemId: 'item_paneer_thali' })}
            />
            <OfferBanner
              eyebrow="EXPRESS DELIVERY"
              title="Craving Biryani or Dosa?"
              subtitle="Freshly prepared meals delivered in under 25 minutes."
              ctaLabel="Explore Fast"
              imageKey="biryani"
              tone="warm"
              onPress={() =>
                navigation.navigate('RestaurantCollection', {
                  collection: 'fast_delivery',
                  title: 'Fast Delivery (Under 25 min)',
                })
              }
            />
          </ScrollView>
          <View style={styles.dots}>
            {[0, 1, 2].map((i) => (
              <View key={i} style={[styles.dot, bannerIndex === i && styles.dotActive]} />
            ))}
          </View>
        </View>

        {/* 4. Cuisine Categories */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <AppText variant="sectionHeading">{t(locale, 'popularCategories')}</AppText>
            <Pressable onPress={() => navigation.navigate('Categories')}>
              <AppText variant="secondaryButton" color={colors.primary}>
                {t(locale, 'viewAll')}
              </AppText>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
            {SEED_CUISINES.map((cat) => (
              <CuisineCard
                key={cat.id}
                category={cat}
                active={selectedCuisine === cat.name}
                onPress={() =>
                  setSelectedCuisine((prev) => (prev === cat.name ? null : cat.name))
                }
              />
            ))}
          </ScrollView>
        </View>

        {/* 5. Quick Filters */}
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chipsRow}>
          {QUICK_FILTERS.map((f) => (
            <FilterChip
              key={f}
              label={f}
              active={activeFilter === f}
              onPress={() => setActiveFilter(f)}
            />
          ))}
        </ScrollView>

        {/* Multi-Platform Connect Shortcut Card */}
        <Pressable
          onPress={() => navigation.navigate('ConnectedPlatforms')}
          style={styles.connectCard}
        >
          <View style={styles.connectIcon}>
            <GitCompareArrows size={20} color={colors.primary} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="foodItemName">Rasviyo Connect · Multi-Platform</AppText>
            <AppText variant="supporting" color={colors.secondaryText}>
              Explore eligible platforms & compare final payable prices in {activeGeo.city.name}
            </AppText>
          </View>
          <AppText variant="secondaryButton" color={colors.primary}>
            Explore
          </AppText>
        </Pressable>

        {/* Featured Carousel */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <AppText variant="sectionHeading">{t(locale, 'featuredRestaurants')}</AppText>
            <Pressable
              onPress={() =>
                navigation.navigate('RestaurantCollection', {
                  collection: 'featured',
                  title: 'Featured Restaurants',
                })
              }
            >
              <AppText variant="secondaryButton" color={colors.primary}>
                {t(locale, 'viewAll')}
              </AppText>
            </Pressable>
          </View>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.hScroll}>
            {featured.map((rest) => (
              <FeaturedRestaurantCard
                key={rest.id}
                restaurant={rest}
                onPress={() => navigation.navigate('RestaurantDetail', { restaurantId: rest.id })}
              />
            ))}
          </ScrollView>
        </View>

        {/* 6. Restaurant Discovery Feed */}
        <View style={styles.section}>
          <View style={styles.sectionHead}>
            <AppText variant="sectionHeading">
              {selectedCuisine ? `${selectedCuisine} Kitchens` : t(locale, 'nearbyRestaurants')}
            </AppText>
            <AppText variant="supporting" color={colors.secondaryText}>
              {filteredRestaurants.length} available
            </AppText>
          </View>

          {isLoading ? (
            <>
              <SkeletonCard />
              <SkeletonCard />
            </>
          ) : filteredRestaurants.length === 0 ? (
            <EmptyState
              title="No matching kitchens"
              description="Try clearing your cuisine or quick filter to explore all nearby restaurants."
              actionLabel="Reset Filters"
              onAction={() => {
                setSelectedCuisine(null);
                setActiveFilter('Nearby');
              }}
            />
          ) : (
            filteredRestaurants.map((restaurant) => (
              <RestaurantCard
                key={restaurant.id}
                restaurant={restaurant}
                isFavorite={favorites.includes(restaurant.id)}
                showPlatformHint={activeFilter === 'Platform'}
                onPress={() =>
                  navigation.navigate('RestaurantDetail', { restaurantId: restaurant.id })
                }
                onToggleFavorite={() => {
                  const added = toggleFavorite(restaurant.id);
                  showToast(
                    'info',
                    added ? `Saved ${restaurant.name} to favorites.` : `Removed ${restaurant.name} from favorites.`
                  );
                }}
              />
            ))
          )}
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: colors.divider,
    gap: spacing.sm,
  },
  headerActions: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  notifDot: {
    position: 'absolute',
    top: 8,
    right: 9,
    width: 9,
    height: 9,
    borderRadius: 5,
    backgroundColor: colors.primary,
    borderWidth: 1.5,
    borderColor: colors.white,
  },
  body: { paddingHorizontal: spacing.md, paddingTop: spacing.md, gap: spacing.md },
  oosBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.errorBackground,
    borderWidth: 1,
    borderColor: '#FECACA',
    borderRadius: radius.md,
    padding: spacing.sm + 2,
  },
  section: { gap: spacing.sm },
  sectionHead: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  hScroll: { gap: spacing.sm, paddingRight: spacing.md },
  chipsRow: { gap: spacing.xs, paddingRight: spacing.md },
  dots: { flexDirection: 'row', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.border },
  dotActive: { width: 18, backgroundColor: colors.primary },
  connectCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warmBackground,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    borderRadius: radius.lg,
    padding: spacing.md,
  },
  connectIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
