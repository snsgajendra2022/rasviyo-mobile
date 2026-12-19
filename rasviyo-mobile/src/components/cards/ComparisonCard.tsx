import { CheckCircle2, Clock, ExternalLink } from 'lucide-react-native';
import React from 'react';
import { StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { AppText } from '@/components/common/AppText';
import { PlatformBadge } from '@/components/common/PlatformBadge';
import { colors, radius, spacing } from '@/theme';
import type { PlatformOffer } from '@/types/domain';
import { formatINR } from '@/utils/currency';

export interface ComparisonCardProps {
  offer: PlatformOffer;
  onSelect: () => void;
  highlighted?: boolean;
}

export function ComparisonCard({ offer, onSelect, highlighted = false }: ComparisonCardProps) {
  const isReferral = offer.orderingModel === 'REFERRAL_EXTERNAL';

  return (
    <View
      style={[
        styles.card,
        (offer.isLowestCompletePayable || highlighted) && styles.cardBest,
      ]}
    >
      <View style={styles.top}>
        <View style={{ flex: 1, gap: 4 }}>
          <PlatformBadge
            label={offer.platformName}
            isDirect={offer.orderingModel === 'DIRECT'}
            isSandbox={offer.isSandbox}
          />
          {offer.isLowestCompletePayable ? (
            <View style={styles.bestRow}>
              <CheckCircle2 size={13} color={colors.success} />
              <AppText variant="statusBadge" color={colors.success}>
                Lowest Complete Payable · Verified
              </AppText>
            </View>
          ) : null}
        </View>
        <View style={styles.priceCol}>
          <AppText variant="price" color={colors.primary}>
            {formatINR(offer.finalPayablePaise)}
          </AppText>
          <View style={styles.etaRow}>
            <Clock size={11} color={colors.secondaryText} />
            <AppText variant="supporting" color={colors.secondaryText}>
              {offer.estimatedDeliveryMinutes} min
            </AppText>
          </View>
        </View>
      </View>

      <View style={styles.breakdown}>
        <AppText variant="supporting" color={colors.secondaryText}>
          Item {formatINR(offer.discountedPricePaise)} · Pack {formatINR(offer.packagingChargePaise)} ·
          Delivery {offer.deliveryChargePaise === 0 ? 'FREE' : formatINR(offer.deliveryChargePaise)} ·
          Fee {formatINR(offer.platformFeePaise)} · Tax {formatINR(offer.taxPaise)}
        </AppText>
      </View>

      <AppText variant="supporting" color={colors.mutedText} style={styles.disclaimer}>
        {offer.pricingDisclaimer}
      </AppText>

      <AppButton
        size="md"
        variant={isReferral ? 'outline' : offer.isLowestCompletePayable ? 'primary' : 'secondary'}
        label={isReferral ? 'Continue on External Checkout' : `Select ${offer.platformCode}`}
        rightIcon={isReferral ? <ExternalLink size={15} color={colors.primaryText} /> : undefined}
        onPress={onSelect}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
    marginBottom: spacing.sm,
  },
  cardBest: {
    borderColor: colors.primary,
    backgroundColor: colors.warmBackground,
  },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: spacing.sm },
  bestRow: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  priceCol: { alignItems: 'flex-end' },
  etaRow: { flexDirection: 'row', alignItems: 'center', gap: 3 },
  breakdown: {
    backgroundColor: colors.surface,
    padding: spacing.xs + 2,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.divider,
  },
  disclaimer: { fontSize: 11, lineHeight: 16 },
});
