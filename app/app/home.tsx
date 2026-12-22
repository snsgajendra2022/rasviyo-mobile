import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useMemo, useState } from 'react';
import {
  ActivityIndicator,
  Image,
  Pressable,
  RefreshControl,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { BottomNav, MiniCartBar, OfflineBanner, StatusBadge } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { formatAddressLabel, formatINR, formatMood, t } from '../src/i18n';
import { colors, radius } from '../src/theme';

const MOODS = ['All', 'North Indian', 'South Indian', 'Biryani', 'Thali', 'Snacks'];

/**
 * C13 & C61: Home — Unified Delivery / Pickup / Dine-in Discovery
 */
export default function Home() {
  const router = useRouter();
  const { locale, user, outlets, selectedAddress, favorites, toggleFavorite, loading, refreshAll } = useApp();
  const [mode, setMode] = useState<'DELIVERY' | 'PICKUP' | 'DINE_IN'>('DELIVERY');
  const [mood, setMood] = useState('All');
  const [vegOnly, setVegOnly] = useState(false);
  const [sortBy, setSortBy] = useState<'rating' | 'eta' | 'fee'>('rating');

  useEffect(() => {
    const roles: string[] = user?.roles ?? [];
    if (roles.includes('RIDER') && !roles.includes('SUPER_ADMIN')) {
      router.replace('/rider');
    } else if (
      (roles.includes('PARTNER_OWNER') || roles.includes('PARTNER_MANAGER') || roles.includes('KITCHEN_STAFF')) &&
      !roles.includes('SUPER_ADMIN')
    ) {
      router.replace('/partner');
    }
  }, [user, router]);

  const filtered = useMemo(() => {
    let list = outlets.filter((o) => {
      if (mode === 'DINE_IN' && !o.dineInEnabled) return false;
      if (mode === 'PICKUP' && !o.fulfillmentModes.includes('PICKUP')) return false;
      if (vegOnly && !o.pureVeg) return false;
      if (mood !== 'All' && !o.cuisines.some((c) => c.toLowerCase() === mood.toLowerCase())) return false;
      return true;
    });
    if (sortBy === 'eta') list = [...list].sort((a, b) => a.eta.minMinutes - b.eta.minMinutes);
    else if (sortBy === 'fee') list = [...list].sort((a, b) => a.deliveryFeeMinor - b.deliveryFeeMinor);
    else list = [...list].sort((a, b) => (b.rating ?? 0) - (a.rating ?? 0));
    return list;
  }, [outlets, mode, mood, vegOnly, sortBy]);

  const unserviceable = selectedAddress && !selectedAddress.serviceable && mode === 'DELIVERY';

  return (
    <SafeAreaView style={s.safe}>
      <OfflineBanner />
      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
        refreshControl={<RefreshControl refreshing={loading} onRefresh={refreshAll} tintColor={colors.primary} />}
      >
        {/* Top Location Bar */}
        <View style={s.top}>
          <Pressable style={s.locBtn} onPress={() => router.push('/addresses')}>
            <Text style={s.eyebrow}>{t(locale, 'deliverTo')}</Text>
            <View style={s.locRow}>
              <Ionicons name="location" size={16} color={colors.primary} />
              <Text style={s.location} numberOfLines={1}>
                {selectedAddress
                  ? `${formatAddressLabel(selectedAddress.label, locale)} · ${selectedAddress.city}`
                  : t(locale, 'selectAddress')}
              </Text>
              <Ionicons name="chevron-down" size={16} color={colors.primary} />
            </View>
          </Pressable>
          <Pressable style={s.avatar} onPress={() => router.push('/account')}>
            <Text style={s.avatarText}>KK</Text>
          </Pressable>
        </View>

        {/* Segmented Mode: Delivery / Pickup / Dine-in (Blueprint 02 §8) */}
        <View style={s.segmented}>
          {(
            [
              ['DELIVERY', t(locale, 'modeDelivery')],
              ['PICKUP', t(locale, 'modePickup')],
              ['DINE_IN', t(locale, 'modeDineIn')],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              style={[s.segBtn, mode === key && s.segActive]}
              onPress={() => {
                if (key === 'DINE_IN') {
                  router.push('/dining');
                } else {
                  setMode(key);
                }
              }}
            >
              <Text style={[s.segText, mode === key && s.segTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>

        {/* Search Trigger */}
        <Pressable style={s.search} onPress={() => router.push('/explore')}>
          <Ionicons name="search" size={20} color={colors.inkSecondary} />
          <Text style={s.searchPlaceholder}>{t(locale, 'searchPlaceholder')}</Text>
        </Pressable>

        {/* Multi-Platform Universal Marketplace Banner */}
        <Pressable
          style={{
            marginTop: 12,
            backgroundColor: colors.primarySoft,
            borderRadius: radius.lg,
            padding: 14,
            borderWidth: 1,
            borderColor: colors.line,
            flexDirection: 'row',
            alignItems: 'center',
            gap: 12,
          }}
          onPress={() => router.push('/marketplace')}
        >
          <Ionicons name="globe-outline" size={24} color={colors.primary} />
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: '800', color: colors.primary, fontSize: 14 }}>
              {t(locale, 'comparePlatformsTitle')}
            </Text>
            <Text style={{ fontSize: 12, color: colors.inkSecondary, marginTop: 2 }}>
              {t(locale, 'comparePlatformsSub')}
            </Text>
          </View>
          <Ionicons name="chevron-forward" size={18} color={colors.primary} />
        </Pressable>

        {/* Out of Service Banner (C12) */}
        {unserviceable && (
          <View style={s.oosCard}>
            <Ionicons name="alert-circle-outline" size={22} color={colors.error} />
            <View style={{ flex: 1 }}>
              <Text style={s.oosTitle}>{t(locale, 'outsideDeliveryZone')}</Text>
              <Text style={s.oosSub}>
                {t(locale, 'outsideDeliveryZoneSub', { line1: selectedAddress.line1 })}
              </Text>
            </View>
            <Pressable onPress={() => router.push('/addresses')}>
              <Text style={s.oosLink}>{t(locale, 'change')}</Text>
            </Pressable>
          </View>
        )}

        {/* Local Curated Collection */}
        <Pressable style={s.collection} onPress={() => router.push('/dining')}>
          <View style={{ flex: 1 }}>
            <StatusBadge label={t(locale, 'pilotBadge')} tone="warning" />
            <Text style={s.collectionTitle}>{t(locale, 'collectionTitle')}</Text>
            <Text style={s.collectionSub}>{t(locale, 'collectionSub')}</Text>
          </View>
          <View style={s.collectionIcon}>
            <Ionicons name="restaurant" size={28} color={colors.primary} />
          </View>
        </Pressable>

        {/* Mood Chips */}
        <Text style={s.sectionTitle}>{t(locale, 'whatsYourMood')}</Text>
        <ScrollView horizontal nestedScrollEnabled showsHorizontalScrollIndicator={false} style={{ flexGrow: 0 }} contentContainerStyle={s.chips}>
          {MOODS.map((item) => (
            <Pressable
              key={item}
              onPress={() => setMood(item)}
              style={[s.chip, mood === item && s.chipActive]}
            >
              <Text style={[s.chipText, mood === item && s.chipTextActive]}>{formatMood(item, locale)}</Text>
            </Pressable>
          ))}
        </ScrollView>

        {/* Filter & Sort Row (C16) */}
        <View style={s.filterRow}>
          <Pressable
            style={[s.filterPill, vegOnly && s.filterPillActive]}
            onPress={() => setVegOnly((v) => !v)}
          >
            <Text style={[s.filterText, vegOnly && s.filterTextActive]}>{t(locale, 'vegOnly')}</Text>
          </Pressable>
          <Pressable
            style={[s.filterPill, sortBy === 'eta' && s.filterPillActive]}
            onPress={() => setSortBy(sortBy === 'eta' ? 'rating' : 'eta')}
          >
            <Text style={[s.filterText, sortBy === 'eta' && s.filterTextActive]}>{t(locale, 'fastestEta')}</Text>
          </Pressable>
          <Pressable
            style={[s.filterPill, sortBy === 'fee' && s.filterPillActive]}
            onPress={() => setSortBy(sortBy === 'fee' ? 'rating' : 'fee')}
          >
            <Text style={[s.filterText, sortBy === 'fee' && s.filterTextActive]}>{t(locale, 'lowestFee')}</Text>
          </Pressable>
        </View>

        <View style={s.sectionHead}>
          <Text style={s.sectionTitle}>{t(locale, 'nearbyRestaurants')}</Text>
          <Text style={s.count}>{t(locale, 'openCount', { count: filtered.length })}</Text>
        </View>

        {loading && outlets.length === 0 ? (
          <ActivityIndicator color={colors.primary} style={{ marginVertical: 30 }} />
        ) : filtered.length === 0 ? (
          <View style={s.emptyCard}>
            <Text style={s.emptyText}>{t(locale, 'noMatchingRestaurants')}</Text>
            <Pressable
              onPress={() => {
                setMood('All');
                setVegOnly(false);
              }}
            >
              <Text style={s.resetLink}>{t(locale, 'resetFilters')}</Text>
            </Pressable>
          </View>
        ) : (
          filtered.map((item) => {
            const isFav = favorites.includes(item.id);
            return (
              <Pressable
                key={item.id}
                style={s.card}
                onPress={() => router.push(`/restaurant/${item.id}`)}
              >
                <View>
                  <Image source={{ uri: item.image }} style={s.food} />
                  <Pressable
                    style={s.favBtn}
                    onPress={() => toggleFavorite(item.id)}
                    accessibilityLabel="Save restaurant"
                  >
                    <Ionicons
                      name={isFav ? 'heart' : 'heart-outline'}
                      size={20}
                      color={isFav ? colors.error : colors.ink}
                    />
                  </Pressable>
                  {!item.isOpen && (
                    <View style={s.closedOverlay}>
                      <Text style={s.closedText}>{t(locale, 'currentlyPaused')}</Text>
                    </View>
                  )}
                </View>

                <View style={s.cardBody}>
                  <View style={s.row}>
                    <Text style={s.restaurant} numberOfLines={1}>
                      {locale === 'hi' && item.nameHi ? item.nameHi : item.name}
                    </Text>
                    {item.rating !== null && (
                      <View style={s.ratingBadge}>
                        <Text style={s.rating}>★ {item.rating.toFixed(1)}</Text>
                        <Text style={s.ratingCount}>({item.ratingCount})</Text>
                      </View>
                    )}
                  </View>

                  <Text style={s.meta}>
                    {item.cuisines.join(' · ')} · {item.eta.minMinutes}–{item.eta.maxMinutes} {t(locale, 'minUnit')}
                  </Text>

                  <View style={s.cardFooter}>
                    <Text style={s.fee}>
                      {item.deliveryFeeMinor === 0
                        ? t(locale, 'freeDelivery')
                        : t(locale, 'deliveryFeeLabel', { amount: formatINR(item.deliveryFeeMinor) })}
                    </Text>
                    <Text style={s.source}>{item.sourceLabel}</Text>
                  </View>

                  {item.offerBadge && (
                    <View style={s.offerRow}>
                      <Ionicons name="pricetag-outline" size={14} color={colors.primary} />
                      <Text style={s.offerText}>{item.offerBadge}</Text>
                    </View>
                  )}
                </View>
              </Pressable>
            );
          })
        )}
      </ScrollView>

      <MiniCartBar />
      <BottomNav active="home" />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 150 },
  top: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center' },
  locBtn: { flex: 1, paddingRight: 12 },
  eyebrow: { color: colors.inkMuted, fontSize: 11, letterSpacing: 1, fontWeight: '700' },
  locRow: { flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 3 },
  location: { color: colors.ink, fontSize: 16, fontWeight: '800', maxWidth: 230 },
  avatar: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  avatarText: { color: colors.primaryDark, fontWeight: '800', fontSize: 15 },
  segmented: {
    flexDirection: 'row',
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    padding: 4,
    borderWidth: 1,
    borderColor: colors.line,
    marginTop: 14,
  },
  segBtn: { flex: 1, minHeight: 40, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  segActive: { backgroundColor: colors.primary },
  segText: { color: colors.inkSecondary, fontWeight: '700', fontSize: 13 },
  segTextActive: { color: '#FFFFFF' },
  search: {
    minHeight: 48,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 14,
    gap: 10,
    marginTop: 14,
    borderWidth: 1,
    borderColor: colors.line,
  },
  searchPlaceholder: { color: colors.inkMuted, fontSize: 14 },
  oosCard: {
    marginTop: 14,
    backgroundColor: colors.errorSoft,
    borderRadius: radius.md,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  oosTitle: { color: colors.error, fontWeight: '800', fontSize: 14 },
  oosSub: { color: colors.inkSecondary, fontSize: 12, marginTop: 2 },
  oosLink: { color: colors.primary, fontWeight: '800', fontSize: 13 },
  collection: {
    marginTop: 16,
    backgroundColor: colors.accentSoft,
    borderRadius: radius.lg,
    padding: 16,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: 1,
    borderColor: '#F3DFB6',
  },
  collectionTitle: { fontSize: 17, fontWeight: '800', color: colors.ink, marginTop: 6 },
  collectionSub: { fontSize: 13, color: colors.inkSecondary, marginTop: 3 },
  collectionIcon: {
    width: 52,
    height: 52,
    borderRadius: 16,
    backgroundColor: colors.surface,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sectionHead: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 16, marginBottom: 12 },
  sectionTitle: { fontSize: 19, color: colors.ink, fontWeight: '800', marginTop: 18 },
  count: { color: colors.inkSecondary, fontSize: 13, fontWeight: '600', marginTop: 18 },
  chips: { gap: 8, paddingVertical: 12 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 9,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipText: { color: colors.inkSecondary, fontWeight: '700', fontSize: 13 },
  chipTextActive: { color: '#FFFFFF' },
  filterRow: { flexDirection: 'row', gap: 8, marginTop: 4 },
  filterPill: {
    paddingHorizontal: 12,
    paddingVertical: 7,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  filterPillActive: { backgroundColor: colors.primarySoft, borderColor: colors.primary },
  filterText: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  filterTextActive: { color: colors.primary },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    overflow: 'hidden',
    marginBottom: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  food: { width: '100%', height: 165, backgroundColor: '#EAE4DD' },
  favBtn: {
    position: 'absolute',
    top: 12,
    right: 12,
    width: 38,
    height: 38,
    borderRadius: 19,
    backgroundColor: 'rgba(255,255,255,0.92)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  closedOverlay: {
    position: 'absolute',
    bottom: 10,
    left: 10,
    backgroundColor: 'rgba(35,29,37,0.84)',
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: radius.sm,
  },
  closedText: { color: '#FFFFFF', fontSize: 12, fontWeight: '700' },
  cardBody: { padding: 14 },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  restaurant: { color: colors.ink, fontSize: 18, fontWeight: '800', flex: 1 },
  ratingBadge: { flexDirection: 'row', alignItems: 'center', gap: 3, backgroundColor: colors.accentSoft, paddingHorizontal: 8, paddingVertical: 3, borderRadius: radius.sm },
  rating: { color: colors.warning, fontWeight: '800', fontSize: 12 },
  ratingCount: { color: colors.inkSecondary, fontSize: 11 },
  meta: { color: colors.inkSecondary, marginTop: 6, fontSize: 13 },
  cardFooter: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginTop: 8 },
  fee: { color: colors.success, fontWeight: '700', fontSize: 13 },
  source: { color: colors.inkMuted, fontSize: 11, fontWeight: '600' },
  offerRow: {
    marginTop: 10,
    paddingTop: 9,
    borderTopWidth: 1,
    borderTopColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  offerText: { color: colors.primary, fontSize: 12, fontWeight: '700' },
  emptyCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 24,
    alignItems: 'center',
    borderWidth: 1,
    borderColor: colors.line,
  },
  emptyText: { color: colors.inkSecondary, fontSize: 14 },
  resetLink: { color: colors.primary, fontWeight: '800', marginTop: 10 },
});
