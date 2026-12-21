import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { BottomNav, StatusBadge } from '../src/components/Ui';
import { useApp } from '../src/context/AppContext';
import { formatINR, formatOrderStatus, formatReservationStatus, t } from '../src/i18n';
import { colors, radius } from '../src/theme';

/**
 * C37 & C68: Orders & Table Reservations Hub
 */
export default function OrdersScreen() {
  const router = useRouter();
  const { locale, refreshCart } = useApp();
  const [tab, setTab] = useState<'active' | 'past' | 'bookings'>('active');
  const [orders, setOrders] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [refreshing, setRefreshing] = useState(false);

  const load = useCallback(async () => {
    setRefreshing(true);
    try {
      const [ordRes, resList] = await Promise.all([
        apiRequest<any[]>('/me/orders'),
        apiRequest<any[]>('/me/reservations'),
      ]);
      setOrders(ordRes);
      setReservations(resList);
    } catch {
      // handled gracefully
    } finally {
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const activeOrders = orders.filter(
    (o) => !['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED', 'DELIVERY_FAILED'].includes(o.orderState)
  );
  const pastOrders = orders.filter((o) =>
    ['DELIVERED', 'CANCELLED', 'REJECTED', 'EXPIRED', 'DELIVERY_FAILED'].includes(o.orderState)
  );

  const handleReorder = async (orderId: string) => {
    try {
      const res = await apiRequest<{ unavailableNames: string[] }>(`/orders/${orderId}/reorder`, {
        method: 'POST',
      });
      await refreshCart();
      if (res.unavailableNames.length > 0) {
        Alert.alert(t(locale, 'someItemsUnavailable'), t(locale, 'skippedItems', { items: res.unavailableNames.join(', ') }));
      }
      router.push('/cart');
    } catch (e: any) {
      Alert.alert(t(locale, 'reorderFailed'), e.message);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.header}>
        <Text style={s.title}>{t(locale, 'yourOrders')}</Text>
        <View style={s.tabs}>
          {(
            [
              ['active', t(locale, 'activeTab', { count: activeOrders.length })],
              ['past', t(locale, 'pastTab', { count: pastOrders.length })],
              ['bookings', t(locale, 'tablesTab', { count: reservations.length })],
            ] as const
          ).map(([key, label]) => (
            <Pressable
              key={key}
              style={[s.tab, tab === key && s.tabActive]}
              onPress={() => setTab(key)}
            >
              <Text style={[s.tabText, tab === key && s.tabTextActive]}>{label}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={s.list}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={load} tintColor={colors.primary} />}
      >
        {tab === 'bookings' ? (
          reservations.length === 0 ? (
            <View style={s.empty}>
              <Text style={s.sub}>{t(locale, 'noBookingsYet')}</Text>
            </View>
          ) : (
            reservations.map((r) => (
              <Pressable
                key={r.id}
                style={s.card}
                onPress={() => router.push(`/reservation/${r.id}`)}
              >
                <View style={s.row}>
                  <Text style={s.name}>{r.outletName}</Text>
                  <StatusBadge
                    label={formatReservationStatus(r.status, locale)}
                    tone={
                      r.status === 'CONFIRMED' || r.status === 'COMPLETED'
                        ? 'success'
                        : r.status === 'CANCELLED' || r.status === 'DECLINED'
                        ? 'error'
                        : 'warning'
                    }
                  />
                </View>
                <Text style={s.sub}>
                  {r.publicRef} · {r.date} · {r.slotLabel} · {t(locale, 'guestsCount', { count: r.partySize })}
                </Text>
                {r.confirmationCode && (
                  <Text style={s.code}>{t(locale, 'confirmationCodeLabel', { code: r.confirmationCode })}</Text>
                )}
              </Pressable>
            ))
          )
        ) : (
          (tab === 'active' ? activeOrders : pastOrders).length === 0 ? (
            <View style={s.empty}>
              <Text style={s.sub}>
                {tab === 'active' ? t(locale, 'noActiveOrders') : t(locale, 'noPastOrders')}
              </Text>
            </View>
          ) : (
            (tab === 'active' ? activeOrders : pastOrders).map((o) => (
              <Pressable
                key={o.id}
                style={s.card}
                onPress={() => router.push(`/order/${o.id}`)}
              >
                <View style={s.row}>
                  <View style={{ flex: 1 }}>
                    <Text style={s.name}>{o.outletName}</Text>
                    <Text style={s.sub}>
                      {o.publicRef} · {t(locale, 'itemsShort', { count: o.lines.length })} · {formatINR(o.totalMinor)}
                    </Text>
                  </View>
                  <StatusBadge
                    label={formatOrderStatus(o.orderState, locale)}
                    tone={
                      o.orderState === 'DELIVERED'
                        ? 'success'
                        : o.orderState === 'CANCELLED' || o.orderState === 'REJECTED'
                        ? 'error'
                        : 'warning'
                    }
                  />
                </View>

                <View style={s.actions}>
                  <Text style={s.link}>
                    {tab === 'active' ? t(locale, 'trackOrder') : t(locale, 'viewReceipt')}
                  </Text>
                  {tab === 'past' && (
                    <Pressable onPress={() => handleReorder(o.id)}>
                      <Text style={s.link}>{t(locale, 'reorder')}</Text>
                    </Pressable>
                  )}
                </View>
              </Pressable>
            ))
          )
        )}
      </ScrollView>

      <BottomNav active="orders" />
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  header: { padding: 16, paddingBottom: 8 },
  title: { fontSize: 26, fontWeight: '800', color: colors.ink },
  tabs: { flexDirection: 'row', gap: 8, marginTop: 14 },
  tab: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabText: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  tabTextActive: { color: '#FFFFFF' },
  list: { padding: 16, paddingBottom: 110, gap: 12 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'flex-start', gap: 8 },
  name: { fontSize: 17, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 13, color: colors.inkSecondary, marginTop: 4 },
  code: { fontSize: 13, fontWeight: '800', color: colors.primary, marginTop: 8 },
  actions: { flexDirection: 'row', gap: 20, marginTop: 14, paddingTop: 10, borderTopWidth: 1, borderTopColor: colors.line },
  link: { color: colors.primary, fontWeight: '800', fontSize: 13 },
  empty: { padding: 32, alignItems: 'center' },
});
