import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, shadows, spacing } from '@/theme';

export interface SegmentedTabItem<T extends string> {
  key: T;
  label: string;
  badge?: number;
}

export interface SegmentedTabsProps<T extends string> {
  items: SegmentedTabItem<T>[];
  value: T;
  onChange: (next: T) => void;
}

export function SegmentedTabs<T extends string>({ items, value, onChange }: SegmentedTabsProps<T>) {
  const compact = items.length >= 4;
  return (
    <View style={styles.container}>
      {items.map((item) => {
        const active = item.key === value;
        return (
          <Pressable
            key={item.key}
            accessibilityRole="tab"
            accessibilityState={{ selected: active }}
            onPress={() => onChange(item.key)}
            style={[styles.tab, compact && styles.tabCompact, active && styles.tabActive]}
          >
            <AppText
              variant={compact ? 'statusBadge' : 'secondaryButton'}
              color={active ? colors.white : colors.secondaryText}
              numberOfLines={1}
            >
              {item.label}
              {typeof item.badge === 'number' && item.badge > 0 ? ` (${item.badge})` : ''}
            </AppText>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.xxs,
    borderWidth: 1,
    borderColor: colors.border,
  },
  tab: {
    flex: 1,
    minHeight: 40,
    borderRadius: radius.sm + 2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.xs,
  },
  tabCompact: {
    paddingHorizontal: 2,
  },
  tabActive: {
    backgroundColor: colors.primary,
    ...shadows.xs,
  },
});
