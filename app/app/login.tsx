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
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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
    setErrorMsg(null);
    setLoading(true);
    try {
      const res = await apiRequest<
        { accessToken: string; user: any; mfaRequired?: undefined } | { mfaRequired: true; challengeId: string }
      >('/auth/login', {
        method: 'POST',
        body: { identifier: identifier.trim(), password },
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
      setErrorMsg(e.message || 'Sign in failed.');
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
        <Pressable
          onPress={() => {
            if (mfaChallengeId) return setMfaChallengeId(null);
            if (mode !== 'login') {
              setErrorMsg(null);
              return setMode('login');
            }
            router.back();
          }}
          style={s.back}
        >
          <Ionicons name="arrow-back" size={22} color={colors.ink} />
        </Pressable>
      </View>

      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
        <ScrollView
          style={{ flex: 1 }}
          contentContainerStyle={s.body}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="on-drag"
          showsVerticalScrollIndicator={false}
        >
          <View style={s.hero}>
            <View style={s.brandMark}>
              <Ionicons name="restaurant" size={26} color="#fff" />
            </View>
            <Text style={s.heroTitle}>
              {mfaChallengeId
                ? 'Two-Step Verification'
                : mode === 'register'
                  ? 'Create your account'
                  : mode === 'otp'
                    ? 'Sign in with OTP'
                    : 'Welcome back'}
            </Text>
            <Text style={s.heroSub}>
              {mfaChallengeId
                ? 'Enter the 6-digit code from your authenticator app.'
                : mode === 'register'
                  ? 'Order from local kitchens and track deliveries live.'
                  : mode === 'otp'
                    ? 'We will send a one-time code to your mobile or email.'
                    : 'Sign in to Rasviyo — One App. Endless Flavours.'}
            </Text>
          </View>

          {errorMsg && (
            <View style={s.errBox}>
              <Ionicons name="alert-circle" size={18} color="#B91C1C" />
              <Text style={s.errTxt}>{errorMsg}</Text>
            </View>
          )}

          <View style={s.card}>
            {mode === 'login' && mfaChallengeId && (
              <>
                <Text style={s.label}>{t(locale, 'authenticatorCode')}</Text>
                <TextInput
                  value={mfaCode}
                  onChangeText={setMfaCode}
                  keyboardType="number-pad"
                  maxLength={6}
                  style={[s.inputSolo, { letterSpacing: 10, textAlign: 'center', fontSize: 22, fontWeight: '700' }]}
                  placeholder="000000"
                />
                <View style={{ marginTop: 20, gap: 10 }}>
                  <PrimaryButton label={t(locale, 'verifyAndSignIn')} loading={loading} onPress={handleMfaVerify} />
                  <PrimaryButton label={t(locale, 'back')} variant="secondary" onPress={() => setMfaChallengeId(null)} />
                </View>
              </>
            )}

            {mode === 'login' && !mfaChallengeId && (
              <>
                <Text style={s.label}>{t(locale, 'emailOrMobile')}</Text>
                <View style={s.inputWrap}>
                  <Ionicons name="mail-outline" size={18} color={colors.inkMuted} />
                  <TextInput
                    value={identifier}
                    onChangeText={setIdentifier}
                    autoCapitalize="none"
                    style={s.inputInner}
                    placeholder="you@example.com or +91..."
                    placeholderTextColor={colors.inkMuted}
                  />
                </View>

                <Text style={s.label}>{t(locale, 'passwordLabel')}</Text>
                <View style={s.inputWrap}>
                  <Ionicons name="lock-closed-outline" size={18} color={colors.inkMuted} />
                  <TextInput
                    value={password}
                    onChangeText={setPassword}
                    secureTextEntry={!showPassword}
                    style={s.inputInner}
                    placeholder={t(locale, 'enterPasswordPlaceholder')}
                    placeholderTextColor={colors.inkMuted}
                  />
                  <Pressable onPress={() => setShowPassword((v) => !v)} hitSlop={8}>
                    <Ionicons name={showPassword ? 'eye-off-outline' : 'eye-outline'} size={18} color={colors.inkMuted} />
                  </Pressable>
                </View>

                <View style={{ marginTop: 22 }}>
                  <PrimaryButton label={t(locale, 'signInTab')} loading={loading} onPress={handlePasswordLogin} />
                </View>

                <View style={s.dividerRow}>
                  <View style={s.dividerLine} />
                  <Text style={s.dividerTxt}>OR</Text>
                  <View style={s.dividerLine} />
                </View>

                <Pressable
                  style={s.altBtn}
                  onPress={() => {
                    setErrorMsg(null);
                    setMode('otp');
                  }}
                >
                  <Ionicons name="phone-portrait-outline" size={18} color={colors.ink} />
                  <Text style={s.altBtnTxt}>Continue with Mobile OTP</Text>
                </Pressable>
              </>
            )}

            {mode === 'register' && (
              <>
                <Text style={s.label}>{t(locale, 'fullNameLabel')}</Text>
                <TextInput value={name} onChangeText={setName} style={s.inputSolo} placeholder={t(locale, 'fullNamePlaceholder')} />
                <Text style={s.label}>{t(locale, 'emailLabel')}</Text>
                <TextInput value={email} onChangeText={setEmail} autoCapitalize="none" style={s.inputSolo} placeholder="you@example.in" />
                <Text style={s.label}>{t(locale, 'mobileNumberLabel')}</Text>
                <TextInput value={regPhone} onChangeText={setRegPhone} keyboardType="phone-pad" style={s.inputSolo} placeholder="9876500001" />
                <Text style={s.label}>{t(locale, 'passwordMinLabel')}</Text>
                <TextInput value={regPassword} onChangeText={setRegPassword} secureTextEntry style={s.inputSolo} placeholder={t(locale, 'createPasswordPlaceholder')} />
                <View style={{ marginTop: 22 }}>
                  <PrimaryButton label={t(locale, 'createAccount')} loading={loading} onPress={handleRegister} />
                </View>
              </>
            )}

            {mode === 'otp' &&
              (!challengeId ? (
                <>
                  <Text style={s.label}>{t(locale, 'emailOrMobileOtpLabel')}</Text>
                  <View style={s.inputWrap}>
                    <Ionicons name="call-outline" size={18} color={colors.inkMuted} />
                    <TextInput
                      value={phone}
                      onChangeText={setPhone}
                      autoCapitalize="none"
                      keyboardType="email-address"
                      style={s.inputInner}
                      placeholder={t(locale, 'emailOrMobileOtpPlaceholder')}
                      placeholderTextColor={colors.inkMuted}
                    />
                  </View>
                  <View style={{ marginTop: 22 }}>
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
                    style={[s.inputSolo, { letterSpacing: 10, textAlign: 'center', fontSize: 22, fontWeight: '700' }]}
                  />
                  {hint && <Text style={s.hint}>{hint}</Text>}
                  <View style={{ marginTop: 20, gap: 10 }}>
                    <PrimaryButton label={t(locale, 'verifyAndContinue')} loading={loading} onPress={verifyOtp} />
                    <PrimaryButton label={t(locale, 'editMobileNumber')} variant="secondary" onPress={() => setChallengeId(null)} />
                  </View>
                </>
              ))}
          </View>

          {!mfaChallengeId && (
            <View style={s.footer}>
              {mode === 'login' ? (
                <Pressable onPress={() => { setErrorMsg(null); setMode('register'); }}>
                  <Text style={s.footerTxt}>
                    New to Rasviyo? <Text style={s.footerLink}>Create an account</Text>
                  </Text>
                </Pressable>
              ) : (
                <Pressable onPress={() => { setErrorMsg(null); setMode('login'); }}>
                  <Text style={s.footerTxt}>
                    Already have an account? <Text style={s.footerLink}>Sign In</Text>
                  </Text>
                </Pressable>
              )}
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 8 },
  back: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 20, paddingBottom: 48, maxWidth: 440, width: '100%', alignSelf: 'center' },
  hero: { alignItems: 'center', marginTop: 8, marginBottom: 22 },
  brandMark: {
    width: 56,
    height: 56,
    borderRadius: 18,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 14,
  },
  heroTitle: { fontSize: 24, fontWeight: '800', color: colors.ink, textAlign: 'center' },
  heroSub: { fontSize: 13.5, color: colors.inkSecondary, textAlign: 'center', marginTop: 6, lineHeight: 20 },
  errBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    padding: 12,
    borderRadius: radius.md,
    backgroundColor: '#FEE2E2',
    borderWidth: 1,
    borderColor: '#FCA5A5',
    marginBottom: 14,
  },
  errTxt: { color: '#991B1B', fontSize: 13, fontWeight: '600', flex: 1 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: 20,
    padding: 20,
    borderWidth: 1,
    borderColor: colors.line,
  },
  label: { fontSize: 12.5, fontWeight: '700', color: colors.inkSecondary, marginTop: 14, marginBottom: 6 },
  inputWrap: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: 50,
    backgroundColor: colors.canvas,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
  },
  inputInner: { flex: 1, fontSize: 15, color: colors.ink, paddingVertical: 10 },
  inputSolo: {
    minHeight: 50,
    backgroundColor: colors.canvas,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    paddingHorizontal: 14,
    fontSize: 15,
    color: colors.ink,
  },
  dividerRow: { flexDirection: 'row', alignItems: 'center', gap: 10, marginVertical: 18 },
  dividerLine: { flex: 1, height: 1, backgroundColor: colors.line },
  dividerTxt: { fontSize: 11.5, fontWeight: '700', color: colors.inkMuted },
  altBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    minHeight: 48,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: colors.line,
    backgroundColor: colors.canvas,
  },
  altBtnTxt: { fontSize: 14, fontWeight: '700', color: colors.ink },
  footer: { alignItems: 'center', marginTop: 22 },
  footerTxt: { fontSize: 14, color: colors.inkSecondary },
  footerLink: { color: colors.primary, fontWeight: '800' },
  hint: { marginTop: 10, fontSize: 13, color: colors.success, fontWeight: '700', textAlign: 'center' },
});
