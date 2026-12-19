import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SEED_CUISINES } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { colors, radius, shadows, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Categories'>;

/**
 * R057 All Food Categories
 */
export function CategoriesScreen({ navigation }: Props) {
  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="All Food Categories"
        subtitle="Explore flavours across India & local kitchens"
        onBack={() => navigation.goBack()}
      />
      <View style={styles.grid}>
        {SEED_CUISINES.map((cat) => (
          <Pressable
            key={cat.id}
            style={styles.card}
            onPress={() => navigation.navigate('CuisineDetail', { cuisine: cat.name })}
          >
            <ImageWithFallback sourceKey={cat.imageKey} style={styles.img} />
            <View style={styles.body}>
              <AppText variant="foodItemName">{cat.name}</AppText>
              <AppText variant="supporting" color={colors.secondaryText}>
                {cat.nameHi} · {cat.itemCount} dishes
              </AppText>
            </View>
          </Pressable>
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    padding: spacing.md,
    gap: spacing.sm,
  },
  card: {
    width: '48%',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
    ...shadows.xs,
  },
  img: { width: '100%', height: 112 },
  body: { padding: spacing.sm, gap: 2 },
});
