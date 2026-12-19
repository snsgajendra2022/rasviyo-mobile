import React from 'react';
import { StyleSheet, View, type ViewStyle } from 'react-native';
import { colors, spacing } from '@/theme';

export interface DividerProps {
  verticalMargin?: number;
  style?: ViewStyle;
}

export function Divider({ verticalMargin = spacing.sm, style }: DividerProps) {
  return <View style={[styles.line, { marginVertical: verticalMargin }, style]} />;
}

const styles = StyleSheet.create({
  line: {
    height: 1,
    backgroundColor: colors.divider,
    width: '100%',
  },
});
