import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Globe, Sparkles } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { AppScreen } from '@/components/layout/AppScreen';
import { BRAND } from '@/config/brand';
import { t } from '@/localization';
import type { RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, shadows, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Welcome'>;

/**
 * R003 Welcome Screen (Specification Section 11)
 */
export function WelcomeScreen({ navigation }: Props) {
  const locale = useAuthStore((s) => s.locale);
  const setLocale = useAuthStore((s) => s.setLocale);
  const continueAsGuest = useAuthStore((s) => s.continueAsGuest);

  return (
    <AppScreen scroll backgroundColor={colors.warmBackground} padded>
      <View style={styles.topRow}>
        <View style={styles.brandChip}>
          <ImageWithFallback sourceKey="appIcon" style={styles.brandIcon} />
          <AppText variant="restaurantName" color={colors.primaryText}>
            {BRAND.appName}
          </AppText>
        </View>
        <Pressable
          onPress={() => setLocale(locale === 'en' ? 'hi' : 'en')}
          style={styles.langPill}
        >
          <Globe size={14} color={colors.primary} />
          <AppText variant="statusBadge" color={colors.primary}>
            {locale === 'en' ? 'हिंदी' : 'English'}
          </AppText>
        </Pressable>
      </View>

      <View style={styles.heroCard}>
        <ImageWithFallback sourceKey="welcomeHero" style={styles.heroImage} />
        <View style={styles.heroTag}>
          <Sparkles size={13} color={colors.primary} />
          <AppText variant="statusBadge" color={colors.primaryText}>
            {BRAND.tagline}
          </AppText>
        </View>
      </View>

      <View style={styles.copy}>
        <AppText variant="welcomeHeading" align="center">
          {t(locale, 'welcomeHeadline')}
        </AppText>
        <AppText
          variant="body"
          color={colors.secondaryText}
          align="center"
          style={styles.subtext}
        >
          {t(locale, 'welcomeSubtext')}
        </AppText>
      </View>

      <View style={styles.actions}>
        <AppButton
          label={t(locale, 'getStarted')}
          onPress={() => navigation.navigate('Onboarding', { slide: 0 })}
        />
        <AppButton
          variant="outline"
          label={t(locale, 'login')}
          onPress={() => navigation.navigate('Login', { mode: 'mobile' })}
        />
        <AppButton
          variant="ghost"
          label={t(locale, 'continueAsGuest')}
          onPress={() => {
            continueAsGuest();
            navigation.replace('MainTabs');
          }}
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
    marginTop: spacing.sm,
  },
  brandChip: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  brandIcon: { width: 32, height: 32, borderRadius: 9 },
  langPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: 7,
    borderRadius: radius.pill,
  },
  heroCard: {
    marginTop: spacing.lg,
    borderRadius: radius.xl,
    overflow: 'hidden',
    backgroundColor: colors.surface,
    aspectRatio: 4 / 3,
    position: 'relative',
    ...shadows.md,
  },
  heroImage: { width: '100%', height: '100%' },
  heroTag: {
    position: 'absolute',
    bottom: spacing.sm,
    left: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: 'rgba(255,255,255,0.95)',
    paddingHorizontal: spacing.sm,
    paddingVertical: 6,
    borderRadius: radius.pill,
  },
  copy: {
    marginTop: spacing.xl,
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.xs,
  },
  subtext: { maxWidth: 320 },
  actions: {
    marginTop: spacing.xl,
    gap: spacing.sm,
    paddingBottom: spacing.md,
  },
});
