import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import React, { useCallback, useEffect, useState } from 'react';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { apiRequest } from '../src/api';
import { PrimaryButton, StatusBadge } from '../src/components/Ui';
import { formatINR } from '../src/i18n';
import { colors, radius } from '../src/theme';

/**
 * R05–R36: Khana Khajana Restaurant Partner Portal (Orders, Kitchen Queue, Reservations, Connected Channels)
 */
export default function PartnerPortalScreen() {
  const router = useRouter();
  const [outlets, setOutlets] = useState<any[]>([]);
  const [selectedOutletId, setSelectedOutletId] = useState('r1');
  const [orders, setOrders] = useState<any[]>([]);
  const [reservations, setReservations] = useState<any[]>([]);
  const [connections, setConnections] = useState<any[]>([]);
  const [tab, setTab] = useState<'orders' | 'reservations' | 'connectors'>('orders');
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [outRes, ordRes, resData, connRes] = await Promise.all([
        apiRequest<any[]>('/partner/outlets', { asDemoUser: 'u_partner_1' }),
        apiRequest<any[]>(`/partner/outlets/${selectedOutletId}/orders`, { asDemoUser: 'u_partner_1' }),
        apiRequest<{ reservations: any[] }>(`/partner/outlets/${selectedOutletId}/reservations`, {
          asDemoUser: 'u_partner_1',
        }),
        apiRequest<any[]>('/partner/integrations/connections', { asDemoUser: 'u_partner_1' }),
      ]);
      setOutlets(outRes);
      setOrders(ordRes);
      setReservations(resData.reservations);
      setConnections(connRes);
    } catch (e: any) {
      Alert.alert('Partner load error', e.message);
    } finally {
      setLoading(false);
    }
  }, [selectedOutletId]);

  useEffect(() => {
    load();
  }, [load]);

  const currentOutlet = outlets.find((o) => o.id === selectedOutletId);

  const toggleOutletOpen = async () => {
    if (!currentOutlet) return;
    await apiRequest(`/partner/outlets/${currentOutlet.id}/availability`, {
      method: 'POST',
      asDemoUser: 'u_partner_1',
      body: { isOpen: !currentOutlet.isOpen },
    });
    load();
  };

  const orderAction = async (orderId: string, action: 'accept' | 'reject' | 'start-preparation' | 'ready') => {
    try {
      await apiRequest(`/partner/orders/${orderId}/${action}`, {
        method: 'POST',
        asDemoUser: 'u_partner_1',
        body: {},
      });
      load();
    } catch (e: any) {
      Alert.alert('Transition rejected', e.message);
    }
  };

  const reservationStatus = async (resId: string, status: string) => {
    try {
      await apiRequest(`/partner/reservations/${resId}/status`, {
        method: 'POST',
        asDemoUser: 'u_partner_1',
        body: { status },
      });
      load();
    } catch (e: any) {
      Alert.alert('Booking error', e.message);
    }
  };

  const syncConnector = async (connId: string) => {
    try {
      const res = await apiRequest<{ syncedItems: number }>(`/partner/integrations/connections/${connId}/sync`, {
        method: 'POST',
        asDemoUser: 'u_partner_1',
      });
      Alert.alert('Sync complete', `Synchronized ${res.syncedItems} catalog items.`);
      load();
    } catch (e: any) {
      Alert.alert('Sync failed', e.message);
    }
  };

  return (
    <SafeAreaView style={s.safe}>
      <View style={s.head}>
        <Pressable onPress={() => router.back()} style={s.back}>
          <Ionicons name="arrow-back" size={24} color={colors.ink} />
        </Pressable>
        <View style={{ flex: 1 }}>
          <Text style={s.title}>Partner Portal</Text>
          <Text style={s.sub}>Outlet kitchen, reservations & POS sync</Text>
        </View>
        {currentOutlet && (
          <Pressable onPress={toggleOutletOpen}>
            <StatusBadge
              label={currentOutlet.isOpen ? 'OPEN' : 'PAUSED'}
              tone={currentOutlet.isOpen ? 'success' : 'error'}
            />
          </Pressable>
        )}
      </View>

      {/* Outlet Switcher */}
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={s.outletBar}>
        {outlets.map((o) => (
          <Pressable
            key={o.id}
            style={[s.chip, selectedOutletId === o.id && s.chipActive]}
            onPress={() => setSelectedOutletId(o.id)}
          >
            <Text style={[s.chipTxt, selectedOutletId === o.id && { color: '#fff' }]}>{o.name}</Text>
          </Pressable>
        ))}
      </ScrollView>

      {/* Tabs */}
      <View style={s.tabs}>
        {(
          [
            ['orders', `Orders (${orders.length})`],
            ['reservations', `Tables (${reservations.length})`],
            ['connectors', `POS/Links (${connections.length})`],
          ] as const
        ).map(([k, l]) => (
          <Pressable key={k} style={[s.tab, tab === k && s.tabActive]} onPress={() => setTab(k)}>
            <Text style={[s.tabTxt, tab === k && { color: '#fff' }]}>{l}</Text>
          </Pressable>
        ))}
      </View>

      <ScrollView
        contentContainerStyle={s.body}
        refreshControl={<RefreshControl refreshing={loading} onRefresh={load} tintColor={colors.primary} />}
      >
        {tab === 'orders' &&
          (orders.length === 0 ? (
            <Text style={s.empty}>No orders for this outlet yet. Place an order as a customer to test!</Text>
          ) : (
            orders.map((o) => (
              <View key={o.id} style={s.card}>
                <View style={s.row}>
                  <Text style={s.cardTitle}>
                    {o.publicRef} · {formatINR(o.totalMinor)}
                  </Text>
                  <StatusBadge label={o.orderState} tone="warning" />
                </View>
                <Text style={s.sub}>
                  {o.lines.map((l: any) => `${l.quantity}× ${l.name}`).join(', ')}
                </Text>
                <Text style={s.sub}>
                  Pickup Code: {o.pickupCode} · Payment: {o.paymentMethod} ({o.paymentState})
                </Text>

                <View style={s.btnRow}>
                  {o.orderState === 'SUBMITTED' && (
                    <>
                      <View style={{ flex: 1 }}>
                        <PrimaryButton label="Accept" onPress={() => orderAction(o.id, 'accept')} />
                      </View>
                      <View style={{ flex: 1 }}>
                        <PrimaryButton label="Reject" variant="danger" onPress={() => orderAction(o.id, 'reject')} />
                      </View>
                    </>
                  )}
                  {o.orderState === 'ACCEPTED' && (
                    <View style={{ flex: 1 }}>
                      <PrimaryButton
                        label="Start Preparing"
                        onPress={() => orderAction(o.id, 'start-preparation')}
                      />
                    </View>
                  )}
                  {o.orderState === 'PREPARING' && (
                    <View style={{ flex: 1 }}>
                      <PrimaryButton label="Mark Ready for Pickup" onPress={() => orderAction(o.id, 'ready')} />
                    </View>
                  )}
                </View>
              </View>
            ))
          ))}

        {tab === 'reservations' &&
          (reservations.length === 0 ? (
            <Text style={s.empty}>No table reservations for this outlet yet.</Text>
          ) : (
            reservations.map((r) => (
              <View key={r.id} style={s.card}>
                <View style={s.row}>
                  <Text style={s.cardTitle}>
                    {r.guestName} · {r.partySize} guests
                  </Text>
                  <StatusBadge label={r.status} tone="primary" />
                </View>
                <Text style={s.sub}>
                  {r.publicRef} · {r.date} at {r.slotLabel}
                </Text>
                <View style={s.btnRow}>
                  {r.status === 'CONFIRMATION_PENDING' && (
                    <View style={{ flex: 1 }}>
                      <PrimaryButton label="Confirm" onPress={() => reservationStatus(r.id, 'CONFIRMED')} />
                    </View>
                  )}
                  {r.status === 'CONFIRMED' && (
                    <View style={{ flex: 1 }}>
                      <PrimaryButton label="Mark Seated" onPress={() => reservationStatus(r.id, 'SEATED')} />
                    </View>
                  )}
                  {r.status === 'SEATED' && (
                    <View style={{ flex: 1 }}>
                      <PrimaryButton label="Complete" onPress={() => reservationStatus(r.id, 'COMPLETED')} />
                    </View>
                  )}
                </View>
              </View>
            ))
          ))}

        {tab === 'connectors' &&
          connections.map((c) => (
            <View key={c.id} style={s.card}>
              <View style={s.row}>
                <Text style={s.cardTitle}>{c.providerName}</Text>
                <StatusBadge label={c.status} tone={c.status === 'ACTIVE' ? 'success' : 'warning'} />
              </View>
              <Text style={s.sub}>
                {c.outletName} · {c.connectorClass} · Host: {c.endpointHost}
              </Text>
              <Text style={s.sub}>Capabilities: {c.capabilities.join(', ')}</Text>
              <View style={{ marginTop: 10 }}>
                <PrimaryButton label="Run Catalog Sync" variant="secondary" onPress={() => syncConnector(c.id)} />
              </View>
            </View>
          ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const s = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.canvas },
  head: { flexDirection: 'row', alignItems: 'center', gap: 12, padding: 16 },
  back: { width: 40, height: 40, alignItems: 'center', justifyContent: 'center' },
  title: { fontSize: 22, fontWeight: '800', color: colors.ink },
  sub: { fontSize: 12, color: colors.inkSecondary, marginTop: 3 },
  outletBar: { paddingHorizontal: 16, gap: 8, paddingBottom: 10 },
  chip: {
    paddingHorizontal: 14,
    paddingVertical: 8,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
  },
  chipActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  chipTxt: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  tabs: { flexDirection: 'row', gap: 8, paddingHorizontal: 16, marginBottom: 8 },
  tab: {
    flex: 1,
    paddingVertical: 9,
    borderRadius: radius.sm,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
  },
  tabActive: { backgroundColor: colors.primary, borderColor: colors.primary },
  tabTxt: { fontSize: 12, fontWeight: '700', color: colors.inkSecondary },
  body: { padding: 16, gap: 12, paddingBottom: 40 },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: 16,
    borderWidth: 1,
    borderColor: colors.line,
  },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  cardTitle: { fontSize: 16, fontWeight: '800', color: colors.ink, flex: 1 },
  btnRow: { flexDirection: 'row', gap: 10, marginTop: 12 },
  empty: { textAlign: 'center', color: colors.inkSecondary, marginTop: 28, fontSize: 14 },
});
