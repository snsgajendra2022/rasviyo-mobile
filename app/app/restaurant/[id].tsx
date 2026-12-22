import { Ionicons } from '@expo/vector-icons';
import { useLocalSearchParams, useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { ApiError, apiRequest } from '../../src/api';
import { DietaryBadge, MiniCartBar, PrimaryButton, StatusBadge } from '../../src/components/Ui';
import { useApp } from '../../src/context/AppContext';
import { formatINR, t } from '../../src/i18n';
import { colors, radius } from '../../src/theme';
import { safeGoBack } from '../../src/utils/navigation';

interface MenuItemData {
  id: string;
  name: string;
  description: string;
  categoryName: string;
  dietLabel: 'VEG' | 'NON_VEG' | 'EGG';
  priceMinor: number;
  available: boolean;
  image: string;
  allergenNotice?: string;
  variants: { id: string; label: string; priceDeltaMinor: number; available: boolean }[];
  modifierGroups: {
    id: string;
    label: string;
    required: boolean;
    minSelect: number;
    maxSelect: number;
    options: { id: string; label: string; priceDeltaMinor: number; available: boolean }[];
  }[];
}

/**
 * C18–C23 & C62: Restaurant Details, Menu, Info Modal, Item Customization & Replace-Cart Confirmation
 */
export default function RestaurantDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();
  const { locale, favorites, toggleFavorite, refreshCart } = useApp();

  const [outlet, setOutlet] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [menuQuery, setMenuQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [infoOpen, setInfoOpen] = useState(false);

  // Item customization state (C22)
  const [customItem, setCustomItem] = useState<MenuItemData | null>(null);
  const [selectedVariantId, setSelectedVariantId] = useState<string | undefined>(undefined);
  const [selectedModifiers, setSelectedModifiers] = useState<string[]>([]);
  const [adding, setAdding] = useState(false);

  // Replace-cart conflict modal (C23)
  const [replacePrompt, setReplacePrompt] = useState<{
    message: string;
    pendingPayload: any;
  } | null>(null);

  useEffect(() => {
    setLoading(true);
    apiRequest<any>(`/restaurants/${id}`)
      .then(setOutlet)
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [id]);

  const filteredMenu: MenuItemData[] = useMemo(() => {
    if (!outlet?.menu) return [];
    return outlet.menu.filter((m: MenuItemData) => {
      if (vegOnly && m.dietLabel !== 'VEG') return false;
      if (menuQuery && !m.name.toLowerCase().includes(menuQuery.toLowerCase())) return false;
      return true;
    });
  }, [outlet, vegOnly, menuQuery]);

  const openItemAdd = (item: MenuItemData) => {
    if (!item.available) return;
    if (item.variants.length > 0 || item.modifierGroups.length > 0) {
      setCustomItem(item);
      setSelectedVariantId(item.variants.find((v) => v.available)?.id);
      const defaults: string[] = [];
      item.modifierGroups.forEach((g) => {
        if (g.required && g.options.length > 0) {
          const firstAvail = g.options.find((o) => o.available);
          if (firstAvail) defaults.push(firstAvail.id);
        }
      });
      setSelectedModifiers(defaults);
    } else {
      submitAddToCart({ itemId: item.id, quantity: 1, modifierOptionIds: [] });
    }
  };

  const submitAddToCart = async (payload: any) => {
    setAdding(true);
    try {
      await apiRequest('/cart/items', { method: 'POST', body: payload });
      await refreshCart();
      setCustomItem(null);
      setReplacePrompt(null);
    } catch (e: any) {
      if (e instanceof ApiError && e.code === 'CART_OUTLET_CONFLICT') {
        setReplacePrompt({ message: e.message, pendingPayload: { ...payload, replaceExisting: true } });
      } else {
        Alert.alert(t(locale, 'couldNotAddItem'), e.message);
      }
    } finally {
      setAdding(false);
    }
  };

  const toggleModifier = (groupId: string, optionId: string, maxSelect: number) => {
    if (!customItem) return;
    const group = customItem.modifierGroups.find((g) => g.id === groupId);
    if (!group) return;
    const groupOptionIds = new Set(group.options.map((o) => o.id));
    setSelectedModifiers((prev) => {
      if (prev.includes(optionId)) {
        return prev.filter((x) => x !== optionId);
      }
      const currentInGroup = prev.filter((x) => groupOptionIds.has(x));
      if (maxSelect === 1) {
        return [...prev.filter((x) => !groupOptionIds.has(x)), optionId];
      }
      if (currentInGroup.length >= maxSelect) {
        return prev;
      }
      return [...prev, optionId];
    });
  };

  const computedCustomPrice = useMemo(() => {
    if (!customItem) return 0;
    let total = customItem.priceMinor;
    const v = customItem.variants.find((x) => x.id === selectedVariantId);
    if (v) total += v.priceDeltaMinor;
    customItem.modifierGroups.forEach((g) => {
      g.options.forEach((o) => {
        if (selectedModifiers.includes(o.id)) total += o.priceDeltaMinor;
      });
    });
    return total;
  }, [customItem, selectedVariantId, selectedModifiers]);

  if (loading) {
    return (
      <SafeAreaView style={[s.safe, { justifyContent: 'center', alignItems: 'center' }]}>
        <ActivityIndicator color={colors.primary} size="large" />
      </SafeAreaView>
    );
  }

  if (!outlet) {
    return (
      <SafeAreaView style={[s.safe, { padding: 20 }]}>
        <Text style={s.title}>{t(locale, 'restaurantNotFound')}</Text>
        <View style={{ marginTop: 16 }}>
          <PrimaryButton label={t(locale, 'backToHome')} onPress={() => safeGoBack(router, '/home')} />
        </View>
      </SafeAreaView>
    );
  }

  const isFav = favorites.includes(outlet.id);
  const displayName = locale === 'hi' && outlet.nameHi ? outlet.nameHi : outlet.name;

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 150 }}>
        <View style={s.hero}>
          <Image source={{ uri: outlet.image }} style={s.heroImg} />
          <Pressable onPress={() => safeGoBack(router, '/home')} style={s.backBtn} accessibilityLabel="Go back">
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
          <Pressable onPress={() => toggleFavorite(outlet.id)} style={s.favBtn} accessibilityLabel="Favorite">
            <Ionicons name={isFav ? 'heart' : 'heart-outline'} size={22} color={isFav ? colors.error : colors.ink} />
          </Pressable>
        </View>

        <View style={s.body}>
          <View style={s.row}>
            <Text style={s.title}>{displayName}</Text>
            <Pressable onPress={() => setInfoOpen(true)} style={s.infoBtn}>
              <Ionicons name="information-circle-outline" size={22} color={colors.primary} />
            </Pressable>
          </View>
          <Text style={s.meta}>
            ★ {outlet.rating} ({outlet.ratingCount}) · {outlet.cuisines.join(', ')}
          </Text>
          <Text style={s.meta}>
            {outlet.eta.minMinutes}–{outlet.eta.maxMinutes} {t(locale, 'minUnit')} ·{' '}
            {outlet.deliveryFeeMinor === 0
              ? t(locale, 'freeDelivery')
              : t(locale, 'deliveryFeeLabel', { amount: formatINR(outlet.deliveryFeeMinor) })}{' '}
            · {outlet.hoursLabel}
          </Text>

          <View style={s.badgeRow}>
            <StatusBadge label={outlet.sourceLabel} tone="primary" />
            {outlet.dineInEnabled && (
              <Pressable onPress={() => router.push('/dining')}>
                <StatusBadge label={t(locale, 'bookTableArrow')} tone="warning" />
              </Pressable>
            )}
          </View>

          {/* Menu Search & Veg Toggle */}
          <View style={s.menuControls}>
            <View style={s.searchBox}>
              <Ionicons name="search" size={18} color={colors.inkSecondary} />
              <TextInput
                value={menuQuery}
                onChangeText={setMenuQuery}
                placeholder={t(locale, 'searchInMenu')}
                placeholderTextColor={colors.inkMuted}
                style={s.searchInput}
              />
            </View>
            <Pressable style={[s.vegPill, vegOnly && s.vegPillActive]} onPress={() => setVegOnly((v) => !v)}>
              <Text style={s.vegPillText}>{t(locale, 'vegShort')}</Text>
            </Pressable>
          </View>

          <Text style={s.section}>{t(locale, 'menuCount', { count: filteredMenu.length })}</Text>

          {filteredMenu.map((item) => (
            <View key={item.id} style={[s.itemCard, !item.available && { opacity: 0.55 }]}>
              <View style={{ flex: 1, paddingRight: 12 }}>
                <DietaryBadge diet={item.dietLabel} />
                <Text style={s.itemTitle}>{item.name}</Text>
                <Text style={s.itemPrice}>{formatINR(item.priceMinor)}</Text>
                <Text style={s.itemDesc}>{item.description}</Text>
                {item.allergenNotice && <Text style={s.allergen}>{item.allergenNotice}</Text>}
              </View>
              <View style={s.itemRight}>
                <Image source={{ uri: item.image }} style={s.itemImg} />
                <Pressable
                  disabled={!item.available}
                  style={[s.addBtn, !item.available && { backgroundColor: colors.inkMuted }]}
                  onPress={() => openItemAdd(item)}
                >
                  <Text style={s.addText}>
                    {!item.available
                      ? t(locale, 'outShort')
                      : item.variants.length > 0 || item.modifierGroups.length > 0
                      ? t(locale, 'addPlus')
                      : t(locale, 'addToCart')}
                  </Text>
                </Pressable>
              </View>
            </View>
          ))}
        </View>
      </ScrollView>

      {/* Restaurant Info & FSSAI Modal (C19) */}
      <Modal visible={infoOpen} transparent animationType="fade">
        <View style={s.modalBg}>
          <View style={s.infoCard}>
            <Text style={s.sheetTitle}>{displayName}</Text>
            <Text style={s.meta}>{outlet.address}</Text>
            <Text style={s.meta}>{t(locale, 'hoursLabel', { hours: outlet.hoursLabel })}</Text>
            <Text style={s.meta}>{t(locale, 'fssaiLabel', { license: outlet.fssaiLicense })}</Text>
            <Text style={s.meta}>{t(locale, 'sourceLabel', { source: outlet.sourceLabel })}</Text>
            <Text style={s.meta}>{t(locale, 'allergenNoticeText')}</Text>
            <View style={{ marginTop: 16 }}>
              <PrimaryButton label={t(locale, 'close')} onPress={() => setInfoOpen(false)} />
            </View>
          </View>
        </View>
      </Modal>

      {/* Item Customization Modal (C22) */}
      <Modal visible={Boolean(customItem)} transparent animationType="slide">
        <View style={s.modalBg}>
          <View style={s.sheet}>
            <View style={s.row}>
              <Text style={s.sheetTitle}>{customItem?.name}</Text>
              <Pressable onPress={() => setCustomItem(null)}>
                <Ionicons name="close" size={24} color={colors.ink} />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 380 }}>
              {customItem && customItem.variants.length > 0 && (
                <View style={s.group}>
                  <Text style={s.groupTitle}>{t(locale, 'choosePortionRequired')}</Text>
                  {customItem.variants.map((v) => (
                    <Pressable
                      key={v.id}
                      style={s.optionRow}
                      onPress={() => setSelectedVariantId(v.id)}
                    >
                      <Ionicons
                        name={selectedVariantId === v.id ? 'radio-button-on' : 'radio-button-off'}
                        size={20}
                        color={colors.primary}
                      />
                      <Text style={s.optionLabel}>{v.label}</Text>
                      <Text style={s.optionPrice}>
                        {v.priceDeltaMinor > 0 ? `+${formatINR(v.priceDeltaMinor)}` : t(locale, 'included')}
                      </Text>
                    </Pressable>
                  ))}
                </View>
              )}

              {customItem?.modifierGroups.map((g) => (
                <View key={g.id} style={s.group}>
                  <Text style={s.groupTitle}>
                    {g.label} ({g.required ? t(locale, 'selectCount', { count: g.minSelect }) : t(locale, 'upToCount', { count: g.maxSelect })})
                  </Text>
                  {g.options.map((o) => {
                    const checked = selectedModifiers.includes(o.id);
                    return (
                      <Pressable
                        key={o.id}
                        style={s.optionRow}
                        onPress={() => toggleModifier(g.id, o.id, g.maxSelect)}
                      >
                        <Ionicons
                          name={checked ? 'checkbox' : 'square-outline'}
                          size={20}
                          color={colors.primary}
                        />
                        <Text style={s.optionLabel}>{o.label}</Text>
                        <Text style={s.optionPrice}>
                          {o.priceDeltaMinor > 0 ? `+${formatINR(o.priceDeltaMinor)}` : t(locale, 'free')}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              ))}
            </ScrollView>

            <View style={{ marginTop: 14 }}>
              <PrimaryButton
                label={t(locale, 'addItemWithPrice', { price: formatINR(computedCustomPrice) })}
                loading={adding}
                onPress={() =>
                  customItem &&
                  submitAddToCart({
                    itemId: customItem.id,
                    quantity: 1,
                    variantId: selectedVariantId,
                    modifierOptionIds: selectedModifiers,
                  })
                }
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Replace Cart Confirmation Modal (C23) */}
      <Modal visible={Boolean(replacePrompt)} transparent animationType="fade">
        <View style={s.modalBg}>
          <View style={s.infoCard}>
            <Text style={s.sheetTitle}>{t(locale, 'replaceCartTitle')}</Text>
            <Text style={s.meta}>{replacePrompt?.message}</Text>
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 18 }}>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label={t(locale, 'keepExisting')}
                  variant="secondary"
                  onPress={() => setReplacePrompt(null)}
                />
              </View>
              <View style={{ flex: 1 }}>
                <PrimaryButton
                  label={t(locale, 'replaceCart')}
                  loading={adding}
                  onPress={() => replacePrompt && submitAddToCart(replacePrompt.pendingPayload)}
                />
              </View>
            </View>
          </View>
        </View>
      </Modal>

      <MiniCartBar />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  hero: { height: 210, position: 'relative' },
  heroImg: { width: '100%', height: '100%', backgroundColor: '#EAE4DD' },
  backBtn: {
    position: 'absolute',
    top: 14,
    left: 14,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  favBtn: {
    position: 'absolute',
    top: 14,
    right: 14,
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  body: { padding: 16 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 8 },
  title: { fontSize: 25, fontWeight: '800', color: colors.ink, flex: 1 },
  infoBtn: { padding: 6 },
  meta: { color: colors.inkSecondary, fontSize: 13, marginTop: 5, lineHeight: 19 },
  badgeRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 10 },
  menuControls: { flexDirection: 'row', gap: 10, marginTop: 16 },
  searchBox: {
    flex: 1,
    minHeight: 44,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, color: colors.ink, fontSize: 14 },
  vegPill: {
    minHeight: 44,
    paddingHorizontal: 14,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.veg,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  vegPillActive: { backgroundColor: colors.successSoft },
  vegPillText: { color: colors.veg, fontWeight: '800', fontSize: 13 },
  section: { fontSize: 19, fontWeight: '800', color: colors.ink, marginTop: 20, marginBottom: 12 },
  itemCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 14,
    marginBottom: 12,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
  },
  itemTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, marginTop: 6 },
  itemPrice: { fontSize: 15, fontWeight: '800', color: colors.primary, marginTop: 4 },
  itemDesc: { fontSize: 12, color: colors.inkSecondary, marginTop: 5, lineHeight: 17 },
  allergen: { fontSize: 11, color: colors.warning, marginTop: 5 },
  itemRight: { alignItems: 'center', justifyContent: 'space-between', width: 96 },
  itemImg: { width: 92, height: 84, borderRadius: radius.md, backgroundColor: '#EAE4DD' },
  addBtn: {
    marginTop: 8,
    backgroundColor: colors.primary,
    borderRadius: radius.sm,
    paddingHorizontal: 16,
    paddingVertical: 8,
    minWidth: 78,
    alignItems: 'center',
  },
  addText: { color: '#FFFFFF', fontWeight: '800', fontSize: 12 },
  modalBg: { flex: 1, backgroundColor: 'rgba(35,29,37,0.45)', justifyContent: 'flex-end' },
  infoCard: { backgroundColor: colors.surface, margin: 20, borderRadius: radius.xl, padding: 20 },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.xl,
    borderTopRightRadius: radius.xl,
    padding: 20,
  },
  sheetTitle: { fontSize: 19, fontWeight: '800', color: colors.ink, flex: 1 },
  group: { marginTop: 16, borderTopWidth: 1, borderTopColor: colors.line, paddingTop: 12 },
  groupTitle: { fontSize: 14, fontWeight: '800', color: colors.ink, marginBottom: 8 },
  optionRow: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8 },
  optionLabel: { flex: 1, fontSize: 14, color: colors.ink, fontWeight: '600' },
  optionPrice: { fontSize: 13, color: colors.inkSecondary, fontWeight: '700' },
});
