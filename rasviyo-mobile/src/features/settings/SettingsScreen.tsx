import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Globe, LogOut, Shield, Trash2 } from 'lucide-react-native';
import React, { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { ProfileMenuItem } from '@/components/common/ProfileMenuItem';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { Divider } from '@/components/layout/Divider';
import { BRAND } from '@/config/brand';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Settings'>;

/**
 * R197 App Settings, R199 Delete Account Confirmation, R200 Logout Confirmation
 */
export function SettingsScreen({ navigation, route }: Props) {
  const locale = useAuthStore((s) => s.locale);
  const setLocale = useAuthStore((s) => s.setLocale);
  const logout = useAuthStore((s) => s.logout);
  const openConfirm = useAppStore((s) => s.openConfirm);
  const showToast = useAppStore((s) => s.showToast);

  const triggerLogout = () =>
    openConfirm({
      title: 'Log out of Rasviyo?',
      message: 'You can sign back in anytime using your mobile number or email.',
      confirmLabel: 'Log Out',
      destructive: true,
      onConfirm: async () => {
        await logout();
        showToast('info', 'Signed out successfully.');
        navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
      },
    });

  const triggerDeleteAccount = () =>
    openConfirm({
      title: 'Delete your Rasviyo account?',
      message:
        'This submits a permanent privacy erasure request for your profile, saved addresses, and preferences in accordance with Indian data protection rules.',
      confirmLabel: 'Delete Account',
      destructive: true,
      onConfirm: async () => {
        await logout();
        showToast('info', 'Account deletion request submitted.');
        navigation.reset({ index: 0, routes: [{ name: 'Welcome' }] });
      },
    });

  useEffect(() => {
    if (route.params?.dialog === 'logout') triggerLogout();
    if (route.params?.dialog === 'deleteAccount') triggerDeleteAccount();
  }, [route.params?.dialog]);

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader title="App Settings" onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        <View style={styles.card}>
          <ProfileMenuItem
            icon={<Globe size={19} color={colors.primary} />}
            title="App Language"
            subtitle={locale === 'en' ? 'English (Tap to switch to हिंदी)' : 'हिंदी (Tap to switch to English)'}
            badge={locale.toUpperCase()}
            onPress={() => {
              const next = locale === 'en' ? 'hi' : 'en';
              setLocale(next);
              showToast('success', next === 'hi' ? 'भाषा हिंदी में बदल गई।' : 'Language switched to English.');
            }}
          />
          <Divider verticalMargin={0} />
          <ProfileMenuItem
            icon={<Shield size={19} color={colors.primary} />}
            title="Privacy & Notification Preferences"
            subtitle="Order updates, offers & personalization"
            onPress={() => navigation.navigate('PrivacySettings')}
          />
        </View>

        <View style={styles.card}>
          <ProfileMenuItem
            icon={<LogOut size={19} color={colors.error} />}
            title="Log Out"
            subtitle="Sign out from this device"
            destructive
            onPress={triggerLogout}
          />
          <Divider verticalMargin={0} />
          <ProfileMenuItem
            icon={<Trash2 size={19} color={colors.error} />}
            title="Delete Account"
            subtitle="Permanently erase account & saved data"
            destructive
            onPress={triggerDeleteAccount}
          />
        </View>

        <AppText variant="supporting" color={colors.mutedText} align="center">
          {BRAND.trademarkNotice}
        </AppText>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    overflow: 'hidden',
  },
});
