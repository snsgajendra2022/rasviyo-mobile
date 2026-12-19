import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { CheckCircle2, Star } from 'lucide-react-native';
import React, { useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useAuthStore } from '@/store/useAuthStore';
import { colors, radius, spacing } from '@/theme';
import { reviewSchema } from '@/validation/schemas';

type Props = NativeStackScreenProps<RootStackParamList, 'RateOrder'>;

/**
 * R178 Rate Food, R179 Rate Restaurant, R180 Rate Delivery Partner, R181 Write Review, R182 Review Submitted
 */
export function RateOrderScreen({ navigation, route }: Props) {
  const orders = useAppStore((s) => s.orders);
  const submitReview = useAppStore((s) => s.submitReview);
  const showToast = useAppStore((s) => s.showToast);
  const user = useAuthStore((s) => s.user);

  const order = orders.find((o) => o.id === route.params.orderId) ?? orders[0];

  const [foodRating, setFoodRating] = useState(5);
  const [restaurantRating, setRestaurantRating] = useState(5);
  const [deliveryRating, setDeliveryRating] = useState(5);
  const [comment, setComment] = useState('');
  const [error, setError] = useState('');
  const [submitted, setSubmitted] = useState(Boolean(route.params.submitted));

  const handleSubmit = () => {
    const parsed = reviewSchema.safeParse({
      foodRating,
      restaurantRating,
      deliveryRating,
      comment,
    });
    if (!parsed.success) {
      setError(parsed.error.issues[0]?.message ?? 'Please write a short review');
      return;
    }
    setError('');
    submitReview(
      {
        restaurantId: order.restaurantId,
        authorName: user?.name ?? 'Rasviyo Customer',
        rating: restaurantRating,
        foodRating,
        deliveryRating,
        comment: parsed.data.comment,
      },
      order.id
    );
    showToast('success', 'Thank you! Your verified review has been published.');
    setSubmitted(true);
  };

  return (
    <AppScreen scroll keyboardAware backgroundColor={colors.appBackground}>
      <AppHeader
        title="Rate Your Experience"
        subtitle={order.restaurantName}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        {submitted ? (
          <View style={styles.successCard}>
            <View style={styles.circle}>
              <CheckCircle2 size={42} color={colors.success} />
            </View>
            <AppText variant="largeHeading" align="center">
              Review Submitted!
            </AppText>
            <AppText variant="body" color={colors.secondaryText} align="center">
              Your feedback helps local kitchens and delivery partners on Rasviyo serve you even better.
            </AppText>
            <AppButton label="Back to My Orders" onPress={() => navigation.goBack()} />
          </View>
        ) : (
          <>
            <StarSection title="Rate Food Quality" value={foodRating} onChange={setFoodRating} />
            <StarSection
              title={`Rate ${order.restaurantName}`}
              value={restaurantRating}
              onChange={setRestaurantRating}
            />
            <StarSection
              title="Rate Delivery Partner"
              value={deliveryRating}
              onChange={setDeliveryRating}
            />

            <View style={styles.card}>
              <AppInput
                label="Write a Review"
                value={comment}
                onChangeText={setComment}
                multiline
                numberOfLines={4}
                placeholder="How was the taste, temperature, packaging, and delivery?"
                error={error}
              />
              <AppButton label="Submit Verified Review" onPress={handleSubmit} />
            </View>
          </>
        )}
      </View>
    </AppScreen>
  );
}

function StarSection({
  title,
  value,
  onChange,
}: {
  title: string;
  value: number;
  onChange: (n: number) => void;
}) {
  return (
    <View style={styles.card}>
      <AppText variant="foodItemName">{title}</AppText>
      <View style={styles.stars}>
        {[1, 2, 3, 4, 5].map((star) => (
          <Pressable key={star} onPress={() => onChange(star)} style={styles.starBtn}>
            <Star
              size={28}
              color={star <= value ? colors.starRating : colors.border}
              fill={star <= value ? colors.starRating : 'transparent'}
            />
          </Pressable>
        ))}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  stars: { flexDirection: 'row', gap: spacing.sm },
  starBtn: { padding: 4 },
  successCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.xl,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.xl,
    alignItems: 'center',
    gap: spacing.md,
  },
  circle: {
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.successBackground,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
