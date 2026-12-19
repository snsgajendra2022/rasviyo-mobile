import React from 'react';
import { Pressable, StyleSheet, type StyleProp, type ViewStyle } from 'react-native';
import { colors, dimensions, radius } from '@/theme';

export interface AppIconButtonProps {
  icon: React.ReactNode;
  onPress: () => void;
  accessibilityLabel: string;
  variant?: 'surface' | 'subtle' | 'primary';
  size?: number;
  style?: StyleProp<ViewStyle>;
}

export function AppIconButton({
  icon,
  onPress,
  accessibilityLabel,
  variant = 'surface',
  size = dimensions.touchTargetMin,
  style,
}: AppIconButtonProps) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => [
        styles.base,
        styles[variant],
        { width: size, height: size, borderRadius: size / 2 },
        pressed && styles.pressed,
        style,
      ]}
    >
      {icon}
    </Pressable>
  );
}

const styles = StyleSheet.create({
  base: {
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.pill,
  },
  surface: {
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  subtle: {
    backgroundColor: colors.surfaceSecondary,
  },
  primary: {
    backgroundColor: colors.primary,
  },
  pressed: { opacity: 0.82 },
});
