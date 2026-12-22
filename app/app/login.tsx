import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useState } from 'react';
import { Alert, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { PrimaryButton } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { t } from '../src/i18n';
import { colors, radius } from '../src/theme';

/**
 * C04–C05: Proper Password Login, Account Registration & Mobile OTP Verification (MySQL backed)
 */
function routeForUserRoles(roles: string[] = []): '/rider' | '/partner' | '/ops' | '/home' {
  if (roles.includes('RIDER') && !roles.includes('SUPER_ADMIN')) return '/rider';
  if (
    (roles.includes('PARTNER_OWNER') || roles.includes('PARTNER_MANAGER') || roles.includes('KITCHEN_STAFF')) &&
    !roles.includes('SUPER_ADMIN')
  ) {
    return '/partner';
  }
  if (roles.includes('OPS_ADMIN') || roles.includes('SUPER_ADMIN')) return '/ops';
  return '/home';
}

export default function LoginScreen() {
  const router = useRouter();
  const { locale, setSession } = useApp();
  const [mode, setMode] = useState<'login' | 'register' | 'otp'>('login');

  // Password login
  const [identifier, setIdentifier] = useState('aarav@rasviyo.in');
  const [password, setPassword] = useState('Customer@123');

  // Register
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [regPhone, setRegPhone] = useState('');
  const [regPassword, setRegPassword] = useState('');

  // OTP
  const [phone, setPhone] = useState('9876543210');
  const [challengeId, setChallengeId] = useState<string | null>(null);
  const [otp, setOtp] = useState('123456');
  const [hint, setHint] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);

  // Second factor (TOTP) for privileged accounts such as the super admin
  const [mfaChallengeId, setMfaChallengeId] = useState<string | null>(null);
  const [mfaCode, setMfaCode] = useState('');

  const handlePasswordLogin = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<
        { accessToken: string; user: any; mfaRequired?: undefined } | { mfaRequired: true; challengeId: string }
      >('/auth/login', {
        method: 'POST',
        body: { identifier, password },
      });
      if ('mfaRequired' in res && res.mfaRequired) {
        setMfaChallengeId(res.challengeId);
        setMfaCode('');
        return;
      }
      if ('accessToken' in res) {
        setSession(res.accessToken, res.user);
        router.replace(routeForUserRoles(res.user?.roles));
      }
    } catch (e: any) {
      Alert.alert(t(locale, 'signInFailed'), e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleMfaVerify = async () => {
    if (!mfaChallengeId) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ accessToken: string; user: any }>('/auth/mfa/verify', {
        method: 'POST',
        body: { challengeId: mfaChallengeId, code: mfaCode.trim() },
      });
      setMfaChallengeId(null);
      setSession(res.accessToken, res.user);
      router.replace(routeForUserRoles(res.user?.roles));
    } catch (e: any) {
      Alert.alert(t(locale, 'verificationFailed'), e.message);
    } finally {
      setLoading(false);
    }
  };

  const handleRegister = async () => {
    setLoading(true);
    try {
      const res = await apiRequest<{ accessToken: string; user: any }>('/auth/register', {
        method: 'POST',
        body: { name, email, phone: regPhone, password: regPassword, role: 'CUSTOMER' },
      });
      setSession(res.accessToken, res.user);
      router.replace(routeForUserRoles(res.user?.roles));
    } catch (e: any) {
      Alert.alert(t(locale, 'registrationFailed'), e.message);
    } finally {
      setLoading(false);
    }
  };

  const requestOtp = async () => {
    setLoading(true);
    try {
      const target = phone.trim();
      const res = await apiRequest<{ challengeId: string; channel?: string; emailMasked?: string; sandboxHint?: string }>('/auth/otp/request', {
        method: 'POST',
        body: target.includes('@') ? { email: target } : { phone: target },
      });
      setChallengeId(res.challengeId);
      setOtp(res.channel === 'EMAIL' ? '' : '123456');
      setHint(
        res.channel === 'EMAIL'
          ? t(locale, 'otpSentEmail', { email: res.emailMasked ?? '' })
          : res.sandboxHint ?? null
      );
    } catch (e: any) {
      Alert.alert(t(locale, 'otpError'), e.message);
    } finally {
      setLoading(false);
    }
  };

  const verifyOtp = async () => {
    if (!challengeId) return;
    setLoading(true);
    try {
      const res = await apiRequest<{ accessToken: string; user: any }>('/auth/otp/verify', {
        method: 'POST',
        body: { challengeId, code: otp },
      });
      setSession(res.accessToken, res.user);
      router.replace(routeForUserRoles(res.user?.roles));
    } catch (e: any) {
      Alert.alert(t(locale, 'verificationFailed'), e.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => router.back()} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <Text style={s.title}>{t(locale, 'accountHeader', { brand: t(locale, 'brandName') })}</Text>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.body}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        showsVerticalScrollIndicator={false}
      >
        <View style={s.tabs}>
          {(
            [
              ['login', t(locale, 'signInTab')],
              ['register', t(locale, 'signUpTab')],
              ['otp', t(locale, 'mobileOtpTab')],
            ] as const
          ).map(([k, l]) => (
            <Pressable key={k} style={[s.tab, mode === k && s.tabActive]} onPress={() => setMode(k)}>
              <Text style={[s.tabTxt, mode === k && { color: '#fff' }]}>{l}</Text>
            </Pressable>
          ))}
        </View>

        {mode === 'login' && mfaChallengeId && (
          <>
            <Text style={s.label}>{t(locale, 'authenticatorCode')}</Text>
            <Text style={s.hint}>{t(locale, 'authenticatorHint')}</Text>
            <TextInput
              value={mfaCode}
              onChangeText={setMfaCode}
              keyboardType="number-pad"
              maxLength={6}
              style={[s.input, { letterSpacing: 8, textAlign: 'center', fontSize: 20 }]}
              placeholder="123456"
            />
            <View style={{ marginTop: 18, gap: 10 }}>
              <PrimaryButton label={t(locale, 'verifyAndSignIn')} loading={loading} onPress={handleMfaVerify} />
              <PrimaryButton label={t(locale, 'back')} variant="secondary" onPress={() => setMfaChallengeId(null)} />
            </View>
          </>
        )}

        {mode === 'login' && !mfaChallengeId && (
          <>
            <Text style={s.label}>{t(locale, 'emailOrMobile')}</Text>
            <TextInput
              value={identifier}
              onChangeText={setIdentifier}
              autoCapitalize="none"
              style={s.input}
              placeholder="aarav@rasviyo.in"
            />
            <Text style={s.label}>{t(locale, 'passwordLabel')}</Text>
            <TextInput
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              style={s.input}
              placeholder={t(locale, 'enterPasswordPlaceholder')}
            />
            <View style={{ marginTop: 18 }}>
              <PrimaryButton label={t(locale, 'signInTab')} loading={loading} onPress={handlePasswordLogin} />
            </View>
          </>
        )}

        {mode === 'register' && (
          <>
            <Text style={s.label}>{t(locale, 'fullNameLabel')}</Text>
            <TextInput value={name} onChangeText={setName} style={s.input} placeholder={t(locale, 'fullNamePlaceholder')} />
            <Text style={s.label}>{t(locale, 'emailLabel')}</Text>
            <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" style={s.input} placeholder="you@example.in" />
            <Text style={s.label}>{t(locale, 'mobileNumberLabel')}</Text>
            <TextInput value={regPhone} onChangeText={setRegPhone} keyboardType="phone-pad" style={s.input} placeholder="9876500001" />
            <Text style={s.label}>{t(locale, 'passwordMinLabel')}</Text>
            <TextInput value={regPassword} onChangeText={setRegPassword} secureTextEntry style={s.input} placeholder={t(locale, 'createPasswordPlaceholder')} />
            <View style={{ marginTop: 18 }}>
              <PrimaryButton label={t(locale, 'createAccount')} loading={loading} onPress={handleRegister} />
            </View>
          </>
        )}

        {mode === 'otp' &&
          (!challengeId ? (
            <>
              <Text style={s.label}>{t(locale, 'emailOrMobileOtpLabel')}</Text>
              <TextInput
                value={phone}
                onChangeText={setPhone}
                autoCapitalize="none"
                keyboardType="email-address"
                style={s.input}
                placeholder={t(locale, 'emailOrMobileOtpPlaceholder')}
              />
              <View style={{ marginTop: 18 }}>
                <PrimaryButton label={t(locale, 'sendVerificationOtp')} loading={loading} onPress={requestOtp} />
              </View>
            </>
          ) : (
            <>
              <Text style={s.label}>{t(locale, 'enter6DigitOtp')}</Text>
              <TextInput
                value={otp}
                onChangeText={setOtp}
                keyboardType="number-pad"
                maxLength={6}
                style={[s.input, { letterSpacing: 8, textAlign: 'center', fontSize: 20 }]}
              />
              {hint && <Text style={s.hint}>{hint}</Text>}
              <View style={{ marginTop: 18, gap: 10 }}>
                <PrimaryButton label={t(locale, 'verifyAndContinue')} loading={loading} onPress={verifyOtp} />
                <PrimaryButton label={t(locale, 'editMobileNumber')} variant="secondary" onPress={() => setChallengeId(null)} />
              </View>
            </>
          ))}
      </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  body: { padding: 20, paddingBottom: 60 },
  tabs: { flexDirection: 'row', gap: 8, marginBottom: 10 },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabTxt: { fontSize: 13, fontWeight: '800', color: colors.inkSecondary },
  label: { fontSize: 13, fontWeight: '800', color: colors.ink, marginTop: 16 },
  input: {
    marginTop: 8,
    minHeight: 48,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    color: colors.ink,
    fontWeight: '600',
    fontSize: 15,
  },
  hint: { marginTop: 8, fontSize: 12, color: colors.success, fontWeight: '700' },
});
