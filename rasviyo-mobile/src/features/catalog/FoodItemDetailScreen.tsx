import type { NativeStackScreenProps } from '@react-navigation/native-stack';
import { AlertTriangle, CheckCircle2, GitCompareArrows } from 'lucide-react-native';
import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { AppButton } from '@/components/buttons/AppButton';
import { QuantityStepper } from '@/components/buttons/QuantityStepper';
import { AppText } from '@/components/common/AppText';
import { ImageWithFallback } from '@/components/common/ImageWithFallback';
import { PriceText } from '@/components/common/PriceText';
import { RatingBadge } from '@/components/common/RatingBadge';
import { AppInput } from '@/components/inputs/AppInput';
import { AppHeader } from '@/components/layout/AppHeader';
import { AppScreen } from '@/components/layout/AppScreen';
import { SEED_MENU_ITEMS, SEED_RESTAURANTS } from '@/mocks/seedData';
import type { RootStackParamList } from '@/navigation/types';
import { useAppStore } from '@/store/useAppStore';
import { useCartStore } from '@/store/useCartStore';
import { colors, radius, spacing } from '@/theme';
import type { FoodAddon, FoodVariant } from '@/types/domain';
import { formatINR } from '@/utils/currency';

type Props = NativeStackScreenProps<RootStackParamList, 'FoodItemDetail'>;

/**
 * R105–R112, R114–R115, R121 Food Item Details, Gallery, Variants, Add-ons, Instructions, Allergens, Nutrition, OOS
 */
export function FoodItemDetailScreen({ navigation, route }: Props) {
  const item = SEED_MENU_ITEMS.find((i) => i.id === route.params.itemId) ?? SEED_MENU_ITEMS[0];
  const restaurant = SEED_RESTAURANTS.find((r) => r.id === item.restaurantId) ?? SEED_RESTAURANTS[0];

  const [selectedVariant, setSelectedVariant] = useState<FoodVariant | undefined>(item.variants?.[0]);
  const [selectedAddons, setSelectedAddons] = useState<FoodAddon[]>([]);
  const [quantity, setQuantity] = useState(1);
  const [instructions, setInstructions] = useState('');
  const [activePhoto, setActivePhoto] = useState(item.imageKey);

  const addItem = useCartStore((s) => s.addItem);
  const showToast = useAppStore((s) => s.showToast);

  const pairedItems = useMemo(
    () => SEED_MENU_ITEMS.filter((m) => m.id !== item.id && m.inStock).slice(0, 3),
    [item.id]
  );

  const toggleAddon = (addon: FoodAddon, maxSelect: number) => {
    setSelectedAddons((prev) => {
      if (prev.some((a) => a.id === addon.id)) {
        return prev.filter((a) => a.id !== addon.id);
      }
      const sameGroupCount = prev.length;
      if (sameGroupCount >= maxSelect && maxSelect > 0) {
        showToast('info', `You can choose up to ${maxSelect} add-ons.`);
        return prev;
      }
      return [...prev, addon];
    });
  };

  const unitPaise =
    item.pricePaise +
    (selectedVariant?.priceDeltaPaise ?? 0) +
    selectedAddons.reduce((sum, a) => sum + a.pricePaise, 0);
  const totalPaise = unitPaise * quantity;

  const handleAddToCart = () => {
    if (!item.inStock) {
      showToast('warning', 'This dish is currently out of stock.');
      return;
    }
    const res = addItem({
      restaurantId: restaurant.id,
      restaurantName: restaurant.name,
      item,
      variant: selectedVariant,
      addons: selectedAddons,
      quantity,
      specialInstructions: instructions.trim() || undefined,
    });
    if (res.status === 'ADDED') {
      showToast('success', 'Item added to your cart.');
      navigation.goBack();
    } else {
      navigation.navigate('Cart', { dialog: 'restaurantConflict' });
    }
  };

  return (
    <AppScreen
      scroll
      keyboardAware
      backgroundColor={colors.appBackground}
      stickyFooter={
        <View style={styles.footer}>
          <QuantityStepper
            quantity={quantity}
            onDecrement={() => setQuantity((q) => Math.max(1, q - 1))}
            onIncrement={() => setQuantity((q) => q + 1)}
          />
          <View style={{ flex: 1 }}>
            <AppButton
              disabled={!item.inStock}
              label={
                item.inStock
                  ? `${route.params.editMode ? 'Update Item' : 'Add to Cart'} · ${formatINR(totalPaise)}`
                  : 'Currently Out of Stock'
              }
              onPress={handleAddToCart}
            />
          </View>
        </View>
      }
    >
      <AppHeader
        title={route.params.editMode ? 'Customize Item' : 'Dish Details'}
        subtitle={restaurant.name}
        onBack={() => navigation.goBack()}
      />

      <ImageWithFallback sourceKey={activePhoto} style={styles.hero} />

      {item.gallery && item.gallery.length > 1 ? (
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.galleryRow}>
          {item.gallery.map((g, idx) => (
            <Pressable
              key={`${g}_${idx}`}
              onPress={() => setActivePhoto(g)}
              style={[styles.galleryThumbWrap, activePhoto === g && styles.galleryActive]}
            >
              <ImageWithFallback sourceKey={g} style={styles.galleryThumb} />
            </Pressable>
          ))}
        </ScrollView>
      ) : null}

      <View style={styles.content}>
        <View style={styles.card}>
          <View style={styles.rowBetween}>
            <AppText variant="screenTitle" style={{ flex: 1 }}>
              {item.name}
            </AppText>
            <RatingBadge rating={item.rating} count={item.ratingCount} />
          </View>
          <PriceText paise={item.pricePaise} originalPaise={item.originalPricePaise} />
          <AppText variant="body" color={colors.secondaryText}>
            {item.description}
          </AppText>

          {!item.inStock ? (
            <View style={styles.oosBox}>
              <AlertTriangle size={16} color={colors.error} />
              <AppText variant="supporting" color={colors.error} style={{ fontWeight: '600' }}>
                This item is temporarily sold out at {restaurant.name}.
              </AppText>
            </View>
          ) : null}

          {item.platformOffers && item.platformOffers.length > 1 ? (
            <Pressable
              onPress={() => navigation.navigate('PlatformComparison', { itemId: item.id })}
              style={styles.compareBtn}
            >
              <GitCompareArrows size={16} color={colors.primary} />
              <AppText variant="secondaryButton" color={colors.primary}>
                Compare prices across {item.platformOffers.length} platforms
              </AppText>
            </Pressable>
          ) : null}
        </View>

        {/* Variants (R107) */}
        {item.variants && item.variants.length > 0 ? (
          <View style={styles.card}>
            <AppText variant="sectionHeading">Choose Portion / Variant (Required)</AppText>
            {item.variants.map((variant) => {
              const active = selectedVariant?.id === variant.id;
              return (
                <Pressable
                  key={variant.id}
                  onPress={() => setSelectedVariant(variant)}
                  style={[styles.optionRow, active && styles.optionActive]}
                >
                  <AppText variant="bodyMedium" style={{ flex: 1 }}>
                    {variant.label}
                  </AppText>
                  <AppText variant="bodyMedium" color={colors.primaryText}>
                    {variant.priceDeltaPaise === 0 ? 'Included' : `+${formatINR(variant.priceDeltaPaise)}`}
                  </AppText>
                  {active ? <CheckCircle2 size={18} color={colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        ) : null}

        {/* Add-on Groups (R108–R109) */}
        {item.addonGroups?.map((grp) => (
          <View key={grp.id} style={styles.card}>
            <AppText variant="sectionHeading">{grp.title}</AppText>
            {grp.options.map((opt) => {
              const active = selectedAddons.some((a) => a.id === opt.id);
              return (
                <Pressable
                  key={opt.id}
                  onPress={() => toggleAddon(opt, grp.maxSelect)}
                  style={[styles.optionRow, active && styles.optionActive]}
                >
                  <AppText variant="bodyMedium" style={{ flex: 1 }}>
                    {opt.label}
                  </AppText>
                  <AppText variant="bodyMedium" color={colors.primaryText}>
                    +{formatINR(opt.pricePaise)}
                  </AppText>
                  {active ? <CheckCircle2 size={18} color={colors.primary} /> : null}
                </Pressable>
              );
            })}
          </View>
        ))}

        {/* Special Cooking Instructions (R110) */}
        <View style={styles.card}>
          <AppInput
            label="Special Cooking Instructions (Optional)"
            value={instructions}
            onChangeText={setInstructions}
            placeholder="e.g., Less spicy, no onions, extra mint chutney"
            multiline
          />
        </View>

        {/* Allergens & Nutrition (R111–R112) */}
        <View style={styles.card}>
          <AppText variant="sectionHeading">Allergen & Nutritional Info</AppText>
          <AppText variant="body" color={colors.secondaryText}>
            Allergens: {item.allergens.length ? item.allergens.join(', ') : 'No major allergens declared'}
          </AppText>
          {item.nutrition ? (
            <View style={styles.nutriRow}>
              <NutriPill label="Calories" value={`${item.nutrition.calories} kcal`} />
              <NutriPill label="Protein" value={`${item.nutrition.proteinG}g`} />
              <NutriPill label="Carbs" value={`${item.nutrition.carbsG}g`} />
              <NutriPill label="Fat" value={`${item.nutrition.fatG}g`} />
            </View>
          ) : null}
        </View>

        {/* Frequently Ordered Together (R114) */}
        <View style={styles.card}>
          <AppText variant="sectionHeading">Frequently Ordered Together</AppText>
          {pairedItems.map((pair) => (
            <Pressable
              key={pair.id}
              onPress={() => navigation.push('FoodItemDetail', { itemId: pair.id })}
              style={styles.pairRow}
            >
              <ImageWithFallback sourceKey={pair.imageKey} style={styles.pairImg} />
              <View style={{ flex: 1 }}>
                <AppText variant="foodItemName" numberOfLines={1}>
                  {pair.name}
                </AppText>
                <AppText variant="supporting" color={colors.primary}>
                  {formatINR(pair.pricePaise)}
                </AppText>
              </View>
              <AppText variant="statusBadge" color={colors.primary}>
                View
              </AppText>
            </Pressable>
          ))}
        </View>
      </View>
    </AppScreen>
  );
}

function NutriPill({ label, value }: { label: string; value: string }) {
  return (
    <View style={styles.nutriPill}>
      <AppText variant="statusBadge" color={colors.primaryText}>
        {value}
      </AppText>
      <AppText variant="supporting" color={colors.mutedText} style={{ fontSize: 11 }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  hero: { width: '100%', height: 224 },
  galleryRow: { paddingHorizontal: spacing.md, paddingTop: spacing.sm, gap: spacing.xs },
  galleryThumbWrap: { borderRadius: radius.sm + 2, borderWidth: 2, borderColor: 'transparent', overflow: 'hidden' },
  galleryActive: { borderColor: colors.primary },
  galleryThumb: { width: 58, height: 58 },
  content: { padding: spacing.md, gap: spacing.md },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.xs },
  oosBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    backgroundColor: colors.errorBackground,
    padding: spacing.sm,
    borderRadius: radius.md,
  },
  compareBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.xs,
    backgroundColor: colors.warmBackground,
    borderWidth: 1,
    borderColor: '#FFE0CC',
    paddingVertical: spacing.sm,
    borderRadius: radius.md,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  optionActive: {
    borderColor: colors.primary,
    backgroundColor: colors.warmBackground,
  },
  nutriRow: { flexDirection: 'row', gap: spacing.xs, flexWrap: 'wrap' },
  nutriPill: {
    flex: 1,
    minWidth: 72,
    backgroundColor: colors.surfaceSecondary,
    borderRadius: radius.md,
    padding: spacing.xs + 2,
    alignItems: 'center',
  },
  pairRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingVertical: spacing.xs,
  },
  pairImg: { width: 48, height: 48, borderRadius: radius.sm },
  footer: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderTopColor: colors.border,
  },
});
