import { ChevronDown, MapPin } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { colors, radius, spacing } from '@/theme';

export interface LocationSelectorProps {
  label: string;
  addressLine: string;
  serviceable?: boolean;
  onPress: () => void;
}

export function LocationSelector({
  label,
  addressLine,
  serviceable = true,
  onPress,
}: LocationSelectorProps) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={styles.wrap}>
      <View style={[styles.pinWrap, !serviceable && styles.pinError]}>
        <MapPin size={18} color={serviceable ? colors.primary : colors.error} />
      </View>
      <View style={styles.textWrap}>
        <View style={styles.topRow}>
          <AppText variant="foodItemName" numberOfLines={1}>
            {label}
          </AppText>
          <ChevronDown size={16} color={colors.primary} />
        </View>
        <AppText
          variant="supporting"
          color={serviceable ? colors.secondaryText : colors.error}
          numberOfLines={1}
        >
          {serviceable ? addressLine : `Not serviceable · ${addressLine}`}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flexDirection: 'row',
    alignItems: 'center',
    flex: 1,
    gap: spacing.xs + 2,
  },
  pinWrap: {
    width: 38,
    height: 38,
    borderRadius: radius.md,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  pinError: { backgroundColor: colors.errorBackground },
  textWrap: { flex: 1 },
  topRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.xxs },
});
