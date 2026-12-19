import { Search, SlidersHorizontal, X } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, dimensions, radius, shadows, spacing, typography } from '@/theme';

export interface SearchBarProps {
  value?: string;
  onChangeText?: (text: string) => void;
  placeholder?: string;
  onPress?: () => void;
  onFilterPress?: () => void;
  onSubmitEditing?: () => void;
  autoFocus?: boolean;
  readOnly?: boolean;
}

export function SearchBar({
  value = '',
  onChangeText,
  placeholder = 'Search restaurants, dishes or cuisines',
  onPress,
  onFilterPress,
  onSubmitEditing,
  autoFocus = false,
  readOnly = false,
}: SearchBarProps) {
  if (readOnly && onPress) {
    return (
      <Pressable onPress={onPress} accessibilityRole="search" style={styles.container}>
        <Search size={20} color={colors.secondaryText} />
        <AppText variant="inputText" color={colors.mutedText} style={styles.placeholder} numberOfLines={1}>
          {placeholder}
        </AppText>
        {onFilterPress ? (
          <Pressable onPress={onFilterPress} style={styles.filterBtn} accessibilityLabel="Filter">
            <SlidersHorizontal size={18} color={colors.primary} />
          </Pressable>
        ) : null}
      </Pressable>
    );
  }

  return (
    <View style={styles.container}>
      <Search size={20} color={colors.secondaryText} />
      <TextInput
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.mutedText}
        autoFocus={autoFocus}
        returnKeyType="search"
        onSubmitEditing={onSubmitEditing}
        style={styles.input}
      />
      {value.length > 0 && onChangeText ? (
        <Pressable
          onPress={() => onChangeText('')}
          accessibilityLabel="Clear search"
          style={styles.clearBtn}
        >
          <X size={16} color={colors.secondaryText} />
        </Pressable>
      ) : null}
      {onFilterPress ? (
        <Pressable onPress={onFilterPress} style={styles.filterBtn} accessibilityLabel="Open filters">
          <SlidersHorizontal size={18} color={colors.primary} />
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: dimensions.inputMinHeight,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
    gap: spacing.sm,
    ...shadows.xs,
  },
  placeholder: { flex: 1 },
  input: {
    flex: 1,
    ...typography.inputText,
    color: colors.primaryText,
    paddingVertical: spacing.xs,
  },
  clearBtn: {
    width: 28,
    height: 28,
    borderRadius: 14,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filterBtn: {
    width: 34,
    height: 34,
    borderRadius: radius.sm,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
