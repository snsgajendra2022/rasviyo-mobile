import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Lock, Mail, Phone } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import { BRAND } from '@/config/brand';
import type { RootStackParamList } from '@/navigation/types';
import { customerApi } from '@/services/customerApi';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing } from '@/theme';
import { emailLoginSchema, mobileLoginSchema } from '@/validation/schemas';

type Props = NativeStackScreenProps<RootStackParamList, 'Login'>;

/**
 * R008 Login Screen, R010 Mobile Number Login, R011 Email Login
 */
export function LoginScreen({ navigation, route }: Props) {
  const [mode, setMode] = useState<'mobile' | 'email'>(route.params?.mode ?? 'mobile');
  const [countryCode, setCountryCode] = useState('+91');
  const [mobile, setMobile] = useState('9876543210');
  const [email, setEmail] = useState('aarav@khanakhajana.in');
  const [password, setPassword] = useState('Customer@123');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const setPendingOtp = useAuthStore((s) => s.setPendingOtp);
  const setSession = useAuthStore((s) => s.setSession);
  const continueAsGuest = useAuthStore((s) => s.continueAsGuest);
  const showToast = useAppStore((s) => s.showToast);

  const handleSendOtp = async () => {
    const parsed = mobileLoginSchema.safeParse({ countryCode, mobile });
    if (!parsed.success) {
      setErrors({ mobile: parsed.error.issues[0]?.message ?? 'Invalid mobile number' });
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const res = await customerApi.requestOtp({ phone: parsed.data.mobile });
      setPendingOtp({
        challengeId: res.challengeId,
        target: `${countryCode} ${parsed.data.mobile}`,
        channel: res.channel,
        demoHint: res.demoHint,
      });
      navigation.navigate('OtpVerification', { target: `${countryCode} ${parsed.data.mobile}` });
    } catch (e: any) {
      showToast('error', e.message || 'Unable to send OTP.');
    } finally {
      setLoading(false);
    }
  };

  const handleEmailLogin = async () => {
    const parsed = emailLoginSchema.safeParse({ email, password });
    if (!parsed.success) {
      const next: Record<string, string> = {};
      parsed.error.issues.forEach((i) => {
        if (i.path[0]) next[String(i.path[0])] = i.message;
      });
      setErrors(next);
      return;
    }
    setErrors({});
    setLoading(true);
    try {
      const res = await customerApi.loginWithPassword(parsed.data.email, parsed.data.password);
      await setSession(res.accessToken, res.user);
      showToast('success', `Welcome back, ${res.user.name}!`);
      navigation.replace('LocationSetup', { step: 'intro' });
    } catch (e: any) {
      showToast('error', e.message || 'Invalid credentials.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader title={`Sign in to ${BRAND.appName}`} onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        <View style={styles.brandBanner}>
          <ImageWithFallback sourceKey="appIcon" style={styles.logo} />
          <View style={{ flex: 1 }}>
            <AppText variant="sectionHeading">{BRAND.appName}</AppText>
            <AppText variant="supporting" color={colors.secondaryText}>
              {BRAND.tagline}
            </AppText>
          </View>
        </View>

        <SegmentedTabs
          value={mode}
          onChange={(m) => {
            setMode(m);
            setErrors({});
          }}
          items={[
            { key: 'mobile', label: 'Mobile OTP' },
            { key: 'email', label: 'Email & Password' },
          ]}
        />

        {mode === 'mobile' ? (
          <View style={styles.form}>
            <AppInput
              label="Mobile Number"
              value={mobile}
              onChangeText={setMobile}
              keyboardType="phone-pad"
              maxLength={10}
              placeholder="9876543210"
              error={errors.mobile}
              leftSlot={
                <Pressable
                  onPress={() => setCountryCode(countryCode === '+91' ? '+971' : '+91')}
                  style={styles.ccBtn}
                >
                  <Phone size={15} color={colors.primary} />
                  <AppText variant="bodyMedium">{countryCode}</AppText>
                </Pressable>
              }
            />
            <AppText variant="supporting" color={colors.secondaryText}>
              We'll send a 6-digit verification code. In demo mode, OTP is 123456.
            </AppText>
            <AppButton label="Send 6-Digit OTP" loading={loading} onPress={handleSendOtp} />
          </View>
        ) : (
          <View style={styles.form}>
            <AppInput
              label="Email Address"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.in"
              error={errors.email}
              leftSlot={<Mail size={18} color={colors.secondaryText} />}
            />
            <AppInput
              label="Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="Enter password"
              error={errors.password}
              leftSlot={<Lock size={18} color={colors.secondaryText} />}
            />
            <Pressable
              onPress={() => navigation.navigate('ForgotPassword', { step: 'request' })}
              style={styles.forgotLink}
            >
              <AppText variant="secondaryButton" color={colors.primary}>
                Forgot Password?
              </AppText>
            </Pressable>
            <AppButton label="Sign In" loading={loading} onPress={handleEmailLogin} />
          </View>
        )}

        <View style={styles.bottomLinks}>
          <Pressable onPress={() => navigation.navigate('Register')}>
            <AppText variant="bodyMedium" color={colors.secondaryText} align="center">
              New to {BRAND.appName}?{' '}
              <AppText variant="secondaryButton" color={colors.primary}>
                Create Account
              </AppText>
            </AppText>
          </Pressable>
          <AppButton
            variant="ghost"
            label="Browse as Guest"
            onPress={() => {
              continueAsGuest();
              navigation.replace('MainTabs');
            }}
          />
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.lg },
  brandBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warmBackground,
    padding: spacing.md,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FFE0CC',
  },
  logo: { width: 46, height: 46, borderRadius: 12 },
  form: { gap: spacing.md },
  ccBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingRight: spacing.xs,
    borderRightWidth: 1,
    borderRightColor: colors.border,
  },
  forgotLink: { alignSelf: 'flex-end' },
  bottomLinks: { marginTop: spacing.md, gap: spacing.sm },
});
