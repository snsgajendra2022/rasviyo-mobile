import { GitCompareArrows, Star } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AddToCartButton } from '@/components/buttons/AddToCartButton';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { PriceText } from '@/components/common/PriceText';
import { colors, dimensions, radius, spacing } from '@/theme';
import type { MenuItem } from '@/types/domain';

export interface FoodItemCardProps {
  item: MenuItem;
  quantity: number;
  onPress: () => void;
  onAdd: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
  onComparePlatforms?: () => void;
}

export function FoodItemCard({
  item,
  quantity,
  onPress,
  onAdd,
  onIncrement,
  onDecrement,
  onComparePlatforms,
}: FoodItemCardProps) {
  const dietColor =
    item.dietType === 'VEG' ? colors.veg : item.dietType === 'EGG' ? colors.egg : colors.nonVeg;
  const customizable = Boolean(item.variants?.length || item.addonGroups?.length);

  return (
    <Pressable onPress={onPress} style={styles.card}>
      <View style={styles.left}>
        <View style={styles.badgesRow}>
          <View style={[styles.dietBox, { borderColor: dietColor }]}>
            <View style={[styles.dietDot, { backgroundColor: dietColor }]} />
          </View>
          {item.bestseller ? (
            <View style={styles.bestseller}>
              <AppText variant="statusBadge" color={colors.primary}>
                Bestseller
              </AppText>
            </View>
          ) : null}
          {!item.inStock ? (
            <View style={styles.oos}>
              <AppText variant="statusBadge" color={colors.error}>
                Out of stock
              </AppText>
            </View>
          ) : null}
        </View>

        <AppText variant="foodItemName" numberOfLines={2}>
          {item.name}
        </AppText>

        <View style={styles.priceRow}>
          <PriceText paise={item.pricePaise} originalPaise={item.originalPricePaise} size="sm" />
          <View style={styles.ratingInline}>
            <Star size={12} color={colors.starRating} fill={colors.starRating} />
            <AppText variant="supporting" color={colors.secondaryText}>
              {item.rating.toFixed(1)} ({item.ratingCount})
            </AppText>
          </View>
        </View>

        <AppText variant="supporting" color={colors.secondaryText} numberOfLines={2}>
          {item.description}
        </AppText>

        {onComparePlatforms && item.platformOffers && item.platformOffers.length > 1 ? (
          <Pressable onPress={onComparePlatforms} style={styles.compareLink}>
            <GitCompareArrows size={13} color={colors.primary} />
            <AppText variant="statusBadge" color={colors.primary}>
              Compare {item.platformOffers.length} platform prices
            </AppText>
          </Pressable>
        ) : null}
      </View>

      <View style={styles.right}>
        <ImageWithFallback sourceKey={item.imageKey} style={styles.thumb} />
        <View style={styles.actionWrap}>
          <AddToCartButton
            quantity={quantity}
            inStock={item.inStock}
            customizable={customizable}
            onAdd={onAdd}
            onIncrement={onIncrement}
            onDecrement={onDecrement}
          />
          {customizable ? (
            <AppText variant="statusBadge" color={colors.mutedText} style={styles.customHint}>
              Customizable
            </AppText>
          ) : null}
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm + 2,
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  left: { flex: 1, gap: 5 },
  badgesRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  dietBox: {
    width: 15,
    height: 15,
    borderRadius: 3,
    borderWidth: 1.5,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dietDot: { width: 7, height: 7, borderRadius: 4 },
  bestseller: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  oos: {
    backgroundColor: colors.errorBackground,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  priceRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  ratingInline: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  compareLink: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 4,
    alignSelf: 'flex-start',
    backgroundColor: colors.warmBackground,
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: '#FFE0CC',
  },
  right: { alignItems: 'center', width: dimensions.foodThumbnailSize },
  thumb: {
    width: dimensions.foodThumbnailSize,
    height: dimensions.foodThumbnailSize,
    borderRadius: radius.md,
  },
  actionWrap: { marginTop: -14, alignItems: 'center' },
  customHint: { marginTop: 3, fontSize: 10 },
});
