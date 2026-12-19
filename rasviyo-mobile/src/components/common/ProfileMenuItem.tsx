import { ChevronRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface ProfileMenuItemProps {
  icon: React.ReactNode;
  title: string;
  subtitle?: string;
  badge?: string;
  destructive?: boolean;
  onPress: () => void;
}

export function ProfileMenuItem({
  icon,
  title,
  subtitle,
  badge,
  destructive = false,
  onPress,
}: ProfileMenuItemProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
    >
      <View style={[styles.iconBox, destructive && styles.iconDanger]}>{icon}</View>
      <View style={styles.body}>
        <AppText variant="foodItemName" color={destructive ? colors.error : colors.primaryText}>
          {title}
        </AppText>
        {subtitle ? (
          <AppText variant="supporting" color={colors.secondaryText} numberOfLines={1}>
            {subtitle}
          </AppText>
        ) : null}
      </View>
      {badge ? (
        <View style={styles.badge}>
          <AppText variant="statusBadge" color={colors.primary}>
            {badge}
          </AppText>
        </View>
      ) : null}
      <ChevronRight size={18} color={colors.mutedText} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.sm + 2,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    minHeight: 58,
  },
  pressed: { backgroundColor: colors.surfaceSecondary },
  iconBox: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.warmBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconDanger: { backgroundColor: colors.errorBackground },
  body: { flex: 1 },
  badge: {
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderRadius: radius.pill,
  },
});
