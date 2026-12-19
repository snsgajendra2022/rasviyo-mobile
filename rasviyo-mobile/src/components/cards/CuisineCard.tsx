import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { colors, dimensions, radius, spacing } from '@/theme';
import type { CuisineCategory } from '@/types/domain';

export function CuisineCard({
  category,
  active = false,
  onPress,
}: {
  category: CuisineCategory;
  active?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable onPress={onPress} style={styles.wrap}>
      <View style={[styles.ring, active && styles.ringActive]}>
        <ImageWithFallback sourceKey={category.imageKey} style={styles.img} />
      </View>
      <AppText
        variant="supporting"
        color={active ? colors.primary : colors.primaryText}
        align="center"
        numberOfLines={1}
        style={{ fontWeight: active ? '700' : '500' }}
      >
        {category.name}
      </AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 78, alignItems: 'center', gap: 6 },
  ring: {
    width: dimensions.categoryImageSize + 4,
    height: dimensions.categoryImageSize + 4,
    borderRadius: radius.pill,
    padding: 2,
    borderWidth: 1.5,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  ringActive: { borderColor: colors.primary },
  img: {
    width: '100%',
    height: '100%',
    borderRadius: radius.pill,
  },
});
