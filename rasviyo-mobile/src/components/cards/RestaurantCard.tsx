import { Clock, Heart, MapPin, Percent } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { PlatformBadge } from '@/components/common/PlatformBadge';
import { RatingBadge } from '@/components/common/RatingBadge';
import { colors, radius, shadows, spacing } from '@/theme';
import type { Restaurant } from '@/types/domain';
import { formatINR } from '@/utils/currency';

export interface RestaurantCardProps {
  restaurant: Restaurant;
  isFavorite?: boolean;
  onPress: () => void;
  onToggleFavorite?: () => void;
  showPlatformHint?: boolean;
}

export function RestaurantCard({
  restaurant,
  isFavorite = false,
  onPress,
  onToggleFavorite,
  showPlatformHint = false,
}: RestaurantCardProps) {
  return (
    <Pressable onPress={onPress} style={({ pressed }) => [styles.card, pressed && styles.pressed]}>
      <View style={styles.mediaWrap}>
        <ImageWithFallback sourceKey={restaurant.imageKey} style={styles.image} />
        {restaurant.offerBadge ? (
          <View style={styles.offerPill}>
            <Percent size={11} color={colors.white} />
            <AppText variant="statusBadge" color={colors.white} numberOfLines={1}>
              {restaurant.offerBadge}
            </AppText>
          </View>
        ) : null}
        {onToggleFavorite ? (
          <Pressable
            onPress={(e) => {
              e.stopPropagation?.();
              onToggleFavorite();
            }}
            accessibilityRole="button"
            accessibilityLabel={isFavorite ? 'Remove from favorites' : 'Add to favorites'}
            style={styles.favBtn}
          >
            <Heart
              size={18}
              color={isFavorite ? colors.error : colors.primaryText}
              fill={isFavorite ? colors.error : 'transparent'}
            />
          </Pressable>
        ) : null}
        {!restaurant.isOpen ? (
          <View style={styles.closedBanner}>
            <AppText variant="statusBadge" color={colors.white}>
              Currently Closed · {restaurant.pausedReason ?? 'Opens soon'}
            </AppText>
          </View>
        ) : null}
      </View>

      <View style={styles.body}>
        <View style={styles.topRow}>
          <AppText variant="restaurantName" style={styles.name} numberOfLines={1}>
            {restaurant.name}
          </AppText>
          <RatingBadge rating={restaurant.rating} count={restaurant.ratingCount} />
        </View>

        <AppText variant="supporting" color={colors.secondaryText} numberOfLines={1}>
          {restaurant.pureVeg ? 'Pure Veg · ' : ''}
          {restaurant.cuisines.join(', ')}
        </AppText>

        <View style={styles.metaRow}>
          <View style={styles.metaChip}>
            <Clock size={13} color={colors.secondaryText} />
            <AppText variant="supporting" color={colors.secondaryText}>
              {restaurant.etaMinMinutes}–{restaurant.etaMaxMinutes} min
            </AppText>
          </View>
          <View style={styles.metaChip}>
            <MapPin size={13} color={colors.secondaryText} />
            <AppText variant="supporting" color={colors.secondaryText}>
              {restaurant.distanceKm.toFixed(1)} km
            </AppText>
          </View>
          <AppText variant="supporting" color={colors.secondaryText}>
            {formatINR(restaurant.costForTwoPaise)} for two
          </AppText>
        </View>

        <View style={styles.footer}>
          <AppText
            variant="supporting"
            color={restaurant.deliveryFeePaise === 0 ? colors.success : colors.primaryText}
            style={{ fontWeight: '600' }}
          >
            {restaurant.deliveryFeePaise === 0
              ? 'Free Delivery'
              : `Delivery ${formatINR(restaurant.deliveryFeePaise)}`}
          </AppText>
          {showPlatformHint || restaurant.platformIds.length > 1 ? (
            <PlatformBadge
              label={
                restaurant.platformIds.length > 1
                  ? `Compare ${restaurant.platformIds.length} platforms`
                  : 'Rasviyo Direct'
              }
              isDirect
            />
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: spacing.md,
    ...shadows.sm,
  },
  pressed: { opacity: 0.96 },
  mediaWrap: {
    width: '100%',
    aspectRatio: 16 / 9,
    position: 'relative',
  },
  image: { width: '100%', height: '100%' },
  offerPill: {
    position: 'absolute',
    bottom: spacing.sm,
    left: spacing.sm,
    maxWidth: '82%',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: 'rgba(24, 32, 29, 0.86)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 5,
    borderRadius: radius.sm,
  },
  favBtn: {
    position: 'absolute',
    top: spacing.sm,
    right: spacing.sm,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.94)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedBanner: {
    position: 'absolute',
    top: spacing.sm,
    left: spacing.sm,
    backgroundColor: colors.error,
    paddingHorizontal: spacing.xs + 2,
    paddingVertical: 4,
    borderRadius: radius.sm,
  },
  body: { padding: spacing.md, gap: 6 },
  topRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs },
  name: { flex: 1 },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, flexWrap: 'wrap', marginTop: 2 },
  metaChip: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  footer: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: 6,
    paddingTop: spacing.xs + 2,
    borderTopWidth: 1,
    borderTopColor: colors.divider,
  },
});
