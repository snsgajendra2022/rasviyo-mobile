import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { BottomNav } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { t } from '../src/i18n';
import { colors, radius } from '../src/theme';

/**
 * C46–C51: Customer Account, Localization, Privacy/Deletion & Multi-Role Ecosystem Workspaces
 */
export default function AccountScreen() {
  const router = useRouter();
  const { user, locale, setLocale } = useApp();

  const requestDeletion = () => {
    Alert.alert(
      t(locale, 'deleteAccountTitle'),
      t(locale, 'deleteAccountBody'),
      [
        { text: t(locale, 'cancel'), style: 'cancel' },
        {
          text: t(locale, 'submitRequest'),
          style: 'destructive',
          onPress: async () => {
            try {
              const res = await apiRequest<{ id: string }>('/me/privacy-requests', {
                method: 'POST',
                body: { type: 'DELETE' },
              });
              Alert.alert(t(locale, 'requestLogged'), t(locale, 'referenceLabel', { id: res.id }));
            } catch (e: any) {
              Alert.alert(t(locale, 'error'), e.message);
            }
          },
        },
      ]
    );
  };

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.body}>
        <Text style={s.title}>{t(locale, 'accountTitle')}</Text>

        <View style={s.profile}>
          <View style={s.avatar}>
            <Text style={s.avatarText}>{(user?.name ?? 'KK').slice(0, 2).toUpperCase()}</Text>
          </View>
          <View style={{ flex: 1 }}>
            <Text style={s.name}>{user?.name ?? t(locale, 'guestUser')}</Text>
            <Text style={s.muted}>{user?.phoneE164 ?? t(locale, 'browseFreelyOtp')}</Text>
          </View>
          {!user && (
            <Pressable style={s.signInBtn} onPress={() => router.push('/login')}>
              <Text style={s.signInTxt}>{t(locale, 'otpLogin')}</Text>
            </Pressable>
          )}
        </View>

        {/* Customer Settings */}
        <View style={s.card}>
          <Row icon="location-outline" label={t(locale, 'savedAddresses')} onPress={() => router.push('/addresses')} />
          <Row
            icon="language-outline"
            label={t(locale, 'languageRow', { lang: locale === 'en' ? 'English' : 'हिंदी' })}
            onPress={() => setLocale(locale === 'en' ? 'hi' : 'en')}
          />
          <Row icon="help-circle-outline" label={t(locale, 'helpAndSupportTickets')} onPress={() => router.push('/support')} />
          <Row icon="trash-outline" label={t(locale, 'privacyAndDeletion')} onPress={requestDeletion} last />
        </View>

        {/* Blueprint Ecosystem Workspaces: Partner, Rider, Operations */}
        <Text style={s.sectionTitle}>{t(locale, 'ecosystemPortalsTitle')}</Text>
        <Text style={s.sectionSub}>{t(locale, 'ecosystemPortalsSub')}</Text>

        <View style={s.card}>
          <Row
            icon="storefront-outline"
            label={t(locale, 'partnerPortalRow')}
            onPress={() => router.push('/partner')}
          />
          <Row
            icon="bicycle-outline"
            label={t(locale, 'riderPortalRow')}
            onPress={() => router.push('/rider')}
          />
          <Row
            icon="shield-checkmark-outline"
            label={t(locale, 'opsPortalRow')}
            onPress={() => router.push('/ops')}
            last
          />
        </View>

        <Text style={s.version}>{t(locale, 'appVersion')}</Text>
      </ScrollView>

      <BottomNav active="account" />
    </SafeAreaView>
  );
}

function Row({
  icon,
  label,
  onPress,
  last,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label: string;
  onPress: () => void;
  last?: boolean;
}) {
  return (
    <Pressable style={[s.row, last && { borderBottomWidth: 0 }]} onPress={onPress}>
      <Ionicons name={icon} size={22} color={colors.primary} />
      <Text style={s.rowLabel}>{label}</Text>
      <Ionicons name="chevron-forward" size={18} color={colors.inkSecondary} />
    </Pressable>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  body: { padding: 16, paddingBottom: 110 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink },
  profile: {
    backgroundColor: colors.primary,
    borderRadius: radius.lg,
    padding: 18,
    marginTop: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatar: {
    width: 50,
    height: 50,
    borderRadius: 25,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.primaryDark, fontWeight: '800', fontSize: 17 },
  name: { color: '#FFFFFF', fontSize: 17, fontWeight: '800' },
  muted: { color: '#E9DFEA', fontSize: 12, marginTop: 3 },
  signInBtn: { backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 8, borderRadius: radius.sm },
  signInTxt: { color: colors.primaryDark, fontWeight: '800', fontSize: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    marginTop: 16,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: {
    minHeight: 54,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.line,
  },
  rowLabel: { flex: 1, color: colors.ink, fontWeight: '700', fontSize: 14 },
  sectionTitle: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 22 },
  sectionSub: { fontSize: 12, color: colors.inkSecondary, marginTop: 4, lineHeight: 17 },
  version: { textAlign: 'center', color: colors.inkMuted, fontSize: 12, marginTop: 24 },
});
