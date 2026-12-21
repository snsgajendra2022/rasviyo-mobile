import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { Image, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { BottomNav, DietaryBadge, MiniCartBar } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { formatINR, t } from '../src/i18n';
import { colors, radius } from '../src/theme';

/**
 * C14–C15: Explore & Search (Dishes & Restaurants tabs + Veg filter)
 */
export default function Explore() {
  const router = useRouter();
  const { locale } = useApp();
  const [query, setQuery] = useState('');
  const [vegOnly, setVegOnly] = useState(false);
  const [tab, setTab] = useState<'dishes' | 'outlets'>('dishes');
  const [results, setResults] = useState<{ outlets: any[]; dishes: any[] }>({ outlets: [], dishes: [] });

  useEffect(() => {
    const timer = setTimeout(() => {
      apiRequest<{ outlets: any[]; dishes: any[] }>(
        `/search?q=${encodeURIComponent(query)}&vegOnly=${vegOnly}`
      )
        .then(setResults)
        .catch(() => {});
    }, 150);
    return () => clearTimeout(timer);
  }, [query, vegOnly]);

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.header}>
        <Text style={s.title}>{t(locale, 'navExplore')}</Text>
        <View style={s.searchBox}>
          <Ionicons name="search" size={20} color={colors.inkSecondary} />
          <TextInput
            value={query}
            onChangeText={setQuery}
            placeholder={t(locale, 'searchPlaceholder')}
            placeholderTextColor={colors.inkMuted}
            style={s.input}
            autoCapitalize="none"
          />
          {query.length > 0 && (
            <Pressable onPress={() => setQuery('')}>
              <Ionicons name="close-circle" size={18} color={colors.inkMuted} />
            </Pressable>
          )}
        </View>

        <View style={s.tabsRow}>
          <Pressable style={[s.tab, tab === 'dishes' && s.tabActive]} onPress={() => setTab('dishes')}>
            <Text style={[s.tabText, tab === 'dishes' && s.tabTextActive]}>
              {t(locale, 'dishesTab', { count: results.dishes.length })}
            </Text>
          </Pressable>
          <Pressable style={[s.tab, tab === 'outlets' && s.tabActive]} onPress={() => setTab('outlets')}>
            <Text style={[s.tabText, tab === 'outlets' && s.tabTextActive]}>
              {t(locale, 'restaurantsTab', { count: results.outlets.length })}
            </Text>
          </Pressable>
          <Pressable style={[s.vegBtn, vegOnly && s.vegActive]} onPress={() => setVegOnly((v) => !v)}>
            <Text style={[s.vegText, vegOnly && s.vegTextActive]}>{t(locale, 'vegOnly')}</Text>
          </Pressable>
        </View>
      </View>

      <ScrollView style={{ flex: 1 }} contentContainerStyle={s.list} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag">
        {tab === 'dishes'
          ? results.dishes.map((dish) => (
              <Pressable
                key={dish.id}
                style={s.card}
                onPress={() => router.push(`/restaurant/${dish.outletId}`)}
              >
                <View style={{ flex: 1 }}>
                  <DietaryBadge diet={dish.dietLabel} />
                  <Text style={s.name}>{dish.name}</Text>
                  <Text style={s.sub}>{dish.outletName}</Text>
                  <Text style={s.price}>{formatINR(dish.priceMinor)}</Text>
                </View>
                <Image source={{ uri: dish.image }} style={s.thumb} />
              </Pressable>
            ))
          : results.outlets.map((o) => (
              <Pressable
                key={o.id}
                style={s.card}
                onPress={() => router.push(`/restaurant/${o.id}`)}
              >
                <View style={{ flex: 1 }}>
                  <Text style={s.name}>{locale === 'hi' && o.nameHi ? o.nameHi : o.name}</Text>
                  <Text style={s.sub}>{o.cuisines.join(' · ')}</Text>
                  <Text style={s.meta}>
                    ★ {o.rating} · {o.eta.minMinutes}–{o.eta.maxMinutes} {t(locale, 'minUnit')}
                  </Text>
                </View>
                <Image source={{ uri: o.image }} style={s.thumb} />
              </Pressable>
            ))}

        {((tab === 'dishes' && results.dishes.length === 0) ||
          (tab === 'outlets' && results.outlets.length === 0)) && (
          <View style={s.empty}>
            <Text style={s.sub}>{t(locale, 'noSearchMatches')}</Text>
          </View>
        )}
      </ScrollView>

      <MiniCartBar />
      <BottomNav active="explore" />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  header: { padding: 16, paddingBottom: 8 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink },
  searchBox: {
    marginTop: 12,
    minHeight: 48,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 12,
    gap: 8,
  },
  input: { flex: 1, color: colors.ink, fontSize: 15 },
  tabsRow: { flexDirection: 'row', gap: 8, marginTop: 12 },
  tab: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  tabTextActive: { color: '#FFFFFF' },
  vegBtn: {
    marginLeft: 'auto',
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: radius.sm,
    borderWidth: 1,
    borderColor: colors.veg,
    backgroundColor: colors.surface,
  },
  vegActive: { backgroundColor: colors.successSoft },
  vegText: { fontSize: 12, fontWeight: '700', color: colors.veg },
  vegTextActive: { fontWeight: '800' },
  list: { padding: 16, paddingBottom: 150, gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 14,
    borderWidth: 1,
    borderColor: colors.line,
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  name: { fontSize: 16, fontWeight: '800', color: colors.ink, marginTop: 4 },
  sub: { fontSize: 13, color: colors.inkSecondary, marginTop: 3 },
  price: { fontSize: 15, fontWeight: '800', color: colors.primary, marginTop: 6 },
  meta: { fontSize: 12, color: colors.warning, fontWeight: '700', marginTop: 6 },
  thumb: { width: 76, height: 76, borderRadius: radius.md, backgroundColor: '#EAE4DD' },
  empty: { padding: 28, alignItems: 'center' },
});
