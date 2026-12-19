import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, Clock } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { colors, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'AuthState'>;

/**
 * R019 Session Expired & R020 Authentication Success
 */
export function AuthStateScreen({ navigation, route }: Props) {
  const isSuccess = route.params?.state === 'success';

  return (
    <AppScreen backgroundColor={colors.surface} padded>
      <View style={styles.center}>
        <View style={[styles.circle, isSuccess ? styles.circleSuccess : styles.circleWarn]}>
          {isSuccess ? (
            <CheckCircle2 size={44} color={colors.success} />
          ) : (
            <Clock size={44} color={colors.warning} />
          )}
        </View>

        <AppText variant="largeHeading" align="center">
          {isSuccess ? 'You’re all set!' : 'Session Expired'}
        </AppText>
        <AppText variant="body" color={colors.secondaryText} align="center" style={styles.body}>
          {isSuccess
            ? 'Your Rasviyo account is verified. Let’s confirm your delivery location to show live restaurants near you.'
            : 'For your security, your sign-in session has expired. Please sign in again to continue ordering.'}
        </AppText>

        <View style={styles.actions}>
          {isSuccess ? (
            <>
              <AppButton
                label="Set Delivery Location"
                onPress={() => navigation.replace('LocationSetup', { step: 'intro' })}
              />
              <AppButton
                variant="outline"
                label="Go Directly to Home"
                onPress={() => navigation.replace('MainTabs')}
              />
            </>
          ) : (
            <AppButton
              label="Sign In Again"
              onPress={() => navigation.replace('Login', { mode: 'mobile' })}
            />
          )}
        </View>
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, justifyContent: 'center', alignItems: 'center', gap: spacing.md },
  circle: {
    width: 96,
    height: 96,
    borderRadius: 48,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.xs,
  },
  circleSuccess: { backgroundColor: colors.successBackground },
  circleWarn: { backgroundColor: colors.warningBackground },
  body: { maxWidth: 310 },
  actions: { width: '100%', gap: spacing.sm, marginTop: spacing.md },
});
