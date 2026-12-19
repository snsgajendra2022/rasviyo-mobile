import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { PrimaryButton } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { t } from '../src/i18n';
import { brand, colors, radius, typography } from '../src/theme';

/**
 * C01–C03: Branded Splash, First-use intro & Language choice (guest browse allowed)
 */
export default function Welcome() {
  const router = useRouter();
  const { locale, setLocale } = useApp();

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.container}>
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
          <Text style={s.brand}>{brand.name}</Text>
          <Text style={s.tagline}>{brand.tagline}</Text>
          <Text style={s.welcomeTitle}>{brand.welcomeTitle}</Text>
          <Text style={s.welcomeBody}>{brand.welcomeBody}</Text>

          <View style={s.bullets}>
            <Feature icon="shield-checkmark-outline" text="Transparent pricing — every fee & tax shown before payment" />
            <Feature icon="fast-food-outline" text="Verified local kitchens with FSSAI details & real menus" />
            <Feature icon="calendar-outline" text="Order food or reserve a dining table in one app" />
          </View>
        </View>

        <View style={s.actions}>
          <PrimaryButton label="Get started" onPress={() => router.push('/login')} />
          <Pressable style={s.secondaryLink} onPress={() => router.replace('/home')}>
            <Text style={s.secondaryText}>Continue as guest</Text>
          </Pressable>
        </View>
      </View>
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
  container: { flex: 1, padding: 20, justifyContent: 'space-between' },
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
