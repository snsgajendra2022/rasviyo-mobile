import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { ShieldCheck } from 'lucide-react-native';
import React, { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { OTPInput } from '@/components/inputs/OTPInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { customerApi } from '@/services/customerApi';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing } from '@/theme';
import { otpSchema } from '@/validation/schemas';

type Props = NativeStackScreenProps<RootStackParamList, 'OtpVerification'>;

/**
 * R012 OTP Verification, R013 Invalid OTP State, R014 Resend OTP State
 */
export function OtpVerificationScreen({ navigation, route }: Props) {
  const pendingOtp = useAuthStore((s) => s.pendingOtp);
  const setSession = useAuthStore((s) => s.setSession);
  const showToast = useAppStore((s) => s.showToast);

  const initialStatus = route.params?.status ?? 'default';
  const [otp, setOtp] = useState(initialStatus === 'invalid' ? '000000' : '123456');
  const [error, setError] = useState(
    initialStatus === 'invalid' ? 'Incorrect 6-digit code. Please try again.' : ''
  );
  const [countdown, setCountdown] = useState(initialStatus === 'resent' ? 30 : 25);
  const [resentNotice, setResentNotice] = useState(initialStatus === 'resent');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (countdown <= 0) return;
    const id = setInterval(() => setCountdown((c) => Math.max(0, c - 1)), 1000);
    return () => clearInterval(id);
  }, [countdown]);

  const target = route.params?.target || pendingOtp?.target || '+91 9876543210';

  const handleVerify = async () => {
    const parsed = otpSchema.safeParse({ otp });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Enter 6-digit OTP');
      return;
    }
    setError('');
    setLoading(true);
    try {
      const challengeId = pendingOtp?.challengeId ?? `demo_otp_${Date.now()}`;
      const res = await customerApi.verifyOtp(challengeId, parsed.data.otp, target);
      await setSession(res.accessToken, res.user);
      showToast('success', 'Verified! Welcome to Rasviyo.');
      navigation.replace('AuthState', { state: 'success' });
    } catch (e: any) {
      setError(e.message || 'Invalid verification code.');
    } finally {
      setLoading(false);
    }
  };

  const handleResend = () => {
    setCountdown(30);
    setResentNotice(true);
    setError('');
    showToast('info', `A fresh OTP has been sent to ${target}`);
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader title="Verify OTP" onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        <View style={styles.iconCircle}>
          <ShieldCheck size={30} color={colors.primary} />
        </View>

        <AppText variant="screenTitle" align="center">
          Enter verification code
        </AppText>
        <AppText variant="body" color={colors.secondaryText} align="center">
          We sent a 6-digit code to <AppText variant="bodyMedium">{target}</AppText>
        </AppText>

        {pendingOtp?.demoHint ? (
          <View style={styles.demoBox}>
            <AppText variant="supporting" color={colors.warning} align="center">
              {pendingOtp.demoHint}
            </AppText>
          </View>
        ) : null}

        {resentNotice ? (
          <View style={styles.resentBox}>
            <AppText variant="supporting" color={colors.success} align="center">
              Fresh verification code sent! Check your SMS or email inbox.
            </AppText>
          </View>
        ) : null}

        <View style={styles.otpWrap}>
          <OTPInput value={otp} onChange={setOtp} error={error} />
        </View>

        <AppButton label="Verify & Continue" loading={loading} onPress={handleVerify} />

        <View style={styles.footerRow}>
          {countdown > 0 ? (
            <AppText variant="supporting" color={colors.secondaryText}>
              Resend code in 00:{String(countdown).padStart(2, '0')}
            </AppText>
          ) : (
            <Pressable onPress={handleResend}>
              <AppText variant="secondaryButton" color={colors.primary}>
                Resend OTP
              </AppText>
            </Pressable>
          )}
          <Pressable onPress={() => navigation.goBack()}>
            <AppText variant="secondaryButton" color={colors.secondaryText}>
              Edit mobile number
            </AppText>
          </Pressable>
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.md },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  demoBox: {
    backgroundColor: colors.warningBackground,
    borderWidth: 1,
    borderColor: '#FDE68A',
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  resentBox: {
    backgroundColor: colors.successBackground,
    borderWidth: 1,
    borderColor: '#86EFAC',
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  otpWrap: { marginVertical: spacing.sm },
  footerRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginTop: spacing.xs,
  },
});
