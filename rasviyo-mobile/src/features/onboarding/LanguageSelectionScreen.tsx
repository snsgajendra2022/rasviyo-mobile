import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2 } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing } from '@/theme';
import type { Locale } from '@/types/domain';

type Props = NativeStackScreenProps<RootStackParamList, 'LanguageSelection'>;

const LANGUAGES: { code: Locale; title: string; native: string; sample: string }[] = [
  {
    code: 'en',
    title: 'English',
    native: 'English (India)',
    sample: 'One App. Endless Flavours.',
  },
  {
    code: 'hi',
    title: 'Hindi',
    native: 'हिंदी (भारत)',
    sample: 'एक ऐप। अनगिनत स्वाद।',
  },
];

/**
 * R007 Language Selection
 */
export function LanguageSelectionScreen({ navigation }: Props) {
  const locale = useAuthStore((s) => s.locale);
  const setLocale = useAuthStore((s) => s.setLocale);

  return (
    <AppScreen backgroundColor={colors.appBackground}>
      <AppHeader
        title="Choose Language"
        subtitle="You can switch anytime in App Settings"
        onBack={() => navigation.goBack()}
      />
      <View style={styles.body}>
        <View style={styles.list}>
          {LANGUAGES.map((lang) => {
            const active = locale === lang.code;
            return (
              <Pressable
                key={lang.code}
                onPress={() => setLocale(lang.code)}
                style={[styles.card, active && styles.cardActive]}
              >
                <View style={{ flex: 1, gap: 4 }}>
                  <AppText variant="restaurantName">{lang.native}</AppText>
                  <AppText variant="supporting" color={colors.secondaryText}>
                    {lang.title} · {lang.sample}
                  </AppText>
                </View>
                {active ? <CheckCircle2 size={22} color={colors.primary} /> : null}
              </Pressable>
            );
          })}
        </View>

        <AppButton
          label="Continue to Sign In"
          onPress={() => navigation.navigate('Login', { mode: 'mobile' })}
        />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    padding: spacing.md,
    justifyContent: 'space-between',
    paddingBottom: spacing.xl,
  },
  list: { gap: spacing.sm, marginTop: spacing.sm },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.border,
    padding: spacing.md,
  },
  cardActive: {
    borderColor: colors.primary,
    backgroundColor: colors.warmBackground,
  },
});
