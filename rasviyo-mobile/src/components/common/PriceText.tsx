import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, spacing } from '@/theme';
import { formatINR } from '@/utils/currency';

export interface PriceTextProps {
  paise: number;
  originalPaise?: number;
  size?: 'sm' | 'md' | 'lg';
  color?: string;
}

export function PriceText({
  paise,
  originalPaise,
  size = 'md',
  color = colors.primaryText,
}: PriceTextProps) {
  const variant = size === 'lg' ? 'finalPayable' : size === 'md' ? 'price' : 'foodItemName';

  return (
    <View style={styles.row}>
      <AppText variant={variant} color={color}>
        {formatINR(paise)}
      </AppText>
      {originalPaise && originalPaise > paise ? (
        <AppText variant="supporting" color={colors.mutedText} style={styles.strike}>
          {formatINR(originalPaise)}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs - 2 },
  strike: { textDecorationLine: 'line-through' },
});
