import { AlertCircle } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface ErrorStateProps {
  title?: string;
  description: string;
  retryLabel?: string;
  onRetry?: () => void;
}

export function ErrorState({
  title = 'Something went wrong',
  description,
  retryLabel = 'Try Again',
  onRetry,
}: ErrorStateProps) {
  return (
    <View style={styles.card}>
      <View style={styles.iconCircle}>
        <AlertCircle size={28} color={colors.error} />
      </View>
      <AppText variant="sectionHeading" align="center">
        {title}
      </AppText>
      <AppText variant="body" color={colors.secondaryText} align="center" style={styles.desc}>
        {description}
      </AppText>
      {onRetry ? (
        <View style={styles.btnWrap}>
          <AppButton size="md" label={retryLabel} onPress={onRetry} />
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.errorBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FECACA',
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs + 2,
    marginVertical: spacing.sm,
  },
  iconCircle: {
    width: 60,
    height: 60,
    borderRadius: 30,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  desc: { maxWidth: 280 },
  btnWrap: { width: '100%', maxWidth: 220, marginTop: spacing.sm },
});
