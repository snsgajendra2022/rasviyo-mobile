import React from 'react';
import { Modal, Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, shadows, spacing } from '@/theme';

export function ConfirmDialog() {
  const config = useAppStore((s) => s.confirmDialog);
  const closeConfirm = useAppStore((s) => s.closeConfirm);

  if (!config) return null;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={closeConfirm}>
      <Pressable style={styles.backdrop} onPress={closeConfirm}>
        <Pressable style={styles.card} onPress={(e) => e.stopPropagation()}>
          <AppText variant="sectionHeading">{config.title}</AppText>
          <AppText variant="body" color={colors.secondaryText} style={styles.message}>
            {config.message}
          </AppText>
          <View style={styles.actions}>
            <View style={{ flex: 1 }}>
              <AppButton
                size="md"
                variant="outline"
                label={config.cancelLabel ?? 'Cancel'}
                onPress={closeConfirm}
              />
            </View>
            <View style={{ flex: 1 }}>
              <AppButton
                size="md"
                variant={config.destructive ? 'danger' : 'primary'}
                label={config.confirmLabel ?? 'Confirm'}
                onPress={() => {
                  const fn = config.onConfirm;
                  closeConfirm();
                  fn();
                }}
              />
            </View>
          </View>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: colors.overlay,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.lg,
  },
  card: {
    width: '100%',
    maxWidth: 380,
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    padding: spacing.lg,
    gap: spacing.sm,
    ...shadows.md,
  },
  message: { marginBottom: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.sm, marginTop: spacing.xs },
});
