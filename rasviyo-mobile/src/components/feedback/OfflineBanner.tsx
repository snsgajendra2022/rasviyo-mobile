import { WifiOff } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { useAppStore } from '@/store/useAppStore';
import { colors, spacing } from '@/theme';

export function OfflineBanner() {
  const isOffline = useAppStore((s) => s.isOffline);
  if (!isOffline) return null;

  return (
    <View style={styles.banner}>
      <WifiOff size={15} color={colors.warning} />
      <AppText variant="supporting" color={colors.warning} style={{ flex: 1, fontWeight: '600' }}>
        Offline mode — showing verified cached catalog. Reconnect to place live orders.
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.warningBackground,
    borderBottomWidth: 1,
    borderBottomColor: '#FDE68A',
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs,
  },
});
