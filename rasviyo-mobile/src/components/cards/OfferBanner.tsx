import { ArrowRight } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { colors, radius, shadows, spacing } from '@/theme';

export interface OfferBannerProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  ctaLabel: string;
  imageKey: string;
  onPress: () => void;
  tone?: 'warm' | 'dark';
}

export function OfferBanner({
  eyebrow,
  title,
  subtitle,
  ctaLabel,
  imageKey,
  onPress,
  tone = 'warm',
}: OfferBannerProps) {
  const isDark = tone === 'dark';

  return (
    <Pressable
      onPress={onPress}
      style={[styles.card, isDark ? styles.cardDark : styles.cardWarm]}
    >
      <View style={styles.left}>
        <View style={[styles.tag, isDark && styles.tagDark]}>
          <AppText variant="statusBadge" color={isDark ? colors.white : colors.primary}>
            {eyebrow}
          </AppText>
        </View>
        <AppText variant="sectionHeading" color={isDark ? colors.white : colors.primaryText} numberOfLines={2}>
          {title}
        </AppText>
        <AppText
          variant="supporting"
          color={isDark ? 'rgba(255,255,255,0.82)' : colors.secondaryText}
          numberOfLines={2}
        >
          {subtitle}
        </AppText>
        <View style={styles.cta}>
          <AppText variant="secondaryButton" color={isDark ? '#FFD8BE' : colors.primary}>
            {ctaLabel}
          </AppText>
          <ArrowRight size={15} color={isDark ? '#FFD8BE' : colors.primary} />
        </View>
      </View>
      <ImageWithFallback sourceKey={imageKey} style={styles.img} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    width: 318,
    borderRadius: radius.lg,
    padding: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderWidth: 1,
    ...shadows.xs,
  },
  cardWarm: {
    backgroundColor: colors.warmBackground,
    borderColor: '#FFE0CC',
  },
  cardDark: {
    backgroundColor: colors.primaryText,
    borderColor: colors.primaryText,
  },
  left: { flex: 1, gap: 6 },
  tag: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primaryLight,
    paddingHorizontal: spacing.xs,
    paddingVertical: 3,
    borderRadius: radius.sm,
  },
  tagDark: { backgroundColor: colors.primary },
  cta: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 },
  img: { width: 92, height: 92, borderRadius: radius.md },
});
