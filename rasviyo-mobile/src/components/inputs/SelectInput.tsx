import { ChevronDown } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, dimensions, radius, spacing } from '@/theme';

export interface SelectInputProps {
  label?: string;
  value?: string;
  placeholder?: string;
  onPress: () => void;
  leftIcon?: React.ReactNode;
  error?: string;
}

export function SelectInput({
  label,
  value,
  placeholder = 'Select an option',
  onPress,
  leftIcon,
  error,
}: SelectInputProps) {
  return (
    <View style={styles.wrap}>
      {label ? (
        <AppText variant="inputLabel" color={colors.primaryText} style={styles.label}>
          {label}
        </AppText>
      ) : null}
      <Pressable
        onPress={onPress}
        accessibilityRole="button"
        style={[styles.box, Boolean(error) && styles.boxError]}
      >
        {leftIcon}
        <AppText
          variant="inputText"
          color={value ? colors.primaryText : colors.mutedText}
          style={styles.value}
          numberOfLines={1}
        >
          {value || placeholder}
        </AppText>
        <ChevronDown size={18} color={colors.secondaryText} />
      </Pressable>
      {error ? (
        <AppText variant="supporting" color={colors.error} style={styles.error}>
          {error}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%' },
  label: { marginBottom: spacing.xs - 2 },
  box: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: dimensions.inputMinHeight,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm + 2,
    gap: spacing.xs,
  },
  boxError: { borderColor: colors.error },
  value: { flex: 1 },
  error: { marginTop: spacing.xxs },
});
