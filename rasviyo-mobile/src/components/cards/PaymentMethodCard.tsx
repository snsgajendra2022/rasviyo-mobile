import { CheckCircle2 } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface PaymentMethodCardProps {
  icon: React.ReactNode;
  title: string;
  subtitle: string;
  badge?: string;
  selected: boolean;
  onSelect: () => void;
}

export function PaymentMethodCard({
  icon,
  title,
  subtitle,
  badge,
  selected,
  onSelect,
}: PaymentMethodCardProps) {
  return (
    <Pressable onPress={onSelect} style={[styles.card, selected && styles.selected]}>
      <View style={[styles.iconBox, selected && styles.iconSelected]}>{icon}</View>
      <View style={styles.body}>
        <View style={styles.row}>
          <AppText variant="foodItemName">{title}</AppText>
          {badge ? (
            <View style={styles.badge}>
              <AppText variant="statusBadge" color={colors.success}>
                {badge}
              </AppText>
            </View>
          ) : null}
        </View>
        <AppText variant="supporting" color={colors.secondaryText}>
          {subtitle}
        </AppText>
      </View>
      <View style={[styles.radio, selected && styles.radioActive]}>
        {selected ? <CheckCircle2 size={20} color={colors.primary} /> : null}
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  selected: {
    borderColor: colors.primary,
    backgroundColor: colors.warmBackground,
  },
  iconBox: {
    width: 42,
    height: 42,
    borderRadius: radius.md,
    backgroundColor: colors.surfaceSecondary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  iconSelected: { backgroundColor: colors.primaryLight },
  body: { flex: 1, gap: 2 },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  badge: {
    backgroundColor: colors.successBackground,
    paddingHorizontal: 7,
    paddingVertical: 2,
    borderRadius: radius.sm,
  },
  radio: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 1.5,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  radioActive: { borderWidth: 0 },
});
