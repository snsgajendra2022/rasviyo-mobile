import { Clock } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { RatingBadge } from '@/components/common/RatingBadge';
import { colors, radius, shadows, spacing } from '@/theme';
import type { Restaurant } from '@/types/domain';

export function FeaturedRestaurantCard({
  restaurant,
  onPress,
}: {
  restaurant: Restaurant;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.card}>
      <ImageWithFallback sourceKey={restaurant.imageKey} style={styles.img} />
      <View style={styles.body}>
        <View style={styles.topRow}>
          <AppText variant="foodItemName" numberOfLines={1} style={{ flex: 1 }}>
            {restaurant.name}
          </AppText>
          <RatingBadge rating={restaurant.rating} />
        </View>
        <AppText variant="supporting" color={colors.secondaryText} numberOfLines={1}>
          {restaurant.cuisines.slice(0, 2).join(' · ')}
        </AppText>
        <View style={styles.etaRow}>
          <Clock size={12} color={colors.primary} />
          <AppText variant="statusBadge" color={colors.primary}>
            {restaurant.etaMinMinutes}–{restaurant.etaMaxMinutes} mins
          </AppText>
        </View>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 224,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.xs,
  },
  img: { width: '100%', height: 118 },
  body: { padding: spacing.sm, gap: 4 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  etaRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
});
