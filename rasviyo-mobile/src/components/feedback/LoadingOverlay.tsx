import React from 'react';
import { ActivityIndicator, Modal, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, shadows, spacing } from '@/theme';

export function LoadingOverlay() {
  const text = useAppStore((s) => s.loadingOverlayText);
  if (!text) return null;

  return (
    <Modal visible transparent animationType="fade">
      <View style={styles.backdrop}>
        <View style={styles.box}>
          <ActivityIndicator size="large" color={colors.primary} />
          <AppText variant="bodyMedium" color={colors.primaryText} align="center">
            {text}
          </AppText>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  box: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    minWidth: 210,
    alignItems: 'center',
    gap: spacing.md,
    ...shadows.md,
  },
});
