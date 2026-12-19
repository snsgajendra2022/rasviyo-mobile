import { Star } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface RatingBadgeProps {
  rating: number;
  count?: number;
}

export function RatingBadge({ rating, count }: RatingBadgeProps) {
  return (
    <View style={styles.badge}>
      <Star size={12} color={colors.starRating} fill={colors.starRating} />
      <AppText variant="statusBadge" color={colors.primaryText}>
        {rating.toFixed(1)}
      </AppText>
      {typeof count === 'number' ? (
        <AppText variant="statusBadge" color={colors.secondaryText}>
          ({count})
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 3,
    backgroundColor: colors.warningBackground,
    borderWidth: 1,
    borderColor: '#FDE68A',
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
});
