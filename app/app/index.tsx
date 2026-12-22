import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { t } from '../src/i18n';
import { brand, colors, radius, typography } from '../src/theme';
import { routeForUserRoles } from '../src/utils/navigation';

/**
 * C01–C03: Branded Splash, First-use intro & Language choice (guest browse allowed)
 */
export default function Welcome() {
  const router = useRouter();
  const { locale, setLocale, user } = useApp();

  useEffect(() => {
    if (user?.id) {
      router.replace(routeForUserRoles(user.roles));
    }
  }, [user, router]);

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView
        style={s.scroll}
        contentContainerStyle={s.container}
        showsVerticalScrollIndicator={false}
        bounces
      >
        <View style={s.langRow}>
          <Pressable
            onPress={() => setLocale('en')}
            style={[s.langBtn, locale === 'en' && s.langActive]}
          >
            <Text style={[s.langText, locale === 'en' && s.langTextActive]}>English</Text>
          </Pressable>
          <Pressable
            onPress={() => setLocale('hi')}
            style={[s.langBtn, locale === 'hi' && s.langActive]}
          >
            <Text style={[s.langText, locale === 'hi' && s.langTextActive]}>हिंदी</Text>
          </Pressable>
        </View>

        <View style={s.hero}>
          <View style={s.logoMark}>
            <Ionicons name="restaurant" size={40} color={colors.accent} />
          </View>
          <Text style={s.brand}>{t(locale, 'brandName')}</Text>
          <Text style={s.tagline}>{t(locale, 'tagline')}</Text>
          <Text style={s.welcomeTitle}>{t(locale, 'welcomeTitle')}</Text>
          <Text style={s.welcomeBody}>{t(locale, 'welcomeBody')}</Text>

          <View style={s.bullets}>
            <Feature icon="shield-checkmark-outline" text={t(locale, 'bulletPricing')} />
            <Feature icon="fast-food-outline" text={t(locale, 'bulletKitchens')} />
            <Feature icon="calendar-outline" text={t(locale, 'bulletOneApp')} />
          </View>
        </View>

        <View style={s.actions}>
          <PrimaryButton label={t(locale, 'getStarted')} onPress={() => router.push('/login')} />
          <Pressable style={s.secondaryLink} onPress={() => router.replace('/home')}>
            <Text style={s.secondaryText}>{t(locale, 'continueAsGuest')}</Text>
          </Pressable>
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}

function Feature({ icon, text }: { icon: keyof typeof Ionicons.glyphMap; text: string }) {
  return (
    <View style={s.bullet}>
      <Ionicons name={icon} size={20} color={colors.primary} />
      <Text style={s.bulletText}>{text}</Text>
    </View>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  scroll: { flex: 1 },
  container: { flexGrow: 1, padding: 20, paddingBottom: 32, justifyContent: 'space-between', gap: 24 },
  langRow: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8 },
  langBtn: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.surface,
  },
  langActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  langText: { color: colors.inkSecondary, fontWeight: '700', fontSize: 13 },
  langTextActive: { color: '#FFFFFF' },
  hero: { alignItems: 'center', marginTop: 16 },
  logoMark: {
    width: 84,
    height: 84,
    borderRadius: 28,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  brand: { fontSize: 36, fontWeight: '800', color: colors.ink, marginTop: 18, letterSpacing: -0.8 },
  tagline: { fontSize: 16, color: colors.primary, marginTop: 6, textAlign: 'center', fontWeight: '700' },
  welcomeTitle: { ...typography.display, color: colors.ink, textAlign: 'center', marginTop: 30 },
  welcomeBody: { ...typography.body, color: colors.inkSecondary, textAlign: 'center', marginTop: 8, maxWidth: 320 },
  bullets: { width: '100%', marginTop: 32, gap: 14 },
  bullet: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: colors.surface,
    padding: 14,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.line,
  },
  bulletText: { flex: 1, color: colors.ink, fontSize: 14, lineHeight: 20, fontWeight: '600' },
  actions: { gap: 12, paddingBottom: 8 },
  secondaryLink: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  secondaryText: { color: colors.primary, fontWeight: '800', fontSize: 15 },
});
