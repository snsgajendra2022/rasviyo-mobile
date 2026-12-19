import React from 'react';
import { StyleSheet, View } from 'react-native';
import { colors, radius, spacing } from '@/theme';

export function SkeletonCard({ height = 190 }: { height?: number }) {
  return (
    <View style={[styles.card, { minHeight: height }]}>
      <View style={styles.banner} />
      <View style={styles.body}>
        <View style={[styles.line, { width: '68%' }]} />
        <View style={[styles.line, { width: '48%', height: 12 }]} />
        <View style={[styles.line, { width: '82%', height: 12 }]} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    marginBottom: spacing.md,
  },
  banner: { height: 112, backgroundColor: colors.surfaceSecondary },
  body: { padding: spacing.md, gap: spacing.xs },
  line: { height: 16, borderRadius: radius.sm, backgroundColor: colors.surfaceSecondary },
});
