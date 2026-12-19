import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import React, { useState } from 'react';
import { Linking, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { ComparisonCard } from '@/components/cards/ComparisonCard';
import { AppText } from '@/components/common/AppText';
import { BottomSheet } from '@/components/feedback/BottomSheet';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SegmentedTabs } from '@/components/layout/SegmentedTabs';
import { useItemPriceComparisonQuery } from '@/hooks/useRasviyoData';
import { SEED_MENU_ITEMS, SEED_RESTAURANTS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { useLocationStore } from '@/store/useLocationStore';
import { colors, radius, spacing } from '@/theme';
import type { PlatformOffer } from '@/types/domain';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'PlatformComparison'>;

/**
 * R072–R079 Multi-Platform Price Comparison, Delivery Comparison, Direct/Integrated/External Checkout
 */
export function PlatformComparisonScreen({ navigation, route }: Props) {
  const itemId = route.params?.itemId ?? 'item_paneer_thali';
  const item = SEED_MENU_ITEMS.find((i) => i.id === itemId) ?? SEED_MENU_ITEMS[0];
  const restaurant = SEED_RESTAURANTS.find((r) => r.id === item.restaurantId) ?? SEED_RESTAURANTS[0];
  const activeGeo = useLocationStore((s) => s.activeGeo);

  const { data: offers = [] } = useItemPriceComparisonQuery(item.id, activeGeo.pinCode);
  const addItem = useCartStore((s) => s.addItem);
  const showToast = useAppStore((s) => s.showToast);

  const [sortMode, setSortMode] = useState<'total' | 'delivery' | 'eta'>(
    route.params?.view === 'delivery' ? 'delivery' : 'total'
  );
  const [externalOffer, setExternalOffer] = useState<PlatformOffer | null>(
    route.params?.showExternalSheet ? (offers.find((o) => o.orderingModel === 'REFERRAL_EXTERNAL') ?? null) : null
  );

  const sorted = [...offers].sort((a, b) => {
    if (sortMode === 'delivery') return a.deliveryChargePaise - b.deliveryChargePaise;
    if (sortMode === 'eta') return a.estimatedDeliveryMinutes - b.estimatedDeliveryMinutes;
    return a.finalPayablePaise - b.finalPayablePaise;
  });

  const handleSelectOffer = (offer: PlatformOffer) => {
    if (offer.orderingModel === 'REFERRAL_EXTERNAL') {
      setExternalOffer(offer);
      return;
    }
    const res = addItem({
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      platformId: offer.platformId,
      platformCode: offer.platformCode,
      orderingModel: offer.orderingModel,
      item: { ...item, pricePaise: offer.discountedPricePaise },
    });
    if (res.status === 'ADDED') {
      showToast('success', `Selected ${offer.platformName} offer — added to cart.`);
      navigation.navigate('Cart');
    } else {
      navigation.navigate('Cart', { dialog: 'restaurantConflict' });
    }
  };

  return (
    <AppScreen scroll backgroundColor={colors.appBackground}>
      <AppHeader
        title="Compare Platform Offers"
        subtitle={`${item.name} · ${restaurant.name}`}
        onBack={() => navigation.goBack()}
      />

      <View style={styles.content}>
        <SegmentedTabs
          value={sortMode}
          onChange={setSortMode}
          items={[
            { key: 'total', label: 'Lowest Total' },
            { key: 'delivery', label: 'Delivery Fee' },
            { key: 'eta', label: 'Fastest ETA' },
          ]}
        />

        <View style={styles.summary}>
          <AppText variant="supporting" color={colors.secondaryText}>
            Comparing {sorted.length} eligible platform offers for PIN {activeGeo.pinCode ?? '474011'} including item price, packaging, delivery, platform fees & GST.
          </AppText>
        </View>

        {sorted.map((offer) => (
          <ComparisonCard
            key={offer.offerId}
            offer={offer}
            highlighted={route.params?.highlightModel === offer.orderingModel}
            onSelect={() => handleSelectOffer(offer)}
          />
        ))}
      </View>

      <BottomSheet
        visible={Boolean(externalOffer)}
        title="Continue to External Checkout"
        onClose={() => setExternalOffer(null)}
      >
        {externalOffer ? (
          <View style={{ gap: spacing.md }}>
            <AppText variant="body" color={colors.secondaryText}>
              You are leaving Rasviyo to complete checkout on{' '}
              <AppText variant="bodyMedium">{externalOffer.platformName}</AppText>. Final pricing ({formatINR(externalOffer.finalPayablePaise)} estimated), payment, and delivery support are handled by the external platform.
            </AppText>
            <AppButton
              label="Open Approved External Checkout"
              onPress={() => {
                if (externalOffer.referralCheckoutUrl) {
                  Linking.openURL(externalOffer.referralCheckoutUrl).catch(() => {});
                }
                showToast('info', `Opening ${externalOffer.platformName}...`);
                setExternalOffer(null);
              }}
            />
            <AppButton variant="outline" label="Stay on Rasviyo" onPress={() => setExternalOffer(null)} />
          </View>
        ) : null}
      </BottomSheet>
    </AppScreen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.md, gap: spacing.sm + 2 },
  summary: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.sm + 2,
  },
});
