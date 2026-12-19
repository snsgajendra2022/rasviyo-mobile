import { Check } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, spacing } from '@/theme';
import type { OrderRecord } from '@/types/domain';

export function OrderTimeline({ steps }: { steps: OrderRecord['timeline'] }) {
  return (
    <View style={styles.wrap}>
      {steps.map((step, index) => {
        const isLast = index === steps.length - 1;
        return (
          <View key={`${step.status}_${index}`} style={styles.row}>
            <View style={styles.rail}>
              <View
                style={[
                  styles.dot,
                  step.completed && styles.dotDone,
                  step.current && styles.dotCurrent,
                ]}
              >
                {step.completed ? <Check size={12} color={colors.white} strokeWidth={3} /> : null}
              </View>
              {!isLast ? (
                <View style={[styles.line, step.completed && styles.lineDone]} />
              ) : null}
            </View>
            <View style={styles.content}>
              <AppText
                variant={step.current ? 'foodItemName' : 'bodyMedium'}
                color={step.completed || step.current ? colors.primaryText : colors.mutedText}
              >
                {step.label}
              </AppText>
              {step.timestamp ? (
                <AppText variant="supporting" color={colors.secondaryText}>
                  {step.timestamp}
                </AppText>
              ) : null}
            </View>
          </View>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { paddingVertical: spacing.xxs },
  row: { flexDirection: 'row', minHeight: 46 },
  rail: { width: 28, alignItems: 'center' },
  dot: {
    width: 22,
    height: 22,
    borderRadius: 11,
    borderWidth: 2,
    borderColor: colors.border,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dotDone: { backgroundColor: colors.success, borderColor: colors.success },
  dotCurrent: { backgroundColor: colors.primary, borderColor: colors.primaryLight, borderWidth: 3 },
  line: { flex: 1, width: 2, backgroundColor: colors.border, marginVertical: 2 },
  lineDone: { backgroundColor: colors.success },
  content: { flex: 1, paddingLeft: spacing.sm, paddingBottom: spacing.sm },
});
