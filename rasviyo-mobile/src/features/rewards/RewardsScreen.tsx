import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { Award, Crown, Share2 } from 'lucide-react-native';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { colors, radius, spacing } from '@/theme';

type Props = NativeStackScreenProps<RootStackParamList, 'Rewards'>;

/**
 * R188 Referral Program, R189 Loyalty Points, R190 Membership Plans
 */
export function RewardsScreen({ navigation, route }: Props) {
  const [tab, setTab] = useState<'points' | 'referral' | 'membership'>(
    route.params?.tab ?? 'points'
  );
  const showToast = useAppStore((s) => s.showToast);

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader title="Rasviyo Rewards" onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          items={[
            { key: 'points', label: 'Points' },
            { key: 'referral', label: 'Refer & Earn' },
            { key: 'membership', label: 'Membership' },
          ]}
        />

        {tab === 'points' ? (
          <View style={styles.card}>
            <View style={styles.iconCircle}>
              <Award size={28} color={colors.primary} />
            </View>
            <AppText variant="finalPayable" color={colors.primary} align="center">
              480 pts
            </AppText>
            <AppText variant="body" color={colors.secondaryText} align="center">
              Worth ₹48 on your next Rasviyo Direct order. Earn 10 points on every ₹100 spent.
            </AppText>
            <AppButton
              label="Redeem on Next Order"
              onPress={() => showToast('success', 'Reward points ready to redeem at checkout!')}
            />
          </View>
        ) : null}

        {tab === 'referral' ? (
          <View style={styles.card}>
            <View style={styles.iconCircle}>
              <Share2 size={26} color={colors.primary} />
            </View>
            <AppText variant="sectionHeading" align="center">
              Invite friends, earn ₹100 each
            </AppText>
            <AppText variant="body" color={colors.secondaryText} align="center">
              Share your code <AppText variant="bodyMedium">RASVIYO-AARAV</AppText>. When your friend places their first order, both of you receive ₹100 credit.
            </AppText>
            <AppButton
              label="Share Referral Code"
              onPress={() => showToast('success', 'Referral code RASVIYO-AARAV copied!')}
            />
          </View>
        ) : null}

        {tab === 'membership' ? (
          <View style={{ gap: spacing.sm }}>
            <View style={styles.planCard}>
              <View style={styles.planHead}>
                <Crown size={20} color={colors.primary} />
                <AppText variant="restaurantName">Rasviyo Plus · ₹99 / 3 months</AppText>
              </View>
              <AppText variant="body" color={colors.secondaryText}>
                • Unlimited Free Delivery on orders above ₹199{'\n'}
                • Extra 10% OFF on curated Rasviyo Direct kitchens{'\n'}
                • Priority customer care
              </AppText>
              <AppButton
                size="md"
                label="Activate Rasviyo Plus"
                onPress={() => showToast('success', 'Rasviyo Plus trial activated!')}
              />
            </View>
          </View>
        ) : null}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.sm,
  },
  iconCircle: {
    width: 64,
    height: 64,
    borderRadius: 32,
    backgroundColor: colors.primaryLight,
    alignItems: 'center',
    justifyContent: 'center',
  },
  planCard: {
    backgroundColor: colors.warmBackground,
    borderRadius: radius.lg,
    borderWidth: 1.5,
    borderColor: colors.primary,
    padding: spacing.md,
    gap: spacing.sm,
  },
  planHead: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
