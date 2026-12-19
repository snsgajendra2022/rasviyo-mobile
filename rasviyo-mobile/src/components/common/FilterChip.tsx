import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface FilterChipProps {
  label: string;
  active?: boolean;
  onPress: () => void;
  leftIcon?: React.ReactNode;
}

export function FilterChip({ label, active = false, onPress, leftIcon }: FilterChipProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: active }}
      style={[styles.chip, active && styles.active]}
    >
      {leftIcon}
      <AppText
        variant="supporting"
        color={active ? colors.white : colors.primaryText}
        style={styles.text}
      >
        {label}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xxs + 2,
    paddingHorizontal: spacing.sm + 2,
    minHeight: 36,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  active: {
    backgroundColor: colors.primary,
    borderColor: colors.primary,
  },
  text: { fontWeight: '600' },
});
