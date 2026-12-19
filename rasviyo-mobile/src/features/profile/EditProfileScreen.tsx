import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { Avatar } from '@/components/common/Avatar';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'EditProfile'>;

/**
 * R184 Edit Profile
 */
export function EditProfileScreen({ navigation }: Props) {
  const user = useAuthStore((s) => s.user);
  const updateProfile = useAuthStore((s) => s.updateProfile);
  const showToast = useAppStore((s) => s.showToast);

  const [name, setName] = useState(user?.name ?? 'Aarav Sharma');
  const [email, setEmail] = useState(user?.email ?? 'aarav@rasviyo.in');
  const [phone, setPhone] = useState(user?.phoneE164 ?? '+919876543210');

  const handleSave = () => {
    if (name.trim().length < 2) {
      showToast('error', 'Name must be at least 2 characters.');
      return;
    }
    updateProfile({ name: name.trim(), email: email.trim(), phoneE164: phone.trim() });
    showToast('success', 'Profile updated successfully.');
    navigation.goBack();
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader title="Edit Profile" onBack={() => navigation.goBack()} />
      <View style={styles.content}>
        <View style={{ alignItems: 'center', marginVertical: spacing.sm }}>
          <Avatar name={name} size={84} />
        </View>
        <AppInput label="Full Name" value={name} onChangeText={setName} />
        <AppInput
          label="Email Address"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          keyboardType="email-address"
        />
        <AppInput label="Mobile Number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" />
        <AppButton label="Save Changes" onPress={handleSave} />
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
});
