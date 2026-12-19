import { AlertTriangle, CheckCircle2, Info, X, XCircle } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from '@/components/common/AppText';
import { useAppStore, type ToastTone } from '@/store/useAppStore';
import { colors, radius, shadows, spacing } from '@/theme';

const TONE_STYLE: Record<ToastTone, { bg: string; border: string; fg: string; Icon: typeof Info }> = {
  success: { bg: colors.successBackground, border: '#86EFAC', fg: colors.success, Icon: CheckCircle2 },
  error: { bg: colors.errorBackground, border: '#FCA5A5', fg: colors.error, Icon: XCircle },
  warning: { bg: colors.warningBackground, border: '#FCD34D', fg: colors.warning, Icon: AlertTriangle },
  info: { bg: colors.informationBackground, border: '#93C5FD', fg: colors.information, Icon: Info },
};

export function Toast() {
  const toast = useAppStore((s) => s.toast);
  const dismissToast = useAppStore((s) => s.dismissToast);
  const insets = useSafeAreaInsets();

  if (!toast) return null;
  const meta = TONE_STYLE[toast.tone];
  const Icon = meta.Icon;

  return (
    <View
      pointerEvents="box-none"
      style={[styles.overlay, { top: Math.max(insets.top + 8, 16) }]}
    >
      <View
        accessibilityRole="alert"
        style={[styles.card, { backgroundColor: meta.bg, borderColor: meta.border }]}
      >
        <Icon size={20} color={meta.fg} />
        <AppText variant="bodyMedium" color={colors.primaryText} style={styles.msg}>
          {toast.message}
        </AppText>
        <Pressable onPress={dismissToast} accessibilityLabel="Dismiss notification" style={styles.close}>
          <X size={16} color={colors.secondaryText} />
        </Pressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    position: 'absolute',
    left: spacing.md,
    right: spacing.md,
    zIndex: 9999,
  },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    ...shadows.md,
  },
  msg: { flex: 1 },
  close: { padding: 4 },
});
