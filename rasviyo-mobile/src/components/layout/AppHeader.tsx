import { ArrowLeft } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, dimensions, spacing } from '@/theme';

export interface AppHeaderProps {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  rightSlot?: React.ReactNode;
  transparent?: boolean;
  bordered?: boolean;
}

export function AppHeader({
  title,
  subtitle,
  onBack,
  rightSlot,
  transparent = false,
  bordered = true,
}: AppHeaderProps) {
  return (
    <View
      style={[
        styles.container,
        !transparent && styles.surface,
        bordered && !transparent && styles.bordered,
      ]}
    >
      <View style={styles.left}>
        {onBack && (
          <Pressable
            onPress={onBack}
            accessibilityRole="button"
            accessibilityLabel="Go back"
            style={({ pressed }) => [styles.backBtn, pressed && styles.pressed]}
          >
            <ArrowLeft size={dimensions.headerIconSize} color={colors.primaryText} />
          </Pressable>
        )}
        <View style={styles.titleWrap}>
          <AppText variant="screenTitle" numberOfLines={1} style={styles.title}>
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="supporting" color={colors.secondaryText} numberOfLines={1}>
              {subtitle}
            </AppText>
          ) : null}
        </View>
      </View>
      {rightSlot ? <View style={styles.right}>{rightSlot}</View> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: dimensions.screenPaddingHorizontal,
    paddingVertical: spacing.sm,
    minHeight: 58,
  },
  surface: { backgroundColor: colors.surface },
  bordered: { borderBottomWidth: 1, borderBottomColor: colors.divider },
  left: { flexDirection: 'row', alignItems: 'center', flex: 1, gap: spacing.xs },
  backBtn: {
    width: dimensions.touchTargetMin,
    height: dimensions.touchTargetMin,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    marginLeft: -8,
  },
  pressed: { backgroundColor: colors.surfaceSecondary },
  titleWrap: { flex: 1 },
  title: { fontSize: 20, lineHeight: 26 },
  right: { marginLeft: spacing.sm, flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
