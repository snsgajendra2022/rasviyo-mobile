import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  Image,
  Linking,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest, createIdempotencyKey } from '../src/api';
import { BottomNav, PrimaryButton } from '../src/components/Ui';
import { formatINR } from '../src/i18n';
import { colors, radius } from '../src/theme';

interface GeoCity {
  id: string;
  name: string;
  stateId: string;
  tier: string;
}

interface OfferRow {
  offerId: string;
  platformId: string;
  platformCode: string;
  platformName: string;
  isSandbox: boolean;
  orderingModel: string;
  sourceAttribution: string;
  available: boolean;
  discountedPriceMinor: number;
  packagingChargeMinor: number;
  deliveryChargeMinor: number;
  platformFeeMinor: number;
  taxMinor: number;
  finalPayableMinor: number;
  estimatedDeliveryMinutes: number;
  applicableOfferText?: string;
  referralCheckoutUrl?: string;
  pricingDisclaimer: string;
  isLowestCompletePayable: boolean;
}

/**
 * Universal Multi-Platform Food Marketplace Discovery, PIN/City Serviceability & Price Comparison (Sections 13–18)
 */
export default function UniversalMarketplaceScreen() {
  const router = useRouter();
  const [cities, setCities] = useState<GeoCity[]>([]);
  const [categories, setCategories] = useState<{ id: string; name: string }[]>([]);
  const [selectedCityId, setSelectedCityId] = useState<string>('city_gwalior');
  const [pinCode, setPinCode] = useState<string>('474011');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [selectedPlatformId, setSelectedPlatformId] = useState<string>('');
  const [selectedCategoryId, setSelectedCategoryId] = useState<string>('');

  const [discovery, setDiscovery] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  // Price Comparison & Order Modal
  const [compareOpen, setCompareOpen] = useState(false);
  const [compareTitle, setCompareTitle] = useState('');
  const [compareOffers, setCompareOffers] = useState<OfferRow[]>([]);
  const [placingOfferId, setPlacingOfferId] = useState<string | null>(null);

  useEffect(() => {
    apiRequest<any>('/marketplace/geography')
      .then((geo) => {
        setCities(geo.cities || []);
        setCategories(geo.categories || []);
      })
      .catch(() => {});
  }, []);

  const loadDiscovery = useCallback(
    async (opts?: { pin?: string; city?: string; platform?: string; cat?: string; q?: string }) => {
      setLoading(true);
      try {
        const params = new URLSearchParams();
        const usePin = opts?.pin !== undefined ? opts.pin : pinCode;
        const useCity = opts?.city !== undefined ? opts.city : selectedCityId;
        const usePlat = opts?.platform !== undefined ? opts.platform : selectedPlatformId;
        const useCat = opts?.cat !== undefined ? opts.cat : selectedCategoryId;
        const useQ = opts?.q !== undefined ? opts.q : searchQuery;

        if (usePin.trim()) params.set('pinCode', usePin.trim());
        else if (useCity) params.set('cityId', useCity);
        if (usePlat) params.set('platformId', usePlat);
        if (useCat) params.set('categoryId', useCat);
        if (useQ.trim()) params.set('q', useQ.trim());

        const res = await apiRequest<any>(`/marketplace/discover?${params.toString()}`);
        setDiscovery(res);
      } catch (e: any) {
        Alert.alert('Discovery error', e.message);
      } finally {
        setLoading(false);
      }
    },
    [pinCode, selectedCityId, selectedPlatformId, selectedCategoryId, searchQuery]
  );

  useEffect(() => {
    loadDiscovery();
  }, []);

  const openPriceComparison = async (foodItemId: string, itemName: string) => {
    try {
      const res = await apiRequest<{ offers: OfferRow[] }>(
        `/marketplace/items/${foodItemId}/compare?quantity=1${pinCode ? `&pinCode=${encodeURIComponent(pinCode)}` : ''}`
      );
      setCompareTitle(itemName);
      setCompareOffers(res.offers || []);
      setCompareOpen(true);
    } catch (e: any) {
      Alert.alert('Unable to compare offers', e.message);
    }
  };

  const placeViaOffer = async (offer: OfferRow) => {
    setPlacingOfferId(offer.offerId);
    try {
      const res = await apiRequest<any>('/marketplace/orders', {
        method: 'POST',
        idempotencyKey: createIdempotencyKey('uni_ord'),
        body: {
          offerId: offer.offerId,
          quantity: 1,
          pinCode: discovery?.location?.pinCode || pinCode || '474011',
          fulfillmentMode: 'DELIVERY',
          paymentMethod: 'UPI',
        },
      });
      setCompareOpen(false);
      if (res.kind === 'REFERRAL') {
        Alert.alert(
          'Continue on External Platform',
          res.disclaimer,
          [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Open External Checkout', onPress: () => Linking.openURL(res.referral.referralUrl).catch(() => {}) },
          ]
        );
      } else {
        Alert.alert(
          'Order Placed!',
          `Ref: ${res.order.publicRef}\nPlatform: ${res.order.platformName}\nTotal: ${formatINR(res.order.totalMinor)}\nStatus: ${res.order.status}`
        );
      }
    } catch (e: any) {
      Alert.alert('Order failed', e.message);
    } finally {
      setPlacingOfferId(null);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <ScrollView contentContainerStyle={s.content} showsVerticalScrollIndicator={false}>
        <View style={s.header}>
          <Pressable onPress={() => router.back()} style={s.backBtn}>
            <Ionicons name="arrow-back" size={22} color={colors.ink} />
          </Pressable>
          <View style={{ flex: 1 }}>
            <Text style={s.eyebrow}>INDIA-FIRST MULTI-PLATFORM MARKETPLACE</Text>
            <Text style={s.title}>Connected Food Ecosystem</Text>
          </View>
        </View>

        {/* PIN Code & City Selector */}
        <View style={s.card}>
          <Text style={s.sectionLabel}>Delivery Location (City or PIN Code)</Text>
          <View style={s.row}>
            <TextInput
              value={pinCode}
              onChangeText={setPinCode}
              keyboardType="number-pad"
              maxLength={6}
              placeholder="Enter 6-digit PIN (e.g. 474011)"
              style={[s.input, { flex: 1 }]}
            />
            <Pressable style={s.goBtn} onPress={() => loadDiscovery({ pin: pinCode, city: '' })}>
              <Text style={s.goBtnTxt}>Check PIN</Text>
            </Pressable>
          </View>

          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
            {cities.slice(0, 12).map((c) => (
              <Pressable
                key={c.id}
                style={[s.chip, selectedCityId === c.id && !pinCode && s.chipActive]}
                onPress={() => {
                  setSelectedCityId(c.id);
                  setPinCode('');
                  loadDiscovery({ pin: '', city: c.id });
                }}
              >
                <Text style={[s.chipTxt, selectedCityId === c.id && !pinCode && { color: '#fff' }]}>{c.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        </View>

        {/* Search across connected platforms */}
        <View style={[s.row, { marginTop: 12 }]}>
          <TextInput
            value={searchQuery}
            onChangeText={setSearchQuery}
            placeholder="Search restaurants, dishes, cuisines across platforms..."
            style={[s.input, { flex: 1 }]}
            onSubmitEditing={() => loadDiscovery({ q: searchQuery })}
          />
          <Pressable style={s.goBtn} onPress={() => loadDiscovery({ q: searchQuery })}>
            <Ionicons name="search" size={18} color="#fff" />
          </Pressable>
        </View>

        {/* Eligible Platform Filter Chips */}
        {discovery?.eligiblePlatforms?.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 12 }}>
            <Pressable
              style={[s.chip, !selectedPlatformId && s.chipActive]}
              onPress={() => {
                setSelectedPlatformId('');
                loadDiscovery({ platform: '' });
              }}
            >
              <Text style={[s.chipTxt, !selectedPlatformId && { color: '#fff' }]}>
                All Platforms ({discovery.eligiblePlatforms.length})
              </Text>
            </Pressable>
            {discovery.eligiblePlatforms.map((p: any) => (
              <Pressable
                key={p.id}
                style={[s.chip, selectedPlatformId === p.id && s.chipActive]}
                onPress={() => {
                  setSelectedPlatformId(p.id);
                  loadDiscovery({ platform: p.id });
                }}
              >
                <Text style={[s.chipTxt, selectedPlatformId === p.id && { color: '#fff' }]}>
                  {p.name.replace(' (Demo Sandbox)', ' (Demo)')}
                </Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* Food Category Chips */}
        {categories.length > 0 && (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 8 }}>
            <Pressable
              style={[s.chip, !selectedCategoryId && s.chipActive]}
              onPress={() => {
                setSelectedCategoryId('');
                loadDiscovery({ cat: '' });
              }}
            >
              <Text style={[s.chipTxt, !selectedCategoryId && { color: '#fff' }]}>All Categories</Text>
            </Pressable>
            {categories.slice(0, 12).map((cat) => (
              <Pressable
                key={cat.id}
                style={[s.chip, selectedCategoryId === cat.id && s.chipActive]}
                onPress={() => {
                  setSelectedCategoryId(cat.id);
                  loadDiscovery({ cat: cat.id });
                }}
              >
                <Text style={[s.chipTxt, selectedCategoryId === cat.id && { color: '#fff' }]}>{cat.name}</Text>
              </Pressable>
            ))}
          </ScrollView>
        )}

        {/* Results */}
        {loading ? (
          <ActivityIndicator style={{ marginTop: 32 }} color={colors.primary} />
        ) : !discovery?.serviceable ? (
          <View style={[s.card, { marginTop: 14, borderColor: colors.error }]}>
            <Text style={{ fontWeight: '800', color: colors.error, fontSize: 15 }}>Not Serviceable Here</Text>
            <Text style={s.muted}>{discovery?.reason || 'No enabled platform serves this PIN code yet.'}</Text>
          </View>
        ) : (
          <View style={{ marginTop: 14, gap: 12 }}>
            <Text style={s.muted}>
              Showing {discovery.restaurants.length} serviceable restaurant(s) in{' '}
              <Text style={{ fontWeight: '800', color: colors.ink }}>
                {discovery.location?.city} {discovery.location?.pinCode ? `(${discovery.location.pinCode})` : ''}
              </Text>
            </Text>

            {discovery.restaurants.map((r: any) => (
              <View key={r.branchId} style={s.restCard}>
                <Image source={{ uri: r.coverImage }} style={s.cover} />
                <View style={{ padding: 14 }}>
                  <View style={s.rowBetween}>
                    <Text style={s.restName}>{r.name}</Text>
                    <Text style={s.rating}>★ {r.rating}</Text>
                  </View>
                  <Text style={s.muted}>
                    {r.branchName} · {r.cuisines.join(', ')} · {r.minEtaMinutes} mins
                  </Text>
                  {r.sponsored && <Text style={s.sponsored}>SPONSORED LISTING</Text>}

                  <View style={s.platformRow}>
                    {r.platforms.map((p: any) => (
                      <View key={p.id} style={s.platformPill}>
                        <Text style={s.platformPillTxt}>
                          {p.code} {p.isSandbox ? '(Demo)' : '(Direct)'}
                        </Text>
                      </View>
                    ))}
                  </View>

                  {r.sampleItems?.length > 0 && (
                    <View style={{ marginTop: 10, gap: 8 }}>
                      {r.sampleItems.map((it: any) => (
                        <View key={it.id} style={s.itemRow}>
                          <Text style={{ fontWeight: '700', color: colors.ink, flex: 1 }}>{it.name}</Text>
                          <Pressable style={s.compareBtn} onPress={() => openPriceComparison(it.id, it.name)}>
                            <Text style={s.compareBtnTxt}>Compare &amp; Order</Text>
                          </Pressable>
                        </View>
                      ))}
                    </View>
                  )}
                </View>
              </View>
            ))}
          </View>
        )}
      </ScrollView>

      {/* Multi-Platform Price Comparison Modal */}
      <Modal visible={compareOpen} animationType="slide" transparent onRequestClose={() => setCompareOpen(false)}>
        <View style={s.modalBg}>
          <View style={s.modalSheet}>
            <View style={s.rowBetween}>
              <Text style={s.restName}>{compareTitle}</Text>
              <Pressable onPress={() => setCompareOpen(false)}>
                <Ionicons name="close" size={24} color={colors.ink} />
              </Pressable>
            </View>
            <Text style={[s.muted, { marginBottom: 12 }]}>
              Compare complete payable offers across eligible connected platforms (item, packaging, delivery, fee &amp; tax):
            </Text>

            <ScrollView style={{ maxHeight: 420 }}>
              {compareOffers.map((off) => (
                <View key={off.offerId} style={s.offerCard}>
                  <View style={s.rowBetween}>
                    <Text style={{ fontWeight: '800', color: colors.ink, flex: 1 }}>{off.platformName}</Text>
                    <Text style={{ fontWeight: '900', fontSize: 16, color: colors.primary }}>
                      {formatINR(off.finalPayableMinor)}
                    </Text>
                  </View>
                  <Text style={s.muted}>
                    Model: {off.orderingModel} · ETA {off.estimatedDeliveryMinutes} mins
                  </Text>
                  <Text style={s.breakdown}>
                    Item {formatINR(off.discountedPriceMinor)} + Pack {formatINR(off.packagingChargeMinor)} + Delivery{' '}
                    {formatINR(off.deliveryChargeMinor)} + Fee {formatINR(off.platformFeeMinor)} + Tax {formatINR(off.taxMinor)}
                  </Text>
                  {off.isLowestCompletePayable && (
                    <Text style={s.lowestTag}>Lowest Complete Payable (Fresh Quote Verified)</Text>
                  )}
                  <Text style={[s.muted, { fontSize: 11, marginTop: 4 }]}>{off.pricingDisclaimer}</Text>
                  <View style={{ marginTop: 10 }}>
                    <PrimaryButton
                      label={
                        off.orderingModel === 'REFERRAL_EXTERNAL'
                          ? 'Continue to External Checkout'
                          : `Order via ${off.platformCode}`
                      }
                      loading={placingOfferId === off.offerId}
                      onPress={() => placeViaOffer(off)}
                    />
                  </View>
                </View>
              ))}
            </ScrollView>
          </View>
        </View>
      </Modal>

      <BottomNav active="home" />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  content: { padding: 16, paddingBottom: 110 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 12 },
  backBtn: { width: 38, height: 38, borderRadius: 19, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: colors.line },
  eyebrow: { fontSize: 10, fontWeight: '900', color: colors.primary, letterSpacing: 1 },
  title: { fontSize: 21, fontWeight: '900', color: colors.ink },
  card: { backgroundColor: colors.surface, borderRadius: radius.lg, padding: 14, borderWidth: 1, borderColor: colors.line },
  sectionLabel: { fontSize: 12, fontWeight: '800', color: colors.inkSecondary, marginBottom: 8 },
  row: { flexDirection: 'row', gap: 8, alignItems: 'center' },
  rowBetween: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  input: { backgroundColor: colors.canvas, borderWidth: 1, borderColor: colors.line, borderRadius: radius.md, paddingHorizontal: 12, minHeight: 42, color: colors.ink, fontWeight: '600' },
  goBtn: { backgroundColor: colors.primary, paddingHorizontal: 14, minHeight: 42, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  goBtnTxt: { color: '#fff', fontWeight: '800', fontSize: 13 },
  chip: { paddingHorizontal: 12, paddingVertical: 7, borderRadius: 999, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.line, marginRight: 8 },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTxt: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  muted: { fontSize: 12, color: colors.inkSecondary, marginTop: 2 },
  restCard: { backgroundColor: colors.surface, borderRadius: radius.lg, overflow: 'hidden', borderWidth: 1, borderColor: colors.line },
  cover: { width: '100%', height: 140 },
  restName: { fontSize: 16, fontWeight: '800', color: colors.ink },
  rating: { fontSize: 13, fontWeight: '800', color: colors.success },
  sponsored: { fontSize: 10, fontWeight: '900', color: colors.warning, marginTop: 4 },
  platformRow: { flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8 },
  platformPill: { backgroundColor: colors.primarySoft, paddingHorizontal: 8, paddingVertical: 4, borderRadius: 8 },
  platformPillTxt: { fontSize: 11, fontWeight: '800', color: colors.primary },
  itemRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingTop: 8, borderTopWidth: 1, borderTopColor: colors.line },
  compareBtn: { backgroundColor: colors.accent, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 10 },
  compareBtnTxt: { fontSize: 12, fontWeight: '800', color: colors.ink },
  modalBg: { flex: 1, backgroundColor: 'rgba(0,0,0,0.5)', justifyContent: 'flex-end' },
  modalSheet: { backgroundColor: colors.surface, borderTopLeftRadius: 22, borderTopRightRadius: 22, padding: 18, maxHeight: '85%' },
  offerCard: { backgroundColor: colors.canvas, borderRadius: radius.md, padding: 12, borderWidth: 1, borderColor: colors.line, marginBottom: 12 },
  breakdown: { fontSize: 11, color: colors.ink, fontWeight: '600', marginTop: 6 },
  lowestTag: { fontSize: 11, fontWeight: '800', color: colors.success, marginTop: 4 },
});
