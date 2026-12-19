import { UtensilsCrossed } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface EmptyStateProps {
  title: string;
  description: string;
  icon?: React.ReactNode;
  actionLabel?: string;
  onAction?: () => void;
}

export function EmptyState({
  title,
  description,
  icon,
  actionLabel,
  onAction,
}: EmptyStateProps) {
  return (
    <View style={styles.card}>
      <View style={styles.iconCircle}>
        {icon ?? <UtensilsCrossed size={30} color={colors.primary} />}
      </View>
      <AppText variant="sectionHeading" align="center">
        {title}
      </AppText>
      <AppText variant="body" color={colors.secondaryText} align="center" style={styles.desc}>
        {description}
      </AppText>
      {actionLabel && onAction ? (
        <View style={styles.btnWrap}>
          <AppButton size="md" label={actionLabel} onPress={onAction} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs + 2,
    marginVertical: spacing.sm,
  },
  iconCircle: {
    width: 68,
    height: 68,
    borderRadius: 34,
    backgroundColor: colors.warmBackground,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  desc: { maxWidth: 280 },
  btnWrap: { width: '100%', maxWidth: 240, marginTop: spacing.sm },
});
