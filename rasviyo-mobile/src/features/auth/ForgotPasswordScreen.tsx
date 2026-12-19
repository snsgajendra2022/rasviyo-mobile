import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Lock, Mail } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, spacing } from '@/theme';
import { resetPasswordSchema } from '@/validation/schemas';

type Props = NativeStackScreenProps<RootStackParamList, 'ForgotPassword'>;

/**
 * R015 Forgot Password & R016 Reset Password
 */
export function ForgotPasswordScreen({ navigation, route }: Props) {
  const [step, setStep] = useState<'request' | 'reset'>(route.params?.step ?? 'request');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState('');
  const showToast = useAppStore((s) => s.showToast);

  const handleRequest = () => {
    if (!email.includes('@')) {
      setError('Enter a valid registered email address');
      return;
    }
    setError('');
    showToast('success', `Reset link & verification code sent to ${email}`);
    setStep('reset');
  };

  const handleReset = () => {
    const parsed = resetPasswordSchema.safeParse({ password, confirmPassword });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Invalid password');
      return;
    }
    setError('');
    showToast('success', 'Password updated! Please sign in with your new password.');
    navigation.replace('Login', { mode: 'email' });
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader
        title={step === 'request' ? 'Forgot Password' : 'Reset Password'}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.content}>
        {step === 'request' ? (
          <>
            <AppText variant="body" color={colors.secondaryText}>
              Enter the email linked to your Rasviyo account and we will send you a password reset code.
            </AppText>
            <AppInput
              label="Registered Email"
              value={email}
              onChangeText={setEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="you@example.in"
              error={error}
              leftSlot={<Mail size={18} color={colors.secondaryText} />}
            />
            <AppButton label="Send Reset Code" onPress={handleRequest} />
          </>
        ) : (
          <>
            <AppText variant="body" color={colors.secondaryText}>
              Choose a strong new password for your Rasviyo account.
            </AppText>
            <AppInput
              label="New Password"
              value={password}
              onChangeText={setPassword}
              secureTextEntry
              placeholder="At least 6 characters"
              leftSlot={<Lock size={18} color={colors.secondaryText} />}
            />
            <AppInput
              label="Confirm Password"
              value={confirmPassword}
              onChangeText={setConfirmPassword}
              secureTextEntry
              placeholder="Re-enter new password"
              error={error}
              leftSlot={<Lock size={18} color={colors.secondaryText} />}
            />
            <AppButton label="Update Password" onPress={handleReset} />
          </>
        )}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
});
