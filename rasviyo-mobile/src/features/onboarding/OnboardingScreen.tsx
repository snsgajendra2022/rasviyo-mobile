import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, shadows, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Onboarding'>;

const SLIDES = [
  {
    id: 'R004',
    eyebrow: 'Discover Restaurants',
    title: 'Handpicked kitchens & multi-platform offers',
    body: 'Browse verified local restaurants and compare complete prices across Rasviyo Direct and connected platforms.',
    imageKey: 'royalDarbar',
  },
  {
    id: 'R005',
    eyebrow: 'Explore Flavours',
    title: 'From Royal Thalis to Wood-Fired Pizzas',
    body: 'Customize variants, spice levels, and add-ons with transparent ingredient and allergen information.',
    imageKey: 'thali',
  },
  {
    id: 'R006',
    eyebrow: 'Fast Delivery',
    title: 'Live kitchen updates right to your doorstep',
    body: 'Follow every stage from kitchen acceptance to rider handoff with OTP delivery verification.',
    imageKey: 'biryani',
  },
];

/**
 * R004, R005, R006 Onboarding Flow
 */
export function OnboardingScreen({ navigation, route }: Props) {
  const [index, setIndex] = useState(route.params?.slide ?? 0);
  const completeOnboarding = useAuthStore((s) => s.completeOnboarding);
  const slide = SLIDES[index] ?? SLIDES[0];

  const handleNext = () => {
    if (index < SLIDES.length - 1) {
      setIndex(index + 1);
    } else {
      completeOnboarding();
      navigation.navigate('LanguageSelection');
    }
  };

  return (
    <AppScreen backgroundColor={colors.surface} padded>
      <View style={styles.topRow}>
        <AppText variant="statusBadge" color={colors.primary}>
          {slide.eyebrow.toUpperCase()}
        </AppText>
        <Pressable
          onPress={() => {
            completeOnboarding();
            navigation.navigate('Login', { mode: 'mobile' });
          }}
        >
          <AppText variant="secondaryButton" color={colors.secondaryText}>
            Skip
          </AppText>
        </Pressable>
      </View>

      <View style={styles.center}>
        <View style={styles.mediaCard}>
          <ImageWithFallback sourceKey={slide.imageKey} style={styles.img} />
        </View>

        <View style={styles.dots}>
          {SLIDES.map((s, idx) => (
            <Pressable
              key={s.id}
              onPress={() => setIndex(idx)}
              style={[styles.dot, idx === index && styles.dotActive]}
            />
          ))}
        </View>

        <AppText variant="largeHeading" align="center" style={styles.title}>
          {slide.title}
        </AppText>
        <AppText variant="body" color={colors.secondaryText} align="center" style={styles.body}>
          {slide.body}
        </AppText>
      </View>

      <View style={styles.footer}>
        <AppButton
          label={index === SLIDES.length - 1 ? 'Choose Language & Continue' : 'Next'}
          onPress={handleNext}
        />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    paddingVertical: spacing.md,
  },
  center: { flex: 1, justifyContent: 'center', alignItems: 'center' },
  mediaCard: {
    width: '100%',
    aspectRatio: 4 / 3,
    borderRadius: radius.xl,
    overflow: 'hidden',
    ...shadows.md,
  },
  img: { width: '100%', height: '100%' },
  dots: { flexDirection: 'row', gap: 8, marginTop: spacing.xl },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.border },
  dotActive: { width: 26, backgroundColor: colors.primary },
  title: { marginTop: spacing.lg },
  body: { marginTop: spacing.xs, maxWidth: 320 },
  footer: { paddingBottom: spacing.xl, paddingTop: spacing.md },
});
