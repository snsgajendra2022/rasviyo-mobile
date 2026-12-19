import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { CouponCard } from '@/components/cards/CouponCard';
import { AppText } from '@/components/common/AppText';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SEED_COUPONS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { colors, radius, spacing } from '@/theme';
import { couponSchema } from '@/validation/schemas';

type Props = NativeStackScreenProps<RootStackParamList, 'Coupons'>;

/**
 * R129 Apply Coupon, R130 Available Coupons, R131 Coupon Applied, R132 Invalid Coupon
 */
export function CouponsScreen({ navigation, route }: Props) {
  const initialState = route.params?.state ?? 'list';
  const [code, setCode] = useState(initialState === 'invalid' ? 'EXPIRED99' : '');
  const [feedback, setFeedback] = useState<{ tone: 'success' | 'error'; text: string } | null>(
    initialState === 'invalid'
      ? { tone: 'error', text: 'Coupon "EXPIRED99" is invalid or not eligible for this cart.' }
      : initialState === 'applied'
        ? { tone: 'success', text: 'RASVIYO50 applied! You save ₹50 on this order.' }
        : null
  );

  const activeCoupon = useCartStore((s) => s.coupon);
  const applyCouponCode = useCartStore((s) => s.applyCouponCode);
  const showToast = useAppStore((s) => s.showToast);

  const handleApply = (raw: string) => {
    const parsed = couponSchema.safeParse({ code: raw });
    if (!parsed.success) {
      setFeedback({ tone: 'error', text: parsed.error.issues[0]?.message ?? 'Invalid code' });
      return;
    }
    const res = applyCouponCode(parsed.data.code);
    setFeedback({ tone: res.ok ? 'success' : 'error', text: res.message });
    showToast(res.ok ? 'success' : 'error', res.message);
    if (res.ok) navigation.goBack();
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader title="Coupons & Offers" onBack={() => navigation.goBack()} />

      <View style={styles.content}>
        <View style={styles.entryRow}>
          <View style={{ flex: 1 }}>
            <AppInput
              value={code}
              onChangeText={setCode}
              autoCapitalize="characters"
              placeholder="Enter coupon code (e.g. RASVIYO50)"
            />
          </View>
          <AppButton
            size="lg"
            fullWidth={false}
            label="Apply"
            onPress={() => handleApply(code)}
          />
        </View>

        {feedback ? (
          <View
            style={[
              styles.banner,
              feedback.tone === 'success' ? styles.bannerOk : styles.bannerErr,
            ]}
          >
            <AppText
              variant="bodyMedium"
              color={feedback.tone === 'success' ? colors.success : colors.error}
            >
              {feedback.text}
            </AppText>
          </View>
        ) : null}

        <AppText variant="sectionHeading">Available Coupons</AppText>
        {SEED_COUPONS.map((c) => (
          <CouponCard
            key={c.code}
            coupon={c}
            applied={activeCoupon?.code === c.code}
            onApply={() => handleApply(c.code)}
          />
        ))}
      </View>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  entryRow: { flexDirection: 'row', gap: spacing.xs, alignItems: 'center' },
  banner: { padding: spacing.sm + 2, borderRadius: radius.md, borderWidth: 1 },
  bannerOk: { backgroundColor: colors.successBackground, borderColor: '#86EFAC' },
  bannerErr: { backgroundColor: colors.errorBackground, borderColor: '#FCA5A5' },
});
