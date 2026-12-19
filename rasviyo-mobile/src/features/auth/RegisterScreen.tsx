import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Lock, Mail, Phone, User } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { BRAND } from '@/config/brand';
import type { RootStackParamList } from '@/navigation/types';
import { customerApi } from '@/services/customerApi';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, spacing } from '@/theme';
import { registerSchema } from '@/validation/schemas';

type Props = NativeStackScreenProps<RootStackParamList, 'Register'>;

/**
 * R009 Register Account
 */
export function RegisterScreen({ navigation }: Props) {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [mobile, setMobile] = useState('');
  const [password, setPassword] = useState('');
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);

  const setSession = useAuthStore((s) => s.setSession);
  const showToast = useAppStore((s) => s.showToast);

  const handleRegister = async () => {
    const parsed = registerSchema.safeParse({ name, email, mobile, password });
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
      const res = await customerApi.registerAccount({
        name: parsed.data.name,
        email: parsed.data.email,
        phone: parsed.data.mobile,
        password: parsed.data.password,
      });
      await setSession(res.accessToken, res.user);
      showToast('success', `Welcome to ${BRAND.appName}!`);
      navigation.replace('AuthState', { state: 'success' });
    } catch (e: any) {
      showToast('error', e.message || 'Could not create account.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader
        title="Create Account"
        subtitle={`Join ${BRAND.appName} for curated flavours & rewards`}
        onBack={() => navigation.goBack()}
      />
      <View style={styles.form}>
        <AppInput
          label="Full Name"
          value={name}
          onChangeText={setName}
          placeholder="e.g. Aarav Sharma"
          error={errors.name}
          leftSlot={<User size={18} color={colors.secondaryText} />}
        />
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
          label="Mobile Number (+91)"
          value={mobile}
          onChangeText={setMobile}
          keyboardType="phone-pad"
          maxLength={10}
          placeholder="9876543210"
          error={errors.mobile}
          leftSlot={<Phone size={18} color={colors.secondaryText} />}
        />
        <AppInput
          label="Password"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          placeholder="Minimum 6 characters"
          error={errors.password}
          leftSlot={<Lock size={18} color={colors.secondaryText} />}
        />
        <AppButton label="Create Rasviyo Account" loading={loading} onPress={handleRegister} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  form: { padding: spacing.md, gap: spacing.md },
});
