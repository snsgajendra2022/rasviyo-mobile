import { Plus } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { QuantityStepper } from '@/components/buttons/QuantityStepper';
import { AppText } from '@/components/common/AppText';
import { colors, radius, shadows, spacing } from '@/theme';

export interface AddToCartButtonProps {
  quantity: number;
  inStock?: boolean;
  onAdd: () => void;
  onIncrement: () => void;
  onDecrement: () => void;
  customizable?: boolean;
}

export function AddToCartButton({
  quantity,
  inStock = true,
  onAdd,
  onIncrement,
  onDecrement,
  customizable = false,
}: AddToCartButtonProps) {
  if (!inStock) {
    return (
      <Pressable disabled style={[styles.btn, styles.disabled]}>
        <AppText variant="statusBadge" color={colors.mutedText}>
          Out of stock
        </AppText>
      </Pressable>
    );
  }

  if (quantity > 0) {
    return <QuantityStepper quantity={quantity} onIncrement={onIncrement} onDecrement={onDecrement} compact />;
  }

  return (
    <Pressable
      onPress={onAdd}
      accessibilityRole="button"
      style={({ pressed }) => [styles.btn, pressed && styles.pressed]}
    >
      <Plus size={14} color={colors.primary} strokeWidth={2.5} />
      <AppText variant="secondaryButton" color={colors.primary}>
        ADD
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xxs,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.primary,
    borderRadius: radius.sm + 2,
    minHeight: 36,
    minWidth: 86,
    paddingHorizontal: spacing.sm,
    ...shadows.xs,
  },
  disabled: {
    borderColor: colors.border,
    backgroundColor: colors.surfaceSecondary,
  },
  pressed: { backgroundColor: colors.primaryLight },
});
