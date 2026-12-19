import { useNavigation } from '@react-navigation/native';
import type { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Gift, GitCompareArrows } from 'lucide-react-native';
import React from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { CouponCard } from '@/components/cards/CouponCard';
import { AppText } from '@/components/common/AppText';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SEED_COUPONS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { colors, radius, spacing } from '@/theme';

/**
 * R187 Offers and Rewards (Bottom Tab)
 */
export function OffersScreen() {
  const navigation = useNavigation<NativeStackNavigationProp<RootStackParamList>>();
  const activeCoupon = useCartStore((s) => s.coupon);
  const applyCouponCode = useCartStore((s) => s.applyCouponCode);
  const showToast = useAppStore((s) => s.showToast);

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Offers & Rewards"
        subtitle="Best deals across Rasviyo Direct & connected platforms"
      />

      <View style={styles.content}>
        <Pressable
          style={styles.heroCard}
          onPress={() => navigation.navigate('Rewards', { tab: 'points' })}
        >
          <View style={styles.heroIcon}>
            <Gift size={22} color={colors.white} />
          </View>
          <View style={{ flex: 1 }}>
            <AppText variant="sectionHeading">480 Rasviyo Reward Points</AppText>
            <AppText variant="supporting" color={colors.secondaryText}>
              Tap to redeem points, invite friends, or upgrade to Rasviyo Plus
            </AppText>
          </View>
        </Pressable>

        <Pressable
          style={styles.compareCard}
          onPress={() => navigation.navigate('PlatformComparison', { itemId: 'item_paneer_thali' })}
        >
          <GitCompareArrows size={20} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <AppText variant="foodItemName">Save more with Multi-Platform Comparison</AppText>
            <AppText variant="supporting" color={colors.secondaryText}>
              Compare real delivery fees, packaging, and taxes before checkout
            </AppText>
          </View>
        </Pressable>

        <AppText variant="sectionHeading">Active Coupons</AppText>
        {SEED_COUPONS.map((coupon) => (
          <CouponCard
            key={coupon.code}
            coupon={coupon}
            applied={activeCoupon?.code === coupon.code}
            onApply={() => {
              const res = applyCouponCode(coupon.code);
              showToast(res.ok ? 'success' : 'info', res.message);
            }}
          />
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  heroCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.warmBackground,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    padding: spacing.md,
  },
  heroIcon: {
    width: 44,
    height: 44,
    borderRadius: radius.md,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  compareCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
  },
});
