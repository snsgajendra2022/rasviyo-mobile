import { Globe } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface PlatformBadgeProps {
  label: string;
  isDirect?: boolean;
  isSandbox?: boolean;
}

export function PlatformBadge({ label, isDirect = false, isSandbox = false }: PlatformBadgeProps) {
  const bg = isDirect ? colors.primaryLight : colors.surfaceSecondary;
  const fg = isDirect ? colors.primary : colors.secondaryText;

  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Globe size={11} color={fg} />
      <AppText variant="statusBadge" color={fg} numberOfLines={1}>
        {label}
        {isSandbox ? ' · Demo' : ''}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs,
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderRadius: radius.sm,
    alignSelf: 'flex-start',
  },
});
