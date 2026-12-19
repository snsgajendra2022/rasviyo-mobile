import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useEffect, useRef } from 'react';
import { ActivityIndicator, Animated, StyleSheet, View } from 'react-native';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { BRAND } from '@/config/brand';
import type { RootStackParamList } from '@/navigation/types';
import { useAuthStore } from '@/store/useAuthStore';
import { useCartStore } from '@/store/useCartStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, radius, shadows, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Splash'>;

/**
 * R001 Native Splash Screen & R002 Application Initialization
 */
export function SplashScreen({ navigation, route }: Props) {
  const phase = route.params?.phase ?? 'splash';
  const hydrateAuth = useAuthStore((s) => s.hydrate);
  const hydrateLocation = useLocationStore((s) => s.hydrate);
  const hydrateCart = useCartStore((s) => s.hydrate);
  const scale = useRef(new Animated.Value(0.88)).current;
  const opacity = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, friction: 6, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 420, useNativeDriver: true }),
    ]).start();

    if (route.params?.phase) return; // Keep visible when opened from Client Approval Gallery

    let active = true;
    (async () => {
      await Promise.all([hydrateAuth(), hydrateLocation(), hydrateCart()]);
      setTimeout(() => {
        if (!active) return;
        const { token, isGuest, hasSeenOnboarding } = useAuthStore.getState();
        if (token || isGuest) {
          navigation.replace('MainTabs');
        } else if (hasSeenOnboarding) {
          navigation.replace('Welcome');
        } else {
          navigation.replace('Welcome');
        }
      }, 950);
    })();

    return () => {
      active = false;
    };
  }, [hydrateAuth, hydrateLocation, hydrateCart, navigation, opacity, route.params?.phase, scale]);

  return (
    <View style={styles.container}>
      <Animated.View style={[styles.center, { opacity, transform: [{ scale }] }]}>
        <View style={styles.logoCard}>
          <ImageWithFallback sourceKey="appIcon" style={styles.logoImg} />
        </View>
        <AppText variant="splashLogo" color={colors.primaryText} style={styles.name}>
          {BRAND.appName}
        </AppText>
        <AppText variant="bodyMedium" color={colors.primary}>
          {BRAND.tagline}
        </AppText>
      </Animated.View>

      <View style={styles.footer}>
        <ActivityIndicator color={colors.primary} size="small" />
        <AppText variant="supporting" color={colors.secondaryText}>
          {phase === 'init'
            ? 'Loading serviceable kitchens, menus & Rasviyo Connect...'
            : 'Initializing Rasviyo...'}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: colors.warmBackground,
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 72,
    paddingHorizontal: spacing.xl,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoCard: {
    width: 96,
    height: 96,
    borderRadius: 28,
    overflow: 'hidden',
    backgroundColor: colors.primary,
    ...shadows.md,
  },
  logoImg: { width: '100%', height: '100%' },
  name: { marginTop: spacing.lg },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.surface,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.xs + 2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: colors.border,
  },
});
