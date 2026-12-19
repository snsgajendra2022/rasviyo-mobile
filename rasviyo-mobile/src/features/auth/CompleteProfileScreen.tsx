import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { Avatar } from '@/components/common/Avatar';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'CompleteProfile'>;

/**
 * R017 Complete Profile
 */
export function CompleteProfileScreen({ navigation }: Props) {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const showToast = useAppStore((s) => s.showToast);

  const [name, setName] = useState(user?.name ?? 'Aarav Sharma');
  const [email, setEmail] = useState(user?.email ?? 'aarav@rasviyo.in');

  const handleSave = () => {
    if (name.trim().length < 2) {
      showToast('error', 'Please enter your name.');
      return;
    }
    updateProfile({ name: name.trim(), email: email.trim() });
    showToast('success', 'Profile saved!');
    navigation.replace('LocationSetup', { step: 'intro' });
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader title="Complete Profile" onBack={() => navigation.goBack()} />
      <View style={styles.content}>
        <View style={styles.avatarWrap}>
          <Avatar name={name} size={84} />
          <AppText variant="supporting" color={colors.secondaryText}>
            Personalize your Rasviyo orders & receipts
          </AppText>
        </View>
        <AppInput label="Full Name" value={name} onChangeText={setName} placeholder="Your name" />
        <AppInput
          label="Email (for GST invoices & OTP)"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
          placeholder="you@example.in"
        />
        <AppButton label="Save & Set Delivery Location" onPress={handleSave} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  avatarWrap: { alignItems: 'center', gap: spacing.xs, marginVertical: spacing.sm },
});
