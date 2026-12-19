import { Minus, Plus } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface QuantityStepperProps {
  quantity: number;
  onDecrement: () => void;
  onIncrement: () => void;
  compact?: boolean;
}

export function QuantityStepper({
  quantity,
  onDecrement,
  onIncrement,
  compact = false,
}: QuantityStepperProps) {
  return (
    <View style={[styles.container, compact && styles.compact]}>
      <Pressable
        onPress={onDecrement}
        accessibilityRole="button"
        accessibilityLabel="Decrease quantity"
        style={[styles.btn, compact && styles.btnCompact]}
      >
        <Minus size={15} color={colors.primary} strokeWidth={2.5} />
      </Pressable>
      <AppText variant="secondaryButton" color={colors.primary} style={styles.qty}>
        {quantity}
      </AppText>
      <Pressable
        onPress={onIncrement}
        accessibilityRole="button"
        accessibilityLabel="Increase quantity"
        style={[styles.btn, compact && styles.btnCompact]}
      >
        <Plus size={15} color={colors.primary} strokeWidth={2.5} />
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.primaryLight,
    borderRadius: radius.sm + 2,
    borderWidth: 1,
    borderColor: colors.primary,
    minHeight: 38,
  },
  compact: { minHeight: 34 },
  btn: {
    width: 34,
    height: 36,
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnCompact: { width: 30, height: 32 },
  qty: { minWidth: 24, textAlign: 'center', paddingHorizontal: spacing.xxs },
});
