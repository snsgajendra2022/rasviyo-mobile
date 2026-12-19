import React, { useState } from 'react';
import {
  StyleSheet,
  TextInput,
  View,
  type TextInputProps,
  type ViewStyle,
} from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, dimensions, radius, spacing, typography } from '@/theme';

export interface AppInputProps extends TextInputProps {
  label?: string;
  error?: string;
  helperText?: string;
  leftSlot?: React.ReactNode;
  rightSlot?: React.ReactNode;
  containerStyle?: ViewStyle;
}

export function AppInput({
  label,
  error,
  helperText,
  leftSlot,
  rightSlot,
  containerStyle,
  style,
  onFocus,
  onBlur,
  ...rest
}: AppInputProps) {
  const [focused, setFocused] = useState(false);

  return (
    <View style={[styles.wrap, containerStyle]}>
      {label ? (
        <AppText variant="inputLabel" color={colors.primaryText} style={styles.label}>
          {label}
        </AppText>
      ) : null}
      <View
        style={[
          styles.field,
          focused && styles.fieldFocused,
          Boolean(error) && styles.fieldError,
        ]}
      >
        {leftSlot ? <View style={styles.slot}>{leftSlot}</View> : null}
        <TextInput
          placeholderTextColor={colors.mutedText}
          style={[styles.input, style]}
          onFocus={(e) => {
            setFocused(true);
            onFocus?.(e);
          }}
          onBlur={(e) => {
            setFocused(false);
            onBlur?.(e);
          }}
          {...rest}
        />
        {rightSlot ? <View style={styles.slot}>{rightSlot}</View> : null}
      </View>
      {error ? (
        <AppText variant="supporting" color={colors.error} style={styles.meta}>
          {error}
        </AppText>
      ) : helperText ? (
        <AppText variant="supporting" color={colors.secondaryText} style={styles.meta}>
          {helperText}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: '100%' },
  label: { marginBottom: spacing.xs - 2 },
  field: {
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
  fieldFocused: {
    borderColor: colors.primary,
    backgroundColor: colors.white,
  },
  fieldError: {
    borderColor: colors.error,
    backgroundColor: colors.errorBackground,
  },
  slot: { alignItems: 'center', justifyContent: 'center' },
  input: {
    flex: 1,
    ...typography.inputText,
    color: colors.primaryText,
    paddingVertical: spacing.xs,
  },
  meta: { marginTop: spacing.xxs },
});
